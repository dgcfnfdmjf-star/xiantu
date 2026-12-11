# 从参考图到网页里的骨骼动画

这份指南用原创小灵狐「青禾」演示一个完整循环。做出能辨认的轮廓，给网格分配骨骼权重，制作待机和挥手，最后在浏览器里确认手骨、顶点和画面都在变。

**先看成品**　[示例说明](../examples/character-model/README.md) · [下载 GLB](../examples/character-model/qinghe.glb) · [Blender 生成脚本](../examples/character-model/generate.py) · [测试页](../examples/character-model/index.html) · [播放代码](../examples/character-model/viewer.js) · [自动检查](../examples/character-model/verify.cjs) · [验证](#验证)

在仓库根目录运行 `python3 -m http.server 8799 --bind 127.0.0.1`，用支持 WebGL 的浏览器打开 <http://127.0.0.1:8799/examples/character-model/>。暂停挥手，拖到 1.00 秒，打开「显示骨骼」，检查抬起的左手。切换动作会回到新动作的起点，暂停状态会保留。

![实际测试页。挥手中点，角色左手抬起，双脚原地不动](character-model/wave.png)

本例在 Blender 4.3.2 中用脚本从零生成，经仓库已有的 Three.js r128 加载。地台、背景、灯光和相机只在测试页里。示例独立于游戏入口、存档和发布包。下面的 AI 路线据官方工具文档整理，未上传素材、调用付费生成或把 AI 模型当作本例的来源。

## 1. 从游戏镜头反推概念和参考图

**工具和操作**　用纸笔、Krita 或 Blender 正交相机画剪影。先写清「谁、在多大的屏幕上做什么」。青禾站在原地，用左爪打招呼。白耳、橙尾、青袍是三个大色块，手掌抬起时要和脸分开。先定大形，再画眼睛、玉扣和袖边。

1. 用同一条地面线和头顶线画正、侧、背三张图。建议长边 1024–2048 px，平光、纯背景、脚尖耳尖都留白。标上肩、肘、腕、髋、膝的高度。记清角色自身左右，正面图里角色的左手在画面右侧。
2. 选择 A 姿或 T 姿，手臂离躯干、腿间留空。尾巴和宽袖会遮住手臂，另存一版去掉这些附件的图，或为附件单独画侧面。给 AI 的每张图只放一个视角，不带标注。
3. 给素材记录作者、来源、使用许可、是否允许上传第三方和商用。只使用有权处理的图。保留原图、裁切版本及选用的生成参数。

下面是用交付 GLB 的绑定姿势、相同正交比例回看三个方向的结果，可作绘图对照。看侧面可判断鼻口厚度，看背面可确定尾根位置。实际送入多视图工具前应将视角分开，并处理正面右臂与尾巴的投影重叠。

![青禾绑定姿势的正面、侧面和背面等比例渲染](character-model/turnaround.png)

**自查与常见坑**　把图缩成约 96 px 高的小图，仍应区分头、手、脚和动作方向。叠放各视图，脚底、眼睛、肩和髋应对齐。若背面装饰反了、单侧光太重或透视差很大，先修图，否则后面容易长出重复附件或把阴影画死在贴图上。

## 2. 选建模路线，先验收不带颜色的模型

下面是单个小角色的试做起点。最终预算取决于设备、同屏数量、材质和镜头距离，项目没有因此新增强制指标。

| 项目 | 第一版可尝试 | 青禾实测 |
| --- | --- | --- |
| 尺寸与方向 | 1 Blender 单位对应 1 m，脚底落在 0，角色居中 | 静止高度约 1.647 m，GLB 为 +Y 向上、正脸朝 +Z |
| 网格 | 约 5,000–15,000 个三角形，关节处优先留面 | 6,300 顶点，12,324 三角形，1 个图元 |
| 外观 | 1–2 个材质，先试 1024² 底色 | 1 个材质，内嵌 512×64 PNG 渐变色板 |
| 变形 | 每顶点最多 4 个影响，先做两个短动作 | 16 个关节，每顶点 1–2 个影响，64 个双权重点 |

### 2A. Blender 手工建模

1. 在 Scene Properties 中选 Metric，Unit Scale 设 1。正、侧视图用 Add → Image → Reference 放对齐的参考图。让脚底落在 Z=0，模型朝 −Y。用球体概括头、胸、手，用圆柱概括四肢。以躯干中线为镜像面，先调剪影和侧面厚度。
2. 用 Mirror 的 Clipping 合拢中线。细化肩、肘、髋、膝，在弯曲轴附近留 3–5 圈边作起点。宽袖和尾巴要给摆动留空。硬质腰扣可以独立成块，软袖口保持连续的弯曲边环。背面也要检查。
3. 保留一份可编辑源文件。定稿副本先处理会改变拓扑的修改器，再在对象模式对网格和已创建但尚未绑定的骨架使用 Ctrl+A → Rotation & Scale。绑定后避免单独应用其中一个对象的变换。编辑模式按需 Merge by Distance，Shift+N 重算法线，打开 Face Orientation 看反面。

**自查与常见坑**　开启 Statistics 看三角形数，用正交视图和转台看轮廓；网格缩放应为 (1, 1, 1)。检查非流形边、重叠共面、穿袖、镜像缝和反面消失。只焊接预期连续的表面，别把衣摆焊到腿上。局部穿插的卡通零件可以共用一个蒙皮网格，没必要为了连成一片破坏关节。

**脚本对应位置**　`generate.py` 的 `loft` 把一串截面连起来，端点半径为零时只用一个顶点收口；`oval` 和 `band` 复用它。顶点、面、UV 和权重有固定对应关系。修改截面后先跑生成器，检查 `mesh.validate()`、顶点数和权重总和，再重载网页。

### 2B. Tripo 或 Meshy 生成初模

**工具和输入**　先用一张正面图做便宜的几何试验，再试同姿势多视图。文字示例可写「原创双足小灵狐，全身，白色短毛，青绿短袍，红围巾，双臂分开，双脚平行，纯色背景，均匀柔光，无底座，附件单独建模」。若模型支持，先关贴图，便于看清哪里粘连。下面列的是接口字段，网页按钮和模型支持范围会变。每次只改一个参数，记录输入视图、模型版本、种子（若支持）、目标面数、导出格式和授权范围，避免选中一版后无法复现。

| 路线 | 可复现的选择和参数 | 容易出错的地方 |
| --- | --- | --- |
| Tripo | 单图用 `imageToModel`，多图用 `multiviewToModel`。SDK 0.5.0 可用 `views` 标注 2–4 个角度，或用 `inputs` 按前、左、后、右填满四个槽位，缺图填 `null`，至少两张且必须有正面。P2 可从 `face_limit: 10000` 起试。 | 不要把视角顺序套用到其他平台。该版 SDK 开 `quad` 会改为 FBX。取回文件先查真实格式。 |
| Meshy | 选 Image to 3D 或 Multi Image to 3D。支持标准重网格的模型可试 `should_remesh: true`、`target_polycount: 10000`。单图也可试支持 Smart Topology 的模型。 | 标准流程里 `decimation_mode` 可覆盖目标面数。所查版本的多图入口不支持 Smart Topology。几何分辨率和贴图分辨率是两个设置。 |
| 两者后处理 | 先看纯灰模型，再选择贴图、重拓扑或自动绑定。优先下 GLB，若只有 FBX 则用对应导入器，另存原始文件和任务参数。 | 供应商的面数口径不同，四边面导出后会三角化。下载地址可能有时效，保留授权记录和本地源文件。 |

**回到 Blender**　用 File → Import 选择对应格式。先测身高和朝向，检查手是否与腰连成一块、衣摆是否封住腿、背面是否多出一张脸。零碎浮片可按连通块分离后清理。轻度过密可在副本上小幅 Decimate，关节塌陷就回退。严重粘连先拆面或以低模配合 Shrinkwrap 吸附重拓扑，重画肘膝边环，再把高模细节烘回低模。保留重拓扑前后的文件。

**自查与常见坑**　对两条路线采用同一套灰模检查。能单独选中手臂、侧面有足够厚度、关节有连续边环，才开始绑定。若 AI 成品已经有骨架，先检查 Armature、顶点组和动作；换拓扑后重新传权重并重做变形检查。普通双足可试 Tripo 的 `rigCheck → rigModel → retarget` 或 Meshy 的 Rig → Animate，逐一核实手指、衣袖和尾巴。夸张比例识别失败时按下一节手绑。

## 3. 绑定骨骼，让顶点真正跟着关节走

**工具和操作**　用 Blender 的 Armature、Edit Mode、Pose Mode 和 Weight Paint。在对象模式添加一副骨架，打开 In Front 方便看骨。编辑模式决定静止姿势和关节中心，姿态模式测试动作。

1. 把 Root 放脚下，髋部带动脊柱，脊柱带动头和双臂。人形通常从髋部接大腿、小腿和脚。肘、膝保留轻微预弯，关节轴穿过关节中心。统一左右命名及 Bone Roll，镜像后试转一次。对青禾这种只站立的角色，可把腿直接挂在根上，让呼吸不带动脚底。
2. 先选网格，最后选中骨架，用 Ctrl+P → Armature Deform → With Automatic Weights。检查网格有 Armature 修改器且指向正确骨架，顶点组名与对应变形骨名完全相同。自动权重失败时，清理重复点和微小碎片，或用 With Empty Groups 后手工分配。
3. 在 Weight Paint 中锁住无需修改的组，清除跨肢体影响。肩、肘用渐变，硬质扣子整块跟单骨。执行 Clean、Limit Total（4）、Normalize All，复查每个参与蒙皮的顶点有非零权重、权重和约为 1。单独检查无权重顶点，归一化不能替它选择骨骼。

青禾的 16 个关节如下。`_L`、`_R` 代表角色自身左右。图中的双侧链各展开两次。

```text
Root
├─ Body
│  ├─ Head → Face
│  └─ Arm_L/R → Forearm_L/R → Hand_L/R
├─ Leg_L/R → Foot_L/R
└─ Tail → TailTip
```

脚本用截面中心到中线的距离分配袖子权重。设 `t = clamp((abs(x) - 0.39) / 0.16, 0, 1)`，上臂权重是 `1 - t`，前臂权重是 `t`。在 `x = 0.47 m` 的肘部，两者各占一半。手掌只跟手骨。导出后，`JOINTS_0` 存的是 `skin.joints` 列表中的索引，`WEIGHTS_0` 存权重，逆绑定矩阵把静止顶点变换到相应骨骼的绑定空间。

**自查与常见坑**　抬上臂、屈肘约 90°、左右转头，观察衣领是否被拉长、对侧袖口是否乱动、手掌是否脱离。手骨转了但手不动时查修改器、骨名和权重。整个人跳位置时查父级缩放与绑定姿势。IK 控制器和约束不会作为 Blender 控制系统在浏览器运行，导出前把结果采样到变形骨上。

## 4. 展 UV 并准备可移植的贴图

**工具和操作**　使用 Blender 的 UV Editing、Shader Editor、Texture Paint；需要烘焙时用 Cycles。UV 要跟最终低模一致，改过拓扑后重新核对。衣襟内侧、耳背和四肢内侧适合藏接缝。Mark Seam → Unwrap → Average Islands Scale → Pack Islands。先用棋盘格看拉伸。1024² 贴图可以从 8–16 px 的岛间留白开始，并让边缘颜色向空白延展，防止远处串色。

| 图像 | Blender 色彩空间和接法 | 检查点 |
| --- | --- | --- |
| 底色、发光色 | sRGB，接 Principled BSDF 的 Base Color 或 Emission Color | 底色尽量去掉固定投影，在白光下辨认肤色、衣料和花纹 |
| 粗糙度、金属度、环境遮蔽 | Non-Color。按 glTF 习惯可共用 ORM 图，R 为遮蔽、G 为粗糙度、B 为金属度 | 用 Separate Color 分 G、B 接对应输入，AO 按导出器的 glTF Material Output 接法处理，导出后查 `occlusionTexture` |
| 切线法线 | Non-Color → Normal Map（Tangent）→ Normal | 用 OpenGL ＋Y 约定，若来源是 DirectX，先确认是否需要翻转绿色通道。旋转灯光看凹凸方向 |

**从高模烘回低模**　让两者重合，低模有 UV 和活动的目标 Image Texture 节点。先选高模，低模最后选为活动对象。Cycles Bake 开 Selected to Active，法线选 Tangent；烘纯底色用 Diffuse 并只保留 Color。根据模型尺度逐渐调整射线距离或笼子，隔离手臂和躯干，检查串投与黑斑。保存图像并重新载入检查。复杂程序化节点先烘成图再接入标准材质。

**小模型的简化做法**　青禾用 16 列、每列 32 px 的渐变色板，实际使用 12 列。每个零件的 U 落在对应色带内部，V 从暗端向亮端走。所有零件共用一张 PNG、一个材质，金属度 0、粗糙度 0.78。这种有意重叠的 UV 适合重复取色，不能直接用于每个部位需要独立细节的 AO 或法线烘焙。

**自查与常见坑**　调暗灯光检查过曝，缩小模型看接缝和纹理渗色。把 GLB 单独挪到空目录再导入，检查有颜色且无需外部图片。若白模，查活动 UV、Image Texture 是否接到导出器能识别的输入。1 张 1024² 的 RGBA8 图在未压缩显存中约 4 MiB，完整 mip 链约 5.33 MiB，PNG 的下载大小不能代表显存占用。

## 5. 在一个骨架上制作两段基础动作

**工具和操作**　用 Dope Sheet → Action Editor 分别创建 `Idle` 和 `Wave`，在 Pose Mode 为位置和旋转插关键帧。给动作启用 Fake User 或放入独立 NLA 轨，保存再打开能找到两段。下面按 Blender 4.3.2 的 Actions 导出模式说明，避免同时把同一动作重复叠在多个轨道上。

| 动作 | 24 fps 下的关键时刻 | 实际做法 |
| --- | --- | --- |
| Idle | 1 → 31 → 61 帧，共 60 个间隔，2.50 s | 身体抬升最多 0.021 m 再回位，头摆约 ±4°，尾摆约 ±8°。双脚和根不位移 |
| Wave | 1 → 13 → 25 → 37 → 49 帧，共 48 个间隔，2.00 s | 先抬上臂和前臂，13–37 帧间每 6 帧变换摆动方向，手腕跟随，最后放下并闭合循环 |

`generate.py` 用 `turn` 把骨架空间里的旋转转换为每根骨骼的局部四元数，子骨继承父骨旋转。竖直 Body 骨的局部 Y 指向 Blender 世界 Z。不要把局部坐标、Blender 世界坐标和 GLB 坐标当成同一组轴。

**自查与常见坑**　用 Graph Editor 检查突跳和曲线过冲，至少循环三轮。比较首尾姿势和接缝前后的速度，数值相同也可能在接缝处顿一下。注意 1 到 49 帧是 48 个间隔。在第 1 帧开始且未把时间平移到 0 时，本例曾被 Three.js 读成 2.04 s，修正后为 2.00 s。将来若加走路，先约定根位移由游戏还是动画负责，防止重复移动。

## 6. 导出并重新导入 GLB

**工具和操作**　保留 `.blend` 母版，在 Blender 选择网格与骨架，File → Export → glTF 2.0。界面名称随版本变化，下面给出本例实际用到的选项。脚本从空场景开始创建，只含待导出的对象；手工场景可勾 Selected Objects，别漏选骨架。

| 范围 | 建议设置及脚本对应项 |
| --- | --- |
| 容器与轴 | glTF Binary (.glb)，`export_yup=True`。让导出器完成 Z-up → Y-up，网页不再额外转 90° |
| 网格和材质 | UV、Normals、Materials 开启；使用切线法线图时按需导出 Tangents。基础样例使用内嵌 PNG，关闭 Draco |
| 皮肤 | `export_skins=True`、`export_rest_position_armature=True`、`export_influence_nb=4`、`export_all_influences=False`。单根骨架可移除多余的骨架对象层级 |
| 动作 | `export_animations=True`、`export_animation_mode='ACTIONS'`，单骨架导出各动作。每帧采样，`export_frame_step=1`、`export_frame_range=False`、`export_anim_slide_to_zero=True` |

**自查与常见坑**　先导出无压缩基线，断开工程资源路径后导回空场景。检查身高、脚底、UV、两段动作、皮肤引用和权重。若只剩一个动作，检查动作有没有保存、是否错误使用活动动作模式、同名 NLA 轨是否被合并。若需要 Draco、Meshopt 或 KTX2，先给目标版本加载器配套解码器，再单独比较体积、首次解码时间和画质。只改文件后缀不会改变容器格式。

## 7. 在 Three.js 中加载并播放

**工具和版本**　仓库已收录 [Three.js 0.128.0 及同版插件](../games/healing-game/assets/cats/vendor/three-r128/README.txt)。示例按 `three.min.js → GLTFLoader.js → OrbitControls.js → viewer.js` 顺序加载经典脚本，使用全局 `THREE`。这里的 `outputEncoding` 和 `boneTransform` 是 r128 API。若改用新版模块，核心库、加载器、控制器及其他插件须来自同一版本，再对照对应版本的颜色管理和蒙皮 API。

以下是可单独理解的最小播放逻辑。它假设在示例目录内已有 `<canvas>`，并已按顺序载入上述核心库和 GLTFLoader。完整页面已经有一套渲染循环，不要再向其中粘贴第二套。

```js
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true });
renderer.setSize(480, 480);
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 30);
camera.position.set(0, 0.82, 3.2);
camera.lookAt(0, 0.82, 0);
scene.add(new THREE.HemisphereLight(0xffffff, 0xc8ded5, 1.1));

new THREE.GLTFLoader().loadAsync('./qinghe.glb').then(({ scene: model, animations }) => {
  const clip = THREE.AnimationClip.findByName(animations, 'Wave');
  if (!clip || !model.getObjectByProperty('isSkinnedMesh', true)) {
    throw new Error('缺少 Wave 或蒙皮网格');
  }
  scene.add(model);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).reset().play();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    mixer.update(Math.min(clock.getDelta(), 0.1));
    renderer.render(scene, camera);
  });
}).catch(console.error);
```

**自查与常见坑**

- **加载失败**　从仓库根目录提供 HTTP 服务。`npm start` 的根是 `xiantu-v2831-scroll/`，不含示例。Network 中检查三个脚本和 GLB 均为 200，GLB 开头应为 `glTF`。若返回 HTML，检查路由重写。跨域加载还要检查 CORS。
- **人物出现但静止**　在实际测试页控制台执行 `const v = await viewer`，查看 `v.action.getClip().name`、`v.action.time`、`v.skin.skeleton.bones`。混合器要绑定含骨骼的场景根，`play()` 只在开始或切换时调用。每帧只读一次以秒为单位的 `delta`，先更新混合器再绘制。暂停时保持相机可用。
- **切换时姿势异常**　本例先停旧动作，再 `reset().play()` 新动作，方便逐帧观察。正式需要平滑切换时可在新动作启动后让旧动作 `crossFadeTo(next, 0.15, false)`，不要提前停止旧动作。多个独立角色可用同版 `SkeletonUtils.clone` 克隆骨架，每个实例拥有自己的混合器。
- **比例、亮度或性能异常**　检查近远裁剪面、脚底与相机目标点，确认 PBR 材质有灯光。完整测试页把像素比限制到 2。对比单人和目标同屏数的 `renderer.info.render.calls`、三角形数及实际帧耗时，别把预览地台和阴影的开销算成角色本身。退出场景时停止循环，解除控件与观察器，停止动作并释放不再共享的几何、材质和纹理。

## 验证

以下记录来自 `dgcfnfdmjf-star/xiantu`，基线为 `main` 的 `1ee4355213f16ce2516ef27417a99ad7e7e4aa76`。命令均在仓库根目录执行。实测环境为 Linux、Blender 4.3.2、Node.js v24.19.0、Python 3.12.14、Playwright 1.62.1、Chromium 151.0.7922.173。浏览器用无头模式和本地临时配置，390×844 是视口模拟。下面的输出块按执行时的原文摘录，省略安装日志和动态耗时等处另有说明。

### A. 核实分支，重建并核验文件

```sh
git ls-remote origin refs/heads/main
git rev-parse HEAD
```

新建工作分支、尚未提交示例时，两行输出指向同一基线。提交之后请用 `git merge-base HEAD origin/main` 检查分叉点。

```text
1ee4355213f16ce2516ef27417a99ad7e7e4aa76	refs/heads/main
1ee4355213f16ce2516ef27417a99ad7e7e4aa76
```

若只想验收交付文件，可跳过重新生成，直接执行最后两条。重建会覆盖示例 GLB。

```sh
mkdir -p output/playwright
sha256sum examples/character-model/qinghe.glb > output/playwright/character.sha256
blender -b --factory-startup --python-exit-code 1 --python examples/character-model/generate.py
sha256sum -c output/playwright/character.sha256
sha256sum examples/character-model/qinghe.glb
node examples/character-model/verify.cjs --asset-only
```

输出摘录如下。Blender 系统包探测可选 Draco 动态库时打印了一条 `ERROR`。脚本明确设置 `export_draco_mesh_compression_enable=False`，导出进程退出码为 0。下游另做了扩展、规范和实际加载检查。换 Blender 版本可能改变二进制排布，哈希只用于比对同一份交付或同版本重建。

```text
RIG bones=16 root=Root
MESH vertices=6300 triangles=12324 blended=64
ACTION Idle frames=1..61 duration=2.50s
ACTION Wave frames=1..49 duration=2.00s
ERROR Draco mesh compression is not available because library could not be found at /usr/bin/4.3/python/lib/python3.13/site-packages/libextern_draco.so
GLB qinghe.glb bytes=423480
Blender 4.3.2
examples/character-model/qinghe.glb: OK
08eb91accb8d484dc7dcb6e8db76d999c3b20ba3d67b124e724e6dc588943d22  examples/character-model/qinghe.glb
GLB v2 bytes=423480 vertices=6300 triangles=12324
skins=1 joints=16 JOINTS_0+WEIGHTS_0 texture=image/png
Idle duration=2.50s channels=8
Wave duration=2.00s channels=8
```

`--asset-only` 会读取真实二进制，核对 GLB 文件头、总长度、JSON 与 BIN 块、蒙皮引用、逆绑定矩阵数量、UV、关节及权重属性、骨骼旋转通道、起止时间和必需扩展。它是针对本样本的检查。下一步再用独立验证器检查 glTF 规范。

### B. Khronos 校验和 Blender 回读

把验证器安装到忽略目录，不改变仓库的依赖清单与锁文件。只有安装需要访问 npm。

```sh
npm install --prefix output/playwright/validator --no-save --no-package-lock --ignore-scripts --no-audit --no-fund gltf-validator@2.0.0-dev.3.10
node -e '
const bytes = require("node:fs").readFileSync("examples/character-model/qinghe.glb");
require("./output/playwright/validator/node_modules/gltf-validator").validateBytes(bytes)
  .then(({issues}) => {
    console.log(JSON.stringify(issues));
    if (issues.numErrors || issues.numWarnings) process.exitCode = 1;
  });'
```

```text
{"numErrors":0,"numWarnings":0,"numInfos":0,"numHints":0,"messages":[],"truncated":false}
```

在新进程导回 GLB，检查蒙皮指向同一骨架。Blender 4.3.2 默认可能生成显示骨骼用的 Icosphere 辅助对象，设置 `disable_bone_shape=True` 可避免把它误算成第二个模型网格。

```sh
blender -b --factory-startup --python-exit-code 1 --python-expr '
import bpy, pathlib
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(disable_bone_shape=True, filepath=str(pathlib.Path("examples/character-model/qinghe.glb").resolve()))
rig, = [o for o in bpy.context.scene.objects if o.type=="ARMATURE"]
mesh, = [o for o in bpy.context.scene.objects if o.type=="MESH"]
assert mesh.find_armature()==rig and len(rig.data.bones)==16
assert len(bpy.data.actions)==2 and len(mesh.data.uv_layers)==1
print("IMPORT", mesh.name, len(rig.data.bones), "bones", len(mesh.data.vertices), "vertices")
for a in bpy.data.actions:
    print(a.name, a.frame_range[:])
'
```

```text
IMPORT Qinghe 16 bones 6300 vertices
Idle_QingheRig (0.0, 60.0)
Wave_QingheRig (0.0, 48.0)
```

导入器把骨架名拼进 Blender Action 名。GLB 内的名称仍是 `Idle` 和 `Wave`，运行时按 GLB 名称查找。

### C. 在真实浏览器验证加载、蒙皮和画面

终端 A 只监听回环地址。保持它运行，等待终端 B 的检查结束。运行时无需访问 CDN。

```sh
python3 -m http.server 8799 --bind 127.0.0.1
```

终端 B 使用仓库锁定的 Playwright。首次运行可用 `npm ci` 安装开发依赖。以下使用已有的系统 Chromium；其他环境也可用 `npx playwright install chromium` 后省略可执行路径变量。

```sh
npm ci
node --check examples/character-model/viewer.js
node --check examples/character-model/verify.cjs
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium node examples/character-model/verify.cjs
```

两条语法检查均无输出、退出码 0。下面是最后一条检查命令的完整标准输出。

```text
GLB v2 bytes=423480 vertices=6300 triangles=12324
skins=1 joints=16 JOINTS_0+WEIGHTS_0 texture=image/png
Idle duration=2.50s channels=8
Wave duration=2.00s channels=8
Chromium 151.0.7922.173 HTTP=200 THREE=r128 SkinnedMesh=true bones=16 blended=64
Wave live=mixer+bone+vertex pixels=changed pause=stable loopDelta=0 hand(0->50%)=0.8065m
Idle live=mixer+bone+vertex pixels=changed pause=stable loopDelta=0 hand(0->50%)=0.0500m
PASS 1366x840 + 390x844 skeleton=visible consoleErrors=0 pageErrors=0
```

可以按下面的顺序读这组结果。

1. 脚本逐字节比较 HTTP 响应与磁盘 GLB，检查实际加载的 `SkinnedMesh`、贴图、各顶点关节索引和权重，并拒绝非本地请求。`blended=64` 表示 64 个顶点有多个非零权重。
2. 两段动作都经历自然播放。等待混合器前进超过 0.33 秒，检查动作时间、`Hand_L` 的世界矩阵以及 `skin.boneTransform` 算出的真实手掌顶点是否改变。只检查动画名字或计时器会漏掉骨骼未绑定的情况。
3. 暂停后把进度定位到 0% 和 50%，比较仅包含画布的两张截图、计算同一顶点两位置的直线距离，随后再采样确认暂停稳定。`loopDelta` 是本例全部动画轨道首尾对应数值的最大绝对差。其他角色使用符号相反但等价的四元数时，应比较旋转夹角。
4. 脚本保存 `Wave.png`、`Idle.png`、`mobile-rig.png` 到 `output/playwright/character-model/`。打开截图看手是否离开身体、脚是否离地、骨架是否跟随。主测试没有控制台错误或页面异常。无头浏览器截图时曾出现 `GPU stall due to ReadPixels` 性能警告，本次不据此推断真机帧率。
5. 还可打开开发者工具，在网络请求拦截中临时屏蔽 `*qinghe.glb*` 后刷新，页面应显示「加载失败」且禁用播放。解除拦截并刷新即可恢复，无需移动模型文件。

### D. 仓库原有回归

```sh
npm test
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser
```

这两项用于排查对原项目的影响。示例的动作验证以 C 节为准。`npm test` 的输出末段摘录如下。

```text
ℹ pass 20
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 892.414047
...........
----------------------------------------------------------------------
Ran 11 tests in 0.921s

OK
173 game regression scripts + rate-limit, save/error and wrapper-tool suites + packaging tests; failed: 0
```

`npm run test:browser` 的起始行与结果行如下。

```text
Running 166 tests using 1 worker
  166 passed (9.3m)
```

另用只读方式核对现有发布文件。命令不带 `--write`，不会重写清单。新示例的哈希单列在 A 节。

```sh
python3 scripts/checksums.py
```

```text
PASS all release SHA-256 manifests
```

## 继续查阅

- [Blender 4.3 手册 · glTF 2.0](https://docs.blender.org/manual/en/4.3/addons/import_export/scene_gltf2.html) 介绍材质节点、皮肤和动作导出选项。
- [Khronos glTF 2.0 规范](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) 和 [glTF Validator](https://github.com/KhronosGroup/glTF-Validator) 用于核对容器、坐标、蒙皮和动画采样。
- Three.js 的 [r128 GLTFLoader](https://github.com/mrdoob/three.js/blob/r128/examples/js/loaders/GLTFLoader.js)、[AnimationMixer](https://github.com/mrdoob/three.js/blob/r128/src/animation/AnimationMixer.js) 和 [SkinnedMesh](https://github.com/mrdoob/three.js/blob/r128/src/objects/SkinnedMesh.js) 与此处代码的 API 版本一致。
- Tripo 的 [官方 JS SDK 0.5.0](https://www.npmjs.com/package/@vastai/tripo-sdk/v/0.5.0) 和 [v3 API](https://developers.tripo3d.com/zh/docs/introduction) 可查多视图、模型规格、绑定检查及动作重定向。
- Meshy 的 [官方工具说明 0.6.13](https://www.npmjs.com/package/@meshy-ai/meshy-mcp-server/v/0.6.13)、[单图建模](https://docs.meshy.ai/en/api/image-to-3d) 和 [多图建模](https://docs.meshy.ai/en/api/multi-image-to-3d) 可查不同入口的模型、拓扑和纹理参数。
