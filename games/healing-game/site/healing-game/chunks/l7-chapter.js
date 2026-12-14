if (window.__gardenChunks) window.__gardenChunks.injectCss("l7-chapter", "\n/* =====================================================================\n * l7.css \u2014 Level 7 spring dusk. No external fonts or images (CSS only).\n * Safe for 390x844 (env() safe areas, 44px+ tap targets, no horizontal\n * overflow). Uses CSS variables and conic-gradient, so it needs a\n * reasonably modern WebView. Older cores lose only the star progress ring.\n * ===================================================================== */\n:root {\n  --l7-sky-top: #2a2f6b; --l7-sky-mid: #7b5aa6; --l7-rose: #f0a1a8; --l7-peach: #ffd7a8;\n  --l7-gold: #ffe9a8; --l7-ink: #3a2f4a; --l7-paper: #fff6e3; --l7-pink: #f7b6c4; --l7-leaf: #7fae7a;\n  --l7-sans: \"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", \"Noto Sans CJK SC\", \"Source Han Sans SC\", sans-serif;\n  --l7-serif: \"Songti SC\", \"STSong\", \"Noto Serif CJK SC\", \"Source Han Serif SC\", serif;\n}\n\n/* ---------- layer ---------- */\n.l7-layer, .l7-layer * { box-sizing: border-box; }\n.l7-layer {\n  position: absolute; left: 0; top: 0; right: 0; bottom: 0; z-index: 50; overflow: hidden;\n  font-family: var(--l7-sans); color: var(--l7-paper);\n  -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none;\n  -webkit-touch-callout: none; touch-action: none;\n}\n.l7-layer::before {                       /* spring-dusk wash over the island */\n  content: \"\"; position: absolute; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none;\n  background: linear-gradient(180deg, rgba(70, 62, 140, .32) 0%, rgba(150, 100, 170, .12) 38%, rgba(255, 170, 140, .10) 70%, rgba(255, 205, 150, .26) 100%);\n}\n.l7-canvas { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }\n\n/* ---------- ambient petals ---------- */\n.l7-ambient { position: absolute; left: 0; top: 0; right: 0; bottom: 0; overflow: hidden; pointer-events: none; }\n.l7-petal {\n  position: absolute; top: -24px; width: 10px; height: 14px; border-radius: 80% 0 80% 0; opacity: .85;\n  background: linear-gradient(135deg, #fbd0da, #f2a0b4); will-change: transform;\n  animation: l7-petal 13s linear infinite;\n}\n@keyframes l7-petal {\n  0% { transform: translate3d(0, -30px, 0) rotate(0deg); opacity: 0; }\n  8% { opacity: .85; }\n  50% { transform: translate3d(38px, 48vh, 0) rotate(260deg); }\n  100% { transform: translate3d(-10px, 108vh, 0) rotate(540deg); opacity: .3; }\n}\n\n/* ---------- HUD ---------- */\n.l7-hud {\n  position: absolute; left: 0; right: 0; top: 0; z-index: 5; pointer-events: none;\n  padding: calc(env(safe-area-inset-top, 0px) + 10px) 14px 0;\n  display: flex; flex-direction: column; align-items: center; gap: 5px;\n  text-shadow: 0 1px 6px rgba(40, 30, 70, .7);\n}\n.l7-hud-title { font-family: var(--l7-serif); font-size: 15px; letter-spacing: .32em; opacity: .9; }\n.l7-hud-steps { display: flex; align-items: center; height: 10px; }\n.l7-hud-steps i { display: inline-block; width: 7px; height: 7px; margin: 0 4px; border-radius: 4px; background: rgba(255, 246, 227, .35); transition: all .4s; }\n.l7-hud-steps i.done { background: var(--l7-gold); }\n.l7-hud-steps i.on { width: 18px; background: #fff; box-shadow: 0 0 8px rgba(255, 233, 168, .9); }\n.l7-hud-obj { max-width: 92%; padding: 4px 14px; border-radius: 999px; font-size: 13px; background: rgba(58, 47, 74, .55); }\n.l7-hud-count { min-height: 16px; font-size: 13px; letter-spacing: .1em; color: var(--l7-gold); }\n\n.l7-hint {\n  position: absolute; left: 50%; z-index: 6; pointer-events: none; max-width: 86%; text-align: center;\n  bottom: calc(env(safe-area-inset-bottom, 0px) + 92px);\n  padding: 8px 16px; border-radius: 999px; font-size: 14px; line-height: 1.4;\n  background: rgba(58, 47, 74, .8); color: var(--l7-paper);\n  opacity: 0; transform: translate(-50%, 12px); transition: opacity .35s, transform .35s;\n}\n.l7-hint.show { opacity: 1; transform: translate(-50%, 0); }\n\n.l7-windcue {\n  position: absolute; left: 50%; top: 26%; z-index: 5; pointer-events: none;\n  font-family: var(--l7-serif); font-size: 36px; letter-spacing: .3em; padding-left: .3em; color: var(--l7-paper);\n  text-shadow: 0 0 18px #ffd88a, 0 0 4px #fff;\n  opacity: 0; transform: translate(-50%, 0) scale(.8); transition: opacity .25s, transform .25s;\n}\n.l7-windcue.on { opacity: 1; transform: translate(-50%, 0) scale(1); animation: l7-cue 1s ease-in-out infinite; }\n@keyframes l7-cue { 50% { text-shadow: 0 0 30px #ffe9a8, 0 0 8px #fff; } }\n\n.l7-hold {\n  position: absolute; width: 84px; height: 84px; margin: -42px 0 0 -42px; border-radius: 50%; pointer-events: none; z-index: 4;\n  border: 2px solid rgba(255, 246, 227, .9); box-shadow: 0 0 20px rgba(255, 216, 138, .8);\n  opacity: 0; transform: scale(.6); transition: opacity .2s, transform .2s;\n}\n.l7-hold.on { opacity: 1; transform: scale(1); animation: l7-pulse 1.1s ease-in-out infinite; }\n@keyframes l7-pulse { 50% { box-shadow: 0 0 34px rgba(255, 233, 168, 1); } }\n\n/* ---------- shared effects ---------- */\n.out { opacity: 0 !important; transition: opacity .5s !important; pointer-events: none !important; }\n.l7-glow { animation: l7-glow 2.2s ease-in-out infinite; }\n@keyframes l7-glow {\n  0%, 100% { filter: drop-shadow(0 0 5px rgba(255, 236, 170, .55)); }\n  50% { filter: drop-shadow(0 0 14px rgba(255, 236, 170, .98)); }\n}\n.l7-spark {\n  position: absolute; width: 14px; height: 14px; margin: -7px; border-radius: 50%; pointer-events: none; z-index: 4;\n  background: radial-gradient(circle, #fff 0%, rgba(255, 233, 168, .9) 35%, rgba(255, 233, 168, 0) 70%);\n  animation: l7-spark .9s ease-out forwards;\n}\n@keyframes l7-spark { 0% { transform: scale(.4); opacity: 1; } 100% { transform: scale(4); opacity: 0; } }\n.l7-burst {\n  position: absolute; width: 10px; height: 14px; margin: -7px; border-radius: 80% 0 80% 0; pointer-events: none; z-index: 4;\n  background: linear-gradient(135deg, #fbd0da, #f2a0b4); opacity: 0;\n  animation: l7-burst 1.3s ease-out forwards;\n}\n@keyframes l7-burst {\n  0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }\n  100% { transform: translate(var(--dx, 30px), var(--dy, -40px)) rotate(260deg); opacity: 0; }\n}\n\n/* ---------- 1. gather ---------- */\n.l7-meadow { position: absolute; left: 0; top: 0; right: 0; bottom: 0; }\n.l7-item {\n  position: absolute; width: 72px; height: 72px; margin: -36px 0 0 -36px; padding: 0; border: 0; border-radius: 50%;\n  -webkit-appearance: none; appearance: none; outline: none; cursor: pointer; z-index: 3;\n  background: radial-gradient(circle, rgba(255, 240, 190, .9) 0%, rgba(255, 240, 190, .35) 45%, rgba(255, 240, 190, 0) 72%);\n}\n.l7-item svg { position: absolute; left: 14px; top: 14px; width: 44px; height: 44px; pointer-events: none; }\n.l7-item-tag {\n  position: absolute; top: 100%; left: 50%; transform: translateX(-50%); white-space: nowrap; font-size: 12px; letter-spacing: .1em;\n  text-shadow: 0 1px 5px rgba(40, 30, 70, .8); pointer-events: none;\n}\n.l7-item.got { pointer-events: none; animation: l7-got .55s ease-out forwards; }\n@keyframes l7-got { 0% { transform: scale(1); opacity: 1; } 60% { transform: scale(1.35); opacity: 1; } 100% { transform: scale(.2) translateY(-60px); opacity: 0; } }\n\n.l7-kitten {\n  position: absolute; width: 56px; height: 49px; margin: -24px 0 0 -28px; z-index: 3; pointer-events: none;\n  transition: left 1.2s ease, top 1.2s ease; filter: drop-shadow(0 2px 3px rgba(40, 30, 70, .35));\n}\n.l7-kitten svg { display: block; width: 100%; height: 100%; }\n.l7-kitten.bob { animation: l7-bob .8s ease-in-out infinite; }\n.l7-kitten.hold { animation: l7-sway 3.2s ease-in-out infinite; }\n@keyframes l7-bob { 50% { transform: translateY(-9px); } }\n@keyframes l7-sway { 50% { transform: rotate(4deg) translateY(-2px); } }\n\n/* ---------- 2. mend ---------- */\n.l7-mend { position: absolute; left: 0; top: 0; right: 0; bottom: 0; }\n.l7-frame { position: absolute; left: 50%; top: 40%; width: 180px; height: 180px; margin: -90px 0 0 -90px; opacity: .95; filter: drop-shadow(0 4px 8px rgba(40, 30, 70, .35)); }\n.l7-frame svg, .l7-paper svg, .l7-bow svg { display: block; width: 100%; height: 100%; pointer-events: none; }\n.l7-paper { position: absolute; width: 164px; height: 164px; margin: -82px 0 0 -82px; z-index: 4; touch-action: none; }\n.l7-paper.drag { transform: scale(1.06); }\n.l7-paper.glide { transition: left .7s ease, top .7s ease; }\n.l7-paper.nudge { animation: l7-nudge 1s ease-in-out infinite; }\n.l7-paper.snapped { pointer-events: none; animation: none; filter: drop-shadow(0 0 10px rgba(247, 182, 196, .9)); }\n@keyframes l7-nudge { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(8px, -10px) scale(1.05); } }\n.l7-bow {\n  position: absolute; width: 72px; height: 56px; margin: -28px 0 0 -36px; padding: 0; border: 0; background: none; z-index: 5;\n  -webkit-appearance: none; appearance: none; outline: none; opacity: 0; pointer-events: none; transition: opacity .5s;\n}\n.l7-bow::after { content: \"\"; position: absolute; left: -10px; top: -14px; right: -10px; bottom: -14px; }  /* bigger touch area */\n.l7-bow.ready { opacity: 1; pointer-events: auto; animation: l7-glow 1.6s ease-in-out infinite; }\n.l7-bow.nudge { animation: l7-nudge 1s ease-in-out infinite; }\n.l7-bow.tied { pointer-events: none; animation: l7-tie .8s ease-out forwards; }\n@keyframes l7-tie { 0% { transform: scale(1) rotate(0); } 40% { transform: scale(1.3) rotate(-12deg); } 100% { transform: scale(1) rotate(0); opacity: 1; } }\n.l7-bloom {\n  position: absolute; width: 30px; height: 30px; margin: -15px; border-radius: 50%; pointer-events: none; z-index: 3;\n  background: radial-gradient(circle, rgba(247, 182, 196, .95) 0%, rgba(255, 226, 160, .6) 45%, rgba(255, 226, 160, 0) 70%);\n  animation: l7-bloom 1.3s ease-out forwards;\n}\n@keyframes l7-bloom { 0% { transform: scale(.5); opacity: 1; } 100% { transform: scale(9); opacity: 0; } }\n\n/* ---------- 4/5. rings + star ---------- */\n.l7-ring {\n  position: absolute; z-index: 2; pointer-events: none; transform: translate(-50%, -50%); border-radius: 50%;\n  border: 3px solid rgba(255, 236, 190, .85);\n  box-shadow: 0 0 14px rgba(255, 214, 140, .7), inset 0 0 12px rgba(255, 214, 140, .5);\n  animation: l7-ringpulse 2.4s ease-in-out infinite;\n}\n.l7-ring.next { border-color: #fff; box-shadow: 0 0 26px rgba(255, 232, 170, 1), inset 0 0 18px rgba(255, 232, 170, .8); }\n.l7-ring.hit { border-color: rgba(247, 182, 196, .95); animation: l7-ringhit .7s ease-out forwards; }\n@keyframes l7-ringpulse { 50% { transform: translate(-50%, -50%) scale(1.06); } }\n@keyframes l7-ringhit { 0% { transform: translate(-50%, -50%) scale(1); opacity: 1; } 100% { transform: translate(-50%, -50%) scale(1.8); opacity: 0; } }\n\n.l7-star { position: absolute; z-index: 2; pointer-events: none; transform: translate(-50%, -50%); --p: 0; transition: opacity .6s; }\n.l7-star::before {                                   /* soft glow */\n  content: \"\"; position: absolute; left: -60%; top: -60%; right: -60%; bottom: -60%; border-radius: 50%;\n  background: radial-gradient(circle, rgba(255, 244, 200, .85) 0%, rgba(255, 233, 168, .35) 35%, rgba(255, 233, 168, 0) 68%);\n}\n.l7-star::after {                                    /* dwell progress ring */\n  content: \"\"; position: absolute; left: -8%; top: -8%; right: -8%; bottom: -8%; border-radius: 50%;\n  background: conic-gradient(rgba(255, 244, 190, .95) calc(var(--p) * 360deg), rgba(255, 244, 190, 0) 0);\n  -webkit-mask: radial-gradient(circle, transparent 62%, #000 64%, #000 72%, transparent 74%);\n  mask: radial-gradient(circle, transparent 62%, #000 64%, #000 72%, transparent 74%);\n}\n.l7-star b {\n  position: absolute; left: 22%; top: 22%; right: 22%; bottom: 22%; background: #fffbe8;\n  -webkit-clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);\n  clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);\n}\n.l7-star.dim { opacity: .45; }\n.l7-star.on { opacity: 1; animation: l7-twinkle 2.2s ease-in-out infinite; }\n@keyframes l7-twinkle { 50% { transform: translate(-50%, -50%) scale(1.1); } }\n\n.l7-letter {\n  position: absolute; z-index: 4; pointer-events: none; transform: translate(-50%, -50%); white-space: nowrap;\n  padding: 4px 10px; border-radius: 999px; font-size: 12px; letter-spacing: .08em;\n  background: rgba(58, 47, 74, .72); color: var(--l7-paper); animation: l7-letter 2.1s ease-in forwards;\n}\n@keyframes l7-letter { 0% { transform: translate(-50%, -50%) scale(.8); opacity: 0; } 15% { opacity: 1; } 100% { transform: translate(-50%, -150px) scale(1); opacity: 0; } }\n\n/* =====================================================================\n * Clear film (.l7f)\n * ===================================================================== */\n.l7f, .l7f * { box-sizing: border-box; }\n.l7f {\n  position: fixed; left: 0; top: 0; right: 0; bottom: 0; z-index: 9000; overflow: hidden; background: #2a2f6b;\n  font-family: var(--l7-sans); color: var(--l7-paper); -webkit-user-select: none; user-select: none; touch-action: none;\n}\n.l7f-world { position: absolute; left: -50%; top: -200%; width: 200%; height: 300%; will-change: transform; }\n.l7f-sky {\n  position: absolute; left: 0; top: 0; right: 0; bottom: 0;\n  background:\n    radial-gradient(ellipse 30% 6% at 28% 48%, rgba(255, 190, 190, .35), transparent 70%),\n    radial-gradient(ellipse 34% 7% at 72% 60%, rgba(255, 220, 190, .38), transparent 70%),\n    radial-gradient(ellipse 26% 5% at 50% 30%, rgba(150, 130, 210, .30), transparent 70%),\n    linear-gradient(180deg, #1f2a66 0%, #4b4a98 18%, #8a64a8 38%, #d98aa6 60%, #f6b79a 78%, #ffdcae 90%, #ffe9c4 100%);\n}\n.l7f-dot { position: absolute; border-radius: 50%; background: #fff6e3; opacity: .8; animation: l7f-tw 3s ease-in-out infinite; }\n@keyframes l7f-tw { 50% { opacity: .2; } }\n.l7f-hill {\n  position: absolute; left: 0; right: 0; top: 86%; bottom: 0;\n  background: linear-gradient(180deg, #a8c98a, #6f9d6e 45%, #4f7f5a); border-radius: 50% 50% 0 0 / 7% 7% 0 0;\n}\n.l7f-lm { position: absolute; transform: translate(-50%, -50%); }\n.l7f-lm svg { display: block; width: 100%; height: auto; }\n.l7f-chimes { width: 24vw; max-width: 110px; }\n.l7f-lotus { width: 42vw; max-width: 190px; }\n.l7f-boats { width: 36vw; max-width: 170px; }\n.l7f-chimes.ring svg { transform-origin: 50% 0; animation: l7f-swing 2.4s ease-in-out 3; }\n@keyframes l7f-swing { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(7deg); } 75% { transform: rotate(-7deg); } }\n.l7f-lotus svg { transition: filter 1.2s; }\n.l7f-lotus.bloom svg { filter: drop-shadow(0 0 14px rgba(255, 200, 220, .95)); }\n.l7f-boats.sail svg { animation: l7f-drift 6s ease-in-out forwards; }\n@keyframes l7f-drift { 0% { transform: translateX(0); } 50% { transform: translateX(8px) rotate(1.5deg); } 100% { transform: translateX(14px); } }\n\n.l7f-stringwrap { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }\n.l7f-string { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; }\n.l7f-string path { fill: none; stroke-linecap: round; vector-effect: non-scaling-stroke; }\n.l7f-string .glow { stroke: rgba(255, 222, 150, .9); stroke-width: 7px; }\n.l7f-string .core { stroke: #fff6e3; stroke-width: 1.6px; }\n.l7f-mote {\n  position: absolute; width: 8px; height: 8px; margin: -4px; border-radius: 50%; opacity: 0; pointer-events: none;\n  background: radial-gradient(circle, #fff 0%, rgba(255, 233, 168, .9) 40%, rgba(255, 233, 168, 0) 70%);\n}\n.l7f-star { position: absolute; width: 90px; height: 90px; transform: translate(-50%, -50%); }\n.l7f-star::before {\n  content: \"\"; position: absolute; left: -90%; top: -90%; right: -90%; bottom: -90%; border-radius: 50%;\n  background: radial-gradient(circle, rgba(255, 244, 200, .9) 0%, rgba(255, 233, 168, .35) 30%, rgba(255, 233, 168, 0) 66%);\n}\n.l7f-star::after {\n  content: \"\"; position: absolute; left: 20%; top: 20%; right: 20%; bottom: 20%; background: #fffbe8;\n  -webkit-clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);\n  clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);\n}\n.l7f-star.flash { animation: l7f-flash 1.6s ease-out; }\n@keyframes l7f-flash { 0% { transform: translate(-50%, -50%) scale(1); } 30% { transform: translate(-50%, -50%) scale(1.8); } 100% { transform: translate(-50%, -50%) scale(1); } }\n.l7f-kite { position: absolute; width: 64px; height: 78px; transform: translate(-50%, -50%); filter: drop-shadow(0 0 8px rgba(255, 220, 150, .6)); }\n.l7f-kite svg { display: block; width: 100%; height: 100%; }\n\n.l7f-kitten { position: absolute; width: 86px; transform: translate(-50%, -80%); filter: drop-shadow(0 2px 4px rgba(40, 30, 70, .35)); }\n.l7f-kitten svg { display: block; width: 100%; height: auto; }\n.l7f-kitten.hold { animation: l7f-purr 3.4s ease-in-out infinite; }\n.l7f-kitten.b.hold { animation-delay: -1.3s; }\n@keyframes l7f-purr { 50% { transform: translate(-50%, -82%) rotate(2.5deg); } }\n.l7f-grass { position: absolute; left: 0; width: 100%; top: 92%; height: 8%; pointer-events: none; }\n.l7f-grass svg { display: block; width: 100%; height: 100%; }\n.l7f-grass path { fill: none; stroke-linecap: round; stroke-width: 2px; vector-effect: non-scaling-stroke; }\n.l7f-grass path.a { stroke: #4f8a55; }\n.l7f-grass path.b { stroke: #86b778; }\n\n.l7f-bf { position: absolute; width: 26px; height: 22px; opacity: 0; transform: translate(-50%, -50%); }\n.l7f-bf svg { display: block; width: 100%; height: 100%; }\n.l7f-wing { transform-box: fill-box; transform-origin: 100% 50%; animation: l7f-flap .35s ease-in-out infinite alternate; }\n.l7f-wing.r { transform-origin: 0% 50%; }\n@keyframes l7f-flap { from { transform: scaleX(1); } to { transform: scaleX(.35); } }\n.l7f-letter { position: absolute; width: 26px; height: 20px; transform: translate(-50%, -50%); filter: drop-shadow(0 0 6px rgba(255, 230, 160, .9)); pointer-events: none; }\n.l7f-letter svg { display: block; width: 100%; height: 100%; }\n\n.l7f-cap {\n  position: absolute; left: 0; right: 0; bottom: calc(env(safe-area-inset-bottom, 0px) + 54px); padding: 0 24px; text-align: center;\n  font-size: 16px; line-height: 1.5; letter-spacing: .12em; text-shadow: 0 1px 8px rgba(40, 30, 70, .85);\n  opacity: 0; transition: opacity .9s; pointer-events: none;\n}\n.l7f-cap.show { opacity: 1; }\n.l7f-title { position: absolute; left: 0; right: 0; top: 34%; text-align: center; opacity: 0; pointer-events: none; padding: 0 20px; text-shadow: 0 2px 14px rgba(40, 30, 70, .75); }\n.l7f-title .eyebrow { font-size: 12px; letter-spacing: .2em; opacity: .9; }\n.l7f-title .main { margin: 12px 0; font-family: var(--l7-serif); font-size: 46px; letter-spacing: .24em; padding-left: .24em; }\n.l7f-title .flavor { font-size: 15px; letter-spacing: .14em; line-height: 1.6; }\n.l7f-fade { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background: #1e1a3a; opacity: 0; pointer-events: none; }\n.l7f-skip {\n  position: absolute; right: 14px; top: calc(env(safe-area-inset-top, 0px) + 12px); min-height: 36px; padding: 8px 14px;\n  border: 1px solid rgba(255, 246, 227, .5); border-radius: 999px; background: rgba(30, 26, 58, .45); color: var(--l7-paper);\n  font-size: 13px; font-family: var(--l7-sans); outline: none; opacity: 0; pointer-events: none; transition: opacity .6s;\n}\n.l7f-skip.show { opacity: 1; pointer-events: auto; }\n.l7f-card {\n  position: absolute; left: 0; top: 0; right: 0; bottom: 0; padding: 0 28px; display: flex; flex-direction: column;\n  align-items: center; justify-content: center; text-align: center;\n  background: radial-gradient(ellipse at 50% 38%, #3a2f6a 0%, #1e1a3a 70%);\n  opacity: 0; pointer-events: none; transition: opacity 1.2s;\n}\n.l7f-card.show { opacity: 1; pointer-events: auto; }\n.l7f-card-quote { font-family: var(--l7-serif); font-size: 28px; letter-spacing: .2em; padding-left: .2em; text-shadow: 0 0 18px rgba(255, 220, 150, .6); }\n.l7f-card-stats { display: flex; gap: 36px; margin: 30px 0 22px; }\n.l7f-card-stats b { display: block; font-size: 26px; font-weight: 600; color: #ffe9a8; letter-spacing: .06em; }\n.l7f-card-stats span { display: block; margin-top: 4px; font-size: 12px; opacity: .8; letter-spacing: .12em; }\n.l7f-card-end { font-size: 14px; letter-spacing: .4em; padding-left: .4em; opacity: .85; margin-bottom: 34px; }\n.l7f-card-btn {\n  min-width: 140px; min-height: 44px; padding: 12px 36px; border: 0; border-radius: 999px; outline: none;\n  font-size: 16px; font-family: var(--l7-sans); letter-spacing: .3em; background: #ffe3a0; color: #4a3a2a;\n}\n\n/* ---------- small / short screens, reduced motion ---------- */\n@media (max-width: 360px) { .l7f-title .main { font-size: 38px; } .l7-hud-obj { font-size: 12px; } }\n@media (max-height: 640px) { .l7-hint { bottom: calc(env(safe-area-inset-bottom, 0px) + 70px); } .l7-item { width: 64px; height: 64px; margin: -32px 0 0 -32px; } .l7-item svg { left: 10px; top: 10px; } }\n@media (prefers-reduced-motion: reduce) {\n  .l7-petal, .l7-glow, .l7-windcue.on, .l7-star.on, .l7-ring, .l7f-dot, .l7f-wing { animation: none; }\n}\n\n/* ---------- inside \u66ae\u8272\u6d6e\u5c9b (V9.7 integration) ----------\n * The chapter layer sits over the island canvas but under the game's own top bar (z 5: \u97f3\u4e50 / \u97f3\u6548 / \ud83d\udcd6 / \ud83d\uddfa \u9009\u5173),\n * the \u624b\u8d26 panel (z 20), the holo card and toasts, so the player can always leave level 7 from \u9009\u5173.\n * The chapter HUD takes the left column where the other levels show their own status pill. */\nbody > .l7-layer { position: fixed; z-index: 4; }\nbody[data-garden-level=\"7\"] #modes, body[data-garden-level=\"7\"] #gpAch { display: none !important; }\nbody[data-garden-level=\"7\"] #topbar { justify-content: flex-end; }   /* no level HUD on the left: keep the toggles right */\nbody > .l7-layer .l7-hud { right: auto; width: calc(100% - 150px); max-width: 320px; align-items: flex-start; }\nbody > .l7-layer .l7-hud-obj { max-width: 100%; }\nbody > .l7-layer .l7-hud-title, body > .l7-layer .l7-hud-steps, body > .l7-layer .l7-hud-count { padding-left: 6px; }\n\n");
/* level 7 「鸢鸢春信」 lazy chunk (eng-stoploss-v97.py) */
(function (w) {
  'use strict';
  var artRel = {"kite": "l7/l7-kite.png", "letter": "l7/l7-letter.png", "petal": "l7/l7-petal.png", "ring_hit": "l7/l7-ring-hit.png", "ring_next": "l7/l7-ring-next.png", "ring": "l7/l7-ring.png", "seed": "l7/l7-seed.png", "spring_overlay": "l7/l7-spring-overlay.png"};
  var audRel = {"bgm": "l7/l7-bgm.mp3", "wind": "l7/l7-wind.mp3", "clear": "l7/l7-clear.mp3"};
  var meta = {"sr": 32000, "format": "mp3", "bgm": {"loopSec": 60.0, "bpm": 64, "key": "D Lydian", "meter": "4/4"}, "wind": {"loopSec": 8.0}, "clear": {"beatSheetSec": 52.15, "durSec": 55.65, "bpm": "72-80", "key": "D major", "meter": "3/4", "stringsPeakSec": [26, 34], "chimeAtSec": 50.2}};
  var art = { _cache: {} };
  Object.keys(artRel).forEach(function (k) {
    art[k] = (w.__l7Data && w.__l7Data.art && w.__l7Data.art[k]) || (w.__assetUrl ? w.__assetUrl(artRel[k]) : './' + artRel[k]);
  });
  art.image = function (n) {
    if (art._cache[n]) return art._cache[n];
    var i = new Image(); i.src = art[n]; art._cache[n] = i; return i;
  };
  var audio = { meta: meta };
  Object.keys(audRel).forEach(function (k) {
    audio[k] = (w.__l7Data && w.__l7Data.audio && w.__l7Data.audio[k]) || (w.__assetUrl ? w.__assetUrl(audRel[k]) : './' + audRel[k]);
  });
  w.HGL7Art = art;
  w.HGL7AudioData = audio;
})(window);

