'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { gzipSync, gunzipSync } = require('node:zlib');
const { minify } = require('terser');

const root = path.resolve(__dirname, '../xiantu-v2831-scroll');
const entry = path.join(root, 'game-v2762.html');
const check = process.argv.includes('--check');

function packedStylesheet(file, css) {
  if (fs.existsSync(file)) {
    const packed = fs.readFileSync(file);
    try {
      // Different zlib versions can encode the same CSS differently. Keep the
      // committed stream if its checked, decompressed bytes still match.
      if (gunzipSync(packed, { maxOutputLength: css.length }).equals(css)) return packed;
    } catch {
      // A damaged stream follows the same repair path as a stale stylesheet.
    }
  }
  if (check) throw new Error('Stale gzip stylesheet. Run node scripts/update-boot-weights.cjs');
  return gzipSync(css, { level: 9 });
}

async function main() {
  const html = fs.readFileSync(entry, 'utf8');
  const files = JSON.parse(html.match(/var files=(\[[^;]+\]);/)[1]);
  const source = files[0];
  const compact = 'compact-' + source;
  const preload = html.match(/id="xiantuCorePreload" href="\.\/([^"?]+)\?/);
  if (preload?.[1] !== compact) throw new Error('Core preload must point at ' + compact);

  // Classic scripts share top-level bindings across all 40 modules and HTML handlers.
  // Only shorten local variables and formatting. Keep function names used by diagnostics.
  const { code } = await minify(fs.readFileSync(path.join(root, source), 'utf8'), {
    compress: false,
    mangle: { toplevel: false },
    keep_fnames: true,
    keep_classnames: true,
    safari10: true,
    format: { comments: 'some', max_line_len: 1000 }
  });
  const payload = '/*! Generated from ' + source + ' by scripts/update-boot-weights.cjs. */\n' + code + '\n';
  const weights = Object.fromEntries(files.map(name => [
    name, name === source ? Buffer.byteLength(payload) : fs.statSync(path.join(root, name)).size
  ]));
  const css = fs.readFileSync(path.join(root, 'xiantu-v2762.css'));
  const packedPath = path.join(root, 'boot-style-v2868126.css.gz');
  const packed = packedStylesheet(packedPath, css);
  const styleInfo = { bytes: packed.length, sha256: createHash('sha256').update(css).digest('hex') };
  const declaration = /var sizesV286891=\{[^;]*\},cssSizeV286891=\d+;/;
  const styleDeclaration = /var packedCssV2868126=\{[^}]*\};/;
  if (!declaration.test(html) || !styleDeclaration.test(html)) throw new Error('Boot resource metadata is missing');
  const updated = html
    .replace(declaration, 'var sizesV286891=' + JSON.stringify(weights) + ',cssSizeV286891=' + css.length + ';')
    .replace(styleDeclaration, 'var packedCssV2868126=' + JSON.stringify(styleInfo) + ';');
  const target = path.join(root, compact);
  if (check) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== payload || updated !== html) {
      throw new Error('Stale boot assets. Run node scripts/update-boot-weights.cjs');
    }
    console.log('PASS compact core, packed stylesheet and boot resource weights');
    return;
  }
  fs.writeFileSync(target, payload);
  fs.writeFileSync(packedPath, packed);
  fs.writeFileSync(entry, updated);
  console.log('Updated compact core and weights for ' + files.length + ' scripts and stylesheet');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
