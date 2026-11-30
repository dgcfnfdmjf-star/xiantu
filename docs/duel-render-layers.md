# 插画斗法的绘制顺序

基线为 `efa62c40`（PR #104）。正式战斗和青云试剑坪都使用按需加载的 `xiantu-v2868124-duel-scene.js`。拆分前已有静态背景与动态画布，动态画布的地面特效、角色、状态、招式和文字由同一个 `draw` 回调绘制。PR #98 的天气和昼夜叠色位于行走地图。

| 从底到顶 | 绘制内容与边界 |
| --- | --- |
| 静态背景 | 底色和山水图 → 渐变罩染 → 地面椭圆及描边。场景建立时绘制，山水图随后就绪时补绘。 |
| 地面特效与灵宠 | 先画招式地面提示，再画灵宠及其阴影、名称。 |
| 战斗双方 | 按脚底纵坐标排序。每个角色依次画阴影、身体、附着状态或消散粒子，之后才画下一名角色。 |
| 招式 | 画正在播放的招式、尾效及雷系事件。简化招式沿用相同位置。 |
| 命中与数字 | 命中线在招式之上，伤害、暴击、灵宠和治疗数字在命中线之上。 |
| 画布 HUD | 还原会随暴击震动的变换后画气血及招式名称。正式战斗已有 DOM 血条时跳过这一步。 |

动态绘制层共用原来的 Canvas 2D 目标。透明边缘和叠加笔触直接与下方已绘制的像素混合。原有 RAF 决定何时绘制，各层共用同一帧的动作、命中和状态。

## 逐像素回归

`tests/browser/duel-layers.spec.cjs` 用相同的 Chromium、角色、图片、画质、种子和 17 个演出时刻，先后运行基线与当前渲染器。测试截取浏览器实际合成的整个斗法舞台，解码 PNG 并对每个 RGBA 像素做精确相等比较。测试还确认山水图、角色图、炎爆术和护盾贴图实际参与了绘制。基线文件保存于测试目录，内容与 Git 中的原始文件逐字节相同。

| 本地无头 Chrome for Testing 151.0.7922.34 | 帧数 | 比较像素 | 差异像素 |
| --- | ---: | ---: | ---: |
| 桌面正式战斗，1280×720，DPR 1，精细，妖虎 | 17 | 3,169,650 | 0 |
| 手机竖屏正式战斗，390×844，DPR 2，轻量，血魔老祖 | 17 | 4,600,880 | 0 |
| 横屏试剑坪，844×390，DPR 2，减少动态，野狼及画布 HUD | 17 | 25,814,568 | 0 |

采样覆盖待机、攻防交接、灵宠追击、暴击、火法、护盾、治疗及倒地。作为灵敏度检查，在临时基线背景上改动一个源像素，桌面第一帧检出一个差异像素并失败。原有的怪物图集回归另外对比透明前景画布，覆盖 22 个物种、132 帧和 17,232,336 个像素，差异为 0。手机尺寸使用浏览器模拟。

```sh
npm ci
npx playwright install chromium
mkdir -p output/playwright/duel-filter
git show efa62c40:xiantu-v2831-scroll/xiantu-v2868124-duel-scene.js > output/playwright/duel-filter/baseline.js
XIANTU_DUEL_REFERENCE="$PWD/output/playwright/duel-filter/baseline.js" \
XIANTU_ATLAS_REFERENCE="$PWD/output/playwright/duel-filter/baseline.js" \
npm run test:browser -- duel-layers duel-atlas-clips
```