/* =====================================================================
 * l7-kite-rope.js  —  Dusk Floating Island, Level 7 (鸢鸢春信)
 * Verlet rope (14 segments, 3 relaxation passes, fixed 1/60 s substeps)
 * + kite forces + steering input + ring / star hit tests.
 *
 * RULE 1 research note
 *  - heaxjs (github.com/coderosh/heaxjs, MIT): general Verlet engine; far
 *    heavier than needed, not used.
 *  - guerrillacontra/html5-es6-physics-rope and a shshaw rope gist: looked at
 *    for structure only (license not confirmed on the pages), NO code copied.
 *  - Re-derived from T. Jakobsen, "Advanced Character Physics" (GDC 2001):
 *    x' = x + (x - xprev)*damp + a*dt^2, then relax distance constraints.
 *    The idea of keeping drawing separate from the solver is credited to the
 *    guerrillacontra project.
 *
 * Performance: fixed DT = 1/60. At 60 fps = 1 substep/frame, at 30 fps = 2.
 * Max 5 substeps per frame (spiral-of-death guard).
 *
 * Coordinates are LOGICAL CSS pixels of the L7 layer (origin top-left).
 * Public API:  var r = HGL7Kite.create({w,h,anchorY});
 *   r.resize(w,h,anchorY)  r.reset()  r.launch(power)  r.hop(power)
 *   r.setGust(0..1) r.setWind(-1..1) r.setHold(bool) r.setSteer(-1..1)
 *   r.setAssist(0..1) r.setRings([{nx,ny,nr}]) r.setStar({nx,ny,nr}|null)
 *   r.onRing=function(i,ring){}  r.onStar=function(star){}
 *   r.update(frameDtSeconds) r.draw(ctx) r.attachInput(el) -> detach fn
 *   r.getRings() r.getStar() r.getState() r.setSprite(img)
 * ===================================================================== */
