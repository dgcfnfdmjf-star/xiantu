# 青禾 · 带骨骼的 GLB 最小示例

[中文制作指南和实测输出](../../docs/character-model-guide.md) · [模型](qinghe.glb) · [生成器](generate.py) · [页面](index.html) · [播放逻辑](viewer.js) · [检查脚本](verify.cjs)

## 看动作

保留仓库目录结构，在**仓库根目录**运行以下命令。

```sh
python3 -m http.server 8799 --bind 127.0.0.1
```

打开 <http://127.0.0.1:8799/examples/character-model/>。页面自动循环挥手。点击暂停，把进度拖到一半，应该看到左爪抬起，脚底仍在地面。切到待机后点播放，再打开「显示骨骼」观察头和尾巴。拖动可旋转，滚轮或双指可缩放。

- 预览需要有 WebGL 的浏览器和本地 HTTP 服务，无需安装 Blender 或 npm 包。不要双击 HTML。仓库的 `npm start` 只服务游戏目录。
- 页面只读引用 [仓库内的 Three.js r128、GLTFLoader、OrbitControls](../../games/healing-game/assets/cats/vendor/three-r128/README.txt)，无需 CDN。单独复制示例目录会丢失三个脚本。`qinghe.glb` 自带网格、骨架、贴图和动作，可以单独复制。
- 这里没有游戏入口、存档或网络服务接入。地台和山景只属于测试页。

## 重建与自查

可直接使用已提交的文件。若要改造型或关键帧，在仓库根目录用 Blender 4.3.2 执行下列命令。它会覆盖本目录的 `qinghe.glb`，不会写入游戏资产目录。

```sh
blender -b --factory-startup --python-exit-code 1 --python examples/character-model/generate.py
node examples/character-model/verify.cjs --asset-only
```

应读到 1 个 skin、16 个关节和 `Idle`（2.50 s）、`Wave`（2.00 s）。静态检查只需 Node.js。要验证实际播放，保持 HTTP 服务运行，在另一个终端从仓库根目录执行下列命令。

```sh
npm ci
npx playwright install chromium
node examples/character-model/verify.cjs
```

已有系统 Chromium 时可以跳过浏览器下载，改用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node examples/character-model/verify.cjs`。截图写入被 Git 忽略的 `output/playwright/character-model/`。检查绑定了本例的动作名、骨数、混合权重顶点数和时长。换模型时同步修改预期值及 `viewer.js` 中的动作选择。
