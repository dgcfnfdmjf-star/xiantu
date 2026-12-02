# L2 黑猫（小煤球 / `black-cat.glb`）可复现验证方法与结果

## 背景

PR #101（`5c7cbe3` / `166c5ce`）修正了《暮色浮岛》第二关（L2「抓小猫」）通关过场中黑猫（`CHASER`，actor #2）在 37.0–38.5 s 的坐姿回头跳变及星光猫起步脚掌落地问题。新档正常流程需先在第一关（L1「捕蝴蝶」）累计捕满 `GOAL = 30` 只（30 颗进度点），解锁 L2 后再抱满 `GOAL = 20` 点才会进入 L2 通关过场，导致线上实机难以快速抽查。

本文基于现有存档结构与内置查询参数，整理无需修改游戏源码即可直通 L2 玩法与 L2 过场的验证办法，并给出配套自动化验证脚本 `games/healing-game/tests/l2-blackcat-verify.cjs` 的实测结果。

---

## 存档结构与 L2 解锁判断

经核查 `games/healing-game/src/save-session.js`、`games/healing-game/src/save-guard.js` 及内置 `kittens.js`（源自 `source/healing-game-v5.html`，经 `build.py` 注入 `GardenSaves`）：

1. **存档键列表**（`save-session.js` `KEYS`）：
   - `healingGarden.v3`：花园种花与装饰存档
   - `healingGarden.butterflies.v1`：L1 捕蝶存档（`GOAL = 30`，`{ caught, total, ended }`）
   - `healingGarden.kittens.v1`：L2 寻猫与当前关卡存档（`GOAL = 20`，须为 JSON 对象，且至少含 `total` / `level` / `ended` / `caught` / `companions` 之一；`save-session.js` `decode()` 对字段类型严格校验，且会同步检查 `healingGarden.saveHead.v1` 版本头）
   - `hg_level2_unlocked`：L2 解锁标记，字符串 `'1'` 表示已解锁
   - `healingGarden.journey.v1`：多章节旅程进度（`{ completed: [1, ...], ... }`）

2. **L2 解锁与入口判断**（`kittens.js`）：
   ```js
   var SAVE_KEY = 'healingGarden.kittens.v1', UNLOCK_KEY = 'hg_level2_unlocked';
   function isUnlocked() { return store(UNLOCK_KEY) === '1'; }
   // 初始化时解析 URL 参数 ?level=2：
   var m = /[?&]level=(\d)/.exec(window.location.search), want = m ? +m[1] : S.level;
   if (want === 2 && m) store(UNLOCK_KEY, '1');
   setLevel(... (want === 2 && isUnlocked() ? 2 : 1), false);
   ```

3. **黑猫生成保证**（`kittens.js` `pickKind()`）：
   - 5 种常见猫（`orange` / `calico` / `black` / `white` / `tabby`）按场上数量最少优先抽取，桌面端同屏 8 只、手机端 6 只（最多 1 只稀有 `glow`），因此进入 L2 必定刷出至少 1 只黑猫 `black` 并加载 `cats/black-cat.glb`。

---

## 三种最干净的直通办法（零源码改动，线上与本地通用）

### 方法 A：URL 参数 `?level=2` 直通 L2 玩法（推荐用于实机快速验收）

- 直接访问 `<入口 URL>?level=2`（例如线上地址后拼接 `?level=2`），点击开始即可。
- 效果：自动写入 `hg_level2_unlocked = '1'` 并直接切到 L2，绕过 L1 的 30 次捕蝶门槛，且不会触发 `save-session.js` 任何损坏/冲突提示。

### 方法 B：合成 `localStorage` 存档注入（推荐用于测 L2 存档恢复与第 20 抱触发过场）

在浏览器控制台（或 Playwright `addInitScript`）写入符合 `save-session.js` 校验规则的测试存档后刷新页面：

```js
localStorage.setItem('hg_level2_unlocked', '1');
localStorage.setItem('healingGarden.butterflies.v1', JSON.stringify({
  caught: { monarch: 30 }, total: 30, ended: true
}));
localStorage.setItem('healingGarden.kittens.v1', JSON.stringify({
  level: 2, total: 19, ended: false, caught: { black: 2 }, companions: {}
}));
localStorage.setItem('healingGarden.journey.v1', JSON.stringify({
  completed: [1]
}));
```

- `total: 19` 可让下一次抱猫直接达到 `GOAL = 20` 并触发真实通关过场（若要屏蔽过场保留 7 s 卡片，可附加 `?l2cutscene=0`）。
- 若在已有存档的浏览器里手动注入，请同时删除 `healingGarden.saveHead.v1` 或使用全新隐私窗口，避免跨标签修订号冲突。

### 方法 C：URL 参数 `?cutscene=1` / `?cutscene=1&mute=1` 直通过场动画（直接验证 PR #101 黑猫回头）

- 访问 `<入口 URL>?cutscene=1`（或静音自动起播 `<入口 URL>?cutscene=1&mute=1`），无需任何存档即可直接启动 60 秒 L2 通关过场，第 37.0–38.5 s 即可实机观察黑猫（actor #2）坐姿平滑回头。

---