(function (global) {
  'use strict';

  var DT = 1 / 60, MAX_STEPS = 5, SEGS = 14, TAIL = 6, ITER = 3;
  // V9.7 tuning: the string must be much lighter than the kite's lift (14 segments x GRAV_ROPE vs the kite's net lift
  // over its heavier PBD weight); at 170 the kite could never lift its own string and hovered ~100 px over the meadow.
  var LIFT = 1300, GRAV_KITE = 520, GRAV_ROPE = 30, GRAV_TAIL = 60;
  var STEER_F = 620, DRAG_F = 160;
  var LET_OUT = 0.20, REEL_IN = 0.10;      // fraction of string range per second
  var DAMP_ROPE = 0.994, DAMP_KITE = 0.985, KITE_W = 0.45;
  var DWELL = 0.7;                         // seconds the kite must stay on the star

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function segDist(ax, ay, bx, by, cx, cy) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = 0;
    if (l2 > 1e-9) { t = ((cx - ax) * dx + (cy - ay) * dy) / l2; t = t < 0 ? 0 : (t > 1 ? 1 : t); }
    var qx = ax + dx * t - cx, qy = ay + dy * t - cy;
    return Math.sqrt(qx * qx + qy * qy);
  }

  function KiteRope(o) {
    o = o || {};
    this.segs = SEGS; this.tailN = TAIL; this.n = SEGS + 1 + TAIL;
    var n = this.n;
    this.x = new Float64Array(n); this.y = new Float64Array(n);
    this.px = new Float64Array(n); this.py = new Float64Array(n);
    this.w = o.w || 390; this.h = o.h || 844;
    this.ax = 0; this.ay = 0; this.k = 1; this.groundY = 0; this.minLen = 100; this.maxLen = 500;
    this.holding = false; this.steerIn = 0; this.steer = 0;
    this.gust = 0.5; this.windDir = 0; this.assist = 0;
    this.lenT = 0.2; this.lenCur = 0.2;
    this.launched = false; this.acc = 0; this.time = 0; this.glow = 0; this.dwell = 0;
    this.ringSpecs = []; this.rings = []; this.starSpec = null; this.star = null;
    this.onRing = null; this.onStar = null; this.sprite = null;
    this.resize(this.w, this.h, o.anchorY);
    this.reset();
  }

  KiteRope.prototype.resize = function (w, h, anchorY) {
    var oax = this.ax, oay = this.ay, wasLaunched = this.launched, i;
    this.w = w; this.h = h;
    this.k = clamp(Math.min(w / 390, h / 800), 0.6, 1.5);
    this.ax = w * 0.5;
    this.ay = (anchorY != null) ? anchorY : h * 0.9;
    this.groundY = this.ay + 6 * this.k;
    this.minLen = 0.30 * this.ay;
    this.maxLen = Math.max(this.minLen + 60, this.ay - 0.08 * h);
    if (wasLaunched && oax) {                 // keep the flying rope attached after a resize
      var dx = this.ax - oax, dy = this.ay - oay;
      for (i = 0; i < this.n; i++) { this.x[i] += dx; this.y[i] += dy; this.px[i] += dx; this.py[i] += dy; }
    }
    this._layoutAll();
  };

  KiteRope.prototype.reset = function () {
    var S = this.segs, n = this.n, i, f;
    this.launched = false; this.lenT = this.lenCur = 0.2;
    this.holding = false; this.steer = this.steerIn = 0; this.dwell = 0; this.acc = 0; this.glow = 0;
    for (i = 0; i < n; i++) {                 // rope + kite lying on the meadow
      f = i <= S ? i / S : 1 + (i - S) / this.tailN;
      this.x[i] = this.ax + f * 70 * this.k;
      this.y[i] = this.groundY - (i > 0 ? 2 : 0);
      this.px[i] = this.x[i]; this.py[i] = this.y[i];
    }
    for (i = 0; i < this.rings.length; i++) this.rings[i].hit = false;
  };

  KiteRope.prototype.launch = function (power) {
    var i, v = (power || 950) * this.k * DT;
    this.launched = true; this.lenT = this.lenCur = 0.28;
    for (i = 1; i < this.n; i++) this.py[i] = this.y[i] + v * (0.5 + 0.5 * Math.min(1, i / this.segs));
  };

  KiteRope.prototype.hop = function (power) {  // failed launch: kite flops up a little
    var v = (power || 240) * this.k * DT, i;
    for (i = this.segs - 1; i < this.n; i++) this.py[i] = this.y[i] + v;
  };

  KiteRope.prototype.setGust = function (g) { this.gust = clamp(g, 0, 1); };
  KiteRope.prototype.setWind = function (d) { this.windDir = clamp(d, -1, 1); };
  KiteRope.prototype.setHold = function (b) { this.holding = !!b; };
  KiteRope.prototype.setSteer = function (s) { this.steerIn = clamp(s, -1, 1); };
  KiteRope.prototype.setAssist = function (a) { this.assist = clamp(a, 0, 1); };
  KiteRope.prototype.setSprite = function (img) { this.sprite = img || null; };

  /* ---- rings / star (normalized screen coords, clamped into reachable annulus) ---- */
  KiteRope.prototype._layoutOne = function (s) {
    var x = s.nx * this.w, y = s.ny * this.h;
    var dx = x - this.ax, dy = y - this.ay, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var lo = this.minLen * 1.04, hi = this.maxLen * 0.96;
    if (d > hi) { x = this.ax + dx / d * hi; y = this.ay + dy / d * hi; }
    else if (d < lo) { x = this.ax + dx / d * lo; y = this.ay + dy / d * lo; }
    return { x: x, y: y, r: (s.nr || 34) * this.k };
  };
  KiteRope.prototype._layoutAll = function () {
    var i, p;
    for (i = 0; i < this.ringSpecs.length; i++) {
      p = this._layoutOne(this.ringSpecs[i]);
      if (!this.rings[i]) this.rings[i] = { hit: false };
      this.rings[i].x = p.x; this.rings[i].y = p.y; this.rings[i].r = p.r;
    }
    if (this.starSpec) {
      p = this._layoutOne(this.starSpec);
      if (!this.star) this.star = { active: true, progress: 0 };
      this.star.x = p.x; this.star.y = p.y; this.star.r = p.r;
    }
  };
  KiteRope.prototype.setRings = function (list) {
    this.ringSpecs = list || []; this.rings = []; this._layoutAll();
  };
  KiteRope.prototype.setStar = function (spec) {
    this.starSpec = spec || null; this.star = null; this.dwell = 0;
    if (spec) { this._layoutAll(); this.star.active = true; this.star.progress = 0; }
  };
  KiteRope.prototype.getRings = function () { return this.rings; };
  KiteRope.prototype.getStar = function () { return this.star; };

  KiteRope.prototype._pickTarget = function () {
    var i, best = null, bd = 1e12, r, dx, dy, d, S = this.segs;
    if (this.star && this.star.active) return this.star;
    for (i = 0; i < this.rings.length; i++) {
      r = this.rings[i]; if (r.hit) continue;
      dx = r.x - this.x[S]; dy = r.y - this.y[S]; d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  };

  /* ---- solver ---- */
  KiteRope.prototype._con = function (i, j, rest, wi, wj) {
    var x = this.x, y = this.y, dx = x[j] - x[i], dy = y[j] - y[i], d2 = dx * dx + dy * dy;
    if (d2 <= rest * rest) return;                 // one-sided: a rope may go slack
    var d = Math.sqrt(d2), diff = (d - rest) / d, ws = wi + wj;
    if (ws === 0) return;
    var si = wi / ws, sj = wj / ws;
    x[i] += dx * diff * si; y[i] += dy * diff * si;
    x[j] -= dx * diff * sj; y[j] -= dy * diff * sj;
  };

  KiteRope.prototype._step = function (dt) {
    var n = this.n, S = this.segs, x = this.x, y = this.y, px = this.px, py = this.py;
    var k = this.k, dt2 = dt * dt, i, a = this.assist, tgt = this._pickTarget();
    this.time += dt;

    // string length: hold = let out, release = slowly reel in; assist steers it toward the target
    if (this.launched) {
      this.lenT = clamp(this.lenT + (this.holding ? LET_OUT : -REEL_IN) * dt, 0, 1);
      if (a > 0.02 && tgt) {
        var tdx = tgt.x - this.ax, tdy = tgt.y - this.ay;
        var want = clamp((Math.sqrt(tdx * tdx + tdy * tdy) - this.minLen) / (this.maxLen - this.minLen), 0, 1);
        this.lenT += (want - this.lenT) * clamp(a * 1.6 * dt, 0, 1);
      }
    }
    this.lenCur += (this.lenT - this.lenCur) * Math.min(1, dt * 6);
    var rest = (this.minLen + this.lenCur * (this.maxLen - this.minLen)) / S;
    var tailRest = 11 * k;

    // steering (player input blended with assist)
    var sIn = this.steerIn;
    if (a > 0.02 && tgt) {
      var kang = Math.atan2(x[S] - this.ax, this.ay - y[S]);
      var tang = Math.atan2(tgt.x - this.ax, this.ay - tgt.y);
      sIn = sIn * (1 - a) + clamp((tang - kang) * 3.2, -1, 1) * a;
    }
    this.steer += (sIn - this.steer) * Math.min(1, dt * 7);

    // integrate (Verlet)
    x[0] = this.ax; y[0] = this.ay; px[0] = x[0]; py[0] = y[0];
    var g = this.gust, lift = this.launched ? LIFT * (0.35 + 0.65 * g) : 0;
    var kpx = x[S], kpy = y[S], maxd = 16 * k, axx, ayy, damp, vx, vy, vl, sc;
    for (i = 1; i < n; i++) {
      damp = DAMP_ROPE;
      if (i < S) { axx = this.windDir * 30 * g * k; ayy = GRAV_ROPE * k; }
      else if (i === S) {
        axx = this.windDir * DRAG_F * (0.2 + g) * k + this.steer * STEER_F * k;
        ayy = (GRAV_KITE - lift) * k; damp = DAMP_KITE;
      } else { axx = this.windDir * 60 * g * k; ayy = (GRAV_TAIL - lift * 0.1) * k; }
      vx = (x[i] - px[i]) * damp; vy = (y[i] - py[i]) * damp;
      vl = vx * vx + vy * vy;
      if (vl > maxd * maxd) { sc = maxd / Math.sqrt(vl); vx *= sc; vy *= sc; }
      px[i] = x[i]; py[i] = y[i];
      x[i] += vx + axx * dt2; y[i] += vy + ayy * dt2;
    }

    // ground + kite bounds
    for (i = 1; i < n; i++) {
      if (y[i] > this.groundY) { y[i] = this.groundY; px[i] = x[i] - (x[i] - px[i]) * 0.5; py[i] = y[i]; }
    }
    if (x[S] < 0.04 * this.w) { x[S] = 0.04 * this.w; px[S] = x[S]; }
    else if (x[S] > 0.96 * this.w) { x[S] = 0.96 * this.w; px[S] = x[S]; }
    if (y[S] < 0.05 * this.h) { y[S] = 0.05 * this.h; py[S] = y[S]; }

    // relaxation: 3 passes
    for (var it = 0; it < ITER; it++) {
      x[0] = this.ax; y[0] = this.ay;
      for (i = 0; i < S; i++) this._con(i, i + 1, rest, i === 0 ? 0 : 1, (i + 1 === S) ? KITE_W : 1);
      for (i = S; i < n - 1; i++) this._con(i, i + 1, tailRest, i === S ? KITE_W : 1, 1);
    }

    // hit tests (swept segment so a fast kite cannot tunnel through a ring)
    if (!this.launched) return;
    var kx = x[S], ky = y[S], r, d;
    for (i = 0; i < this.rings.length; i++) {
      r = this.rings[i]; if (r.hit) continue;
      if (segDist(kpx, kpy, kx, ky, r.x, r.y) < r.r * (0.85 + 0.6 * a)) {
        r.hit = true; this.glow = 1;
        if (this.onRing) this.onRing(i, r);
      }
    }
    if (this.star && this.star.active) {
      var s = this.star;
      d = segDist(kpx, kpy, kx, ky, s.x, s.y);
      if (d < s.r * (0.9 + 0.5 * a)) { this.dwell += dt; this.glow = Math.max(this.glow, 0.6); }
      else this.dwell = Math.max(0, this.dwell - dt * 1.5);
      s.progress = clamp(this.dwell / DWELL, 0, 1);
      if (this.dwell >= DWELL) { s.active = false; this.dwell = 0; this.glow = 1; if (this.onStar) this.onStar(s); }
    }
  };

  KiteRope.prototype.update = function (frameDt) {
    this.acc += Math.min(frameDt, 0.1);
    var steps = 0;
    while (this.acc >= DT && steps < MAX_STEPS) { this._step(DT); this.acc -= DT; steps++; }
    if (steps === MAX_STEPS) this.acc = 0;
    if (this.glow > 0) this.glow = Math.max(0, this.glow - frameDt * 1.6);
  };

  KiteRope.prototype.getState = function () {
    var S = this.segs, dx = this.x[S] - this.ax, dy = this.ay - this.y[S];
    return {
      x: this.x[S], y: this.y[S], launched: this.launched, steer: this.steer,
      lenFrac: this.lenCur, angDeg: Math.atan2(dx, dy) * 180 / Math.PI,
      dist: Math.sqrt(dx * dx + dy * dy)
    };
  };

  /* ---- drawing (procedural; uses sprite if provided) ---- */
  KiteRope.prototype.draw = function (ctx) {
    var S = this.segs, n = this.n, x = this.x, y = this.y, k = this.k, i, mx, my;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // tail ribbon
    ctx.beginPath(); ctx.moveTo(x[S], y[S]);
    for (i = S + 1; i < n - 1; i++) {
      mx = (x[i] + x[i + 1]) / 2; my = (y[i] + y[i + 1]) / 2; ctx.quadraticCurveTo(x[i], y[i], mx, my);
    }
    ctx.lineTo(x[n - 1], y[n - 1]);
    ctx.strokeStyle = 'rgba(236,112,111,0.92)'; ctx.lineWidth = 3.2 * k; ctx.stroke();
    ctx.fillStyle = 'rgba(255,238,205,0.95)';
    for (i = S + 2; i < n; i += 2) { ctx.beginPath(); ctx.arc(x[i], y[i], 2.6 * k, 0, 6.2832); ctx.fill(); }

    // string
    ctx.beginPath(); ctx.moveTo(x[0], y[0]);
    for (i = 1; i < S; i++) {
      mx = (x[i] + x[i + 1]) / 2; my = (y[i] + y[i + 1]) / 2; ctx.quadraticCurveTo(x[i], y[i], mx, my);
    }
    ctx.lineTo(x[S], y[S]);
    ctx.strokeStyle = 'rgba(255,244,214,0.95)'; ctx.lineWidth = Math.max(1.4, 1.8 * k);
    if (this.glow > 0.02) { ctx.shadowColor = 'rgba(255,220,140,' + (0.9 * this.glow).toFixed(2) + ')'; ctx.shadowBlur = 10 * k; }
    ctx.stroke(); ctx.shadowBlur = 0;

    // kite body
    var dx = x[S] - x[S - 1], dy = y[S] - y[S - 1];
    var ang = Math.atan2(dx, -dy) * 0.85 + this.steer * 0.22 + Math.sin(this.time * 8) * 0.035 * this.gust;
    var s = 34 * k;
    ctx.translate(x[S], y[S]); ctx.rotate(ang);
    if (this.sprite && this.sprite.complete && this.sprite.naturalWidth) {
      ctx.drawImage(this.sprite, -s * 1.1, -s * 1.35, s * 2.2, s * 2.7);
    } else {
      var gr = ctx.createLinearGradient(0, -1.25 * s, 0, s);
      gr.addColorStop(0, '#f6a58f'); gr.addColorStop(0.55, '#f7d49a'); gr.addColorStop(1, '#f0b97a');
      ctx.beginPath();
      ctx.moveTo(0, -1.25 * s); ctx.lineTo(0.78 * s, -0.1 * s); ctx.lineTo(0, s); ctx.lineTo(-0.78 * s, -0.1 * s); ctx.closePath();
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.6 * k; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -1.25 * s); ctx.lineTo(0, s); ctx.moveTo(-0.78 * s, -0.1 * s); ctx.lineTo(0.78 * s, -0.1 * s);
      ctx.strokeStyle = 'rgba(138,90,43,0.75)'; ctx.lineWidth = 1.2 * k; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.55 * s, 2.2 * k, 0, 6.2832); ctx.fillStyle = '#fff3d6'; ctx.fill();
    }
    ctx.restore();
  };

  /* ---- input: touch first, mouse as desktop fallback. Hold = let out string, drag = steer ---- */
  KiteRope.prototype.attachInput = function (el) {
    var self = this, id = null, startX = 0, lastTouch = 0, mouse = false;
    function dxToSteer(cx) {
      var d = (cx - startX) / (self.w * 0.22);
      return Math.abs(d) < 0.05 ? 0 : clamp(d, -1, 1);
    }
    function find(list) { for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]; return null; }
    function ts(e) {
      if (id !== null) return;
      var t = e.changedTouches[0]; id = t.identifier; startX = t.clientX; lastTouch = Date.now();
      self.setHold(true); self.setSteer(0); if (e.cancelable) e.preventDefault();
    }
    function tm(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      self.setSteer(dxToSteer(t.clientX)); if (e.cancelable) e.preventDefault();
    }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; self.setHold(false); self.setSteer(0);
    }
    function md(e) { if (Date.now() - lastTouch < 700) return; mouse = true; startX = e.clientX; self.setHold(true); self.setSteer(0); }
    function mm(e) { if (mouse) self.setSteer(dxToSteer(e.clientX)); }
    function mu() { if (mouse) { mouse = false; self.setHold(false); self.setSteer(0); } }
    var po = { passive: false };
    el.style.touchAction = 'none';
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchmove', tm, po);
    el.addEventListener('touchend', te, po); el.addEventListener('touchcancel', te, po);
    el.addEventListener('mousedown', md); window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
    return function () {
      el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchmove', tm, po);
      el.removeEventListener('touchend', te, po); el.removeEventListener('touchcancel', te, po);
      el.removeEventListener('mousedown', md); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu);
      self.setHold(false); self.setSteer(0);
    };
  };

  global.HGL7Kite = { create: function (o) { return new KiteRope(o); }, KiteRope: KiteRope, DT: DT };
})(window);

