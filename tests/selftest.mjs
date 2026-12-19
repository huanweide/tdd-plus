#!/usr/bin/env node
// wholeproof 自测（端到端）：真实跑 CLI，不 mock。
// 用法：node scripts/selftest.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "skills", "wholeproof", "scripts", "wholeproof.mjs");
const visualBin = path.join(root, "skills", "wholeproof", "scripts", "ui-visual-gate.mjs");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wholeproof-selftest-"));
const goodUrl = pathToFileURL(path.join(root, "examples", "demo", "good.html")).href;

let failed = 0;
function check(cond, msg) {
  if (cond) console.log(`  ok   ${msg}`);
  else { failed++; console.log(`  FAIL ${msg}`); }
}
function run(args, opts = {}) {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: "utf8", timeout: 120000, ...opts });
  return { status: r.status, out: r.stdout || "", err: r.stderr || "" };
}
function writeConfig(dir, cfg) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "wholeproof.config.json"), JSON.stringify(cfg, null, 2), "utf8");
}

console.log("1) --help / --version");
{
  const h = run(["--help"]);
  check(h.status === 0 && h.out.includes("wholeproof"), "--help 退出 0 且有说明");
}

console.log("2) 示例工程（good.html）→ 应 PASS");
{
  const demo = path.join(root, "examples", "demo");
  const r = run(["--cwd", demo, "--out", path.join(tmp, "demo-good")]);
  check(r.status === 0, `exit 0（实际 ${r.status}）`);
  const rp = path.join(tmp, "demo-good", "report.json");
  check(fs.existsSync(rp), "写出 report.json");
  const rep = fs.existsSync(rp) ? JSON.parse(fs.readFileSync(rp, "utf8")) : {};
  check(rep.verdict === "pass", "verdict = pass");
  check(rep.logic?.status === "pass", "逻辑层 pass（npm test / node --test）");
  check(rep.logic?.counts?.passed === 2 && rep.logic?.counts?.failed === 0, `逻辑层计数 2 passed / 0 failed（实际 ${JSON.stringify(rep.logic?.counts || null)}）`);
  check(rep.visual?.pass === true && rep.visual?.shots?.length === 1, "像素层 pass 且 1 张截图");
  check(rep.visual?.shots?.[0]?.checks?.[0]?.info?.bgAlpha === 1, "抽屉 alpha = 1");
  check(rep.eyeCheck?.looked === false && rep.eyeCheck?.images?.length === 1, "eyeCheck：looked=false，1 张待看");
  const md = fs.existsSync(path.join(tmp, "demo-good", "report.md")) ? fs.readFileSync(path.join(tmp, "demo-good", "report.md"), "utf8") : "";
  check(md.includes("人眼层") && md.includes("[ ] "), "report.md 有「人眼层」待看清单");
}

console.log("3) 示例工程（bad.html）→ 应 FAIL（逻辑层仍 pass，像素层 2 个 issue）");
{
  const demo = path.join(root, "examples", "demo");
  const r = run(["--cwd", demo, "--config", "wholeproof.bad.config.json", "--out", path.join(tmp, "demo-bad")]);
  check(r.status === 1, `exit 1（实际 ${r.status}）`);
  const rep = JSON.parse(fs.readFileSync(path.join(tmp, "demo-bad", "report.json"), "utf8"));
  const codes = (rep.visual?.issues || []).map((i) => i.code);
  check(rep.logic?.status === "pass", "逻辑层仍 pass（TDD 看不见这个 bug）");
  check(rep.verdict === "fail", "总 verdict = fail");
  check(codes.includes("LOW_CONTRAST"), "报 LOW_CONTRAST（<header> 被全站深色规则染黑）");
  check(codes.some((c) => c.startsWith("SURFACE_")), `报 SURFACE_*（实际 ${codes.join(",")}）`);
}

console.log("4) 测试失败路径 → 逻辑层 FAIL，exit 1");
{
  const dir = path.join(tmp, "failing-test");
  writeConfig(dir, {
    name: "failing-test",
    test: { command: 'node -e "process.exit(1)"' },
    visual: { url: goodUrl, check: [".drawer"] },
    report: { out: "out" },
  });
  const r = run(["--cwd", dir]);
  check(r.status === 1, `exit 1（实际 ${r.status}）`);
  const rep = JSON.parse(fs.readFileSync(path.join(dir, "out", "report.json"), "utf8"));
  check(rep.logic?.status === "fail" && rep.visual?.status === "pass", "logic=fail 且 visual=pass");
  check(rep.verdict === "fail", "总 verdict = fail");
}

console.log("5) 边界：未知子命令 / 配置缺失 / 坏 JSON → exit 2");
{
  check(run(["definitely-not-a-command"]).status === 2, "未知子命令 exit 2");
  check(run(["--cwd", path.join(tmp, "nowhere")]).status === 2, "找不到配置 exit 2");
  const dir = path.join(tmp, "badjson");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "wholeproof.config.json"), "{ not json", "utf8");
  check(run(["--cwd", dir]).status === 2, "坏 JSON exit 2");
}

console.log("6) ui-visual-gate 独立入口（--json 输出纯 JSON）");
{
  const out = path.join(tmp, "vg");
  const r = spawnSync(process.execPath, [visualBin, "--url", goodUrl, "--check", ".drawer", "--out", out, "--json"], { encoding: "utf8", timeout: 120000 });
  let rep = null;
  try { rep = JSON.parse(r.stdout); } catch { /* handled below */ }
  check(r.status === 0, `exit 0（实际 ${r.status}）`);
  check(!!rep && rep.pass === true && rep.shots?.length === 1, "--json 是纯 JSON，pass=true");
  const r2 = spawnSync(process.execPath, [visualBin, "--url", pathToFileURL(path.join(root, "examples", "demo", "bad.html")).href, "--check", ".drawer", "--out", path.join(tmp, "vg-bad"), "--json"], { encoding: "utf8", timeout: 120000 });
  check(r2.status === 1, `bad.html 独立入口 exit 1（实际 ${r2.status}）`);
}

console.log(failed ? `\nSELFTEST FAILED (${failed}) — 输出目录 ${tmp}` : `\nSELFTEST PASSED — 输出目录 ${tmp}`);
process.exit(failed ? 1 : 0);
