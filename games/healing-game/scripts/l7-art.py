#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/l7-art.py -- Level 7 procedural watercolor assets (Pillow + numpy).

Writes transparent PNGs (or WebP with --webp):
  l7-kite.png         352x432  diamond kite: wobbly wash, edge darkening, pigment
                               pooling, paper granulation, painted bamboo frame,
                               small blossoms. Aspect matches the sprite box that
                               l7-kite-rope.js draws (2.2 : 2.7), so
                               rope.setSprite(img) just works.
  l7-ring.png         256x256  gold watercolor ring + soft glow
  l7-ring-next.png    256x256  brighter variant for the "next" ring
  l7-ring-hit.png     256x256  pink variant for a cleared ring
  l7-letter.png       104x80   envelope with a blossom seal
  l7-petal.png        32x40    pink petal sprite
  l7-seed.png         36x56    dandelion seed
  l7-spring-overlay.png        full-screen dusk wash (low-res, CSS stretches it)
and optionally l7-art.js (--data-js) = window.HGL7Art with base64 data URIs and
HGL7Art.image(name) -> Image, for the single-file inliner (no file requests).

Watercolor method (textbook, no third-party code): fBm value noise for pigment
density, paper colour minus pigment, edge darkening from (mask - blurred mask),
domain-warped silhouettes for hand-painted edges, per-pixel granulation.
Credit: the edge-darkening / pigment-density idea follows the general approach
in Curtis et al., "Computer-Generated Watercolor" (SIGGRAPH 1997), reduced to a
cheap image-space approximation. Deterministic via --seed.