/* =====================================================================
 * l7-cutscene.js — Level 7 clear film (52 s) + completion card
 *
 * SCRIPT FORMAT (confirm): I do not have the earlier levels' cutscene runner,
 * so this file carries its own tiny runner. The script is data plus beat
 * functions:
 *   SCRIPT.camera   [{t,u,s}]  keyframes, smoothstep-interpolated
 *                   u = 0 (ground view) .. 1 (star view), s = zoom
 *   SCRIPT.captions [{a,b,t}]  subtitle lines (seconds)
 *   beats           [{id,from,to,enter(),update(p),leave()}]  (built in makeBeats)
 * If your shared runner differs, only the camera/captions tables and
 * makeBeats() need adapting. The world builder and the card are independent.
 *
 * Entry:  HGL7Cutscene.play({ root, summary:{ms,letters,total}, host, onDone })
 *   host (optional, confirm): { music:{play(name),stop()}, sfx:{play(name,i)} }
 *   Music cue: "l7-clear". SFX cue: "chime" with index 0..2.
 *
 * Beat sheet:
 *   0-6    kite reaches the star           26-36  camera climbs the string
 *   6-16   letters fall: L4 chimes,        36-44  wide shot, L1 butterflies rise
 *          L5 lotus, L3 paper boats        44-52  title bleeds in, fade, card
 *   16-26  kittens in long grass hold the glowing string
 *
 * World: 200% viewport wide, 300% tall. Authored x is viewport-%
 * (0..100 = screen), y is world-% (0 = top / star, 100 = ground).
 * ===================================================================== */
(function (global) {
  'use strict';

  var D = document, W = window, T_END = 52;
  var nowMs = (W.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function mk(tag, cls, parent, html) {
    var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e); return e;
  }
  function wl(x) { return ((x + 50) / 2).toFixed(3); }         // viewport-% -> world-% (world is 200% wide)
  function place(el, x, y) { el.style.left = wl(x) + '%'; el.style.top = y.toFixed(3) + '%'; }

  var STAR = { x: 60, y: 7 }, ANCHOR = { x: 50, y: 93.6 };
  var LAND = { chimes: { x: 20, y: 73 }, lotus: { x: 50, y: 79 }, boats: { x: 79, y: 81 } };

  var CAMERA = [
    { t: 0, u: 1, s: 1.06 }, { t: 6, u: 1, s: 1 }, { t: 7.5, u: 1, s: 1 }, { t: 11, u: 0.2, s: 1 },
    { t: 16, u: 0.2, s: 1 }, { t: 18, u: 0, s: 1 }, { t: 25, u: 0, s: 1.06 }, { t: 26, u: 0, s: 1.06 },
    { t: 36, u: 1, s: 1 }, { t: 40, u: 0.25, s: 0.56 }, { t: 44, u: 0.25, s: 0.56 }, { t: 52, u: 0.25, s: 0.53 }
  ];
  var CAPTIONS = [
    { a: 1, b: 5.2, t: '风，从傍晚的缝隙里吹来。' },
    { a: 8, b: 15.5, t: '信像花瓣一样，落在每一个记得它的地方。' },
    { a: 17, b: 25, t: '小猫们攥着发光的线，不肯松手。' },
    { a: 28, b: 35, t: '顺着线往上，就是春天写信的地方。' },
    { a: 38, b: 43.5, t: '蝴蝶也跟着升起来了。' }
  ];

  var SVG = {
    kite: '<svg viewBox="0 0 64 78"><defs><linearGradient id="l7fk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6a58f"/><stop offset=".55" stop-color="#f7d49a"/><stop offset="1" stop-color="#f0b97a"/></linearGradient></defs><path d="M32 2 L60 32 L32 76 L4 32Z" fill="url(#l7fk)" stroke="#8a5a2b" stroke-width="2" stroke-linejoin="round"/><path d="M32 2V76M4 32H60" stroke="#8a5a2b" stroke-width="1.5" opacity=".7"/></svg>',
    kitten: '<svg viewBox="0 0 64 56"><path d="M10 22 L16 4 L26 14 Q32 12 38 14 L48 4 L54 22 Q60 34 50 46 Q32 56 14 46 Q4 34 10 22Z" fill="#f1d6a8" stroke="#8a6a44" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="28" r="2.4" fill="#4a3a2a"/><circle cx="40" cy="28" r="2.4" fill="#4a3a2a"/><path d="M29 34 L32 37 L35 34" fill="none" stroke="#4a3a2a" stroke-width="2" stroke-linecap="round"/></svg>',
    chimes: '<svg viewBox="0 0 80 110"><path d="M6 8h68" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/><g stroke="#cfe8f0" stroke-width="6" stroke-linecap="round"><path d="M16 12v50"/><path d="M28 12v72"/><path d="M40 12v58"/><path d="M52 12v84"/><path d="M64 12v44"/></g></svg>',
    lotus: '<svg viewBox="0 0 160 80"><ellipse cx="80" cy="56" rx="76" ry="20" fill="#6fb3c4" opacity=".75"/><ellipse cx="38" cy="54" rx="22" ry="7" fill="#79b887"/><ellipse cx="124" cy="60" rx="20" ry="6" fill="#79b887"/><g class="l7f-bloomg"><path d="M80 52C66 40 66 26 80 16C94 26 94 40 80 52Z" fill="#f7b6c4"/><path d="M80 52C60 48 54 34 60 26C72 28 80 38 80 52Z" fill="#f2a0b4"/><path d="M80 52C100 48 106 34 100 26C88 28 80 38 80 52Z" fill="#f2a0b4"/></g></svg>',
    boats: '<svg viewBox="0 0 160 60"><ellipse cx="80" cy="46" rx="76" ry="12" fill="#6fb3c4" opacity=".7"/><g class="l7f-boat"><path d="M20 38L52 38L46 48L26 48Z" fill="#fff3da" stroke="#d9b27a"/><path d="M36 38V18L50 38Z" fill="#fff9ec" stroke="#d9b27a"/></g><g class="l7f-boat" transform="translate(54,5)"><path d="M20 38L52 38L46 48L26 48Z" fill="#ffe9d2" stroke="#d9b27a"/><path d="M36 38V20L50 38Z" fill="#fff9ec" stroke="#d9b27a"/></g><g class="l7f-boat" transform="translate(96,-3)"><path d="M10 38L40 38L35 47L15 47Z" fill="#fff3da" stroke="#d9b27a"/><path d="M25 38V22L38 38Z" fill="#fff9ec" stroke="#d9b27a"/></g></svg>',
    butterfly: '<svg viewBox="0 0 26 22"><g class="l7f-wing"><ellipse cx="7" cy="8" rx="7" ry="6" fill="#f6a35a"/><ellipse cx="8" cy="16" rx="5" ry="4" fill="#f3d27a"/></g><g class="l7f-wing r"><ellipse cx="19" cy="8" rx="7" ry="6" fill="#f6a35a"/><ellipse cx="18" cy="16" rx="5" ry="4" fill="#f3d27a"/></g><path d="M13 4v14" stroke="#4a3a2a" stroke-width="1.6"/></svg>',
    letter: '<svg viewBox="0 0 26 20"><rect x="1" y="1" width="24" height="18" rx="2.5" fill="#fff6e3" stroke="#e0b98a"/><path d="M2 3l11 8 11-8" fill="none" stroke="#e58b8b" stroke-width="1.6"/></svg>'
  };

  var S = null;

  function bez(s, p0, c, p2) { var q = 1 - s; return q * q * p0 + 2 * q * s * c + s * s * p2; }

  function build(opts) {
    var root = mk('div', 'l7f', opts.root || D.body), i;
    var world = mk('div', 'l7f-world', root);
    mk('div', 'l7f-sky', world);
    for (i = 0; i < 34; i++) {
      var d = mk('i', 'l7f-dot', world), sz = 1 + Math.random() * 2;
      d.style.left = wl(-45 + Math.random() * 190) + '%'; d.style.top = (Math.random() * 52).toFixed(1) + '%';
      d.style.width = d.style.height = sz.toFixed(1) + 'px'; d.style.animationDelay = (-Math.random() * 3).toFixed(1) + 's';
    }
    mk('div', 'l7f-hill', world);
    var lm = {
      chimes: mk('div', 'l7f-lm l7f-chimes', world, SVG.chimes),
      lotus: mk('div', 'l7f-lm l7f-lotus', world, SVG.lotus),
      boats: mk('div', 'l7f-lm l7f-boats', world, SVG.boats)
    };
    place(lm.chimes, LAND.chimes.x, LAND.chimes.y - 4); place(lm.lotus, LAND.lotus.x, LAND.lotus.y); place(lm.boats, LAND.boats.x, LAND.boats.y);

    var str = mk('svg', 'l7f-string', world); // placeholder replaced below (SVG namespace needs innerHTML on wrapper)
    world.removeChild(str);
    var wrap = mk('div', 'l7f-stringwrap', world,
      '<svg class="l7f-string" viewBox="-50 0 200 100" preserveAspectRatio="none"><path class="glow" d=""/><path class="core" d=""/></svg>');
    var paths = wrap.getElementsByTagName('path');

    var motes = [];
    for (i = 0; i < 12; i++) { motes.push({ el: mk('i', 'l7f-mote', world), ph: Math.random(), sp: 0.05 + Math.random() * 0.05 }); }

    var star = mk('div', 'l7f-star', world); place(star, STAR.x, STAR.y);
    var kite = mk('div', 'l7f-kite', world, SVG.kite);
    var kitA = mk('div', 'l7f-kitten a', world, SVG.kitten), kitB = mk('div', 'l7f-kitten b', world, SVG.kitten);
    place(kitA, 45, 95); place(kitB, 55.5, 95.8);

    var grass = '', gx, gh;                                    // long grass in front of the kittens
    for (i = 0; i < 90; i++) {
      gx = i * 2.25 - 20 + Math.random() * 1.5; gh = 6 + Math.random() * 9;
      grass += '<path class="' + (i % 3 ? 'a' : 'b') + '" d="M' + gx.toFixed(1) + ' 20Q' + (gx + (Math.random() - 0.5) * 2).toFixed(1) + ' ' + (20 - gh * 0.6).toFixed(1) + ' ' + (gx + (Math.random() - 0.5) * 3.5).toFixed(1) + ' ' + (20 - gh).toFixed(1) + '"/>';
    }
    mk('div', 'l7f-grass', world, '<svg viewBox="-50 0 200 20" preserveAspectRatio="none">' + grass + '</svg>');

    var bfs = [];
    for (i = 0; i < 8; i++) { var b = mk('div', 'l7f-bf', world, SVG.butterfly); bfs.push({ el: b, x0: 8 + Math.random() * 36 }); place(b, bfs[i].x0, 84); }

    var cap = mk('div', 'l7f-cap', root);
    var title = mk('div', 'l7f-title', root,
      '<div class="eyebrow">第七章 · 春分暮色 / CHAPTER VII · SPRING DUSK</div><div class="main">暮色春信</div><div class="flavor">把春天写在风上，寄给天边第一颗星。</div>');
    var fade = mk('div', 'l7f-fade', root);
    var skip = mk('button', 'l7f-skip', root, '跳过'); skip.type = 'button';
    var sum = opts.summary || {}, secs = Math.round((sum.ms || 0) / 1000);
    var tm = (secs >= 3600 ? Math.floor(secs / 3600) + ':' : '') + ('0' + Math.floor((secs % 3600) / 60)).slice(-2) + ':' + ('0' + (secs % 60)).slice(-2);
    var card = mk('div', 'l7f-card', root,
      '<div class="l7f-card-quote">风记得每一封信。</div>' +
      '<div class="l7f-card-stats"><div><b>' + tm + '</b><span>游玩时间</span></div><div><b>' + (sum.letters != null ? sum.letters : 3) + '/' + (sum.total || 3) + '</b><span>寄出的信</span></div></div>' +
      '<div class="l7f-card-end">第七章 完</div>');
    var btn = mk('button', 'l7f-card-btn', card, '继续'); btn.type = 'button';

    return { root: root, world: world, lm: lm, paths: paths, motes: motes, star: star, kite: kite, kit: { a: kitA, b: kitB },
             bfs: bfs, cap: cap, title: title, fade: fade, skip: skip, card: card, btn: btn };
  }

  function onTap(el, fn) {
    var last = 0, po = { passive: false };
    function te(e) { last = Date.now(); fn(); if (e.cancelable) e.preventDefault(); }
    function ck() { if (Date.now() - last < 700) return; fn(); }
    el.addEventListener('touchend', te, po); el.addEventListener('click', ck);
    return function () { el.removeEventListener('touchend', te, po); el.removeEventListener('click', ck); };
  }

  function makeBeats(R) {
    function letterBeat(i, from, dur, target, land) {
      return {
        id: 'letter' + i, from: from, to: from + dur,
        enter: function () { R.letters[i] = mk('div', 'l7f-letter', R.world, SVG.letter); },
        update: function (p) {
          var e = R.letters[i]; if (!e) return;
          var x = lerp(STAR.x, target.x, p) + Math.sin(p * 10 + i * 1.7) * 3.5 * (1 - p * 0.6);
          var y = lerp(STAR.y + 1, target.y - 3, Math.pow(p, 1.35));
          place(e, x, y);
          e.style.opacity = clamp(p * 6, 0, 1) * (p > 0.92 ? (1 - p) * 12.5 : 1);
          e.style.transform = 'translate(-50%,-50%) rotate(' + (Math.sin(p * 9 + i) * 40).toFixed(1) + 'deg)';
        },
        leave: function () { land(); R.sfx('chime', i); if (R.letters[i] && R.letters[i].parentNode) R.letters[i].parentNode.removeChild(R.letters[i]); R.letters[i] = null; }
      };
    }
    return [
      { id: 'kite-to-star', from: 0, to: 6,
        update: function (p) { var e = sm(p); R.kx = lerp(24, STAR.x, e) + Math.sin(p * 3.2) * 5 * (1 - p); R.ky = lerp(34, STAR.y + 3, e) + Math.sin(p * 6) * 1.2 * (1 - p); R.glow = 0.5; },
        leave: function () { R.star.classList.add('flash'); R.sfx('chime', 0); } },
      letterBeat(0, 7.8, 3.4, LAND.chimes, function () { R.lm.chimes.classList.add('ring'); }),
      letterBeat(1, 10.2, 3.4, LAND.lotus, function () { R.lm.lotus.classList.add('bloom'); }),
      letterBeat(2, 12.6, 3.4, LAND.boats, function () { R.lm.boats.classList.add('sail'); }),
      { id: 'kittens-hold', from: 16, to: 26,
        enter: function () { R.kit.a.classList.add('hold'); R.kit.b.classList.add('hold'); },
        update: function (p) { R.glow = 0.6 + 0.4 * sm(p); } },
      { id: 'climb', from: 26, to: 36, update: function (p) { R.glow = 1; } },
      { id: 'wide', from: 36, to: 44,
        update: function () {
          var i, b, q;
          for (i = 0; i < R.bfs.length; i++) {
            b = R.bfs[i]; q = clamp((R.T - 36 - i * 0.45) / 6.5, 0, 1);
            place(b.el, b.x0 + Math.sin(R.T * 2 + i * 1.7) * 2.6 + q * 10, 84 - q * 40 + Math.sin(R.T * 3 + i) * 0.6);
            b.el.style.opacity = (sm(q * 5) * (1 - sm((q - 0.85) / 0.15))).toFixed(2);
          }
        } },
      { id: 'title', from: 44, to: 52,
        update: function () {
          var q = sm((R.T - 44) / 5);
          R.title.style.opacity = q.toFixed(3);
          R.title.style.setProperty('--b', ((1 - q) * 16).toFixed(1) + 'px');
          R.title.style.filter = 'blur(' + ((1 - q) * 16).toFixed(1) + 'px)';
          R.title.style.webkitFilter = R.title.style.filter;
          R.fade.style.opacity = sm((R.T - 49) / 3).toFixed(3);
        } }
    ];
  }

  function step() {
    var R = S, T = R.T, K = CAMERA, i, c = K[K.length - 1];
    // camera
    if (T <= K[0].t) c = K[0];
    else for (i = 0; i < K.length - 1; i++) {
      if (T < K[i + 1].t) { var p = sm((T - K[i].t) / (K[i + 1].t - K[i].t)); c = { u: lerp(K[i].u, K[i + 1].u, p), s: lerp(K[i].s, K[i + 1].s, p) }; break; }
    }
    var cy = 66.667 * (1 - c.u) + 16.667;
    R.world.style.transformOrigin = '50% ' + cy.toFixed(2) + '%';
    R.world.style.transform = 'translate3d(0,' + (66.667 * c.u).toFixed(3) + '%,0) scale(' + c.s.toFixed(4) + ')';
    // beats
    var b;
    for (i = 0; i < R.beats.length; i++) {
      b = R.beats[i];
      if (T >= b.from && !b._in) { b._in = true; if (b.enter) b.enter(); }
      if (b._in && !b._out) {
        if (T < b.to) { if (b.update) b.update((T - b.from) / (b.to - b.from)); }
        else { b._out = true; if (b.update) b.update(1); if (b.leave) b.leave(); }
      }
    }
    // kite hover after arrival
    if (T > 6) { R.kx = STAR.x + Math.sin(T * 1.1) * 1.6; R.ky = STAR.y + 3 + Math.sin(T * 1.7) * 0.5; }
    place(R.kite, R.kx, R.ky);
    R.kite.style.transform = 'translate(-50%,-50%) rotate(' + (Math.sin(T * 1.3) * 7 + (R.kx - STAR.x) * 0.4).toFixed(1) + 'deg)';
    // string
    var cx = (ANCHOR.x + R.kx) / 2 + Math.sin(T * 0.8) * 2.2, cyy = (ANCHOR.y + R.ky) / 2 + 5;
    var dd = 'M' + ANCHOR.x + ' ' + ANCHOR.y + 'Q' + cx.toFixed(2) + ' ' + cyy.toFixed(2) + ' ' + R.kx.toFixed(2) + ' ' + R.ky.toFixed(2);
    R.paths[0].setAttribute('d', dd); R.paths[1].setAttribute('d', dd);
    R.paths[0].style.opacity = (0.25 + 0.6 * R.glow).toFixed(2);
    // motes drifting up the string
    var vis = clamp((T - 16) / 3, 0, 1) * clamp((37 - T) / 2, 0, 1), m, s;
    for (i = 0; i < R.motes.length; i++) {
      m = R.motes[i]; s = (m.ph + (T - 16) * m.sp) % 1; if (s < 0) s += 1;
      place(m.el, bez(s, ANCHOR.x, cx, R.kx), bez(s, ANCHOR.y, cyy, R.ky));
      m.el.style.opacity = (Math.sin(s * 3.1416) * vis).toFixed(2);
    }
    // captions
    var txt = '';
    for (i = 0; i < CAPTIONS.length; i++) if (T >= CAPTIONS[i].a && T <= CAPTIONS[i].b) txt = CAPTIONS[i].t;
    if (txt) { if (R.cap._t !== txt) { R.cap._t = txt; R.cap.textContent = txt; } R.cap.classList.add('show'); }
    else R.cap.classList.remove('show');
    if (T > 2.5) R.skip.classList.add('show');
    if (T >= 50.5) R.card.classList.add('show');
  }

  function tick(ts) {
    if (!S) return;
    S.raf = requestAnimationFrame(tick);
    var now = ts || nowMs(), dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
    if (D.hidden) return;
    S.T += dt; if (S.T >= T_END) S.T = T_END;
    step();
    if (S.T >= T_END) { cancelAnimationFrame(S.raf); S.raf = 0; }
  }

  function play(opts) {
    stop(); opts = opts || {};
    var R = build(opts), host = opts.host || {};
    R.T = 0; R.kx = 24; R.ky = 34; R.glow = 0.4; R.letters = []; R.opts = opts; R.cleanup = [];
    R.sfx = function (n, i) { try { if (host.sfx && host.sfx.play) host.sfx.play(n, i); } catch (e) { } };
    R.beats = makeBeats(R); S = R;
    try { if (host.music && host.music.play) host.music.play('l7-clear'); } catch (e) { }
    R.cleanup.push(onTap(R.skip, function () { if (S) { S.T = T_END; step(); if (S.raf) { cancelAnimationFrame(S.raf); S.raf = 0; } } }));
    R.cleanup.push(onTap(R.btn, function () { var o = S && S.opts; stop(); if (o && o.onDone) o.onDone(); }));
    R.last = nowMs(); step(); R.raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (!S) return;
    var R = S; S = null;
    if (R.raf) cancelAnimationFrame(R.raf);
    R.cleanup.forEach(function (f) { try { f(); } catch (e) { } });
    if (R.root && R.root.parentNode) R.root.parentNode.removeChild(R.root);
  }

  global.HGL7Cutscene = {
    play: play, stop: stop, SCRIPT: { duration: T_END, camera: CAMERA, captions: CAPTIONS },
    busy: function () { return !!S; },
    time: function () { return S ? S.T : -1; },
    // Test / debug hook: jump the film to t seconds (clamped); the card shows from 50.5 s.
    seek: function (t) { if (!S) return false; S.T = clamp(+t || 0, 0, T_END); step(); return true; }
  };
})(window);

