#!/usr/bin/env node
// 实测基准：真跑 wholeproof（系统 Chrome headless），产出
//   docs/data/benchmark.json   （机器可读）
//   docs/assets/benchmark.svg  （README 用的数据图）
//   docs/assets/fixture-good.png / fixture-bad.png（样例截图）
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "skills", "wholeproof", "scripts", "wholeproof.mjs");
const demo = path.join(root, "examples", "demo");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wholeproof-bench-"));
const dataDir = path.join(root, "docs", "data");
const assetsDir = path.join(root, "docs", "assets");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });

function runWholeproof(extra) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [bin, "--json", ...extra], { encoding: "utf8", timeout: 240000 });
  let rep = null;
  try { rep = JSON.parse(r.stdout); } catch { /* keep null */ }
  return { exitCode: r.status, wallMs: Date.now() - t, report: rep };
}

function brief(name, run, outDir) {
  const rep = run.report || {};
  const first = rep.visual?.shots?.[0]?.checks?.[0]?.info || {};
  return {
    name,
    exitCode: run.exitCode,
    wallMs: run.wallMs,
    totalMs: rep.durationMs ?? null,
    verdict: rep.verdict ?? null,
    logic: rep.logic ? { status: rep.logic.status, ms: rep.logic.durationMs, passed: rep.logic.counts?.passed ?? null, failed: rep.logic.counts?.failed ?? null, line: rep.logic.summaryLine || null } : null,
    visual: rep.visual ? {
      status: rep.visual.status, ms: rep.visual.durationMs,
      shots: rep.visual.shots?.length ?? 0, issues: rep.visual.issues?.length ?? 0,
      warnings: rep.visual.warnings?.length ?? 0,
      codes: [...new Set((rep.visual.issues || []).map((i) => i.code))],
      firstCheck: { alpha: first.bgAlpha ?? null, hit: first.hitRatio ?? null, texts: first.textCount ?? null },
    } : null,
    shot: rep.visual?.shots?.[0]?.png ? path.join(outDir, "shots", path.basename(rep.visual.shots[0].png)) : null,
  };
}

const outGood = path.join(tmp, "good");
const outBad = path.join(tmp, "bad");
const goodRun = runWholeproof(["--cwd", demo, "--out", outGood]);
const badRun = runWholeproof(["--cwd", demo, "--config", "wholeproof.bad.config.json", "--out", outBad]);
const good = brief("demo · good.html", goodRun, outGood);
const bad = brief("demo · bad.html", badRun, outBad);

if (good.shot && fs.existsSync(good.shot)) fs.copyFileSync(good.shot, path.join(assetsDir, "fixture-good.png"));
if (bad.shot && fs.existsSync(bad.shot)) fs.copyFileSync(bad.shot, path.join(assetsDir, "fixture-bad.png"));

let live = null;
try { live = JSON.parse(fs.readFileSync(path.join(dataDir, "live-run.json"), "utf8")); } catch { /* optional */ }

const bench = {
  generatedAt: new Date().toISOString(),
  env: { node: process.version, platform: `${os.type()} ${os.release()}`, arch: process.arch },
  cases: [good, bad],
  liveRun: live,
};
fs.writeFileSync(path.join(dataDir, "benchmark.json"), JSON.stringify(bench, null, 2) + "\n", "utf8");

// ── SVG 图 ────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
const W = 980, H = 440;
const issuesBars = [
  { label: "bad.html（故意做坏）", value: bad.visual?.issues ?? 0, color: "#c0392b" },
  { label: "good.html（已修好）", value: good.visual?.issues ?? 0, color: "#2e7d5b" },
];
if (live) issuesBars.push({ label: "真实项目复验", value: live.visual?.issues ?? 0, color: "#2e7d5b" });

const times = [
  { label: "demo · good.html", logic: good.logic?.ms ?? 0, visual: good.visual?.ms ?? 0 },
  { label: "demo · bad.html", logic: bad.logic?.ms ?? 0, visual: bad.visual?.ms ?? 0 },
];
if (live) times.push({ label: "真实项目复验", logic: live.logic?.ms ?? 0, visual: live.visual?.ms ?? 0 });

const p = [];
p.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif">`);
p.push(`<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#3a2f20" flood-opacity="0.10"/></filter></defs>`);
p.push(`<rect width="${W}" height="${H}" fill="#fbf7ee"/>`);
p.push(`<rect x="0" y="0" width="${W}" height="6" fill="#b5733f"/>`);
p.push(`<text x="34" y="46" font-size="24" font-weight="700" fill="#2a2118">wholeproof 实测数据</text>`);
p.push(`<text x="34" y="68" font-size="12.5" fill="#7a6a55">${esc(bench.generatedAt.slice(0, 10))} · ${esc(bench.env.platform)} · Node ${esc(bench.env.node)} · 系统 Chrome headless（真跑，不是示意）</text>`);

