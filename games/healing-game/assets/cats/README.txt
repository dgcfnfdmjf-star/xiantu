四种 Blender 坐姿 / Walk 猫 · 暮色浮岛 V9.7
=================================

橘猫、三花猫、小煤球和狸花猫共享幼猫造型与 22 关节骨架。第二关、第六关、
两关的过场和第七关使用同一份模型。游戏可按设备能力叠加短绒层。

每个毛色的交付文件
------------------
{orange,calico,black,tabby}-cat.glb          内嵌毛色、接触面和虹膜贴图
{orange,calico,black,tabby}-cat.blend        Blender 场景与打包纹理
{orange,calico,black,tabby}-cat-preview.png  实际 Blender 正面渲染
{orange,calico,black,tabby}-cat-metrics.json 构建时记录的面数、尺寸、大小和 SHA-256
../../scripts/cat-walk/build.py          当前幼猫造型、骨架和 Walk 构建入口
cat_atlas.py / cat_uv.py                  幼猫配色烘焙、UV 展开修复和覆盖检查
update-preview.py                        将四个 GLB 同步为查看页内嵌快照
build-cats.py / build-orange-cat.py      历史 V9.5 静态建模入口
preview-cat-orange.html                   四猫独立 Three.js 查看页（保留原文件名）
vendor/three-r128/                        固定版本依赖及 MIT 许可

造型与颜色
----------
从 V9.5 的 5,254 个外层毛皮三角面出发，先切分行走接触面，再在 Blender 中
重塑额头、外张的耳朵、圆颊、短胸和宽爪。重新投射眼睛、鼻子和嘴，保留独立
高光。坐姿从脚底到耳尖约 0.879，头顶到下巴占 39.28%，两颊约为髋宽的
1.04 倍。眼睛中心在 (±0.095, 0.624)，每只眼睛宽 0.110、高 0.098。
虹膜分别为琥珀橙、金棕、亮金和橄榄绿。毛色贴图中的额纹淡化，耳内和
脸颊带粉色。原 35,280 三角面源模型保留在 .blend 的隐藏集合中。

坐姿侧面从肩背平滑过渡到圆臀。沿背部中线看，排除尾巴后，轮廓最靠后处
约在 Y = 0.16、Z = −0.168（模型原始单位）。塑形时只在前半身调整胸腹，
后腰最多内收 28 毫米，中上背补足 4 毫米，保留臀部弧度。

每只运行模型 7,362 个三角面，原始 GLB 的坐姿 / Walk 分别使用 6 / 8 次绘制。
四只 GLB 共 1,168,788 字节。详细尺寸、面数、纹理分辨率及哈希见各毛色
的 *-cat-metrics.json。glTF 采用 +Y 朝上、+Z 朝前、地面轴心。游戏先按
坐姿实际高度归一到 0.708，再应用原有的 1.2–1.4 个体大小。

体积与运行
----------
每个 GLB 内嵌 1024px 毛色、256px 接触面和 128px 虹膜三张 JPEG。原毛皮展开
保留，顶点和 UV 做有界量化，再用官方 meshopt 无损压缩。查看页和游戏均
使用仓库内的解码器。相同毛色的多个实例共享几何体和纹理，各有独立骨骼。
小雪团、星光猫和加载失败时的程序替身使用 src/cat-fallback.js 的圆脸、
带高光的圆眼和四只宽爪。星光猫保留独有光晕。没有新增远程请求。
.blend、预览 PNG 和本查看页均不进入游戏包。

本地看模型
----------
在本目录执行 python3 -m http.server 8000，打开：
  http://localhost:8000/preview-cat-orange.html
可加 ?cat=calico、?cat=black 或 ?cat=tabby 直接选毛色。
页面内切换四只猫和坐姿/Walk，拖动/触屏旋转，滚轮/双指缩放；提供正面、侧面、背面、重置。
查看页内嵌四只运行 GLB 的一致快照，并复用本目录已固定版本的 vendor 脚本。
打开后切换猫不需要再请求独立 GLB；嵌入数据与各 GLB 的一致性由测试检查。
键盘方向键旋转，+/- 缩放，Home 重置。加载失败明确显示对应猫的静态 PNG。
只请求本目录资源，不读写玩家存档。请通过 HTTP 打开而非 file://。

重新生成
--------
Walk 构建使用 Blender 4.3.2、Python numpy/scipy、Node 24，在仓库根目录执行：
  python3 games/healing-game/scripts/cat-walk/build.py --output-dir /tmp/cat-walk-build
该命令从历史提交 8812ff5 提取已审坐姿输入，仅写指定暂存目录，不覆盖正式资产。
也可传 --kind orange 和 --baseline-dir 指定已提取的原始输入。
每只随后执行（将 orange 换成其他毛色）：
  blender -b -t 3 --python games/healing-game/scripts/cat-walk/save-blend.py -- --kind orange --baseline-dir /tmp/cat-walk-build/baseline --output-dir /tmp/cat-walk-build
生成 .blend、正面 PNG 和 Walk 的 0/12/24/36 帧 PNG。Blender 源文件的 -1 帧
为坐姿，0–47 帧为 30 FPS、1.6 秒 Walk；原高模和坐姿输入保留在隐藏集合。
浏览器验收后再将暂存 GLB / .blend / PNG 放回本目录并同步：
  python3 games/healing-game/scripts/cat-walk/metrics.py
  python3 games/healing-game/assets/cats/update-preview.py
  python3 games/healing-game/scripts/build.py
  python3 games/healing-game/scripts/single-file.py
只有再次批准造型变更时才更新回归用的未量化坐姿快照。构建与测试不会自动改写它们。
  node games/healing-game/scripts/cat-walk/snapshot-rest.cjs /tmp/cat-walk-build
旧 build-cats.py / build-orange-cat.py 仍是静态建模入口，会覆盖文件；需要 Walk
时使用上述新流程。walk-preview/、walk-candidate/ 和 VALIDATION.txt 记录较早的历史版本。

动画与接线
----------
四足交替踏步、髋/膝/跗关节弯曲、身体轻起伏、头尾摆动。接触面的默认位置
收在原身体内部；Walk 时恢复圆润内侧，并用四个周期修形保持后腿体积。
游戏中完整起身用时 0.42 秒，正常坐下用时 0.49 秒，抱起时收腿用时 0.16 秒。
过场按各自的时间轴切换姿势。1,133 对接缝顶点共用端点及法线，尾巴
沿弧线离开右髋，避免起身中途卷入后腿。Walk 每周期 1.6 秒，步幅 0.42 模型单位；游戏用实际每帧走过的距离、模型归一化比例和猫尺寸计算
AnimationMixer 的 timeScale。避让缩短移动时同步减速，停住后平滑回到坐姿，
不改变 .55 / 1.1 / .75 / 1.0 这些移动数值或避让预留尺寸。
Blender 的抬爪与落爪轨迹连续，抬脚约 4 cm；身体起伏减小，肩膝保留弯曲。
尾巴新增两个关节，跟随身体延迟轻摆；通关过场也携带这两节尾巴的姿态。
游戏加载时预计算坐姿/Walk 两份固定接触面，避免每帧重复做常量修形；
后腿四个周期修形继续动态播放。两份固定面在同毛色实例间共享，不影响 GLB
在普通查看器中的完整动画。每只实例独有骨骼和 mixer；hop/hug/sleep/play
不走路。加载失败仍保留程序猫。走路外沿提供给原有避让，+Z 朝向和地面轴心不变。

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
