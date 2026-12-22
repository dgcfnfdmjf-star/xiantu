小猫陪伴与草石树建模（V9.7 工作站点）
========================================
- 第二关所有毛色的邀请提示保留在左上陪伴面板。再点同一只猫即可抱抱。
  第六关撤掉猫爪气泡，按雪灯和下方提示点猫的身体。等待状态由本轮救援进度决定。
- src/flora.js 用共享顶点和平滑法线生成岛身、圆石、花树、灌木、雪松和石座。
  每丛草的七片叶子都有弧形叶脉。树冠上的花贴在曲面顶点上，随枝叶一起摇动。
  没有新增运行时素材或网络请求。前后截图与渲染开销见 docs/smooth-garden/。
- scripts/foliage-v97.py 在 V9.5 冻结之后挂入，发布 ZIP 与历史对照页不变。
- 材质底色保持原值，第六、七关仍按色值换色。明暗、苔藓和积雪写在顶点色里，
  进出关卡时由 GardenFlora.season('snow' | 'spring' | '') 重算。改底色时需同步
  flora.js 的 PALETTE、snow-chapter.js 的 WINTER 和 l7-island.js 的 tints，
  tests/flora-rules.cjs 会核对三处是否一致。
- 微风在顶点着色器中计算；系统开启“减弱动态效果”时草叶静止。
- 草丛和岛缘石组改为固定布局，避开各关道具；雪路上不长草。
  node games/healing-game/tests/flora-rules.cjs

四猫 B 档造型与行走（V9.7 工作站点）
================================
- 橘猫、三花、小煤球和狸花以站姿为基础，坐姿由 Seat 形态键控制。四种体型
  共用主网格和 26 骨骨架，步频随实际走过的距离和步幅变化。每只 3,000 个
  三角面，内嵌一张 512² WebP。四只 GLB 合计 336,112 字节。
- Blender 源、独立预览和按毛色记录的尺寸、面数与 SHA-256 见 assets/cats/。
  复建入口为 scripts/cat-stand/build.py。同机位对照和测试记录见
  docs/cat-cute/。小雪团、星光猫和加载失败时的程序替身维持原样。
- python3 games/healing-game/scripts/build.py 重建分包站点及历史 V9.5 结构的
  腾讯压缩包。再运行 python3 games/healing-game/scripts/single-file.py 生成
  site/healing-game-single/index.html。V9.7 单文件包含全部章节及当前表现代码。

历史增量（2026-11-14，版本号保持现状）
========================================
- 手账 / 选关顶部新增“重新开始”。确认后清除 healingGarden.* 命名空间
  （含备份、损坏记录及各章收藏）和 hg_level2_unlocked；保留其他应用数据。
  删除失败显示反馈并尝试还原已删除项；成功后阻止旧页面的卸载自动保存，
  移除 level / cutscene 调试参数，再进入第一关。取消不改变存档。
- 四猫 Walk 在 Blender 中重做抬落脚曲线、肩膝弯曲、身体起伏和三节尾巴。
  实际行走距离驱动步频，修复被避让挡住仍原地快踏的问题。玩法速度不变。
  每只仍 7,430 三角面，原贴图与坐姿保留，四只 GLB 合计 1,188,012 字节。
- 通关过场沿用原时间轴、走坐过渡与眼睛表现，仅适配新增的尾巴关节。
- 新验证：tests/garden-reset.cjs、garden-reset-browser.cjs、cat-gait-browser.cjs。
  浏览器及加载实测见 assets/cats/VALIDATION.txt，原图/视频见 walk-preview/。
