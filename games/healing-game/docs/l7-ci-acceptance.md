# 暮色浮岛 V9.7 合并验收

本次交付为 L6 全息收藏卡及 L7「鸢鸢春信」。起点为 `codex/healing-l7-spring` 的 `9a7a3ec`，目标为 `main`。

## 验收标准

1. 执行 `git merge origin/main`，确认 PR #113 的 `2290770` 及原有四个功能提交都是分支 HEAD 的祖先。解决任何合并冲突后才允许写入发行清单。
2. 用合成旧存档，在第二章黑猫模型加载失败时按原交互完成 20 分、解锁第三章。影片结束后轻触继续，先显示「猫咪午后」闪卡。「收下」后显示原结算页，重玩清空本轮分数和同色次数，保留累计收藏。用浏览器断言观察这条路径，记录旧流程首次失败及修复后相同检查的输出。
3. 在更新清单前运行 `python3 scripts/checksums.py` 并记录首个失配文件。定稿后运行 `python3 scripts/checksums.py --write`、普通校验及逐路径覆盖核对。PR 列出相对 main 的全部改动、各清单的实际覆盖和例外。
4. Healing game 和 Game regression 都必须在相同的分支 HEAD 上成功。逐项检查先前跳过的步骤，包括猫行走与步态、Redis、浏览器回归、游戏包逐字节比较及云函数打包。复核 V9.7 单文件构建与七张卡的规则检查。
5. 两项推送 CI 成功后创建 PR。核对 PR 上两项检查及分支 SHA，运行 `git status --untracked-files=all` 检查遗漏，再合并并核对 GitHub 返回的合并提交。本次交付止于 main 合并。

## 原始失败记录

- [Healing game／cats-and-package](https://github.com/dgcfnfdmjf-star/xiantu/actions/runs/47741175894/job/146372461745) 在 `Checking failed GLB fallback and exact cap/goal/save rules` 后输出 `page.waitForFunction: Timeout 20000ms exceeded.`，位置为 `cat-models-browser.cjs:371:21`。该行等待 `#kitEnding` 出现。
- [Game regression／test](https://github.com/dgcfnfdmjf-star/xiantu/actions/runs/47741175941/job/146372461031) 输出 `Checksum mismatch: games/healing-game/scripts/build.py`，退出码 1。其后的回归与构建步骤均被跳过。

## 修复记录

在 `9a7a3ec` 上，`git rev-list --left-right --count origin/main...HEAD` 输出 `0 4`。合同提交后执行 `git merge origin/main` 得到 `Already up to date.`。`git merge-base --is-ancestor` 对 `2290770` 和 `9a7a3ec` 均返回 0。

在黑猫模型请求失败的用例中，点击影片的“轻触继续”后，浏览器读到卡名 `猫咪午后 · SAR`，且 `#kitEnding` 仍带 `hidden` 类。第一次尝试用 Playwright 的 `isVisible()` 观察结算页，得到 `true !== false`。该页用透明度和指针事件切换，保留布局框，所以改用结算页自身的 `hidden` 类判定。随后，旧测试在领取断言上得到以下输出（退出码 1）。

```text
AssertionError [ERR_ASSERTION]: claim adds the chapter-two keepsake to the album
+ actual - expected

+ []
- [
-   2
- ]
```

用例补上对“收下闪卡”按钮的真实触屏点按。领取后检查卡册为 `[2]`，继续通过原结算页重玩，并从旅程存档读取编号 2。相同的 `rulesAndFallback` 浏览器用例退出码为 0。

```text
Checking failed GLB fallback and exact cap/goal/save rules
[
  'failed GLB playable fallback; fourth/fifth same-coat cap; legacy six-coat saves; goal20/chapter3 unlock; film → 猫咪午后 → replay with saved card 2'
]
```

旧根清单与交接清单各缺 34 个路径（原分支新增的 33 个文件和本合同），另有已有文件的摘要过期。普通校验只遍历清单已有行，因此在重生成后另行对照 Git 路径集合、检查重复行。站点清单仅覆盖 `xiantu-v2831-scroll/`。V9.7 单文件由已入清单的源码和素材构建，产物位于忽略目录 `games/healing-game/site/`。

七卡和 L7 规则脚本分别输出 `holo-card-rules: PASS`、`l7-rules: PASS`。单文件构建结果为 7,958,691 字节。此轮触屏检查使用 Linux Chromium 手机视口，实体手机文件管理器与 WebView 的兼容性仍需真机验证。