/* =====================================================================
 * l7-spring-chapter.js — Level 7 「鸢鸢春信」 objective state machine
 * 拾鸢 (gather) -> 补鸢 (mend) -> 起鸢 (launch) -> 乘风 (soar) -> 寄信 (post)
 *
 * Load order in the inlined build:  l7-kite-rope.js, l7-spring-chapter.js,
 * l7-cutscene.js. Pure ES5 globals, no modules, no network.
 *
 * ASSUMED HOST API (all optional, all marked (confirm); missing = no-op):
 *   HGL7Spring.start(host, opts)  with host = {
 *     root:      DOM element to mount into            (the game passes document.body; fallback #app/body)
 *     save:      {get(key), set(key,val)}             (confirm; fallback localStorage "hg.l7")
 *     sfx:       {play(name)}  names: pickup snap tie whoosh flutter ring letter
 *     music:     {play(name), stop(), setWind(0..1)}  (confirm; "l7-bgm")
 *     audio:     {unlock()}                           (confirm; first-touch unlock)
 *     hud:       {setObjective(i,total,text), setCount(text), hint(text,ms)}
 *                (confirm; if absent the chapter draws its own .l7-hud)
 *     onComplete(summary) -> host marks L7 cleared, unlocks card, plays film
 *                (confirm; fallback HGL7Cutscene.play({root,summary,onDone}))
 *   }
 *   opts: { stage: 'gather'|'mend'|'launch'|'soar'|'post' }  (debug / ?l7stage=)
 *   HGL7Spring.teardown(), HGL7Spring.getState()
 *
 * CSS CLASS NAMES THIS FILE EMITS (l7.css must style them):
 *   body.l7-active  .l7-layer  .l7-canvas  .l7-ambient .l7-petal
 *   .l7-hud .l7-hud-title .l7-hud-steps(i.on/.done) .l7-hud-obj .l7-hud-count
 *   .l7-hint(.show)  .l7-windcue(.on)  .l7-hold(.on)
 *   .l7-meadow  .l7-item(.got) .l7-item-tag  .l7-glow  .l7-spark  .l7-burst
 *   .l7-kitten(.k1 .k2 .bob .hold)
 *   .l7-mend .l7-frame .l7-paper(.nudge .snapped .glide) .l7-bow(.ready .tied)
 *   .l7-bloom  .l7-ring(.next .hit)  .l7-star(.dim .on)  .l7-letter  .out
 * ===================================================================== */
