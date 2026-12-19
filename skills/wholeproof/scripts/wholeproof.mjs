#!/usr/bin/env node
// wholeproof — TDD 证明逻辑，wholeproof 证明整件事能用：逻辑层（项目测试）+ 像素层（真浏览器视觉闸门）+ 人眼层（待看图清单）
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { loadConfig, resolveUrl, ConfigError, DEFAULT_CONFIG, DEFAULT_STEPS } from "./config.mjs";
import { runTestLayer, printTestSummary } from "./test-layer.mjs";
import { runVisualGate, UsageError } from "./visual-gate.mjs";
import { runVisualCli } from "./visual-cli.mjs";
import { renderReportMarkdown, printWholeproofSummary } from "./report.mjs";

const pkg = { version: "0.2.0" }; // 自包含：装成 skill 后没有 package.json 也能跑

function usage() {
  return `wholeproof v${pkg.version} — 整体验收：TDD 证明逻辑，wholeproof 证明整件事能用

一条命令跑完三层：
  逻辑层  项目自己的测试命令（vitest / jest / pytest / node:test / 任意命令）
  像素层  真实浏览器按步骤操作页面 → 截图 + 检查（底色不透明 / 不被盖住 / 文字对比度 / 控制台报错）
  人眼层  生成待看图清单（每张 PNG 必须逐张看，CLI 看不出难看/叠字/错位）

用法：
  wholeproof [run] [选项]          跑配置里的全部层，写 report.json + report.md
  wholeproof test [选项]           只跑逻辑层
  wholeproof visual [选项]         只跑像素层（与 ui-visual-gate 同参数）
  wholeproof init [目录] [--force] 生成 wholeproof.config.json + wholeproof.steps.json 模板

选项（run / test）：
  --cwd <dir>        项目目录（默认当前目录）
  --config <file>    配置文件（默认 <cwd>/wholeproof.config.json）
  --no-test          这次不跑逻辑层
  --no-visual        这次不跑像素层
  --out <dir>        报告目录（覆盖 report.out，默认 .wholeproof）
  --json             只把 report.json 打到 stdout
  --url --steps --check --viewports --settle --min-contrast --allow-console --headed  （覆盖 visual 配置）
  --help, --version

退出码：0 通过 / 1 有失败 / 2 用法·配置·环境错误
配置示例见 examples/demo/wholeproof.config.json
`;
}

function parseRunArgs(argv) {
  const a = { cwd: process.cwd(), config: "", json: false, noTest: false, noVisual: false, out: "", url: "", steps: "", check: [], viewports: "", headed: false, settle: undefined, minContrast: undefined, allowConsole: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const need = () => { if (i + 1 >= argv.length) throw new UsageError(`${k} 缺少数值`); return argv[++i]; };
    if (k === "--cwd") a.cwd = path.resolve(need());
    else if (k === "--config") a.config = need();
    else if (k === "--json") a.json = true;
    else if (k === "--no-test") a.noTest = true;
    else if (k === "--no-visual") a.noVisual = true;
    else if (k === "--out") a.out = need();
    else if (k === "--url") a.url = need();
    else if (k === "--steps") a.steps = need();
    else if (k === "--check") a.check.push(need());
    else if (k === "--viewports") a.viewports = need();
    else if (k === "--headed") a.headed = true;
    else if (k === "--settle") a.settle = Number(need());
    else if (k === "--min-contrast") a.minContrast = Number(need());
    else if (k === "--allow-console") a.allowConsole.push(need());
    else throw new UsageError(`不认识的参数：${k}`);
  }
  return a;
}

function visualFail(url, message) {
  return { status: "fail", pass: false, url, error: message, shots: [], issues: [{ code: "VISUAL_ERROR", viewport: null, selector: null, detail: message }], warnings: [], durationMs: 0 };
}

function timeoutForTest(tcfg) {
  if (Number(tcfg.timeoutSec) > 0) return Number(tcfg.timeoutSec) * 1000;
  if (Number(tcfg.timeoutMs) > 0) return Number(tcfg.timeoutMs);
  return 600000;
}