// Panel A: issues detected
const ax = 34, ay = 92, aw = 430, ah = 312;
p.push(`<rect x="${ax}" y="${ay}" width="${aw}" height="${ah}" rx="12" fill="#fffdf8" stroke="#e6dcc8" filter="url(#sh)"/>`);
p.push(`<text x="${ax + 20}" y="${ay + 30}" font-size="15" font-weight="700" fill="#2a2118">检出问题数（像素层 issue 数）</text>`);
p.push(`<text x="${ax + 20}" y="${ay + 50}" font-size="12" fill="#7a6a55">坏样例的 2 个 issue：底色透出（可疑）+ 文字看不清</text>`);
const aBase = ay + ah - 54, aMax = 2, aH = 168;
const aBars = issuesBars;
const aSlot = aw / aBars.length;
[0, 1, 2].forEach((v) => {
  const y = aBase - (v / aMax) * aH;
  p.push(`<line x1="${ax + 24}" y1="${y}" x2="${ax + aw - 24}" y2="${y}" stroke="#eadfca" stroke-dasharray="3 4"/>`);
  p.push(`<text x="${ax + 18}" y="${y + 4}" font-size="11" fill="#9a8a74" text-anchor="end">${v}</text>`);
});
aBars.forEach((b, i) => {
  const cx = ax + aSlot * i + aSlot / 2, bw = 72;
  const h = Math.max(2, (b.value / aMax) * aH);
  p.push(`<rect x="${cx - bw / 2}" y="${aBase - h}" width="${bw}" height="${h}" rx="6" fill="${b.color}" opacity="${b.value ? 0.92 : 0.35}"/>`);
  p.push(`<text x="${cx}" y="${aBase - h - 9}" font-size="20" font-weight="700" fill="${b.value ? b.color : "#2e7d5b"}" text-anchor="middle">${b.value}</text>`);
  p.push(`<text x="${cx}" y="${aBase + 20}" font-size="12" fill="#5b4d3c" text-anchor="middle">${esc(b.label)}</text>`);
});
p.push(`<text x="${ax + 20}" y="${ay + ah - 12}" font-size="11.5" fill="#8a7a64">bad → exit 1；good / 真实项目 → exit 0（程序能测的过了）</text>`);

// Panel B: stacked durations
const bx = 492, by = 92, bw2 = 454, bh = 312;
p.push(`<rect x="${bx}" y="${by}" width="${bw2}" height="${bh}" rx="12" fill="#fffdf8" stroke="#e6dcc8" filter="url(#sh)"/>`);
p.push(`<text x="${bx + 20}" y="${by + 30}" font-size="15" font-weight="700" fill="#2a2118">耗时（秒）· 逻辑层 + 像素层</text>`);
p.push(`<rect x="${bx + 20}" y="${by + 42}" width="12" height="10" rx="2" fill="#4a6fa5"/><text x="${bx + 38}" y="${by + 51}" font-size="11.5" fill="#5b4d3c">逻辑层（项目测试）</text>`);
p.push(`<rect x="${bx + 170}" y="${by + 42}" width="12" height="10" rx="2" fill="#c98a3c"/><text x="${bx + 188}" y="${by + 51}" font-size="11.5" fill="#5b4d3c">像素层（真浏览器）</text>`);
const maxTotal = Math.max(1, ...times.map((t) => (t.logic + t.visual) / 1000));
const scaleMax = Math.ceil(maxTotal);
const barX = bx + 128, barMaxW = bw2 - 128 - 74;
times.forEach((t, i) => {
  const y = by + 92 + i * 66;
  p.push(`<text x="${bx + 20}" y="${y + 16}" font-size="12.5" fill="#3d3225">${esc(t.label)}</text>`);
  const lw = ((t.logic / 1000) / scaleMax) * barMaxW;
  const vw = ((t.visual / 1000) / scaleMax) * barMaxW;
  p.push(`<rect x="${barX}" y="${y}" width="${Math.max(1, lw)}" height="24" rx="4" fill="#4a6fa5"/>`);
  p.push(`<rect x="${barX + lw}" y="${y}" width="${Math.max(1, vw)}" height="24" rx="4" fill="#c98a3c"/>`);
  p.push(`<text x="${barX + lw + vw + 8}" y="${y + 16}" font-size="12.5" font-weight="700" fill="#2a2118">${((t.logic + t.visual) / 1000).toFixed(1)}s</text>`);
});
p.push(`<text x="${bx + 20}" y="${by + bh - 22}" font-size="11.5" fill="#8a7a64">真实复验：逻辑层只跑 9 条子集，像素层 2 状态 + 1 窄屏；demo 逻辑层 2 条</text>`);
p.push(`<text x="${ax}" y="${H - 12}" font-size="11.5" fill="#9a8a74">数据来源：docs/data/benchmark.json · 重新生成：npm run bench</text>`);
p.push(`</svg>`);
fs.writeFileSync(path.join(assetsDir, "benchmark.svg"), p.join("\n") + "\n", "utf8");

console.log(JSON.stringify({ good: { verdict: good.verdict, logicMs: good.logic?.ms, visualMs: good.visual?.ms, issues: good.visual?.issues }, bad: { verdict: bad.verdict, logicMs: bad.logic?.ms, visualMs: bad.visual?.ms, issues: bad.visual?.issues, codes: bad.visual?.codes } }, null, 2));
console.log("wrote docs/data/benchmark.json, docs/assets/benchmark.svg, docs/assets/fixture-good.png, docs/assets/fixture-bad.png");