(function (global) {
  'use strict';

  var D = document, W = window;
  var STAGES = ['gather', 'mend', 'launch', 'soar', 'post'];
  var STAGE_OBJ = {
    gather: '拾鸢 · 找回风筝的三样零件',
    mend: '补鸢 · 把风筝补好',
    launch: '起鸢 · 等风来',
    soar: '乘风 · 穿过光环',
    post: '寄信 · 飞向第一颗星'
  };
  var LETTER_NAMES = ['写给风铃的信', '写给莲花的信', '写给纸船的信'];

  var SVG_FRAME = '<svg viewBox="0 0 48 48"><path d="M24 4 L42 22 L24 44 L6 22Z M24 4V44 M6 22H42" fill="none" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var SVG_PAPER = '<svg viewBox="0 0 48 48"><path d="M24 4 L42 22 L24 44 L6 22Z" fill="#fbe5bf" stroke="#d9b27a" stroke-width="2" stroke-linejoin="round"/><path d="M16 22h16M24 14v16" stroke="#e58b8b" stroke-width="2" stroke-linecap="round"/></svg>';
  var SVG_RIBBON = '<svg viewBox="0 0 48 48"><path d="M5 30c8-14 12 14 20 0s12 6 18-8" fill="none" stroke="#e8706f" stroke-width="5" stroke-linecap="round"/></svg>';
  var SVG_KITTEN = '<svg viewBox="0 0 64 56"><path d="M10 22 L16 4 L26 14 Q32 12 38 14 L48 4 L54 22 Q60 34 50 46 Q32 56 14 46 Q4 34 10 22Z" fill="#f1d6a8" stroke="#8a6a44" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="28" r="2.4" fill="#4a3a2a"/><circle cx="40" cy="28" r="2.4" fill="#4a3a2a"/><path d="M29 34 L32 37 L35 34" fill="none" stroke="#4a3a2a" stroke-width="2" stroke-linecap="round"/></svg>';

  var ITEMS = [
    { id: 'frame', label: '竹骨架', x: 0.22, y: 0.66, svg: SVG_FRAME },
    { id: 'paper', label: '宣纸', x: 0.70, y: 0.74, svg: SVG_PAPER },
    { id: 'ribbon', label: '尾巴彩带', x: 0.46, y: 0.58, svg: SVG_RIBBON }
  ];
  var RINGS = [
    { nx: 0.32, ny: 0.62, nr: 36 }, { nx: 0.68, ny: 0.50, nr: 34 }, { nx: 0.38, ny: 0.36, nr: 32 },
    { nx: 0.70, ny: 0.26, nr: 32 }, { nx: 0.34, ny: 0.18, nr: 30 }
  ];
  var STARS = [{ nx: 0.50, ny: 0.11, nr: 40 }, { nx: 0.30, ny: 0.15, nr: 40 }, { nx: 0.70, ny: 0.14, nr: 40 }];

  /* gust cycle (seconds): calm -> swell -> peak -> fall. Swipe window = 1.2 s around the peak */
  var GUST = { period: 5.0, rise: 1.4, peak: 2.5, fall: 3.8, winA: 1.9, winB: 3.1 };

  var nowMs = (W.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function gustAt(t) {
    var p = t % GUST.period;
    if (p < GUST.rise || p >= GUST.fall) return 0.15;
    if (p < GUST.peak) return 0.15 + 0.85 * sm((p - GUST.rise) / (GUST.peak - GUST.rise));
    return 0.15 + 0.85 * (1 - sm((p - GUST.peak) / (GUST.fall - GUST.peak)));
  }
  function windOpen(t) { var p = t % GUST.period; return p >= GUST.winA && p <= GUST.winB; }
  function mk(tag, cls, parent, html) {
    var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e); return e;
  }

  var G = null;                                   // active session
  var kiteImg = null;                             // shared kite sprite <img>

  /* ---------------- host adapter ---------------- */
  function adapt(host) {
    host = host || {};
    function call(obj, fn, a, b) { try { if (obj && typeof obj[fn] === 'function') return obj[fn](a, b); } catch (e) { } }
    var ls = {
      get: function (k) { try { return JSON.parse(W.localStorage.getItem('hg.' + k)); } catch (e) { return null; } },
      set: function (k, v) { try { W.localStorage.setItem('hg.' + k, JSON.stringify(v)); } catch (e) { } }
    };
    var store = (host.save && typeof host.save.get === 'function' && typeof host.save.set === 'function') ? host.save : ls;
    return {
      root: host.root || D.getElementById('app') || D.body,
      sfx: function (n) { call(host.sfx, 'play', n); },
      music: function (c, a) { call(host.music, c, a); },
      unlock: function () { call(host.audio, 'unlock'); },
      load: function () { try { return store.get('l7'); } catch (e) { return null; } },
      store: function (v) { try { store.set('l7', v); } catch (e) { } },
      hud: (host.hud && typeof host.hud.setObjective === 'function') ? host.hud : null,
      finish: function (summary) {
        if (typeof host.onComplete === 'function') { host.onComplete(summary); return; }
        if (global.HGL7Cutscene && global.HGL7Cutscene.play) global.HGL7Cutscene.play({ root: G ? G.layer : D.body, summary: summary });
      }
    };
  }

  /* ---------------- input helpers (touch first, mouse fallback) ---------------- */
  function bindTap(el, fn) {
    var id = null, sx = 0, sy = 0, lastTouch = 0, po = { passive: false };
    function find(l) { for (var i = 0; i < l.length; i++) if (l[i].identifier === id) return l[i]; return null; }
    function ts(e) { var t = e.changedTouches[0]; id = t.identifier; sx = t.clientX; sy = t.clientY; }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; lastTouch = Date.now();
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (dx * dx + dy * dy < 400) fn(e);
      if (e.cancelable) e.preventDefault();
    }
    function ck(e) { if (Date.now() - lastTouch < 700) return; fn(e); }
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchend', te, po);
    el.addEventListener('click', ck);
    return function () { el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchend', te, po); el.removeEventListener('click', ck); };
  }

  function bindDrag(el, cb) {
    var id = null, lastTouch = 0, md = false, po = { passive: false };
    function find(l) { for (var i = 0; i < l.length; i++) if (l[i].identifier === id) return l[i]; return null; }
    function ts(e) {
      if (id !== null) return; var t = e.changedTouches[0]; id = t.identifier; lastTouch = Date.now();
      if (cb.down) cb.down(t.clientX, t.clientY, e); if (e.cancelable) e.preventDefault(); e.stopPropagation();
    }
    function tm(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      if (cb.move) cb.move(t.clientX, t.clientY, e); if (e.cancelable) e.preventDefault();
    }
    function te(e) {
      if (id === null) return; var t = find(e.changedTouches); if (!t) return;
      id = null; if (cb.up) cb.up(t.clientX, t.clientY, e);
    }
    function mdn(e) { if (Date.now() - lastTouch < 700) return; md = true; if (cb.down) cb.down(e.clientX, e.clientY, e); }
    function mmv(e) { if (md && cb.move) cb.move(e.clientX, e.clientY, e); }
    function mup(e) { if (md) { md = false; if (cb.up) cb.up(e.clientX, e.clientY, e); } }
    el.style.touchAction = 'none';
    el.addEventListener('touchstart', ts, po); el.addEventListener('touchmove', tm, po);
    el.addEventListener('touchend', te, po); el.addEventListener('touchcancel', te, po);
    el.addEventListener('mousedown', mdn); W.addEventListener('mousemove', mmv); W.addEventListener('mouseup', mup);
    return function () {
      el.removeEventListener('touchstart', ts, po); el.removeEventListener('touchmove', tm, po);
      el.removeEventListener('touchend', te, po); el.removeEventListener('touchcancel', te, po);
      el.removeEventListener('mousedown', mdn); W.removeEventListener('mousemove', mmv); W.removeEventListener('mouseup', mup);
    };
  }

  function loc(cx, cy) { return { x: cx - G.rect.left, y: cy - G.rect.top }; }
  function later(fn, ms) {
    var g0 = G, id = setTimeout(function () { if (G && G === g0) fn(); }, ms);
    G.timers.push(id); return id;
  }
  function track(fn) { G.clean.push(fn); }
  function rmLater(el, ms) {
    if (!el) return; el.classList.add('out');
    var id = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, ms || 500);
    if (G) G.timers.push(id);
  }

  /* ---------------- HUD ---------------- */
  function buildHud() {
    G.cue = mk('div', 'l7-windcue', G.layer, '风起');
    G.holdRing = mk('div', 'l7-hold', G.layer);
    G.hintEl = mk('div', 'l7-hint', G.layer);
    if (!G.H.hud) {
      var h = mk('div', 'l7-hud', G.layer);
      mk('div', 'l7-hud-title', h, '鸢鸢春信');
      G.stepsEl = mk('div', 'l7-hud-steps', h, '<i></i><i></i><i></i><i></i><i></i>');
      G.objEl = mk('div', 'l7-hud-obj', h);
      G.countEl = mk('div', 'l7-hud-count', h);
    }
  }
  function hudStep(idx, text) {
    if (G.H.hud) { G.H.hud.setObjective(idx + 1, STAGES.length, text); return; }
    var is = G.stepsEl.children, i;
    for (i = 0; i < is.length; i++) { is[i].className = i < idx ? 'done' : (i === idx ? 'on' : ''); }
    G.objEl.textContent = text; G.countEl.textContent = '';
  }
  function hudCount(text) {
    if (G.H.hud) { if (G.H.hud.setCount) G.H.hud.setCount(text); return; }
    G.countEl.textContent = text;
  }
  function hint(text, ms) {
    if (G.H.hud && G.H.hud.hint) { G.H.hud.hint(text, ms || 3200); return; }
    G.hintEl.textContent = text; G.hintEl.classList.add('show');
    clearTimeout(G.hintTimer);
    G.hintTimer = setTimeout(function () { if (G && G.hintEl) G.hintEl.classList.remove('show'); }, ms || 3200);
  }

  /* ---------------- particles & effects ---------------- */
  function sparkle(x, y) {
    var e = mk('div', 'l7-spark', G.layer); e.style.left = x + 'px'; e.style.top = y + 'px';
    var id = setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 900); G.timers.push(id);
  }
  function burst(x, y, n) {
    for (var i = 0; i < n; i++) {
      var e = mk('div', 'l7-burst', G.layer), a = Math.random() * 6.283, d = 40 + Math.random() * 70;
      e.style.left = x + 'px'; e.style.top = y + 'px';
      e.style.setProperty('--dx', Math.round(Math.cos(a) * d) + 'px');
      e.style.setProperty('--dy', Math.round(Math.sin(a) * d - 30) + 'px');
      e.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
      (function (el) { var id = setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1400); G.timers.push(id); })(e);
    }
  }
  function initSeeds() {
    G.seeds = [];
    for (var i = 0; i < 26; i++) G.seeds.push({ x: Math.random() * G.w, y: G.h * (0.18 + Math.random() * 0.66), ph: Math.random() * 6.28, s: 0.7 + Math.random() * 0.8, v: 0.6 + Math.random() * 0.8 });
  }
  function updateSeeds(dt, g) {
    var k = G.k, sp = (26 + 360 * g) * k, s, i;
    for (i = 0; i < G.seeds.length; i++) {
      s = G.seeds[i]; s.ph += dt * (1.5 + g * 3);
      s.x += sp * s.v * dt; s.y += Math.sin(s.ph) * 14 * k * dt * s.v - (6 + 30 * g) * k * dt * 0.4;
      if (s.x > G.w + 24 || s.y < -10) { s.x = -24; s.y = G.h * (0.2 + Math.random() * 0.65); }
    }
  }
  function drawSeeds(ctx, alpha) {
    var k = G.k, i, j, s, r, a;
    ctx.strokeStyle = 'rgba(255,252,240,' + alpha + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 0; i < G.seeds.length; i++) {
      s = G.seeds[i]; r = 8 * k * s.s;
      ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, s.y + r * 0.9);       // stalk
      for (j = 0; j < 5; j++) { a = -1.5708 - 0.9 + j * 0.45; ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r); }
    }
    ctx.stroke();
  }

  /* ---------------- session ---------------- */
  function start(host, opts) {
    opts = opts || {};
    if (G) teardown();
    var H = adapt(host);
    G = {
      H: H, timers: [], clean: [], stage: null, t: 0, ms: 0, last: 0, items: {}, letters: 0, ringsHit: 0,
      tries: 0, done: false, lastTouch: 0, lastIdle: 0, idleN: 0, seeds: [], dpr: 1, w: 390, h: 844, k: 1,
      raf: 0, cueOn: false, windT0: 0, lastProgress: 0, assist: 0, windMusicAt: 0, detachInput: null,
      ringEls: [], stageEls: [], rope: null, hintTimer: 0, rect: { left: 0, top: 0 }, swiped: false,
      holdStart: 0, hy: 0, mendState: 0
    };
    D.body.classList.add('l7-active');
    G.layer = mk('div', 'l7-layer', H.root);
    G.canvas = mk('canvas', 'l7-canvas', G.layer); G.ctx = G.canvas.getContext('2d');
    var amb = mk('div', 'l7-ambient', G.layer), i;
    for (i = 0; i < 10; i++) {
      var p = mk('i', 'l7-petal', amb);
      p.style.left = Math.round(Math.random() * 100) + '%';
      p.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
      p.style.animationDuration = (11 + Math.random() * 7).toFixed(1) + 's';
    }
    G.kit1 = mk('div', 'l7-kitten k1', G.layer, SVG_KITTEN);
    G.kit2 = mk('div', 'l7-kitten k2', G.layer, SVG_KITTEN);
    buildHud();
    measure();

    // generic idle tracking + first-touch audio unlock (capture: never blocks children)
    var touchSeen = function () { if (G) { G.lastTouch = G.t; if (!G.unlocked) { G.unlocked = true; G.H.unlock(); } } };
    G.layer.addEventListener('touchstart', touchSeen, true);
    G.layer.addEventListener('mousedown', touchSeen, true);
    track(function () { G.layer.removeEventListener('touchstart', touchSeen, true); G.layer.removeEventListener('mousedown', touchSeen, true); });
    var rz = function () { clearTimeout(G.rzT); G.rzT = setTimeout(onResize, 200); };
    W.addEventListener('resize', rz); W.addEventListener('orientationchange', rz);
    track(function () { W.removeEventListener('resize', rz); W.removeEventListener('orientationchange', rz); });
    var vis = function () { if (D.hidden && G) persist(); };
    D.addEventListener('visibilitychange', vis);
    track(function () { D.removeEventListener('visibilitychange', vis); });

    initSeeds();
    var saved = H.load(), first = 'gather';
    if (saved && !saved.done) {
      G.ms = saved.ms || 0; G.letters = saved.letters || 0;
      var arr = saved.items || [], j; for (j = 0; j < arr.length; j++) G.items[arr[j]] = true;
      if (STAGES.indexOf(saved.stage) >= 0) first = saved.stage;
    }
    if (opts.stage && STAGES.indexOf(opts.stage) >= 0) first = opts.stage;
    H.music('play', 'l7-bgm');
    G.last = nowMs();
    enterStage(first);
    G.raf = requestAnimationFrame(loop);
  }

  function teardown() {
    if (!G) return;
    var g = G; G = null;
    cancelAnimationFrame(g.raf);
    g.timers.forEach(clearTimeout); clearTimeout(g.hintTimer); clearTimeout(g.rzT);
    if (g.detachInput) g.detachInput();
    g.clean.forEach(function (f) { try { f(); } catch (e) { } });
    try { g.H.music('stop'); } catch (e) { }
    if (g.layer && g.layer.parentNode) g.layer.parentNode.removeChild(g.layer);
    D.body.classList.remove('l7-active');
  }

  function measure() {
    var r = G.layer.getBoundingClientRect();
    G.rect = r; G.w = r.width || W.innerWidth; G.h = r.height || W.innerHeight;
    G.dpr = Math.min(W.devicePixelRatio || 1, 1.5);               // cap for phone GPUs
    G.canvas.width = Math.round(G.w * G.dpr); G.canvas.height = Math.round(G.h * G.dpr);
    G.ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    G.k = clamp(Math.min(G.w / 390, G.h / 800), 0.6, 1.5);
    G.anchorY = Math.min(G.h * 0.9, G.h - 72);
  }
  function onResize() {
    if (!G) return; measure();
    if (G.rope) { G.rope.resize(G.w, G.h, G.anchorY); layoutRingEls(); }
    placeKittensAtAnchor();
  }

  function persist() {
    if (!G) return;
    G.H.store({ v: 1, stage: G.stage, items: Object.keys(G.items), letters: G.letters, ms: Math.round(G.ms), done: !!G.done });
  }

  /* ---------------- stage control ---------------- */
  function enterStage(name) {
    leaveStage();
    G.stage = name; G.lastIdle = G.t; G.lastTouch = G.t; G.idleN = 0;
    hudStep(STAGES.indexOf(name), STAGE_OBJ[name]);
    persist();
    if (name === 'gather') enterGather();
    else if (name === 'mend') enterMend();
    else if (name === 'launch') enterLaunch();
    else if (name === 'soar') enterSoar();
    else enterPost();
  }
  function leaveStage() {
    if (G.detachInput) { G.detachInput(); G.detachInput = null; }
    G.stageClean && G.stageClean.forEach(function (f) { try { f(); } catch (e) { } });
    G.stageClean = [];
    G.stageEls.forEach(function (e) { rmLater(e, 500); });
    G.stageEls = [];
    G.cue.classList.remove('on'); G.cueOn = false;
  }
  function stageTrack(fn) { (G.stageClean = G.stageClean || []).push(fn); }

  function ensureRope() {
    if (G.rope) return;
    G.rope = global.HGL7Kite.create({ w: G.w, h: G.h, anchorY: G.anchorY });
    G.rope.onRing = onRing; G.rope.onStar = onStar;
    // Painted kite sprite (scripts/l7-art.py -> HGL7Art.kite), decoded once per page; procedural kite until it loads.
    if (global.HGL7Art && global.HGL7Art.image) {
      try { if (!kiteImg) kiteImg = global.HGL7Art.image('kite'); G.rope.setSprite(kiteImg); } catch (e) { }
    }
  }
  function placeKittensAtAnchor() {
    if (!G || !G.kit1) return;
    var ax = G.w / 2, ay = G.anchorY;
    G.kit1.style.left = (ax - 62 * G.k) + 'px'; G.kit1.style.top = (ay - 6 * G.k) + 'px';
    G.kit2.style.left = (ax + 34 * G.k) + 'px'; G.kit2.style.top = (ay - 2 * G.k) + 'px';
  }
  function kittensHold() {
    G.kit1.className = 'l7-kitten k1 hold'; G.kit2.className = 'l7-kitten k2 hold';
    G.kit1.style.display = ''; G.kit2.style.display = '';
    placeKittensAtAnchor();
  }

  /* ---- 1. 拾鸢 ---- */
  function enterGather() {
    var box = mk('div', 'l7-meadow', G.layer); G.stageEls.push(box);
    G.kit1.className = 'l7-kitten k1'; G.kit2.style.display = 'none';
    G.kit1.style.left = '50%'; G.kit1.style.top = '82%';
    ITEMS.forEach(function (it) {
      if (G.items[it.id]) return;
      var b = mk('button', 'l7-item l7-glow', box, it.svg + '<span class="l7-item-tag">' + it.label + '</span>');
      b.type = 'button'; b.style.left = (it.x * 100) + '%'; b.style.top = (it.y * 100) + '%';
      b.setAttribute('aria-label', it.label); b.setAttribute('data-id', it.id);
      track(bindTap(b, function () { pick(it, b); }));
    });
    hudCount(Object.keys(G.items).length + '/3');
    hint('点一点发光的东西，帮小猫找回风筝的零件', 4200);
  }
  function pick(it, b) {
    if (!G || G.stage !== 'gather' || b._got) return; b._got = true;
    G.items[it.id] = true; b.classList.add('got');
    if (global.GardenTelemetry && global.GardenTelemetry.trackFirstInteraction) global.GardenTelemetry.trackFirstInteraction(7, 'l7_part_' + it.id);
    G.H.sfx('pickup'); sparkle(it.x * G.w, it.y * G.h);
    var n = Object.keys(G.items).length; hudCount(n + '/3'); persist();
    G.kit1.classList.remove('bob');
    if (n >= 3) { hint('三样都找到啦！', 1800); later(function () { enterStage('mend'); }, 1100); }
  }
  function idleGather() {
    var best = null, bd = 1e12, kx = parseFloat(G.kit1.style.left) / 100, ky = parseFloat(G.kit1.style.top) / 100;
    ITEMS.forEach(function (it) {
      if (G.items[it.id]) return;
      var d = (it.x - kx) * (it.x - kx) + (it.y - ky) * (it.y - ky);
      if (d < bd) { bd = d; best = it; }
    });
    if (!best) return;
    G.kit1.style.left = (best.x * 100 - 9) + '%'; G.kit1.style.top = (best.y * 100 + 4) + '%';
    G.kit1.classList.add('bob'); hint('小猫在那边发现了什么……', 3000);
  }

  /* ---- 2. 补鸢 ---- */
  function enterMend() {
    var box = mk('div', 'l7-mend', G.layer); G.stageEls.push(box);
    G.kit1.className = 'l7-kitten k1'; G.kit1.style.left = '14%'; G.kit1.style.top = '84%';
    var frame = mk('div', 'l7-frame', box, SVG_FRAME);
    var paper = mk('div', 'l7-paper l7-glow', box, SVG_PAPER);
    var bow = mk('button', 'l7-bow', box, SVG_RIBBON); bow.type = 'button'; bow.setAttribute('aria-label', '系彩带');
    G.mend = { box: box, frame: frame, paper: paper, bow: bow, px: G.w * 0.26, py: G.h * 0.72, ox: 0, oy: 0, snapped: false, tied: false };
    setPaper(G.mend.px, G.mend.py);
    G.detachInput = bindDrag(paper, {
      down: function (cx, cy) { var p = loc(cx, cy); G.mend.ox = G.mend.px - p.x; G.mend.oy = G.mend.py - p.y; paper.classList.remove('nudge', 'glide'); paper.classList.add('drag'); },
      move: function (cx, cy) { if (G.mend.snapped) return; var p = loc(cx, cy); setPaper(p.x + G.mend.ox, p.y + G.mend.oy); },
      up: function () {
        paper.classList.remove('drag'); if (G.mend.snapped) return;
        var c = frameCenter(); var dx = G.mend.px - c.x, dy = G.mend.py - c.y;
        if (dx * dx + dy * dy <= 60 * 60) snapPaper();           // snap within ~60 px
      }
    });
    stageTrack(bindTap(bow, function () { tieRibbon(); }));
    hint('把宣纸拖到竹骨上', 4200);
  }
  function setPaper(x, y) { G.mend.px = x; G.mend.py = y; G.mend.paper.style.left = x + 'px'; G.mend.paper.style.top = y + 'px'; }
  function frameCenter() { var r = G.mend.frame.getBoundingClientRect(); return loc(r.left + r.width / 2, r.top + r.height / 2); }
  function snapPaper() {
    if (G.mend.snapped) return; G.mend.snapped = true;
    var c = frameCenter(); setPaper(c.x, c.y);
    G.mend.paper.classList.add('snapped');
    var bl = mk('div', 'l7-bloom', G.layer); bl.style.left = c.x + 'px'; bl.style.top = c.y + 'px';
    var id = setTimeout(function () { if (bl.parentNode) bl.parentNode.removeChild(bl); }, 1400); G.timers.push(id);
    G.H.sfx('snap');
    var fr = G.mend.frame.getBoundingClientRect(), tp = loc(fr.left + fr.width / 2, fr.bottom);
    G.mend.bow.style.left = tp.x + 'px'; G.mend.bow.style.top = (tp.y + 18 * G.k) + 'px';
    G.mend.bow.classList.add('ready');
    hint('点一点风筝尾巴，系上彩带', 4200); G.lastIdle = G.t;
  }
  function tieRibbon() {
    if (!G.mend || !G.mend.snapped || G.mend.tied) return; G.mend.tied = true;
    G.mend.bow.classList.add('tied'); G.H.sfx('tie');
    var c = frameCenter(); burst(c.x, c.y, 10);
    hint('风筝补好啦！', 1800);
    later(function () { enterStage('launch'); }, 1100);
  }
  function idleMend() {
    if (!G.mend) return;
    if (!G.mend.snapped) {
      if (G.idleN < 2) { G.mend.paper.classList.add('nudge'); hint('试试把宣纸拖到竹骨上', 3000); }
      else { G.mend.paper.classList.add('glide'); var c = frameCenter(); setPaper(c.x, c.y); later(snapPaper, 700); }   // assist
    } else if (!G.mend.tied) {
      G.mend.bow.classList.add('nudge'); hint('点一点尾巴，系上彩带', 3000);
      if (G.idleN >= 3) tieRibbon();                                                                                  // assist
    }
  }

  /* ---- 3. 起鸢 ---- */
  function enterLaunch() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY); G.rope.reset();
    G.tries = 0; G.windT0 = G.t / 1000; G.holdStart = 0; G.swiped = false; G.launchedOk = false;
    kittensHold(); hudCount('');
    G.detachInput = bindDrag(G.layer, {
      down: function (cx, cy) {
        G.holdStart = G.t; G.hy = cy; G.swiped = false;
        var p = loc(cx, cy); G.holdRing.style.left = p.x + 'px'; G.holdRing.style.top = p.y + 'px'; G.holdRing.classList.add('on');
      },
      move: function (cx, cy) {
        var p = loc(cx, cy); G.holdRing.style.left = p.x + 'px'; G.holdRing.style.top = p.y + 'px';
        if (G.swiped || G.launchedOk || !G.holdStart) return;
        if (G.hy - cy > 56) {
          G.swiped = true;
          if (G.t - G.holdStart < 250) hint('先按住，再向上划哦', 2400); else attemptLaunch();
        }
      },
      up: function () { G.holdRing.classList.remove('on'); G.holdStart = 0; }
    });
    hint('按住屏幕，等风来；蒲公英飞得最快时向上一划', 5200);
  }
  function attemptLaunch() {
    G.tries++;
    var ok = windOpen(G.t / 1000 - G.windT0) || G.tries >= 3;      // 3rd try always succeeds
    if (ok) {
      G.launchedOk = true; G.rope.setGust(0.7); G.rope.setWind(0.3); G.rope.launch(980);
      G.H.sfx('whoosh'); burst(G.w * 0.5, G.anchorY - 40 * G.k, 14); hint('风筝飞起来了！', 2000);
      G.holdRing.classList.remove('on');
      later(function () { enterStage('soar'); }, 1200);
    } else {
      G.H.sfx('flutter'); G.rope.hop(240);
      hint(G.tries === 1 ? '风还没到最大呢，看看蒲公英种子～' : '再等一阵风，最大时再向上划', 2600);
    }
  }
  function idleLaunch() { hint('按住屏幕，等风来；风最大时向上一划', 3600); }

  /* ---- 4. 乘风 ---- */
  function enterSoar() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY);
    if (!G.rope.launched) { G.rope.reset(); G.rope.launch(980); }
    G.rope.setStar(null);
    kittensHold();
    G.rope.setRings(RINGS); G.ringsHit = 0; buildRingEls(); buildStarEl(false);
    G.detachInput = G.rope.attachInput(G.layer);
    G.lastProgress = G.t; G.assist = 0;
    hudCount('光环 0/' + RINGS.length);
    hint('左右拖动控制方向，按住可以放线', 4600);
  }
  function buildRingEls() {
    clearRingEls();
    G.rope.getRings().forEach(function (r, i) {
      var e = mk('div', 'l7-ring' + (i === 0 ? ' next' : ''), G.layer);
      G.ringEls.push(e);
    });
    layoutRingEls();
  }
  function layoutRingEls() {
    if (!G.rope) return;
    var rs = G.rope.getRings(), i, e, r;
    for (i = 0; i < G.ringEls.length && i < rs.length; i++) {
      e = G.ringEls[i]; r = rs[i];
      e.style.left = r.x + 'px'; e.style.top = r.y + 'px'; e.style.width = (r.r * 2) + 'px'; e.style.height = (r.r * 2) + 'px';
    }
    var st = G.rope.getStar();
    if (st && G.starEl) { G.starEl.style.left = st.x + 'px'; G.starEl.style.top = st.y + 'px'; G.starEl.style.width = (st.r * 1.7) + 'px'; G.starEl.style.height = (st.r * 1.7) + 'px'; }
  }
  function clearRingEls() { G.ringEls.forEach(function (e) { rmLater(e, 600); }); G.ringEls = []; }
  function buildStarEl(on) {
    if (!G.starEl) G.starEl = mk('div', 'l7-star', G.layer, '<b></b>');
    G.starEl.className = 'l7-star ' + (on ? 'on' : 'dim');
    if (!on) { G.starEl.style.left = (G.w * 0.5) + 'px'; G.starEl.style.top = (G.h * 0.09) + 'px'; G.starEl.style.width = (64 * G.k) + 'px'; G.starEl.style.height = (64 * G.k) + 'px'; }
  }
  function onRing(i) {
    if (!G || G.stage !== 'soar') return;
    var e = G.ringEls[i]; if (e) { e.classList.remove('next'); e.classList.add('hit'); }
    G.ringsHit++; G.H.sfx('ring'); G.lastProgress = G.t; G.assist = 0;
    var rs = G.rope.getRings(), j; for (j = 0; j < rs.length; j++) if (!rs[j].hit) { if (G.ringEls[j]) G.ringEls[j].classList.add('next'); break; }
    hudCount('光环 ' + G.ringsHit + '/' + RINGS.length); persist();
    if (G.ringsHit >= RINGS.length) { hint('太棒了，星星亮起来了！', 2200); later(function () { enterStage('post'); }, 1000); }
  }

  /* ---- 5. 寄信 ---- */
  function enterPost() {
    ensureRope(); G.rope.resize(G.w, G.h, G.anchorY);
    if (!G.rope.launched) { G.rope.reset(); G.rope.launch(980); }
    G.rope.setRings([]); clearRingEls(); kittensHold();
    G.rope.setStar(STARS[Math.min(G.letters, 2)]); buildStarEl(true); layoutRingEls();
    G.detachInput = G.rope.attachInput(G.layer);
    G.lastProgress = G.t; G.assist = 0;
    hudCount('信 ' + G.letters + '/3');
    hint('把信带给最亮的那颗星 · ' + LETTER_NAMES[Math.min(G.letters, 2)], 4600);
  }
  function onStar(star) {
    if (!G || G.stage !== 'post') return;
    G.letters++; G.lastProgress = G.t; G.assist = 0; G.H.sfx('letter');
    hudCount('信 ' + G.letters + '/3'); persist();
    var l = mk('div', 'l7-letter', G.layer, '<span>' + LETTER_NAMES[G.letters - 1] + '</span>');
    l.style.left = star.x + 'px'; l.style.top = star.y + 'px';
    var id = setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, 2200); G.timers.push(id);
    burst(star.x, star.y, 12);
    if (G.letters >= 3) { finish(); return; }
    G.starEl.className = 'l7-star dim';
    hint('第 ' + G.letters + ' 封信寄出去了', 2200);
    later(function () { G.rope.setStar(STARS[G.letters]); G.starEl.className = 'l7-star on'; layoutRingEls(); hint(LETTER_NAMES[G.letters], 3000); }, 1500);
  }
  function finish() {
    if (G.done) return; G.done = true;
    var summary = { ms: Math.round(G.ms), letters: 3, total: 3 };
    persist(); G.H.sfx('letter');
    hint('风记得每一封信。', 3400);
    later(function () { G.H.finish(summary); }, 1900);
  }

  /* ---------------- frame loop ---------------- */
  function idleFire() {
    if (G.stage === 'gather') idleGather();
    else if (G.stage === 'mend') idleMend();
    else if (G.stage === 'launch') idleLaunch();
    else hint(G.stage === 'soar' ? '左右拖动控制方向，按住可以放线' : '把风筝飞到最亮的星星上', 3200);
  }

  function loop(ts) {
    if (!G) return;
    G.raf = requestAnimationFrame(loop);
    var now = ts || nowMs(), dt = Math.min(0.1, (now - G.last) / 1000); G.last = now;
    if (D.hidden) return;
    G.t += dt * 1000; G.ms += dt * 1000;
    update(dt); draw();
    if (!G.done && G.t - G.lastTouch > 10000 && G.t - G.lastIdle > 10000) { G.lastIdle = G.t; G.idleN++; idleFire(); }
  }

  function update(dt) {
    var t = G.t / 1000, g, rope = G.rope;
    if (G.stage === 'launch') {
      g = gustAt(t - G.windT0); updateSeeds(dt, g);
      var open = windOpen(t - G.windT0) && !G.launchedOk;
      if (open !== G.cueOn) { G.cueOn = open; G.cue.classList.toggle('on', open); }
      if (rope) { rope.setGust(G.launchedOk ? 0.7 : 0.15); rope.update(dt); }
      musicWind(g);
    } else if (G.stage === 'soar' || G.stage === 'post') {
      g = 0.62 + 0.22 * Math.sin(t * 0.9) + 0.08 * Math.sin(t * 2.3);
      rope.setGust(g); rope.setWind(0.45 * Math.sin(t * 0.37));
      var since = G.t - G.lastProgress, a = since > 8000 ? clamp((since - 8000) / 4000, 0, 1) : 0;   // assist after 8 s w/o progress
      if (a > 0 && G.assist === 0) hint('小猫轻轻托了风筝一把', 2600);
      G.assist = a; rope.setAssist(a); rope.update(dt);
      updateSeeds(dt, g); musicWind(g);
      var st = rope.getStar();
      if (G.stage === 'post' && st && G.starEl) G.starEl.style.setProperty('--p', st.progress.toFixed(2));
    }
  }
  function musicWind(g) { if (G.t - G.windMusicAt > 120) { G.windMusicAt = G.t; G.H.music('setWind', g); } }

  function draw() {
    var ctx = G.ctx; ctx.clearRect(0, 0, G.w, G.h);
    if (G.stage === 'launch' || G.stage === 'soar' || G.stage === 'post') {
      drawSeeds(ctx, G.stage === 'launch' ? 0.9 : 0.45);
      if (G.rope) G.rope.draw(ctx);
    }
  }

  global.HGL7Spring = {
    start: start,
    teardown: teardown,
    getState: function () { return G ? { stage: G.stage, ms: Math.round(G.ms), letters: G.letters, rings: G.ringsHit, items: Object.keys(G.items), assist: +G.assist.toFixed(2), kite: G.rope ? G.rope.getState() : null } : null; }
  };
})(window);

