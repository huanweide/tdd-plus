---
name: tdd-plus
description: TDD++（tdd-plus）整体验收器（TDD 的上一层）：一条命令跑项目自己的测试（逻辑层）+ 真浏览器体检并截图（像素层），产出 report.md/json 和逐张待看截图清单（人眼层）。当你要汇报「修好了 / 完成 / 上线 / 真机实测」、改完代码或界面、或用户要求验证前端效果时使用；在 TDD 单测全绿但界面仍可能是坏的情况下必用。
---

# tdd-plus — TDD proves the logic. TDD++ proves it works.

**一句话**：TDD 绿只是第一层。交付前跑 `tdd-plus`：项目自己的测试 + 真浏览器体检 + **你逐张看图**，三层凑齐才准说「完成」。

装成 skill：`npx skills add huanweide/tdd-plus -g`（或把本文件所在的 `tdd-plus/` 文件夹放进你的 agent skills 目录）。
装好后可以直接用命令 `tdd-plus`（`npm i -g github:huanweide/tdd-plus` 或本机 shim）；也可以直接跑本 skill 自带的脚本：`node <本 skill 目录>/scripts/tdd-plus.mjs`。

## 什么时候必须跑

- 改完代码 / 样式 / 布局，准备说「完成」「修好了」「真机实测」之前。
- 用户说：验证一下、验收、上线前检查、界面看得见吗、怎么证明能用。
- 任何前端 UI 改动 —— 单测/组件测试全绿**不算完**（jsdom 没有层叠、透明合成、命中测试）。

## 怎么跑

```bash
# 1) 没有配置就先初始化（生成 tdd-plus.config.json + tdd-plus.steps.json）
tdd-plus init

# 2) 改配置：test.command（你项目的测试命令）、visual.url、visual.check（要体检的容器，如 .ih-drawer）
#    改步骤：tdd-plus.steps.json —— 打开 → 点击 → shot（截图+体检）

# 3) 三层全跑
tdd-plus

# 只跑某一层
tdd-plus test
tdd-plus visual ...        # 等价于 ui-visual-gate ...
```

退出码：`0` 程序能测的都过了 · `1` 有失败（测试挂了 / 有 issue / 超时）· `2` 用法或环境错误。
报告在 `.tdd-plus/`（或 `report.out`）：`report.md`、`report.json`、`shots/*.png`。

## 步骤脚本要点（tdd-plus.steps.json）

```jsonc
[
  { "waitFor": ".ih-drawer" },
  { "click": "button[aria-label='互动']" },
  { "wait": 300 },
  { "shot": "cards", "check": [".ih-drawer"] },          // 截图 + 体检这个容器
  { "click": ".ih-drawer .ih-enter" },
  { "only": "1280x720", "wait": 300 },                    // 只在某视口做这一步
  { "only": "1280x720", "shot": "interaction", "check": [".ih-drawer"] }
]
```

- 动作：`waitFor` `click` `wait` `fill:{selector,text}` `press` `eval` `goto` `shot:{名字, check:[]}` `only`。
- `check` 体检的是「你真的要确认看得见」的那个容器（抽屉 / 弹层 / 卡片本身）。
- 需要多个状态就多截几张不同名字的 `shot`；视口用 `viewports: ["1280x720","390x844"]`。
- 有意的 console 噪音用 `allowConsole` 正则；`Failed to load resource` 只记 warning 不会挂。

## 怎么读结果

先看错在哪一层——**逻辑错**还是**视觉错**，照着那一层改：

- **逻辑错**：`logic.status === "fail"`（看 `logic.counts.failed` / `logic.tail`）→ 改代码逻辑，把红测试跑绿。
- **视觉错**：`logic` 全绿但 `visual.status === "fail"` 或 `visual.issues` > 0 → 逻辑没问题，改界面/样式/布局（按 issue 的 `code`：透底 `SURFACE_*`、被盖 `HIT_OUTSIDE`、看不清 `LOW_CONTRAST`、报错 `PAGE_ERROR`/`CONSOLE_ERROR`、步骤走不通 `STEP_FAILED`）。
- 两层可以同时红——分别处理，再重跑。`verdict` 只有在两层都 pass 且你看过图后才是真通过。

