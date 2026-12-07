/* l7-rules.js: level 7 「鸢鸢春信」 save rules (journey save field S.spring). Plain ES5; window.HGL7Rules in the page,
 * module.exports in node (tests/l7-rules.cjs).
 * Shape: { v: 1, stage, items: [part ids picked this run], letters: 0..3, ms, done,          <- written by the chapter
 *          cleared: bool, clears: n, bestMs, seen: [part / letter ids ever found] }            <- kept by these rules
 * The chapter (l7-spring-chapter.js) persists its run through host.save.set('l7', run); merge() keeps the
 * permanent fields, so a replay (which starts again from 拾鸢) never loses the clear, the book or the best time.
 * An old V9.6 save simply has no `spring` and normalises to a fresh, uncleared chapter. */
(function (root) {
  'use strict';
  var STAGES = ['gather', 'mend', 'launch', 'soar', 'post'];
  var PARTS = ['frame', 'paper', 'ribbon'];
  var BOOK = [
    { id: 'frame', name: '竹骨架', color: 0xc99a62, note: '风筝的骨头，轻轻一弯就有了风的形状' },
    { id: 'paper', name: '宣纸', color: 0xfbe5bf, note: '薄薄一张，透着暮色的光' },
    { id: 'ribbon', name: '尾巴彩带', color: 0xe8706f, note: '系上它，风筝才飞得稳' },
    { id: 'letter1', name: '写给风铃的信', color: 0xd9c27a, note: '晨风铃谷的铃声，收到了' },
    { id: 'letter2', name: '写给莲花的信', color: 0xe6a9c4, note: '月汐莲湾的莲花，收到了' },
    { id: 'letter3', name: '写给纸船的信', color: 0x8fa4c6, note: '星灯夜航的纸船，收到了' }
  ];
  var IDS = BOOK.map(function (b) { return b.id; });
  function int(v, max) { return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0; }
  function pick(list, allowed) { return Array.isArray(list) ? allowed.filter(function (id) { return list.indexOf(id) !== -1; }) : []; }
  function normalize(d) {
    var o = { v: 1, stage: 'gather', items: [], letters: 0, ms: 0, done: false, cleared: false, clears: 0, bestMs: 0, seen: [] };
    if (!d || typeof d !== 'object' || Array.isArray(d)) return o;
    if (STAGES.indexOf(d.stage) >= 0) o.stage = d.stage;
    o.items = pick(d.items, PARTS);
    o.letters = int(d.letters, 3);
    o.ms = int(d.ms, 864e5);
    o.done = d.done === true;
    o.cleared = d.cleared === true;
    o.clears = int(d.clears, 9999);
    if (o.cleared && !o.clears) o.clears = 1;
    o.bestMs = int(d.bestMs, 864e5);
    o.seen = pick(d.seen, IDS);
    return o;
  }
  function addSeen(s) {
    var i;
    for (i = 0; i < s.items.length; i++) if (s.seen.indexOf(s.items[i]) < 0) s.seen.push(s.items[i]);
    for (i = 1; i <= s.letters; i++) if (s.seen.indexOf('letter' + i) < 0) s.seen.push('letter' + i);
    s.seen = IDS.filter(function (id) { return s.seen.indexOf(id) !== -1; });
    return s;
  }
  // The chapter's run state (from host.save.set) over the permanent fields of prev.
  function merge(prev, run) {
    var p = normalize(prev), r = normalize(run);
    r.cleared = p.cleared; r.clears = p.clears; r.bestMs = p.bestMs; r.seen = p.seen.slice();
    return addSeen(r);
  }
  // Called once when the third letter reaches the star (before the film). Idempotent per run.
  function finish(prev, summary) {
    var s = normalize(prev), ms = int(summary && summary.ms, 864e5);
    var first = !s.cleared;
    s.stage = 'post'; s.items = PARTS.slice(); s.letters = 3; s.done = true;
    if (ms) s.ms = ms;
    s.cleared = true; s.clears = (s.clears || 0) + 1;
    if (ms && (!s.bestMs || ms < s.bestMs)) s.bestMs = ms;
    addSeen(s);
    return { state: s, first: first };
  }
  function finished(s) { return !!(s && s.cleared === true); }
  // Text for the 选关 row: the run in progress, or the clear.
  function progressText(s) {
    s = normalize(s);
    var names = { gather: '拾鸢', mend: '补鸢', launch: '起鸢', soar: '乘风', post: '寄信' };
    if (s.cleared && (s.done || s.stage === 'gather' && !s.items.length)) return '3 / 3 封春信' + (s.bestMs ? ' · 最快 ' + clock(s.bestMs) : '');
    return names[s.stage] + ' · ' + (s.stage === 'gather' ? s.items.length + ' / 3 件零件' : s.letters + ' / 3 封春信');
  }
  function clock(ms) { var t = Math.round(ms / 1000); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); }
  var api = { stages: STAGES, parts: PARTS, book: BOOK, normalize: normalize, merge: merge, finish: finish, finished: finished, progressText: progressText };
  root.HGL7Rules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