/* =====================================================================
 * l7-host.js — glue between the L7 modules and the hg-l6 game shell.
 * (Added file; it was not on the original list but the music/sfx/film
 *  hand-off needs one home.)
 *
 *  - WebAudio engine for l7-bgm (loop), l7-wind (loop, gain follows gust),
 *    l7-clear (one-shot). Audio data comes from window.HGL7AudioData
 *    (scripts/l7-music.py --data-js). Context is created lazily and resumed
 *    on the first touch (QQ/iOS autoplay rule). Decoding uses atob, no fetch.
 *  - Synth SFX (no assets): pickup snap tie whoosh flutter ring letter chime.
 *  - enter(api) mounts the chapter; on completion it marks the save, plays the
 *    clear film, then the holographic card, then exits.
 *
 *  api = { root, save:{get,set}, muteHostMusic(bool), markCleared(summary), afterSave(cb),
 *          showCard(id, done), exit() }   (all optional; wired by scripts/l7-chapter-v97.py
 *          inside GardenJourney: save -> journey S.spring + save(), card -> __holoCards.reveal(7))
 *  The game's own audio graph is reused when it exists (GardenAudio.context(): one unlocked
 *  context on iOS/QQ), and the player's 音乐 / 音效 switches and ?mute=1 are respected.
 * ===================================================================== */