## 自动化验证脚本与复现命令

脚本位置：`games/healing-game/tests/l2-blackcat-verify.cjs`（复用 `l2-cutscene-browser.cjs` 的本地静态 HTTP 服务器 + Playwright Chromium 无头渲染模式，屏蔽外链请求，诊断产物输出到被 git 忽略的 `output/playwright/l2-blackcat/`）。

执行命令：

```bash
python3 games/healing-game/scripts/build.py
NODE_PATH=~/workspace/goals/rainy-hangar-fps-and-mech-kitten/repo/fps/node_modules \
  node games/healing-game/tests/l2-blackcat-verify.cjs
```

脚本验证三组场景，并对每组黑猫 GLB 网格做 **3D 网格可见性断言** 与 **显示/隐藏前后截图 bbox 像素差分断言**（确认 `black-cat.glb` 在 WebGL 帧缓冲中真实绘制出非空暗色毛皮像素，而非退化或回退到程序化几何体）：

1. **`urlDirect`**：空存档访问 `?level=2`（桌面 1200×900），断言标题为 `暮色浮岛 · 雪灯归林 V9.6`、`hg_level2_unlocked === '1'`、`cats/black-cat.glb` HTTP 200 加载、`innerVisible === false`（已替换程序化兜底）、GLB 网格可见且像素差分通过。
2. **`saveInjection`**：通过 `localStorage` 注入合成存档（手机 390×844），断言 `GardenSaves.message() === ''`、`healingGarden.kittens.v1` 状态为 `loaded`、无关存档 `xiantu_save` 未被改动、L2 进度 `total === 19`、黑猫 GLB 网格与像素渲染正常。
3. **`cutscenePR101`**：访问 `?cutscene=1&mute=1`（手机 390×844），断言 7 位过场演员就位、黑猫（actor #2）挂载 `BlenderCatVisual`（隐藏程序化 `inner`）且在 `t = 37.75 s` 渲染出真实像素，并按 60 Hz 采样 `t = 37.0–38.5 s`（91 帧）验证 PR #101 约束：全程保持坐姿且 `(x, z)` 不位移、累计转身 `> 150°`、单帧最大转角 `< 4°`、第 10 帧头部先于胸腔转向（`headLead > 4°` 且 `torso < 1°`）。

---

## 实测结果（2026-12-02，V9.6 工作构建）

命令退出码：`0`（`"pass": true`，0 `pageerror`，0 外链请求）。原始报告保存于 `output/playwright/l2-blackcat/report.json`。

| 场景 | 视口 | 标题 / 状态 | `black-cat.glb` 网格 | 屏幕投影框 (px) | 显隐像素差分 (`diffPixels` / `darkCatPixels` / `maxDelta`) | 关键截图（`output/playwright/l2-blackcat/`） |
| --- | --- | --- | --- | --- | --- | --- |
| 1. `?level=2` 空档直通 | 1200×900 | `暮色浮岛 · 雪灯归林 V9.6`；`unlockFlag='1'`；`saveNotice=''`；GLB `268,164 B` | 6 Mesh（2 SkinnedMesh），5039 顶点，`worldVisible=true`，`innerVisible=false`，`Y∈[0.304, 1.211]` | `39.3 × 62.8`（`[496.5, 370.2]–[535.8, 433.0]`） | `1742` / `1264` / `224` | `l2-url-direct-blackcat.png` |
| 2. `localStorage` 存档注入 | 390×844 | `level=2, total=19`；`catSlotStatus.state='loaded'`；`saveMessage=''`；`xiantu_save` 完好 | 6 Mesh（2 SkinnedMesh），5039 顶点，`worldVisible=true`，`innerVisible=false` | `16.5 × 26.7`（`[167.2, 339.7]–[183.7, 366.3]`） | `816` / `233` / `222` | `l2-save-inject-phone-blackcat.png` |
| 3. `?cutscene=1&mute=1`（PR #101） | 390×844 | 7 演员；actor #2 `hasVisual=true` | 5 Mesh（2 SkinnedMesh），4904 顶点，`worldVisible=true`，`innerVisible=false` | `48.6 × 89.8`（`[158.2, 416.1]–[206.8, 505.9]`） | `2375` / `2086` / `210`（`t=37.75 s`） | `l2-cutscene-blackcat-t37.png`、`t37_75.png`、`t38_5.png`、`t40.png` |

PR #101 黑猫坐姿回头 60 Hz 实测读数（`t = 37.0–38.5 s`，91 帧）：
- `seatedAll`: `true`（坐姿稳定，岛面坐标 `(x, z)` 无偏移）
- `totalTurnDeg`: `173.23°`（阈值 `> 150°`）
- `peakStepDeg`: `3.247°/frame`（阈值 `< 4°/frame`）
- `headLeadAtFrame10Deg`: `8.15°`（阈值 `> 4°`），同期 `torsoAtFrame10Deg`: `0.668°`（阈值 `< 1°`）

结论：黑猫 `black-cat.glb` 在当前 V9.6 构建的 L2 常规玩法与 L2 通关过场中均加载正常、网格完整可见、像素渲染清晰，且 PR #101 的黑猫坐姿平滑回头修复验证通过。
