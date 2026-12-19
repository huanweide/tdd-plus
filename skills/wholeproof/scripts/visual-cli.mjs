// ui-visual-gate 兼容的独立命令行（wholeproof visual 也用它）
import { runVisualGate, printVisualSummary, UsageError } from "./visual-gate.mjs";

export function visualUsage() {
  return `ui-visual-gate — UI 视觉验收闸门（wholeproof visual 同款）

用法：
  ui-visual-gate --url <URL> [选项]

选项：
  --url <URL>              要验收的页面（file:// / http:// 都行）
  --out <DIR>              截图与 report.json 的目录（默认：./visual-out/<时间戳>）
  --steps <FILE.json>      步骤脚本：[{click},{wait},{waitFor},{fill},{press},{eval},{shot}]（见下）
  --click <SELECTOR>       简单模式：按顺序点若干下再截图（可重复）
  --check <SELECTOR>       要体检并截图的容器（可重复；建议就是那个「抽屉 / 弹层 / 卡片」本身）
  --viewports <LIST>       视口列表，如 1280x720,390x844（默认 1280x720）
  --settle <ms>            首次加载后的等待（默认 900）
  --min-contrast <n>       文字对比度下限（默认 3.0；<3 视为看不清，直接 issue）
  --allow-console <正则>   console.error 里命中的当忽略（可重复；「Failed to load resource」总是只算 warning）
  --headed                 显示浏览器窗口（默认无头）
  --json                   只打印 report.json 内容
  --help

steps 示例（数组）：
  [
    {"click": ".btn-open"},
    {"wait": 600},
    {"shot": "drawer", "check": [".my-drawer"]},
    {"click": ".my-drawer .card"},
    {"wait": 500},
    {"shot": "detail", "check": [".my-drawer"]}
  ]
  shot 时如果传了 "check" 就只体检这些选择器；否则用命令行 --check。
  steps 里没有 shot 时，跑完自动截一张 final。
  某一步可加 {"only":"1280x720"}（或数组）：只在这个视口跑（窄屏没有同一个按钮时用）。

退出码：0 通过；1 有 issue；2 用法/环境错误。
重要：CLI 的 PASS 只代表「程序能测的这几项」过了；叠字/错位/难看必须逐张看图。
`;
}

export function parseVisualArgs(argv) {
  const a = { url: "", out: "", steps: "", click: [], check: [], viewports: "1280x720", settle: 900, minContrast: 3, allowConsole: [], headed: false, json: false };
  const need = (i, k) => {
    if (i + 1 >= argv.length) { console.error(`[ui-gate] ${k} 缺少数值`); throw new UsageError(`${k} 缺少数值`); }
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--url") a.url = need(i++, k);
    else if (k === "--out") a.out = need(i++, k);
    else if (k === "--steps") a.steps = need(i++, k);
    else if (k === "--click") a.click.push(need(i++, k));
    else if (k === "--check") a.check.push(need(i++, k));
    else if (k === "--viewports" || k === "--viewport") a.viewports = need(i++, k);
    else if (k === "--settle") a.settle = Number(need(i++, k)) || 900;
    else if (k === "--min-contrast") a.minContrast = Number(need(i++, k)) || 3;
    else if (k === "--allow-console") a.allowConsole.push(need(i++, k));
    else if (k === "--headed") a.headed = true;
    else if (k === "--json") a.json = true;
    else if (k === "--help" || k === "-h") { a.help = true; }
    else throw new UsageError(`不认识的参数：${k}`);
  }
  return a;
}

export async function runVisualCli(argv) {
  let args;
  try {
    args = parseVisualArgs(argv);
  } catch (e) {
    console.error(`[ui-gate] ${e.message}`);
    return 2;
  }
  if (args.help) { console.log(visualUsage()); return 0; }
  if (!args.url) { console.error("[ui-gate] 缺少 --url"); console.error(visualUsage()); return 2; }
  let report;
  try {
    report = await runVisualGate({ ...args, log: args.json ? () => {} : undefined });
  } catch (e) {
    console.error("[ui-gate] " + (e instanceof UsageError ? e.message : (e && e.stack ? e.stack : e)));
    return 2;
  }
  if (args.json) console.log(JSON.stringify(report, null, 2));
  else printVisualSummary(report);
  return report.pass ? 0 : 1;
}
