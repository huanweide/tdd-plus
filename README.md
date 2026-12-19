# TDD++ · tdd-plus

**TDD 证明逻辑。TDD++ 证明整件事真的能用。**

> 仓库、命令、skill 名都叫 `tdd-plus`（GitHub 与 npm 名称不允许 `+`）；`TDD++` 是它的品牌写法。

> **一句话**：TDD++ = TDD 的**逻辑判断证明** ＋ **视觉判断**（像素程序 + 人眼看图）。结果会直接告诉你这次是**逻辑错**还是**视觉错**，照着那一层改就行。

一个给 coding agent（Claude Code · Cursor · Codex · DSH …）的 skill：一条命令跑三层验收 —— 你项目自己的测试、一个真浏览器、你自己的眼睛。三层都过了，才准说「修好了」。

`MIT` · `Node ≥ 18` · `系统 Chrome / Edge` · `npx skills add huanweide/tdd-plus`

## 一眼看懂

| 坏样例：单测全绿，抽屉是坏的 | 好样例：单测全绿，抽屉也是好的 |
|---|---|
| ![bad](docs/assets/fixture-bad.png) | ![good](docs/assets/fixture-good.png) |
| 逻辑层 2/2 通过。像素层 2.3 秒：`SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST`（底色不透明度 0.03） | 逻辑层 2/2 通过。像素层 2.3 秒：0 issue |

## 它做什么

三层，一份报告：

- **逻辑层** —— 跑你项目自己的测试命令（`vitest` / `jest` / `pytest` / `node:test` / 任意命令），记下通过、失败、跳过。
- **像素层** —— 用系统 Chrome 按步骤打开页面、点击、截图，对每个要确认「真的看得见」的容器做检查：底色是否不透明、是否没被盖住且点得到、文字对比度、控制台报错。
- **人眼层** —— 报告列出本次跑出的每张截图。skill 强制 agent 用 `read_image` **逐张打开看**：叠字、错位、黑带、难看、图文不符，这些程序查不出来。

## TDD 证明不了的

一次真实的翻车（2026-12-19）：425 个测试文件、5591 条测试全绿，构建通过，接口 200，页面 HTML 200。打开页面 —— 右侧抽屉底色是一层 3% 的透明水洗墨，标题区被全站 `header` 规则染成深色玻璃；深字压深底，对比度 1.51:1，根本看不清。

逻辑测试一条都没抓到。`tdd-plus` 像素层在同一个页面上 2 秒内报出两个 issue，并截了图。然后 agent 才用眼睛看见它有多糟。

| 问题 | TDD 逻辑测试 | tdd-plus 像素层 | 人眼看图 |
|---|---|---|---|
| 函数 / 状态 / 接口错 | ✓ | — | — |
| 弹层透底 / 被盖住 | — | ✓ `SURFACE_*` / `HIT_OUTSIDE` | — |
| 文字对比度不够 | — | ✓ `LOW_CONTRAST` | — |
| 运行时 JS 报错 | — | ✓ `PAGE_ERROR` / `CONSOLE_ERROR` | — |
| 按钮点不到 / 步骤不通 | 部分 | ✓ `STEP_FAILED` | — |
| 叠字 / 错位 / 难看 / 图文不符 | — | 查不出 | ✓ |

## 安装

把这段话交给你的 agent：

```md
Install the tdd-plus skill for me, then verify this project with it. Follow the instructions at https://raw.githubusercontent.com/huanweide/tdd-plus/main/INSTALL.md
```

