# tdd-all

> TDD 的闭环验收器：一条命令跑完 **项目自己的测试（逻辑层）** + **真浏览器的视觉闸门（像素层）**，生成一份带图待看的验收报告（`report.md` / `report.json`）。

[![tests](https://img.shields.io/badge/selftest-24%20checks%20pass-brightgreen)](#自测)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

TDD 能证明「函数、状态、接口」是对的；证明不了「这扇抽屉真的从屏幕上看得见」。
`tdd-all` 补上这一层——而且**不替你看图**：报告的最后一节是逐张截图的勾选清单，叠字、错位、难看必须人（或多模态模型）打开图确认。

![三层各管什么：覆盖矩阵](docs/assets/coverage-matrix.svg)

## 它管哪三层

| 层 | 是什么 | 证据 |
|---|---|---|
| 逻辑层 | 项目自己的测试命令（vitest / jest / pytest / node:test / 任意脚本） | 退出码 + 解析出的通过/失败/跳过计数 + 输出末尾 |
| 像素层 | 真浏览器（系统 Chrome headless）按步骤操作页面 → 截图 + 计算样式体检 | 每张 PNG、`report.json` 里每项的 `alpha / hit / contrast` 数字、console 报错 |
| 人眼层 | 工具替不了的事：叠字、错位、截断、难看、图文不符 | 截图的勾选清单 + `eyeCheck`（永远从 `looked:false` 开始） |

### 像素层查什么

| 代码 | 含义 |
|---|---|
| `SURFACE_NOT_OPAQUE` | 容器自身的底色半透明 — 正文从背后穿出来 |
| `SURFACE_MAYBE_TRANSPARENT` | 有实色 `background-color`，但 `background-image` 里写了半透明层 — 肉眼看是否透底 |
| `HIT_OUTSIDE` | 容器可见中心点的 `elementFromPoint` 命中的不是它自己 — 被别的东西盖住 / `pointer-events:none` |
| `LOW_CONTRAST` | 子树里可见文字（含伪元素 `::before/::after` 的 `content`）与祖先链合成底色的对比度低于阈值（默认 3.0） |
| `TARGET_MISSING` / `TARGET_INVISIBLE` | 要体检的容器不存在 / 不可见 |
| `PAGE_ERROR` / `CONSOLE_ERROR` | 页面运行时异常、`console.error`（`Failed to load resource` 只记 warning，可用 `allowConsole` 正则忽略） |
| `STEP_FAILED` | 某一步操作（点击/等待/填写/按键…）失败 — 按钮没找到或点不到 |

**它查不出**叠字、错位、截断、难看、图文不符——这些只能逐张看图。CLI 的 PASS 永远只代表「程序能测的那几项」过了。

### 覆盖矩阵（文字版）

| 问题类型 | TDD 逻辑测试 | 像素层（程序） | 人眼层 |
|---|---|---|---|
| 函数 / 状态 / 接口逻辑错 | ✓ | — | — |
| 弹层透明、透底、被别的元素盖住 | — | ✓ | — |
| 文字与底色的对比度不够 | — | ✓ | — |
| 运行时 JS 报错 / 控制台错误 | — | ✓ | — |
| 按钮点不到 / 目标缺失 / 操作步骤走不通 | 部分（只在写了对应测试时） | ✓ | — |
| 叠字、错位、截断、难看、图文不符 | — | — | ✓ |

## 实测数据

![tdd-all 实测数据](docs/assets/benchmark.svg)

某次实测（2026-12-19，Windows，Node v24.15.0，系统 Chrome headless，`npm run bench` 可复现；原始数值见 [`docs/data/benchmark.json`](docs/data/benchmark.json)）：

| 场景 | 逻辑层 | 像素层 | 总耗时 | 结果 |
|---|---|---|---|---|
| `demo · good.html` | 2 条测试通过（0.54s） | 1 张截图，0 issue（2.59s） | 3.1s | **PASS**（exit 0） |
| `demo · bad.html` | 2 条测试通过（0.49s） | 1 张截图，**2 个 issue**（2.46s） | 2.9s | **FAIL**（exit 1） |
| 真实项目复验：一个线上 Next.js 页面的右侧抽屉 | 9 条单测子集通过（2.07s） | 2 个桌面状态 + 1 个窄屏，3 张截图，0 issue（8.68s） | 10.8s | **PASS**（exit 0） |

第二行才是重点：**逻辑测试全绿，页面却是坏的**。像素层给出的两个问题是：

```
SURFACE_MAYBE_TRANSPARENT  抽屉底色 alpha = 0.03（一个名字像实色、其实是 3% 水洗墨的变量）
LOW_CONTRAST               抽屉里的 <header> 被全站深色规则染成 rgba(2,6,23,0.74)，深字压在深玻璃上，对比度 1.51 : 1
```

修好后同一份体检变成：抽屉 `alpha = 1`、`hit = 1`、0 issue。修复前后的真实截图（就是 `npm run bench` 产出的那两张）：

| `bad.html`（修之前） | `good.html`（修之后） |
|---|---|
| ![bad fixture](docs/assets/fixture-bad.png) | ![good fixture](docs/assets/fixture-good.png) |

> 真实项目复验的细分数据见 [`docs/data/live-run.json`](docs/data/live-run.json)：逻辑层当时只跑了 9 条单测的子集，不是全量；像素层 3 张截图里有 1 张是窄屏（该项目的窄屏只看了页面，因为其侧边按钮在窄屏下被应用自己隐藏）。

## 安装

需要 Node ≥ 18 和任意一个 Chromium 内核浏览器（Chrome / Edge；也可设 `TDD_ALL_CHROME` 指定路径）。

```bash
git clone https://github.com/huanweide/tdd-all.git
cd tdd-all
npm install            # 只装一个依赖：playwright-core（不下载浏览器，直接用系统 Chrome/Edge）
npm test               # 自测：24 项检查，真跑 CLI（不 mock）
```

或全局装：

```bash
npm i -g .             # 之后在任何目录可用 tdd-all 和 ui-visual-gate
```

不想装也可以直接 `node bin/tdd-all.mjs …` / `node bin/ui-visual-gate.mjs …`。

## 三步上手

```bash
# 1) 在项目根目录生成配置模板（tdd-all.config.json + tdd-all.steps.json）
tdd-all init

# 2) 改两个文件：test.command / visual.url / steps（见下）
# 3) 一条命令三层全跑
tdd-all
```

也可以直接跑仓库里的示例工程：

```bash
cd examples/demo
node ../../bin/tdd-all.mjs                                             # good.html → PASS (exit 0)
node ../../bin/tdd-all.mjs --config tdd-all.bad.config.json            # bad.html  → FAIL (exit 1，2 个 issue)
```

终端输出（摘要）：

```
[tdd-all] 逻辑层：npm test
[逻辑] npm test → PASS（exit 0）2.1s — Tests  9 passed (9)
[tdd-all] 像素层：http://127.0.0.1:3001/…
[1280x720] shot cards → …/shots/1280x720-cards.png
[1280x720]   check .ih-drawer: OK — surface alpha=1 hit=1 texts=44 rect=784,10,440,700
…
== tdd-all ==
[逻辑] … → PASS（exit 0）2.1s — Tests  9 passed (9)
[像素] PASS · 3 shot(s) · 0 issue(s) · 8.7s
[人眼] 待逐张看：shots/1280x720-cards.png , shots/1280x720-interaction.png , shots/390x844-mobile-page.png
报告：…/.tdd-all/report.md
VERDICT: PASS（程序能测的过了——还差你逐张看图）
```

产物在 `.tdd-all/`：

- `report.json` — 机器可读（`verdict` / `logic` / `visual` / `eyeCheck`）
- `report.md` — 人的验收报告：三层结论表 + 问题列表 + 截图清单 + 逐张勾选框
- `shots/*.png` — 每张截图
- `shots/report.json` — 像素层自己的原始报告（`ui-visual-gate --json` 同款）

退出码：`0` 通过 · `1` 有失败（逻辑测试失败、任一 issue、超时） · `2` 用法/配置/环境错误。

## 配置：`tdd-all.config.json`

```jsonc
{
  "name": "my-app",
  "test": { "command": "npm test", "timeoutSec": 600 },
  "visual": {
    "url": "http://localhost:3000/",          // 也支持 file:// 或相对配置目录的路径
    "steps": "tdd-all.steps.json",            // 步骤脚本；也可以直接写数组
    "check": [".my-drawer"],                  // 默认要体检的容器选择器（步骤里可各自覆盖）
    "viewports": ["1280x720", "390x844"],     // 或 "1280x720,390x844"
    "minContrast": 3,
    "settleMs": 900,
    "allowConsole": ["^Warning: .*experimental"]
  },
  "report": { "out": ".tdd-all" }             // 相对配置文件所在目录
}
```

命令行覆盖：`--url` `--steps` `--check` `--viewports` `--settle` `--min-contrast` `--allow-console` `--headed` `--out` `--cwd` `--config` `--no-test` `--no-visual` `--json`。

### 步骤脚本：`tdd-all.steps.json`

一个数组，按顺序执行；每步可以带 `"wait"` 在动作后等毫秒：

```jsonc
[
  { "waitFor": ".my-drawer" },                              // 等元素可见（默认 8s 超时）
  { "click": "button[aria-label='打开互动']" },             // 点一下
  { "wait": 300 },
  { "shot": "cards", "check": [".my-drawer"] },             // 截图 + 体检这些选择器（缺省用 --check）
  { "click": ".my-drawer .card:first-child" },              // 进入详情
  { "wait": 300 },
  { "shot": "detail", "check": [".my-drawer"] },
  { "fill": { "selector": "textarea", "text": "写点什么" } },// 填输入框
  { "press": "Enter", "selector": "textarea" },             // 按键（不给 selector 就按在页面上）
  { "eval": "window.scrollTo(0, 0)" },                      // 任意页面内 JS
  { "goto": "http://localhost:3000/other" },
  { "only": "1280x720", "click": ".desktop-only-button", "shot": "after-click" }   // 只在指定视口跑
]
```

没有 `shot` 步骤时，跑完自动截一张 `final`。`check` 体检的就是你想确认「真的看得见」的那层容器（抽屉 / 弹层 / 卡片本身）。

### `ui-visual-gate`（= `tdd-all visual`）

只跑像素层，参数相同，适合塞进别的流水线：

```bash
ui-visual-gate --url http://localhost:3000/ --steps steps.json --check .my-drawer --viewports 1280x720,390x844 --out ./vg-out
ui-visual-gate --url ./page.html --check .panel --json       # 只打印 report.json
```

## 报告长什么样

- `report.md`：结论表（逻辑层 / 像素层 / 人眼层）+ 每层依据；逻辑层计数与输出末尾 30 行；像素层每个 issue 的代码、视口、选择器、细节；截图嵌入与每项 `alpha / hit / texts`；**人眼层**逐张的 `- [ ]` 勾选清单。
- `report.json` 顶层：

```jsonc
{
  "tool": "tdd-all", "version": "0.1.0", "name": "…", "startedAt": "…", "finishedAt": "…", "durationMs": 10759,
  "cwd": "…", "verdict": "pass",                 // pass 仅当：至少跑了一层，且没有失败的层
  "logic": { "status": "pass", "command": "…", "exitCode": 0, "durationMs": 2072, "counts": { "passed": 9, "failed": 0, "skipped": 0, "total": 9, "framework": "vitest/jest", "line": "Tests  9 passed (9)" }, "tail": ["…"] },
  "visual": { "status": "pass", "pass": true, "url": "…", "shots": [ { "viewport": "1280x720", "name": "cards", "png": "…", "rel": "shots/1280x720-cards.png", "checks": [ { "selector": ".ih-drawer", "exists": true, "info": { "bgAlpha": 1, "hitRatio": 1, "textCount": 44 }, "issues": [] } ] } ], "issues": [], "warnings": [], "reportPath": "…" },
  "eyeCheck": { "looked": false, "images": [ { "viewport": "1280x720", "name": "cards", "file": "…png", "rel": "shots/1280x720-cards.png" } ] }
}
```

`verdict: "pass"` 永远不等于「已交付」：`eyeCheck.looked` 永远是 `false`，要你自己看图后确认。

## 给 AI agent 用（skill）

仓库里的 [`skill/SKILL.md`](skill/SKILL.md) 是给 agent 的方法卡：什么时候必须跑 `tdd-all`、怎么读报告、硬规矩（**不许用 CLI 的 PASS 代替看图**；没看图就写「未看图验证」）。装到 DSH 技能目录：

```bash
cp -r skill ~/.dsh/skills/tdd-all
```

## 自测

```bash
npm test
```

`scripts/selftest.mjs` 真跑 CLI（不 mock），24 项检查：`--help`；示例工程 good → exit 0 且计数解析为 2 passed；bad → exit 1 且报 `SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST`；测试失败路径 → exit 1 且 logic=fail / visual=pass；未知子命令 / 配置缺失 / 坏 JSON → exit 2；`ui-visual-gate --json` 独立入口输出纯 JSON。

## 重新生成实测图

```bash
npm run bench
```

会真跑两遍示例工程（good / bad），把数值写进 `docs/data/benchmark.json`，并重画 `docs/assets/benchmark.svg` 与两张样例截图。`docs/data/live-run.json` 是一次真实项目复验的人工记录（不随 bench 更新）。

## 边界与不做的事

- **不下载浏览器**：用系统已装的 Chrome / Edge（`playwright-core` 即可）。找不到时可用 `TDD_ALL_CHROME` 指定。
- **不做视觉回归 diff**：这是「这一屏现在对不对」的体检，不是像素级前后对比。
- **不替你审美**：叠字、错位、截断、难看、图文不符只能看图发现。
- **不修你项目的 bug**：它只负责给出证据与报告。
- **不做移动端真机**：窄屏只是改视口宽度，不是真手机（触摸、软键盘、滚动惯性不在范围内）。
- **不替代 TDD**：逻辑层跑的就是你自己的测试；三层是并列的，不是互相替代。
- 覆盖矩阵里「部分」那一格：`tdd-all` 不会自动生成测试用例；交互步骤走不通能被 `STEP_FAILED` 抓到，是因为步骤脚本里写了那一步。

## 出处

这套做法来自一次真实翻车：单测 5591 条全绿、构建通过、接口 200、页面 HTML 200——但打开页面，右侧「互动」抽屉的底色是 `rgba(58,44,24,.03)`，头部被全站 `header` 规则染成深色玻璃，深字压深底**根本看不清**。逻辑测试一个都没抓到；真浏览器体检两秒就抓到了。之后把它固化成 `ui-visual-gate`，再和「跑项目自己的测试」合并成 `tdd-all`。

## License

[MIT](LICENSE)
