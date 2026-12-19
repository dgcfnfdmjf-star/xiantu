# 暮色浮岛 · 幼猫 B 档

![四只猫在游戏内使用中档毛发的坐姿](09-family.webp)

## 同机位对照

左列取自上一版站姿分支的 `009eebe`，右列取自本版。两版使用相同的正交相机、光照、坐标和动作时刻。图 01 至 09 由第二章载入实际模型后单独取景。图 10 保留完整游戏界面。

| 上一版 | 幼猫 B 档 |
| --- | --- |
| ![01 狸花正面旧版](01-before.webp) | ![02 狸花正面新版](02-tabby.webp) |
| ![06 狸花步态四分之一处旧版](06-before-walk.webp) | ![07 狸花步态四分之一处新版](07-tabby-walk.webp) |

| 橘猫 | 三花 |
| --- | --- |
| ![03 橘猫白袜和圆颊](03-orange.webp) | ![04 三花不对称斑块](04-calico.webp) |
| **小煤球** | **狸花后侧，步态四分之三处** |
| ![05 黑猫暖金瞳](05-black.webp) | ![08 后腿、腕环与背线](08-rear.webp) |

[10 · 第二章移动端画面，Chromium 390 × 844，DPR 2](10-game.png) · [M1 白模](M1-clay.webp) · [M3 骨架与权重](M3-rig.webp) · [测试原始输出](verification.txt)

## 模型和贴图

采用本次提供的圆脸幼猫参考图。眼神光和腮红按任务书文字处理。朝向为 +Z，上方为 +Y，四掌最低点保留在模型高度 0.001，游戏按该高度贴地。26 根骨骼的名称、层级和原有步幅保持一致。

[M1 至 M4 的生成脚本](../../scripts/cat-stand/) 使用一套顶点顺序、三角索引和 UV。以三花为基础体型，三个体型键和 Seat 保存在每份 [Blender 源文件](../../assets/cats/) 中。按原有四个加载地址导出，体型键烘入各 GLB，保留 Seat 和 48 帧 Walk。每只的左右眼都是独立的立体网格。普通游戏把眼和身体合批，保留逐只眨眼。过场保留独立眼部材质，使用两次绘制。

| 毛色 | 造型和配色 | 单张 512 × 512 WebP | 含动画和贴图的 GLB |
| --- | --- | ---: | ---: |
| [橘猫](../../assets/cats/orange-cat.glb) | #F4B872，白袜，胸腹横宽增加 16%，颊部增加 10% | 8,516 B | 84,516 B |
| [三花](../../assets/cats/calico-cat.glb) | 不对称斑块，白 58%、橘 23%、炭 19% | 10,852 B | 86,864 B |
| [小煤球](../../assets/cats/black-cat.glb) | #2B2A32，暖金瞳，胸腹横宽减少 11%，耳高增加 8% | 5,044 B | 80,904 B |
| [狸花](../../assets/cats/tabby-cat.glb) | 额部 M 纹、背线和腕环 | 7,812 B | 83,828 B |
| 合计 | 含四份骨架、动作、网格和四张图集 | 32,224 B | **336,112 B** |

胸腹和脸颊的增量以对应横截面宽度为准。三花按基础毛色覆盖的三角面面积采样，排除眼睛、鼻子、胡须、肉垫和后叠加的细节。每掌四趾、四小趾垫和一块掌垫。后掌在坐下时上翻，按站姿高度遮掉掌垫上的毛发。

## M5 压缩和 M6 验收

- 每只 3,000 个三角面，其中毛皮和细节 2,808 面，双眼 192 面。法线使用有符号归一化字节，UV 使用归一化无符号短整数。相同动画曲线共享采样器。压缩后逐个缓冲视图解码校验。
- 游戏场景中隔离每只猫，使用渲染器计数器测得低、中、高档分别为 1、2、2 次绘制。面数按 GLB 源网格统计，中高档的可选毛发层复用网格并增加一次绘制。
- Hs 为地面至肩部背线的高度，体长从肩部截面量到臀部末端。头部宽高不含耳朵、鼻子和胡须。眼间距取两眼内缘之间的净距。背弧取肩胯连线与背部轮廓的最大偏差，除以当帧肩高。
- 站姿和贴图来自解码后的 GLB。步态背弧逐帧读取游戏蒙皮。支撑期把脚掌局部位移加回根节点行程，四猫相邻完整支撑帧的最大残差低于 0.000000024 模型单位。浏览器另测实际移动和触地顶点。
- 图 01 至 08 使用低档，合照使用中档。验收在 Chromium 触屏模拟和桌面浏览器进行，未在实体手机上测帧率。存档键 `healingGarden.v3` 及存档读写逻辑未改动。

| 解码实测 | 结果 |
| --- | ---: |
| 体长 / Hs，腹底净空 / Hs | 1.320，0.450 |
| 头宽 / Hs，头高 / Hs，宽高比 | 0.960，0.800，1.200 |
| 眼径 / 头宽，眼间距 / 眼径，鼻宽 / 眼径 | 0.240，0.850，0.300 |
| 耳高 / 头高，外展角 | 0.380，黑猫 0.410，约 26° |
| 四猫最大静态背弧 / Hs | 0.00996 以内 |
| 四猫最大步态背弧 / Hs | 0.01026 以内 |

## 复现

在 `games/healing-game` 执行。生成器使用 Python、NumPy、SciPy、Pillow、Node 和 Blender 4.3。站点打包与查看页直接读仓库中的四份 GLB。第一行生成全套中间文件供核对。

```sh
python3 scripts/cat-stand/build.py ../../output/playwright/cute-build --blender
node scripts/cat-stand/inspect-rig.cjs ../../output/playwright/cute-build/orange.json ../../output/playwright/cute-build/M3-rig.webp
python3 assets/cats/update-preview.py
python3 assets/cats/tests/test_compact_skin_glb.py
node assets/cats/tests/cat-walk-assets.cjs
node assets/cats/tests/cat-uv-overlap.cjs assets/cats/*-cat.glb
python3 tests/test_package.py
node assets/cats/tests/preview-cat-orange.cjs
node tests/cat-walk-runtime.cjs
node tests/garden-reset.cjs
node tests/garden-reset-browser.cjs
node tests/cat-models-browser.cjs
node tests/cat-walk-browser.cjs
node tests/cat-gait-browser.cjs
mkdir -p ../../output/playwright/cute-base
git -C ../.. archive 009eebe:games/healing-game/site/healing-game | tar -x -C ../../output/playwright/cute-base
CAT_CUTE_BASELINE=../../output/playwright/cute-base node tests/cat-cute-evidence.cjs
```

对照脚本仅在本地测试页面换机位和光照。输出目录默认为 `output/playwright/cute/screens`。实体机性能仍需以目标设备为准。
