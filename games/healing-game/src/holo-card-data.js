/* holo-card-data.js: the six holographic keepsake cards of 暮色浮岛 (one per chapter) and their save rules.
 * V9.6 working build only. Plain ES5; window.HoloRules in the page, module.exports in node (tests/holo-card-rules.cjs).
 * Save shape (journey save, field S.holo): { owned: [card numbers 1..6, ascending, unique] }. Anything else normalises
 * to an empty album; granting is idempotent, so a replayed reveal never adds a second copy.
 * Per card: title / number / rarity, the rim + foil palette the reveal shader uses, the reveal sound cue (all six share
 * the level-6 cue for now; later items may tint it per level), and where its face comes from (a still of that level's
 * clear cutscene, captured in-game; `live` is false until that level's hook exists). */
(function (root) {
  'use strict';
  var CARDS = [
    { n: 1, title: '蝴蝶来信', no: '001', rarity: 'SAR', theme: 'butterflies', live: false, film: 'l1', faceAt: 0,
      rim: ['#fff4d6', '#e8b866', '#9b6a34'], foil: [28, 12, 290], tint: [255, 214, 170], glow: 'rgba(255,186,150,.5)', sound: 'snowWaltz' },
    { n: 2, title: '猫咪午后', no: '002', rarity: 'SAR', theme: 'ginger fur', live: false, film: 'l2', faceAt: 0,
      rim: ['#fff6e2', '#e9b877', '#a06a35'], foil: [32, 22, 44], tint: [255, 222, 176], glow: 'rgba(255,200,140,.5)', sound: 'snowWaltz' },
    { n: 3, title: '星灯夜航', no: '003', rarity: 'SAR', theme: 'fireflies', live: false, film: 'l3', faceAt: 0,
      rim: ['#fff1c4', '#d9a94c', '#5a4a8a'], foil: [48, 230, 60], tint: [255, 220, 140], glow: 'rgba(150,140,255,.5)', sound: 'snowWaltz' },
    { n: 4, title: '晨风铃谷', no: '004', rarity: 'SAR', theme: 'sky chimes', live: false, film: 'l4', faceAt: 0,
      rim: ['#fbf8e4', '#cdbf80', '#7a9a86'], foil: [200, 50, 110], tint: [230, 240, 210], glow: 'rgba(170,220,255,.5)', sound: 'snowWaltz' },
    { n: 5, title: '月汐莲湾', no: '005', rarity: 'SAR', theme: 'moon lotus', live: false, film: 'l5', faceAt: 0,
      rim: ['#f7f8fc', '#c5cad8', '#8a8fa8'], foil: [175, 330, 200], tint: [236, 228, 248], glow: 'rgba(160,230,230,.5)', sound: 'snowWaltz' },
    { n: 6, title: '雪灯归林', no: '006', rarity: 'SAR', theme: 'snow lanterns', live: true, film: 'l6', faceAt: 37.5,
      rim: ['#f8fbff', '#dcc58e', '#8fa4c6'], foil: [205, 42, 225], tint: [236, 242, 255], glow: 'rgba(196,216,255,.55)', sound: 'snowWaltz' }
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