(function (global) {
  'use strict';

  var AC = global.AudioContext || global.webkitAudioContext;
  var ctx = null, master = null, wanted = null, src = {}, windG = null, bufs = {}, loading = {}, noiseBuf = null, apiRef = null;

  var MUTED = /[?&]mute=1(?:&|$)/.test(location.search);
  function GA() { return global.GardenAudio || null; }
  function musicOn() { var g = GA(); return !MUTED && (!g || !g.isMusicOn || g.isMusicOn()); }
  function sfxOn() { var g = GA(); return !MUTED && (!g || !g.isSfxOn || g.isSfxOn()); }
  function ensure() {
    if (ctx) return ctx;
    var g = GA(), shared = null;
    try { shared = g && g.context ? g.context() : null; } catch (e) { shared = null; }
    if (shared) ctx = shared;
    else {
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    return ctx;
  }
  function b64ToBuf(uri) {
    var bin = atob(uri.split(',')[1]), n = bin.length, u = new Uint8Array(n), i;
    for (i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function load(key, cb) {
    var d = global.HGL7AudioData;
    if (bufs[key]) { cb(bufs[key]); return; }
    if (!d || !d[key] || !ensure()) return;
    if (loading[key]) { loading[key].push(cb); return; }
    loading[key] = [cb];
    var done = function (b) { bufs[key] = b; var q = loading[key]; loading[key] = null; for (var i = 0; i < q.length; i++) q[i](b); };
    var fail = function () { loading[key] = null; };
    var srcVal = d[key];
    try {
      if (typeof srcVal === 'string' && srcVal.indexOf('data:') === 0) {
        ctx.decodeAudioData(b64ToBuf(srcVal), done, fail);
      } else if (typeof srcVal === 'string' && global.fetch) {
        global.fetch(srcVal).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.arrayBuffer();
        }).then(function (ab) {
          ctx.decodeAudioData(ab, done, fail);
        }).catch(fail);
      } else { fail(); }
    } catch (e) { fail(); }
  }
  function running() { return ctx && ctx.state === 'running'; }
  function resume(cb) {
    if (!ensure()) return;
    var check = function () { if (running() && cb) { var f = cb; cb = null; f(); } };
    try { var p = ctx.resume(); if (p && p.then) p.then(check, function () { }); } catch (e) { }
    check();
  }

  /* ---- music ---- */
  function fadeOut(key, tau) {
    var o = src[key]; if (!o) return; delete src[key];
    try { o.g.gain.setTargetAtTime(0, ctx.currentTime, tau || 0.4); } catch (e) { }
    setTimeout(function () { try { o.s.stop(); } catch (e) { } }, 2500);
    if (key === 'wind') windG = null;
  }
  function startLoop(key, vol, tau, loopSec) {
    if (src[key]) return;
    load(key, function (buf) {
      if (src[key] || !wanted || wanted === 'l7-clear') return;
      var s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = Math.min(buf.duration, loopSec || buf.duration);
      g.gain.value = 0; s.connect(g); g.connect(master); s.start(0);
      g.gain.setTargetAtTime(vol, ctx.currentTime, tau);
      src[key] = { s: s, g: g };
      if (key === 'wind') windG = g;
    });
  }
  function startClear() {
    fadeOut('bgm', 0.5); fadeOut('wind', 0.5);
    if (src.clear) return;
    load('clear', function (buf) {
      if (wanted !== 'l7-clear' || src.clear) return;
      var s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; g.gain.value = 0.95; s.connect(g); g.connect(master); s.start(0);
      src.clear = { s: s, g: g };
    });
  }
  var meta = function () { return (global.HGL7AudioData && global.HGL7AudioData.meta) || {}; };

  var music = {
    play: function (name) {
      wanted = name; if (!musicOn() || !ensure()) return;
      resume(function () {
        if (wanted !== name) return;
        if (name === 'l7-clear') startClear();
        else {
          var m = meta();
          startLoop('bgm', 0.8, 0.8, m.bgm && m.bgm.loopSec);
          startLoop('wind', 0.03, 0.5, m.wind && m.wind.loopSec);
        }
      });
    },
    stop: function () {
      wanted = null; if (!ctx) return;
      fadeOut('bgm', 0.5); fadeOut('wind', 0.4); fadeOut('clear', 0.5);
    },
    setWind: function (g) {                                   // gust 0..1 -> wind-bed gain
      if (windG && ctx) { try { windG.gain.setTargetAtTime(0.03 + 0.42 * g * g, ctx.currentTime, 0.25); } catch (e) { } }
    }
  };

  /* ---- synth sfx ---- */
  function tone(f, t0, dur, type, gain) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + t0;
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(f0, f1, dur, gain) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
    s.buffer = noiseBuf; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  var CHIME = [1174.66, 1479.98, 1760.0];
  var SFX = {
    pickup: function () { tone(880, 0, 0.18, 'sine', 0.18); tone(1320, 0.08, 0.25, 'sine', 0.14); },
    snap: function () { tone(660, 0, 0.12, 'triangle', 0.2); tone(990, 0.05, 0.3, 'sine', 0.12); },
    tie: function () { tone(784, 0, 0.15, 'sine', 0.16); tone(1047, 0.1, 0.3, 'sine', 0.16); },
    whoosh: function () { noise(300, 2200, 0.9, 0.25); },
    flutter: function () { noise(200, 500, 0.25, 0.12); },
    ring: function () { tone(1174.66, 0, 0.9, 'sine', 0.18); tone(1760, 0, 0.6, 'sine', 0.08); },
    letter: function () { var f = [587.33, 739.99, 880, 1174.66], i; for (i = 0; i < 4; i++) tone(f[i], i * 0.09, 0.5, 'sine', 0.14); },
    chime: function (i) { var f = CHIME[(i || 0) % 3]; tone(f, 0, 1.8, 'sine', 0.2); tone(f * 2.76, 0, 0.8, 'sine', 0.05); }
  };
  var sfx = { play: function (name, i) { if (!sfxOn() || !running() || !SFX[name]) return; try { SFX[name](i); } catch (e) { } } };

  function unlock() {
    if (!ensure()) return;
    try { var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { }
    resume(function () { if (wanted) music.play(wanted); });
  }
  document.addEventListener('visibilitychange', function () {
    if (!ctx || (GA() && ctx === GA().context())) return;      // the shared context is suspended by the game itself
    try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch (e) { }
  });

  /* ---- the island's own music steps aside while level 7 plays ---- */
  var hostWrapped = false, hostQuiet = false;
  function quietHost(on) {
    var g = GA(); if (!g) return;
    if (!hostWrapped && g.startMusic && g.setMusic) {
      hostWrapped = true;
      var start0 = g.startMusic, set0 = g.setMusic;
      g.startMusic = function () { if (hostQuiet) return; return start0.apply(g, arguments); };
      g.setMusic = function (v) {
        var out = set0.apply(g, arguments);
        if (hostQuiet) { try { g.stopMusic(); } catch (e) { } if (v && wanted) music.play(wanted); else if (!v) { var w = wanted; music.stop(); wanted = w; } }
        return out;
      };
    }
    hostQuiet = !!on;
    try { if (on) g.stopMusic(); else if (g.isMusicOn && g.isMusicOn()) g.startMusic(); } catch (e) { }
  }

  /* ---- level flow ---- */
  /* ---- holo card face: the film's last wide shot, painted from the chapter art (360x504, like a film still) ---- */
  function paintFace() {
    try {
      var W = 360, H = 504, c = document.createElement('canvas'); c.width = W; c.height = H;
      var g = c.getContext('2d'), i, gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#2a2f6b'); gr.addColorStop(0.42, '#7b5aa6'); gr.addColorStop(0.74, '#f0a1a8'); gr.addColorStop(1, '#ffd7a8');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      var rnd = 7; function r() { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; }
      g.fillStyle = 'rgba(255,250,232,.8)';
      for (i = 0; i < 40; i++) { var sx = r() * W, sy = r() * H * 0.45; g.beginPath(); g.arc(sx, sy, 0.6 + r() * 1.3, 0, 6.283); g.fill(); }
      var st = g.createRadialGradient(262, 78, 2, 262, 78, 60);                   // the first star
      st.addColorStop(0, 'rgba(255,251,232,1)'); st.addColorStop(0.25, 'rgba(255,236,180,.75)'); st.addColorStop(1, 'rgba(255,236,180,0)');
      g.fillStyle = st; g.beginPath(); g.arc(262, 78, 60, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(255,246,227,.85)'; g.lineWidth = 1.6; g.beginPath();   // the string, from the meadow to the kite
      g.moveTo(178, 470); g.quadraticCurveTo(110, 360, 150, 262); g.stroke();
      var img = null; try { img = global.HGL7Art && global.HGL7Art._cache && global.HGL7Art._cache.kite ? global.HGL7Art._cache.kite : (global.HGL7Art && global.HGL7Art.image ? global.HGL7Art.image('kite') : null); } catch (e) { img = null; }
      if (img && img.complete && img.naturalWidth) g.drawImage(img, 92, 120, 120, 147);
      else { g.fillStyle = '#f6a58f'; g.beginPath(); g.moveTo(152, 130); g.lineTo(196, 190); g.lineTo(152, 262); g.lineTo(108, 190); g.closePath(); g.fill(); }
      g.fillStyle = 'rgba(70,90,60,.85)';                                         // long grass
      for (i = 0; i < 70; i++) { var gx = i * 5.4 - 6, gh = 18 + r() * 26; g.beginPath(); g.moveTo(gx, H); g.quadraticCurveTo(gx + 2, H - gh * 0.6, gx + (r() - 0.5) * 8, H - gh); g.lineTo(gx + 3, H); g.fill(); }
      g.fillStyle = 'rgba(247,182,196,.9)';                                       // petals
      for (i = 0; i < 14; i++) { g.beginPath(); g.ellipse(r() * W, 160 + r() * 300, 4, 2.4, r() * 3, 0, 6.283); g.fill(); }
      return c.toDataURL('image/jpeg', 0.86);
    } catch (e) { return null; }
  }

  var phase = 'idle';                                    // idle | play | film | card
  function enter(a) {
    a = a || {}; apiRef = a; phase = 'play';
    if (global.HGL7Art && global.HGL7Art.image) { try { global.HGL7Art.image('kite'); } catch (e) { } }
    quietHost(true);
    if (a.muteHostMusic) { try { a.muteHostMusic(true); } catch (e) { } }
    var stage = (/[?&]l7stage=(\w+)/.exec(location.search) || [])[1];
    var host = {
      root: a.root, save: a.save, sfx: sfx, music: music, audio: { unlock: unlock },
      onComplete: function (summary) {
        if (apiRef !== a) return;
        if (a.markCleared) { try { a.markCleared(summary); } catch (e) { } }
        global.HGL7Spring.teardown();                                  // removes the layer, stops chapter music
        phase = 'film';
        // Like levels 1-6, the film starts once the completion save is committed (api.afterSave = GardenSaves.afterWrite).
        var go = function () { if (apiRef !== a) return; global.HGL7Cutscene.play({
          root: a.root, summary: summary, host: { music: music, sfx: sfx },
          onDone: function () {
            if (apiRef !== a) return;
            music.stop(); phase = 'card';
            var finish = function () { if (apiRef !== a) return; leave(); if (a.exit) a.exit(summary); };
            if (a.showCard) a.showCard(7, finish); else finish();
          }
        }); };
        if (a.afterSave) { try { a.afterSave(go); } catch (e) { go(); } } else go();
      }
    };
    global.HGL7Spring.start(host, stage ? { stage: stage } : {});
  }
  function leave() {
    try { if (global.HGL7Spring) global.HGL7Spring.teardown(); } catch (e) { }
    try { if (global.HGL7Cutscene) global.HGL7Cutscene.stop(); } catch (e) { }
    music.stop();
    var was = apiRef; apiRef = null; phase = 'idle';
    if (was) quietHost(false);
    if (was && was.muteHostMusic) { try { was.muteHostMusic(false); } catch (e) { } }
  }

  global.HGL7Host = {
    enter: enter, leave: leave, music: music, sfx: sfx, unlock: unlock, paintFace: paintFace,
    active: function () { return !!apiRef; },
    phase: function () { return phase; },
    // true while the clear film or the card hand-off is up (GardenJourney.blocked() treats it as a dialog)
    busy: function () { return !!apiRef && (phase === 'film' || phase === 'card'); },
    state: function () { return { phase: phase, active: !!apiRef, wanted: wanted, playing: Object.keys(src), decoded: Object.keys(bufs), hostQuiet: hostQuiet, ctx: ctx ? ctx.state : null }; }
  };
})(window);
