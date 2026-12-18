四种 Blender 站姿猫 · 暮色浮岛 V9.7
====================================
橘猫、三花猫、小煤球和狸花猫共用 26 骨主骨架。每只 5,424 个三角面，
四只 GLB 共 777,244 字节。沿 +Z 前进，+Y 向上，地面为原点。
查看页可切换毛色、坐姿与 Walk。游戏按实际移动距离驱动步频。

每个毛色的交付文件
------------------
{orange,calico,black,tabby}-cat.glb          内嵌毛色、和虹膜贴图
{orange,calico,black,tabby}-cat.blend        Blender 场景与打包纹理
{orange,calico,black,tabby}-cat-preview.png  实际 Blender 站姿渲染
{orange,calico,black,tabby}-cat-metrics.json 构建时记录的面数、尺寸、大小和 SHA-256
../../scripts/cat-stand/build.py          当前幼猫造型、骨架和 Walk 构建入口
../../scripts/cat-stand/coat.py           配色烘焙与 UV 松弛
update-preview.py                        将四个 GLB 同步为查看页内嵌快照
build-cats.py / build-orange-cat.py      历史 V9.5 静态建模入口
preview-cat-orange.html                   四猫独立 Three.js 查看页（保留原文件名）
vendor/three-r128/                        固定版本依赖及 MIT 许可

复建及检查
----------
完整复建流程和体型参数见 ../../docs/cat-stand/N5.md。同机位前后对比见
../../docs/cat-stand/N4.md。Blender 的 −2 帧为站姿，−1 帧为坐姿，0 至
47 帧为行走循环。体型键烘入各 GLB，坐下使用 Seat。模型、贴图和打包
预览各自独立，更新 GLB 后运行 update-preview.py 和游戏 scripts/build.py。
旧 scripts/cat-walk/ 目录保留压缩工具与历史坐姿流程。请勿用旧建模入口
覆盖站姿模型。walk-preview/、walk-candidate/ 保留以前的版本。

验证（仓库根目录）
------------------
  node games/healing-game/assets/cats/tests/cat-walk-assets.cjs
  node games/healing-game/tests/cat-walk-browser.cjs
  node games/healing-game/tests/cat-gait-browser.cjs
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node games/healing-game/assets/cats/tests/preview-cat-orange.cjs
覆盖四种 GLB 的内嵌资源/面数、导出后毛皮 UV 重叠、查看页快照一致性、
实际旋转/缩放、切换与异步竞态、失败回退、
桌面和手机横竖屏、空闲/后台渲染、上下文恢复以及资源释放。
截图和报告写入忽略目录 output/playwright/cat-variants/。
游戏交互与网络加载测试另见 ../../tests/cat-models-browser.cjs 和
../../tests/cat-models-performance.cjs。浏览器触屏模拟不代表真机帧率。