- 沿用下述 build.py 六文件打包流程及现有版本标记，不升版、不合并、不部署。
  下文和 VALIDATION.txt 保留了早期版本的验收记录。当前 GLB 的尺寸、面数、
  文件大小和 SHA-256 见 assets/cats/*-cat-metrics.json。

暮色浮岛 V9.5 · 四种 Blender 猫咪行走修复（2026-11-11）

基于包含 PR #74 的 main 8812ff5 修复第二关猫咪移动时仍保持静态坐姿的问题。
本次保持 V9.5 版本、已审坐姿与配色、玩法数值和存档不变；只提交新 PR 评审。

本版变化
- 橘猫、三花猫、小煤球、狸花猫使用同一套 Blender 4.3.2 bpy 流程和坐姿。
  每种提供内嵌纹理 GLB、打包纹理的 .blend、实际 Blender 渲染 PNG。
  已审静态运行网格为每只 6,886 面；原 35,280 面源网格保留在 .blend 中。
  静态初版四只 GLB 合计 1,149,404 字节；本次增加轻量骨骼
  和可循环 Walk 片段，没有粒子毛发。每只 7,430 三角面，四只共 1,143,052 字节；
  体积略小于原静态版。当前大小和 SHA 见各 metrics 文件。
- 毛色按原 KINDS 定义。橘猫保留已审造型；三花有橘/深色花斑，小煤球无纹，
  狸花有深色条纹，眼睛分别为原定的深色/黄色/绿色。
- 2048px PNG 毛色贴图改为 1024px 内嵌 JPEG；已审坐姿、配色和花纹保留。
  拆分重叠的后脚/尾巴 UV 区域，修正像素中心采样并重新烘焙；导出前检查
  重叠与覆盖，避免减面后出现贴图碎斑。渲染 PNG 与实际运行 GLB 使用同一网格。
  实际各文件大小、哈希、贴图参数和面数见 assets/cats/*-metrics.json。
- 第二关按需加载 ./cats/{orange,calico,black,tabby}-cat.glb；同毛色实例共享
  模板几何体、材质和纹理。装饰橘猫也复用橘猫模板。模型以原猫场景尺度放置，
  每只猫独立持有骨骼与 AnimationMixer；几何体、材质和贴图仍共享。
  移动时播放 Walk，按现有移动速度与导出步幅调整步频；停下还原已审坐姿。
  hop、hug、sleep、play 不播放走路，保留原有整体反馈与呼吸，没有额外渲染循环。
- 加载期间或失败时使用原代码猫，玩法可继续；离开第二关后异步结果不挂回场景。
  返回第二关复用已下载模板；每种失败本页不反复重试，刷新可重新加载。
- 真实模型的地面尺寸用于第二关避让，点选中心随实际模型调整。
  GLB 材质单独适配旧页面的线性色彩输出，修复黑猫被压暗的问题；不改全局渲染。
  未改相机、其他关卡的光照/造型、音乐、数值或存档格式。

玩法与兼容性
先丢毛线球，再点同一只抱抱；每种毛色每程最多 4 次、集满 20 点解锁第三关，
稀有猫的原价值与出现规则全部保留。源码还定义小雪团和稀有星光猫，它们继续
使用原造型，避免本次四种替换改变毛色种类、旧图鉴和通关条件。
healingGarden.kittens.v1、companions、caught、total、ended 与其他存档键不变。
第三关 nightvoyage-bgm.mp3 保持 2161729 bytes，SHA256：
19a90003e4b3b45c075b4c1da5a81341fddac954397d481e680a6ea3c1a5cb31。
V9.4 试玩反馈和第五关六个目标、原岛、终章配乐继续保留。

构建与部署包说明
在仓库根目录执行：
  python3 games/healing-game/scripts/build.py
  python3 games/healing-game/tests/test_package.py

生成 games/healing-game/site/healing-game/ 和 releases/healing-game-v9.5-tencent.zip。
ZIP 必须完整保留 healing-game/ 目录，当前包含六个文件：
  healing-game/index.html
  healing-game/nightvoyage-bgm.mp3
  healing-game/cats/orange-cat.glb
  healing-game/cats/calico-cat.glb
  healing-game/cats/black-cat.glb
  healing-game/cats/tabby-cat.glb

本版不再是 V9.4 的两文件包；只上传 index.html 会丢失模型。GLTFLoader、meshopt 解码器及其 WASM 已内联，
没有 CDN 或额外运行文件请求。Blender 源文件、渲染预览、独立查看页和构建脚本均
不进入游戏 ZIP。构建使用固定元数据，重复运行字节一致；ZIP 校验见同目录
healing-game-v9.5-SHA256SUMS.txt。V9.4 与更早历史包保留。
source/healing-game-v5.html 保持原上传；新外观挂钩在 scripts/cats-v95.py，
模型适配在 src/cat-models.js。发布 HTML 不直接编辑。
标题、garden-version 和手账页脚统一为 V9.5 / 9.5.0。

查看四只猫
assets/cats/preview-cat-orange.html 保留原文件名，可切换四毛色、坐姿/走路、旋转与缩放。
本地服务与 Blender 重建步骤见 assets/cats/README.txt。

验证
  npm test
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node games/healing-game/assets/cats/tests/preview-cat-orange.cjs
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node games/healing-game/tests/cat-models-browser.cjs
  node games/healing-game/tests/cat-walk-runtime.cjs
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node games/healing-game/tests/cat-walk-browser.cjs
  python3 games/healing-game/assets/cats/tests/test_compact_skin_glb.py
  CAT_WALK_BASELINE_DIR=/path/to/main-8812ff5/site/healing-game PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node games/healing-game/tests/cat-walk-performance.cjs

性能对照需要先在独立目录用 main 8812ff5 构建六文件站点，再将上面的占位路径
替换为该站点目录；测量时不要同时运行 Blender 渲染或其他浏览器任务。
保留原猫咪反馈/存档、选关/旅程、音频等浏览器回归。只使用合成存档，阻止外部
服务请求。加载与渲染测量的网络参数、样本及限制见 assets/cats/VALIDATION.txt。
云端 Chromium 手机布局模拟不等于实体手机性能保证。
按顺序更新与校验三层清单：python3 scripts/checksums.py --write，随后
python3 scripts/checksums.py；不改仙途/Jev 代码，不部署任何游戏或云函数。

V9.6 工作版备注：第二关通关过场（场景动画已完成，已改为手绘水彩风：卡通渐变、描边、风吹草浪、蒲公英、风铃、纸纹；未发布，暂无配乐）
build.py 先冻结 V9.5 发布 HTML 并照旧生成 releases/healing-game-v9.5-tencent.zip（沿用原版本名，本次重新生成校验），
再由 scripts/l2-cutscene-v96.py 把 src/l2-cutscene.js 挂入工作站点 site/healing-game/；
site/healing-game-v9.5-baseline/ 为与 ZIP 一致的对照页。目前只有 60 秒时间轴、跳过、
轻触继续；画面为岛上实景演出（镜头、小猫群演含一只星光猫、灯笼、逗猫棒、蝴蝶、图鉴、标题），配乐为原创程序化圆舞曲「猫团圆舞曲」（src/l2-cutscene-music.js，G 大调 3/4，毛毡钢琴主旋律 + 弦乐铺底 + 竖琴 + 长笛，复用 music-lush 音色，无采样、无引用旋律；跟随 seek，跳过时收束到尾句，静音预览 ?mute=1 不发声）；游戏内抱满 20 分后默认播放（?l2cutscene=0 可退回旧的 7 秒卡片），已通关存档再次载入不会重播，
结束后回到原“小猫睡着了”卡片。独立预览：?cutscene=1（首次触摸后开始）或
?cutscene=1&mute=1（立即开始）。不读写任何存档，GOAL、稀有猫规则和奖励不变。
分镜见 docs/l2-cutscene-storyboard.md。
  node games/healing-game/tests/l2-cutscene.cjs
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node games/healing-game/tests/l2-cutscene-browser.cjs