Usage:  python scripts/l7-art.py --out build/art [--webp] [--data-js build/art/l7-art.js]
Exit code 2 if total size exceeds --budget-kb (default 600).
Not yet run on the target machine; needs `pip install pillow numpy`.
"""
import argparse
import base64
import io
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RS = getattr(Image, 'Resampling', Image)


# ------------------------------------------------------------ noise & warp
def vnoise(h, w, scale, rng):
    gh, gw = max(2, h // scale + 2), max(2, w // scale + 2)
    small = (rng.random((gh, gw)) * 255).astype(np.uint8)
    return np.asarray(Image.fromarray(small, 'L').resize((w, h), RS.BICUBIC), dtype=np.float32) / 255.0


def fbm(h, w, rng, scales=(64, 32, 16, 8), weights=(.5, .25, .15, .1)):
    out = np.zeros((h, w), np.float32)
    for s, wt in zip(scales, weights):
        out += wt * vnoise(h, w, max(1, int(s)), rng)
    return out / float(sum(weights))


def warp(arr, amp, rng, scale=24):
    h, w = arr.shape[:2]
    dx = (fbm(h, w, rng, (scale, max(2, scale // 2)), (.6, .4)) - 0.5) * 2 * amp
    dy = (fbm(h, w, rng, (scale, max(2, scale // 2)), (.6, .4)) - 0.5) * 2 * amp
    yy, xx = np.mgrid[0:h, 0:w]
    xs = np.clip((xx + dx).round().astype(int), 0, w - 1)
    ys = np.clip((yy + dy).round().astype(int), 0, h - 1)
    return arr[ys, xs]


def blur_f(a, r):
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8), 'L').filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im, np.float32) / 255.0


def poly_mask(size, pts):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return np.asarray(m, np.float32) / 255.0


def watercolor(mask, top, bot, rng):
    """Mask (h,w float 0..1) -> RGBA uint8 with watercolor look."""
    h, w = mask.shape
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    base = np.array(top, np.float32) * (1 - y) + np.array(bot, np.float32) * y
    base = np.broadcast_to(base, (h, w, 3))
    d = fbm(h, w, rng)[:, :, None]
    p = 0.65 + 0.7 * d                                    # pigment density
    col = 255.0 - (255.0 - base) * p                      # paper minus pigment
    bl = blur_f(mask, max(2.0, min(h, w) / 60.0))
    edge = np.clip(mask * (1 - bl), 0, 1)[:, :, None]     # pigment collects at edges
    col = col * (1 - 0.55 * edge)
    col = col + (rng.random((h, w, 1)).astype(np.float32) - 0.5) * 10.0   # granulation
    a = np.clip(mask * (0.88 + 0.12 * d[:, :, 0]), 0, 1)
    return np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)


def over(base_rgba, layer_rgba):
    return Image.alpha_composite(Image.fromarray(base_rgba, 'RGBA'), Image.fromarray(layer_rgba, 'RGBA'))


def blossom_mask(size, centers, rng):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    for cx, cy, r in centers:
        for k in range(5):
            ang = k * 2 * np.pi / 5 + rng.random() * 0.4
            px, py = cx + np.cos(ang) * r * 0.9, cy + np.sin(ang) * r * 0.9
            d.ellipse((px - r * .75, py - r * .75, px + r * .75, py + r * .75), fill=255)
        d.ellipse((cx - r * .35, cy - r * .35, cx + r * .35, cy + r * .35), fill=0)
    return np.asarray(m, np.float32) / 255.0


# --------------------------------------------------------------- assets
def make_kite(rng, W=352, H=432):
    pts = [(W / 2, 0.037 * H), (0.855 * W, 0.463 * H), (W / 2, 0.87 * H), (0.145 * W, 0.463 * H)]
    m = warp(poly_mask((W, H), pts), 3.0, rng, 20)
    m = blur_f(m, 1.1)
    paper = watercolor(m, (244, 150, 128), (245, 198, 122), rng)
    bm = warp(blossom_mask((W, H), [(140, 170, 13), (215, 125, 10), (215, 215, 11), (170, 300, 12)], rng), 1.5, rng, 12)
    bm = blur_f(bm, 0.8) * m
    pink = np.zeros((H, W, 4), np.uint8)
    pink[..., 0], pink[..., 1], pink[..., 2] = 250, 196, 210
    pink[..., 3] = np.clip(bm * 215, 0, 255).astype(np.uint8)
    img = Image.alpha_composite(Image.fromarray(paper, 'RGBA'), Image.fromarray(pink, 'RGBA'))
    fr = Image.new('RGBA', (W, H), (0, 0, 0, 0))                     # bamboo frame
    d = ImageDraw.Draw(fr)
    brown = (112, 74, 40, 235)
    d.line([pts[0], pts[1], pts[2], pts[3], pts[0]], fill=brown, width=5, joint='curve')
    d.line([(W / 2, pts[0][1]), (W / 2, pts[2][1])], fill=brown, width=5)
    d.line([pts[3], pts[1]], fill=brown, width=4)
    fa = np.asarray(fr, np.uint8)
    fa = warp(fa, 1.6, rng, 14)
    fr = Image.fromarray(fa, 'RGBA').filter(ImageFilter.GaussianBlur(0.7))
    img = Image.alpha_composite(img, fr)
    d2 = ImageDraw.Draw(img)                                         # tie point knot
    d2.ellipse((W / 2 - 9, 0.704 * H - 9, W / 2 + 9, 0.704 * H + 9), fill=(255, 243, 214, 255), outline=(138, 90, 43, 255), width=2)
    return img


def make_ring(rng, c_top, c_bot, glow, size=256, strength=0.75):
    c, R, t = size // 2, int(size * 0.39), max(8, size // 18)
    ring = Image.new('L', (size, size), 0)
    ImageDraw.Draw(ring).ellipse((c - R, c - R, c + R, c + R), outline=255, width=t)
    m = blur_f(warp(np.asarray(ring, np.float32) / 255.0, 3.0, rng, 18), 1.0)
    body = watercolor(m, c_top, c_bot, rng)
    g = np.clip(blur_f(m, 16) * 1.6, 0, 1) * strength
    gl = np.zeros((size, size, 4), np.uint8)
    gl[..., 0], gl[..., 1], gl[..., 2] = glow
    gl[..., 3] = (g * 255).astype(np.uint8)
    return over(gl, np.asarray(body, np.uint8))


def make_letter(rng, W=104, H=80):
    m = warp(poly_mask((W, H), [(6, 12), (98, 12), (98, 70), (6, 70)]), 1.2, rng, 10)
    m = blur_f(m, 0.8)
    img = Image.fromarray(watercolor(m, (255, 248, 232), (250, 232, 205), rng), 'RGBA')
    ln = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ln)
    d.line([(8, 14), (52, 46), (96, 14)], fill=(229, 139, 139, 230), width=3)
    d.line([(8, 68), (40, 40)], fill=(224, 185, 138, 170), width=2)
    d.line([(96, 68), (64, 40)], fill=(224, 185, 138, 170), width=2)
    img = Image.alpha_composite(img, ln.filter(ImageFilter.GaussianBlur(0.4)))
    b = blur_f(blossom_mask((W, H), [(52, 46, 6)], rng), 0.6)
    seal = np.zeros((H, W, 4), np.uint8)
    seal[..., 0], seal[..., 1], seal[..., 2] = 242, 140, 166
    seal[..., 3] = np.clip(b * 245, 0, 255).astype(np.uint8)
    return Image.alpha_composite(img, Image.fromarray(seal, 'RGBA'))


def make_petal(rng, W=32, H=40):
    mm = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mm).ellipse((5, 3, W - 5, H - 3), fill=255)
    m = blur_f(warp(np.asarray(mm, np.float32) / 255.0, 1.4, rng, 8), 0.7)
    return Image.fromarray(watercolor(m, (252, 214, 224), (240, 156, 178), rng), 'RGBA')


def make_seed(rng, W=36, H=56):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = W / 2, 16
    for k in range(9):
        ang = -np.pi / 2 - 1.0 + k * 0.25
        d.line([(cx, cy), (cx + np.cos(ang) * 14, cy + np.sin(ang) * 14)], fill=(255, 252, 240, 235), width=1)
        d.ellipse((cx + np.cos(ang) * 14 - 1.2, cy + np.sin(ang) * 14 - 1.2, cx + np.cos(ang) * 14 + 1.2, cy + np.sin(ang) * 14 + 1.2), fill=(255, 252, 240, 240))
    d.line([(cx, cy), (cx, H - 6)], fill=(236, 224, 196, 235), width=2)
    d.ellipse((cx - 2, H - 9, cx + 2, H - 4), fill=(176, 142, 96, 255))
    return im.filter(ImageFilter.GaussianBlur(0.5))


def make_overlay(rng, scale=0.5):
    W, H = max(64, int(round(390 * scale))), max(128, int(round(844 * scale)))
    y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    wc = (0.85 + 0.3 * fbm(H, W, rng, (48, 24, 12), (.5, .3, .2)))
    def layer(rgb, alpha):
        a = np.zeros((H, W, 4), np.uint8)
        a[..., 0], a[..., 1], a[..., 2] = rgb
        a[..., 3] = np.clip(alpha * 255, 0, 255).astype(np.uint8)
        return a
    top = np.clip(1 - y / 0.45, 0, 1) ** 1.5 * 0.34 * np.ones((1, W), np.float32) * wc
    bot = np.clip((y - 0.6) / 0.4, 0, 1) ** 1.3 * 0.30 * np.ones((1, W), np.float32) * wc
    xx = np.linspace(0, 1, W, dtype=np.float32)[None, :]
    corner = np.maximum(np.clip(1 - np.hypot(xx - 0.0, y - 1.0) / 0.55, 0, 1), np.clip(1 - np.hypot(xx - 1.0, y - 1.0) / 0.50, 0, 1)) ** 1.6 * 0.30 * wc
    img = Image.fromarray(layer((62, 54, 132), top), 'RGBA')
    img = Image.alpha_composite(img, Image.fromarray(layer((255, 190, 140), bot), 'RGBA'))
    img = Image.alpha_composite(img, Image.fromarray(layer((247, 182, 196), corner), 'RGBA'))
    pt = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(pt)
    for _ in range(18):                                              # a few drifting petals
        px, py, r = rng.random() * W, rng.random() * H * 0.9, 2 + rng.random() * 3 * scale * 2
        d.ellipse((px - r, py - r * 1.3, px + r, py + r * 1.3), fill=(251, 208, 218, int(70 + rng.random() * 90)))
    return Image.alpha_composite(img, pt.filter(ImageFilter.GaussianBlur(0.6)))


# --------------------------------------------------------------------- IO
def save(img, path, webp):
    if webp:
        path = os.path.splitext(path)[0] + '.webp'
        img.save(path, 'WEBP', quality=82, method=6)
    else:
        img.save(path, 'PNG', optimize=True)
    return path


def main():
    ap = argparse.ArgumentParser(description='Level 7 procedural watercolor assets.')
    ap.add_argument('--out', default='build/art')
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--webp', action='store_true', help='write WebP instead of PNG (smaller)')
    ap.add_argument('--overlay-scale', type=float, default=0.5)
    ap.add_argument('--budget-kb', type=int, default=600)
    ap.add_argument('--data-js', default='')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    R = lambda n: np.random.default_rng(a.seed * 1000 + n)
    assets = [
        ('l7-kite', make_kite(R(1))),
        ('l7-ring', make_ring(R(2), (255, 232, 170), (255, 200, 120), (255, 224, 150))),
        ('l7-ring-next', make_ring(R(3), (255, 252, 226), (255, 226, 150), (255, 240, 190), strength=1.0)),
        ('l7-ring-hit', make_ring(R(4), (252, 206, 220), (240, 150, 176), (247, 182, 196), strength=0.6)),
        ('l7-letter', make_letter(R(5))),
        ('l7-petal', make_petal(R(6))),
        ('l7-seed', make_seed(R(7))),
        ('l7-spring-overlay', make_overlay(R(8), a.overlay_scale)),
    ]
    paths, total = [], 0
    print('%-30s %10s %9s' % ('file', 'size', 'KB'))
    for name, img in assets:
        p = save(img, os.path.join(a.out, name + '.png'), a.webp)
        sz = os.path.getsize(p)
        total += sz
        paths.append((name, p))
        print('%-30s %10s %9.1f' % (p, '%dx%d' % img.size, sz / 1024.0))
    print('%-30s %10s %9.1f   (budget %d KB)' % ('TOTAL', '', total / 1024.0, a.budget_kb))
    if a.data_js:
        d = {}
        for name, p in paths:
            mime = 'image/webp' if p.endswith('.webp') else 'image/png'
            with open(p, 'rb') as fh:
                d[name.replace('l7-', '').replace('-', '_')] = 'data:%s;base64,%s' % (mime, base64.b64encode(fh.read()).decode('ascii'))
        js = ('window.HGL7Art=' + json.dumps(d) + ';\n'
              'window.HGL7Art.image=function(n){var i=new Image();i.src=window.HGL7Art[n];return i;};\n')
        with open(a.data_js, 'w') as fh:
            fh.write(js)
        print('wrote %s (%.0f KB, base64)' % (a.data_js, os.path.getsize(a.data_js) / 1024.0))
    if total / 1024.0 > a.budget_kb:
        print('OVER BUDGET: use --webp or a smaller --overlay-scale.', file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