1. `logic.status === "pass"`：项目测试通过（`counts` 里看 passed / failed / skipped）。
2. `visual.status === "pass"`，0 issue；每个 check 的 `info` 看数字：
   - `bgAlpha` 必须 = 1（`SURFACE_NOT_OPAQUE` / `SURFACE_MAYBE_TRANSPARENT` 都是透底）
   - `hitRatio` 必须 = 1（`HIT_OUTSIDE` 表示被盖住或点不到）
   - `LOW_CONTRAST` 表示深字压深底 / 对比度 < 3
3. **人眼层**：`eyeCheck.looked` 永远是 `false` —— 你必须用 `read_image` 逐张打开 `eyeCheck.images` 里的每一张图，看有没有叠字、错位、黑带、透底、难看、图文不符。

## 硬规矩（不许违反）

- **`verdict: pass` ≠ 交付**。它只代表「程序能测的那几项」过了。没逐张看图就说「真机实测」是假汇报。
- 没看（工具不可用）就写「未看图验证」，并列出没看哪些图。
- 看到问题（哪怕是程序没报的）→ 修 → 重新跑 `tdd-plus`（不是只重跑单测）。
- 浏览器打开的页面 ≠ 你改后的页面：Next 项目改了源码若 dev server 没编译新 CSS/组件，先重启或刷新再测；改动后要重新跑步骤，不复用旧截图。
- 只跑一部分测试时如实写「逻辑层只跑了 N 条子集」。
- 报告里的截图路径是本次运行的；不要把上一次的图当这次的证据。

## 覆盖矩阵（速查）

| 问题 | TDD 逻辑测试 | tdd-plus 像素层 | 人眼看图 |
|---|---|---|---|
| 函数 / 状态 / 接口错 | ✓ | — | — |
| 弹层透底 / 被盖住 | — | ✓ SURFACE_* / HIT_OUTSIDE | — |
| 文字对比度不够 | — | ✓ LOW_CONTRAST | — |
| 运行时 JS 报错 | — | ✓ PAGE_ERROR / CONSOLE_ERROR | — |
| 按钮点不到 / 步骤不通 | 部分 | ✓ STEP_FAILED | — |
| 叠字 / 错位 / 难看 / 图文不符 | — | 查不出 | ✓ |

## 与 ui-visual-gate / tdd 的关系

- `tdd-plus visual` 就是 `ui-visual-gate`（同一个引擎，`--url --steps --check --viewports --out --json` 参数通用）。
- `ui-visual-gate` 技能卡里写的「先读看图、再看 HTML 是不是你以为的那个、再重启 dev server、再按了键要看游标」都照旧；`tdd-plus` 只是把「跑项目自己的测试」并进同一条命令、同一份报告。
- TDD 的「先写失败测试再写代码」不变；`tdd-plus` 是最后一道交付闸。

## 报告字段（report.json）

```jsonc
{
  "verdict": "pass|fail",
  "logic": { "status": "pass|fail|skipped", "command": "…", "exitCode": 0, "counts": { "passed": 9, "failed": 0, "skipped": 0, "total": 9, "line": "Tests  9 passed (9)" }, "tail": ["…"] },
  "visual": { "status": "pass|fail|skipped", "pass": true, "shots": [ { "viewport": "1280x720", "name": "cards", "png": "…", "rel": "shots/1280x720-cards.png", "checks": [ { "selector": ".ih-drawer", "exists": true, "info": { "bgAlpha": 1, "hitRatio": 1, "textCount": 44 }, "issues": [] } ] } ], "issues": [], "warnings": [] },
  "eyeCheck": { "looked": false, "images": [ { "viewport": "1280x720", "name": "cards", "file": "…png", "rel": "shots/1280x720-cards.png" } ] }
}
```

## 出处

这套做法来自 2026-12-19 的一次真实翻车：单测 5591 条全绿、构建通过、接口 200、页面 HTML 200——但打开页面，右侧抽屉底色是 3% 的透明水洗墨、头部被全站 `header` 规则染成深色玻璃，深字压深底根本看不清。逻辑测试一条都没抓到；真浏览器体检两秒抓到（`SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST` 1.51:1）。之后固化成 `ui-visual-gate`，再合并成 `tdd-plus`。仓库：https://github.com/huanweide/tdd-plus