async function runAll(argv) {
  const a = parseRunArgs(argv);
  const cwd = a.cwd;
  const loaded = loadConfig({ cwd, config: a.config || undefined });
  if (!loaded.exists) throw new UsageError(`找不到配置文件：${loaded.configPath}\n先跑 wholeproof init 生成模板，或用 --config 指定。`);
  const cfg = loaded.config;
  const dir = loaded.dir;
  const t0 = Date.now();
  const startedAt = new Date(t0).toISOString();
  const outDir = path.resolve(dir, a.out || cfg.report?.out || ".wholeproof");
  fs.mkdirSync(outDir, { recursive: true });

  let logic = null;
  if (!a.noTest) {
    const tcfg = cfg.test || {};
    const command = String(tcfg.command || "").trim();
    if (!command) {
      logic = { status: "skipped", reason: "未配置 test.command", command: "", durationMs: 0 };
    } else {
      if (!a.json) console.log(`[wholeproof] 逻辑层：${command}`);
      logic = await runTestLayer({ command, cwd, timeoutMs: timeoutForTest(tcfg) });
      if (!a.json) printTestSummary(logic);
    }
  }

  let visual = null;
  if (!a.noVisual) {
    const v = cfg.visual || {};
    const url = a.url || v.url || "";
    if (!url) {
      visual = { status: "skipped", reason: "未配置 visual.url", pass: false, shots: [], issues: [], warnings: [], durationMs: 0 };
    } else {
      const resolvedUrl = resolveUrl(dir, url);
      const stepsCfg = a.steps || v.steps;
      let steps;
      if (Array.isArray(stepsCfg)) steps = stepsCfg;
      else if (typeof stepsCfg === "string" && stepsCfg.trim()) {
        const sp = path.resolve(dir, stepsCfg);
        if (!fs.existsSync(sp)) visual = visualFail(resolvedUrl, `步骤文件不存在：${sp}`);
        else steps = sp;
      }
      if (!visual) {
        const checks = a.check.length ? a.check : (v.check || v.checks || []);
        try {
          if (!a.json) console.log(`[wholeproof] 像素层：${resolvedUrl}`);
          const r = await runVisualGate({
            url: resolvedUrl,
            out: path.join(outDir, "shots"),
            steps,
            check: checks,
            viewports: a.viewports || v.viewports || "1280x720",
            settle: a.settle ?? v.settleMs ?? v.settle ?? 900,
            minContrast: a.minContrast ?? v.minContrast ?? 3,
            allowConsole: [...(v.allowConsole || []), ...a.allowConsole],
            headed: a.headed || !!v.headed,
            log: a.json ? () => {} : (s) => console.log(s),
          });
          visual = { status: r.pass ? "pass" : "fail", ...r };
        } catch (e) {
          visual = visualFail(resolvedUrl, e instanceof UsageError ? e.message : (e && e.stack ? e.stack : String(e)));
        }
      }
    }
  }

  if (visual && Array.isArray(visual.shots)) {
    visual.shots = visual.shots.map((s) => ({ ...s, rel: path.relative(outDir, s.png).replace(/\\/g, "/") }));
  }

  const layersRan = [logic, visual].filter((x) => x && x.status !== "skipped");
  const anyFail = [logic, visual].some((x) => x && x.status === "fail");
  const verdict = layersRan.length > 0 && !anyFail ? "pass" : "fail";
  const images = (visual?.shots || []).map((s) => ({ viewport: s.viewport, name: s.name, file: s.png, rel: s.rel }));

  const report = {
    tool: "wholeproof",
    version: pkg.version,
    name: cfg.name || path.basename(cwd),
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    cwd,
    verdict,
    logic,
    visual,
    eyeCheck: { looked: false, images },
  };
  fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2), "utf8");
  fs.writeFileSync(path.join(outDir, "report.md"), renderReportMarkdown(report), "utf8");
  if (a.json) console.log(JSON.stringify(report, null, 2));
  else printWholeproofSummary(report, outDir);
  return verdict === "pass" ? 0 : 1;
}

async function runTestOnly(argv) {
  const a = parseRunArgs(argv);
  const loaded = loadConfig({ cwd: a.cwd, config: a.config || undefined });
  if (!loaded.exists) throw new UsageError(`找不到配置文件：${loaded.configPath}`);
  const tcfg = loaded.config.test || {};
  const command = String(tcfg.command || "").trim();
  if (!command) { console.error("[wholeproof] 配置里没有 test.command"); return 2; }
  const logic = await runTestLayer({ command, cwd: a.cwd, timeoutMs: timeoutForTest(tcfg) });
  if (a.json) console.log(JSON.stringify(logic, null, 2));
  else printTestSummary(logic);
  return logic.status === "pass" ? 0 : 1;
}

function runInit(argv) {
  const force = argv.includes("--force");
  const rest = argv.filter((x) => !x.startsWith("-"));
  const dir = path.resolve(rest[0] || process.cwd());
  fs.mkdirSync(dir, { recursive: true });
  const cfgPath = path.join(dir, "wholeproof.config.json");
  const stepsPath = path.join(dir, "wholeproof.steps.json");
  const wrote = [];
  if (force || !fs.existsSync(cfgPath)) { fs.writeFileSync(cfgPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\n", "utf8"); wrote.push(cfgPath); }
  if (force || !fs.existsSync(stepsPath)) { fs.writeFileSync(stepsPath, JSON.stringify(DEFAULT_STEPS, null, 2) + "\n", "utf8"); wrote.push(stepsPath); }
  console.log(wrote.length ? "[wholeproof] 已写入：\n  " + wrote.join("\n  ") : "[wholeproof] 两个文件都已存在（要覆盖加 --force）");
  console.log("\n下一步：\n  1) 改 wholeproof.config.json：test.command、visual.url、visual.check（要体检的容器选择器）\n  2) 改 wholeproof.steps.json：打开 → 点击 → 截图/体检 的步骤\n  3) 运行 wholeproof");
  return 0;
}

async function main() {
  const argv = process.argv.slice(2);
  let cmd = "run";
  if (argv[0] && !argv[0].startsWith("-")) cmd = argv.shift();
  if (cmd === "visual") return await runVisualCli(argv);
  if (cmd === "help" || argv.includes("--help") || argv.includes("-h")) { console.log(usage()); return 0; }
  if (cmd === "version" || argv.includes("--version")) { console.log(pkg.version); return 0; }
  if (cmd === "init") return runInit(argv);
  if (cmd === "test") return await runTestOnly(argv);
  if (cmd === "run") return await runAll(argv);
  console.error(`[wholeproof] 不认识的子命令：${cmd}\n`);
  console.error(usage());
  return 2;
}

main().then((code) => process.exit(code)).catch((e) => {
  console.error("[wholeproof] " + (e && e.message ? e.message : e));
  if (!(e instanceof UsageError) && !(e instanceof ConfigError) && e && e.stack) console.error(e.stack);
  process.exit(2);
});