或者自己装 skill（[`npx skills`](https://github.com/vercel-labs/skills) 会把它装进你的 agent）：

```bash
npx skills add huanweide/tdd-plus -g
```

想在命令行直接敲 `tdd-plus`，再装一份 CLI（或使用本机 shim）：

```bash
npm i -g github:huanweide/tdd-plus
```

不装任何东西也能跑 —— skill 自带脚本：

```bash
node skills/tdd-plus/scripts/tdd-plus.mjs --help
```

## 三步跑起来

```bash
tdd-plus init          # 生成 tdd-plus.config.json + tdd-plus.steps.json
# 改 test.command、visual.url、visual.check（要体检的容器，如 .ih-drawer）
tdd-plus               # 逻辑层 → 像素层 → 报告 + 待看图清单
```

- `tdd-plus test` 只跑逻辑层 · `tdd-plus visual …` 只跑像素层（与 `ui-visual-gate` 同参数）
- 报告在 `.tdd-plus/`：`report.md`、`report.json`、`shots/*.png`；`eyeCheck.looked` 永远是 `false`，**等你看完图才算数**
- 退出码：`0` 程序能测的都过了 · `1` 有失败 · `2` 用法或环境错误

步骤脚本长这样（`tdd-plus.steps.json`）：

```jsonc
[
  { "waitFor": ".ih-drawer" },
  { "click": "button[aria-label='互动']" },
  { "shot": "cards", "check": [".ih-drawer"] },
  { "click": ".ih-drawer .ih-enter" },
  { "only": "1280x720", "shot": "interaction", "check": [".ih-drawer"] }
]
```

## 可以对它说

- 「改完了，验证一下是不是真的能用」
- 「这个弹层在页面上看得见吗？截个图证明」
- 「上线前跑一遍整体验收」
- 「单测绿了，但用户说按钮点不到，查一下」

## 和 TDD 的关系

**TDD++ = TDD 的逻辑判断证明 ＋ 视觉判断（像素程序 + 人眼）。** TDD 说「逻辑对」；TDD++ 还会说「视觉对不对」，一份结果直接标出这次是**逻辑错**还是**视觉错**——逻辑错改代码，视觉错改界面，不用两头猜。

先承认借来的东西：TDD 的红→绿→重构、Playwright 的浏览器驱动、[poteto](https://github.com/poteto) 的「给项目生成专属验证 skill」思路。

它比 TDD 多的就是这三点：

1. **同一条命令、同一份报告**：测试结果、浏览器检查、截图清单并排放在一起，不靠人拼。
2. **问「看得见吗」**：对容器做底色不透明度、命中率、文字对比度的确定性检查 —— 这是 jsdom 单测的结构盲区。
3. **把「看图」写进 skill 的硬规矩**：`verdict: pass` 不等于可以交付；没逐张看图就只能写「未看图验证」。

## 实测

| 场景 | 逻辑层 | 像素层 | 结果 |
|---|---|---|---|
| demo · good.html | 502 ms · 2 passed | 2.3 s · 1 张图 · 0 issue | pass（2.8 s） |
| demo · bad.html | 513 ms · 2 passed | 2.3 s · 1 张图 · 2 issue（`SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST`） | fail（单测却是全绿；2.8 s） |
| 真实项目复验（Next 页面） | 2.1 s · 9 passed（子集） | 8.7 s · 3 张图 · 0 issue | pass |

![benchmark](docs/assets/benchmark.svg)

![coverage](docs/assets/coverage-matrix.svg)

自测：`npm test` 跑 24 项端到端检查（帮助、逻辑层 pass/fail、像素层好/坏、报告 JSON 必需键、超时、异常配置、无配置等）。

## 结构

```text
skills/
  tdd-plus/
    SKILL.md                 # the skill card: when to run, how to read, the hard rules
    scripts/
      tdd-plus.mjs         # CLI: test → visual → report
      ui-visual-gate.mjs     # visual layer only
      visual-gate.mjs        # playwright driver + checks
      audit-in-page.mjs      # in-page audit (opacity / hit-test / contrast)
      visual-cli.mjs · config.mjs · test-layer.mjs · report.mjs
examples/demo/               # good.html, bad.html, a tiny test file, config + steps
bench/                       # benchmark.mjs (real runs), preview-svg.mjs
tests/selftest.mjs           # 24 end-to-end checks
docs/assets · docs/data      # screenshots, benchmark data
.cursor-plugin/plugin.json   # Cursor plugin manifest
INSTALL.md                   # instructions for your agent
```

## 边界

- 它不替代 TDD：先写会失败的测试再写代码，照旧。
- 像素层只检查你 `check` 里列的容器，用确定性的指标（不透明度 / 命中 / 对比度 / 报错）；好不好看仍然靠眼睛。
- 「看图」这一层由 agent 的视觉工具完成 —— 工具不可用时，skill 要求如实写「未看图验证」并列出没看的图。

## License

MIT
