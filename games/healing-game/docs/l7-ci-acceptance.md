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
