/* Journey's spring field. Run milestones and permanent discoveries share one save. */
(function (root) {
  'use strict';
  var STAGES = ['gather', 'mend', 'launch', 'soar', 'post'];
  var PARTS = ['frame', 'paper', 'ribbon'], RINGS = [0, 1, 2, 3, 4];
  var BOOK = [
    { id: 'frame', name: '竹骨架', color: 0xc99a62, note: '竹篾轻轻一弯，就有了风的形状。' },
    { id: 'paper', name: '宣纸', color: 0xfbe5bf, note: '薄薄一张，透着暮色的光。' },
    { id: 'ribbon', name: '尾巴彩带', color: 0xe8706f, note: '系上它，风筝就飞得稳了。' },
    { id: 'letter1', name: '写给风铃的信', color: 0xd9c27a, note: '晨风替你摇响了第一枚风铃。' },
    { id: 'letter2', name: '写给莲花的信', color: 0xe6a9c4, note: '月光把信悄悄夹进花瓣里。' },
    { id: 'letter3', name: '写给纸船的信', color: 0x8fa4c6, note: '小船载着春天，驶向灯火深处。' }
  ];
  var IDS = BOOK.map(function (b) { return b.id; });
  function int(v, max) { return Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0; }
  function pick(list, allowed) { return Array.isArray(list) ? allowed.filter(function (id) { return list.indexOf(id) !== -1; }) : []; }
  function discover(s) {
    s.seen = IDS.filter(function (id, i) {
      return s.seen.indexOf(id) >= 0 || (i < 3 ? s.items.indexOf(id) >= 0 : i - 2 <= s.letters);
    });
    return s;
  }
  function normalize(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
    var s = { v: 1, stage: STAGES.indexOf(d.stage) >= 0 ? d.stage : 'gather',
      items: pick(d.items, PARTS), snapped: d.snapped === true, rings: pick(d.rings, RINGS),
      letters: int(d.letters, 3), ms: int(d.ms, 864e5), done: false, cleared: d.cleared === true,
      clears: int(d.clears, 9999), bestMs: int(d.bestMs, 864e5), seen: pick(d.seen, IDS) };
    if (s.cleared && !s.clears) s.clears = 1;
    if (s.stage === 'gather' && s.items.length === PARTS.length) s.stage = 'mend';
    if (s.stage === 'soar' && s.rings.length === RINGS.length) s.stage = 'post';
    if (s.stage !== 'gather') s.items = PARTS.slice();
    // Ignore later milestones on a fresh run. The permanent book is independent.
    if (s.stage === 'gather') s.snapped = false;
    if (STAGES.indexOf(s.stage) >= 2) s.snapped = true;
    if (s.stage !== 'soar' && s.stage !== 'post') s.rings = [];
    if (s.stage !== 'post') s.letters = 0;
    if (s.stage === 'post') {
      s.rings = RINGS.slice();
      // Old builds wrote letters=3 and then done before the delayed clear.
      // Recover an interrupted first clear without recounting a saved one.
      if (d.letters === 3) {
        s.done = true;
        if (!s.cleared) {
          s.cleared = true; s.clears = Math.max(1, s.clears);
          if (s.ms && (!s.bestMs || s.ms < s.bestMs)) s.bestMs = s.ms;
        }
      } else s.letters = Math.min(2, s.letters);
    }
    return discover(s);
  }
  function merge(prev, run) {
    var p = normalize(prev);
    return normalize(Object.assign({}, run, { cleared: p.cleared, clears: p.clears, bestMs: p.bestMs, seen: p.seen }));
  }
  function finish(prev, summary) {
    var s = normalize(prev), first = !s.cleared;
    if (!s.done) {
      s.ms = int(summary && summary.ms, 864e5) || s.ms;
      s.stage = 'post'; s.letters = 3; s.done = s.cleared = true;
      s.clears = Math.min(9999, s.clears + 1);
      if (s.ms && (!s.bestMs || s.ms < s.bestMs)) s.bestMs = s.ms;
    }
    return { state: normalize(s), first: first };
  }
  function finished(s) { return !!(s && s.cleared === true); }
  function progressText(value) {
    var s = normalize(value);
    if (s.done) return '3 / 3 封春信';
    if (s.stage === 'gather') return '拾鸢 · ' + s.items.length + ' / 3 件零件';
    if (s.stage === 'mend') return s.snapped ? '补鸢 · 系彩带' : '补鸢 · 贴宣纸';
    if (s.stage === 'launch') return '起鸢 · 等风起飞';
    if (s.stage === 'soar') return '乘风 · ' + s.rings.length + ' / 5 道光环';
    return '寄信 · ' + s.letters + ' / 3 封春信';
  }
  var api = { stages: STAGES, parts: PARTS, book: BOOK, normalize: normalize, merge: merge, finish: finish, finished: finished, progressText: progressText };
  root.HGL7Rules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
