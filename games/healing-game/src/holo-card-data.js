/* holo-card-data.js: the seven holographic keepsake cards of 暮色浮岛 (one per chapter) and their save rules.
 * V9.6+ working build only (card 7 「暮色春信」 since V9.7). Plain ES5; window.HoloRules in the page, module.exports in node (tests/holo-card-rules.cjs).
 * Save shape (journey save, field S.holo): { owned: [card numbers 1..7, ascending, unique] }. Anything else normalises
 * to an empty album; granting is idempotent, so a replayed reveal never adds a second copy.
 * Per card: title / number / rarity, the rim + foil palette the reveal shader uses, the reveal sound cue (all six share
 * a felt-piano + celesta cue; levels 1-5 and 7 have their own tinted phrase), and where its face comes from (a still of that level's
 * clear cutscene, captured in-game; `live` is false until that level's hook exists: all seven are hooked; level 7's film is a DOM film, so its face is
 * painted by the level-7 glue from the chapter art instead of a WebGL still). */
(function (root) {
  'use strict';
  var CARDS = [
    { n: 1, title: '蝴蝶来信', no: '001', rarity: 'SAR', theme: 'butterflies', live: true, film: 'l1', faceAt: 26, eyebrow: '晚霞纪念 · 闪卡', mark: '✿',
      rim: ['#fff1d8', '#eaa978', '#9c72b4'], foil: [24, 340, 280], tint: [255, 208, 182], glow: 'rgba(255,168,150,.5)', sound: 'duskLetter' },
    { n: 2, title: '猫咪午后', no: '002', rarity: 'SAR', theme: 'ginger fur', live: true, film: 'l2', faceAt: 30, eyebrow: '午后纪念 · 闪卡', mark: '☀',
      rim: ['#fff8e6', '#f0bd6c', '#c8702e'], foil: [32, 22, 44], tint: [255, 224, 178], glow: 'rgba(255,196,128,.5)', sound: 'kittenNap' },
    { n: 3, title: '星灯夜航', no: '003', rarity: 'SAR', theme: 'fireflies', live: true, film: 'l3', faceAt: 36, eyebrow: '星夜纪念 · 闪卡', mark: '✦',
      rim: ['#ffe8a6', '#d8a443', '#2f3172'], foil: [48, 235, 250], tint: [255, 218, 136], glow: 'rgba(130,128,255,.5)', sound: 'starLantern' },
    { n: 4, title: '晨风铃谷', no: '004', rarity: 'SAR', theme: 'sky chimes', live: true, film: 'l4', faceAt: 35, eyebrow: '晨风纪念 · 闪卡', mark: '♪',
      rim: ['#f6fbe8', '#d9c27a', '#6f9fb8'], foil: [128, 48, 200], tint: [226, 242, 214], glow: 'rgba(150,214,190,.5)', sound: 'morningChime' },
    { n: 5, title: '月汐莲湾', no: '005', rarity: 'SAR', theme: 'moon lotus', live: true, film: 'l5', faceAt: 38, eyebrow: '月夜纪念 · 闪卡', mark: '❀',
      rim: ['#f4f6ff', '#e6a9c4', '#3f9a9c'], foil: [330, 178, 205], tint: [240, 226, 246], glow: 'rgba(120,214,214,.5)', sound: 'moonLotus' },
    { n: 6, title: '雪灯归林', no: '006', rarity: 'SAR', theme: 'snow lanterns', live: true, film: 'l6', faceAt: 37.5, eyebrow: '雪夜纪念 · 闪卡', mark: '❄',
      rim: ['#f8fbff', '#dcc58e', '#8fa4c6'], foil: [205, 42, 225], tint: [236, 242, 255], glow: 'rgba(196,216,255,.55)', sound: 'snowWaltz' },
    { n: 7, title: '暮色春信', no: '007', rarity: 'SAR', theme: 'spring kite', live: true, film: 'l7', faceAt: 44, eyebrow: '春分纪念 · 闪卡', mark: '✉',
      rim: ['#fff4ea', '#f0a1a8', '#7b5aa6'], foil: [330, 28, 262], tint: [255, 222, 214], glow: 'rgba(240,161,168,.55)', sound: 'springKite' }
  ];
  var NUMS = CARDS.map(function (c) { return c.n; });
  function card(n) { return CARDS[(+n | 0) - 1] && CARDS[(+n | 0) - 1].n === +n ? CARDS[+n - 1] : null; }
  function normalize(v) {
    var out = { owned: [] };
    if (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.owned))
      out.owned = NUMS.filter(function (n) { return v.owned.indexOf(n) !== -1; });
    return out;
  }
  function owned(s, n) { return !!(s && Array.isArray(s.owned) && s.owned.indexOf(+n) !== -1); }
  // Adds card n to the album once; returns true only for a new card.
  function grant(s, n) {
    n = +n;
    if (!s || !Array.isArray(s.owned) || !card(n) || owned(s, n)) return false;
    s.owned.push(n);
    s.owned.sort(function (a, b) { return a - b; });
    return true;
  }
  function label(c) { return c.title + ' · ' + c.rarity; }
  var api = { cards: CARDS, card: card, normalize: normalize, owned: owned, grant: grant, label: label, count: CARDS.length };
  root.HoloRules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
