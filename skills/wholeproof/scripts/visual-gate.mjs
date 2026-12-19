// 像素层引擎：真实浏览器 → 截图 → 计算样式 → 命中/对比度 → 结构化报告
//
// 检查项（每个 shot 的每个 check 选择器）：
//   SURFACE_NOT_OPAQUE / SURFACE_MAYBE_TRANSPARENT  容器自身底色不透明
//   HIT_OUTSIDE                                      容器可见区域取样命中落在自己身上
//   LOW_CONTRAST                                     子树可见文字 vs 祖先链合成底色
//   TARGET_MISSING / TARGET_INVISIBLE
//   PAGE_ERROR / CONSOLE_ERROR / STEP_FAILED
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { auditInPage } from "./audit-in-page.mjs";

const require = createRequire(import.meta.url);

export class UsageError extends Error {}

export function loadPlaywright() {
  const appdata = process.env.APPDATA || "";
  const cands = [
    process.env.WHOLEPROOF_PLAYWRIGHT,
    process.env.UI_GATE_PLAYWRIGHT,
    "playwright-core",
    "playwright",
    appdata ? path.join(appdata, "npm", "node_modules", "playwright-core") : "",
  ].filter(Boolean);
  for (const c of cands) {
    try {
      return require(c);
    } catch {
      /* try next */
    }
  }
  throw new UsageError("找不到 playwright-core。装一个：npm i -g playwright-core（或设 WHOLEPROOF_PLAYWRIGHT=<模块目录>）");
}

export function findBrowser() {
  const cands = [
    process.env.WHOLEPROOF_CHROME,
    process.env.UI_GATE_CHROME,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const c of cands) if (c && fs.existsSync(c)) return c;
  return null;
}

export function parseViewports(spec) {
  const list = Array.isArray(spec) ? spec : String(spec || "1280x720").split(",");
  return list.map((s) => {
    const m = String(s).trim().match(/^(\d+)x(\d+)$/);
    if (!m) throw new UsageError(`视口写法要像 1280x720：${s}`);
    return { w: Number(m[1]), h: Number(m[2]), label: `${m[1]}x${m[2]}` };
  });
}

/**
 * @param {object} o
 * @param {string} o.url
 * @param {string} [o.out]             输出目录（绝对路径；缺省 ./visual-out/<ts>）
 * @param {Array|string} [o.steps]     步骤数组，或步骤 JSON 文件路径
 * @param {string[]} [o.click]
 * @param {string[]} [o.check]         默认要体检的选择器
 * @param {string|string[]} [o.viewports]
 * @param {number} [o.settle]          首次加载后等待 ms
 * @param {number} [o.minContrast]
 * @param {string[]} [o.allowConsole]
 * @param {boolean} [o.headed]
 * @param {(s:string)=>void} [o.log]   null/undefined → console.log；传 () => {} 静默
 */
export async function runVisualGate(o) {
  if (!o || !o.url) throw new UsageError("缺少 url");
  const log = o.log === undefined ? (s) => console.log(s) : o.log;
  const startedAt = Date.now();
  const { chromium } = loadPlaywright();
  const outDir = o.out ? path.resolve(o.out) : path.resolve(process.cwd(), "visual-out", String(Date.now()));
  fs.mkdirSync(outDir, { recursive: true });

  let steps = [];
  if (typeof o.steps === "string" && o.steps) {
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(path.resolve(o.steps), "utf8"));
    } catch (e) {
      throw new UsageError(`读不了步骤文件 ${o.steps}：${e.message}`);
    }
    steps = Array.isArray(raw) ? raw : (raw.steps || []);
  } else if (Array.isArray(o.steps)) {
    steps = o.steps.slice();
  } else if (Array.isArray(o.click) && o.click.length) {
    for (const c of o.click) { steps.push({ click: c }); steps.push({ wait: 500 }); }
  }
  const defaultChecks = Array.isArray(o.check) ? o.check.slice() : [];
  if (!steps.some((s) => s.shot)) steps.push({ shot: "final" });
  const viewports = parseViewports(o.viewports || "1280x720");
  const settle = Number.isFinite(Number(o.settle)) ? Number(o.settle) : 900;
  const minContrast = Number.isFinite(Number(o.minContrast)) ? Number(o.minContrast) : 3;
  const allowConsole = Array.isArray(o.allowConsole) ? o.allowConsole : [];

  const browser = await chromium.launch({
    headless: !o.headed,
    executablePath: findBrowser() || undefined,
    args: ["--no-sandbox", "--force-device-scale-factor=1"],
  });

  const report = { url: o.url, startedAt: new Date(startedAt).toISOString(), viewports: viewports.map((v) => v.label), shots: [], issues: [], warnings: [], pass: false, looked: false };
  try {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const pageErrors = [], consoleErrors = [], resourceErrors = [];
      page.on("pageerror", (e) => pageErrors.push(String(e && e.message ? e.message : e)));
      page.on("console", (m) => {
        if (m.type() !== "error") return;
        const t = m.text();
        if (/^Failed to load resource/i.test(t)) resourceErrors.push(t);
        else consoleErrors.push(t);
      });
      await page.goto(o.url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch((e) => pageErrors.push("goto: " + e.message));
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(settle);

      for (const st of steps) {
        const where = `[${vp.label}]`;
        if (st.only) {
          const only = Array.isArray(st.only) ? st.only : [st.only];
          if (!only.includes(vp.label)) continue;
        }
        try {
          if (st.goto) await page.goto(st.goto, { waitUntil: "domcontentloaded", timeout: 45000 });
          if (typeof st.wait === "number") await page.waitForTimeout(st.wait);
          if (st.waitFor) await page.waitForSelector(st.waitFor, { timeout: st.timeout || 8000, state: "visible" });
          if (st.click) await page.click(st.click, { timeout: st.timeout || 6000 });
          if (st.fill) await page.fill(st.fill.selector, st.fill.text);
          if (st.press) { if (st.selector) await page.press(st.selector, st.press); else await page.keyboard.press(st.press); }
          if (st.eval) await page.evaluate(st.eval);
          if (st.shot) {
            await page.waitForTimeout(150);
            const name = String(st.shot).replace(/[^\w.-]+/g, "_");
            const png = path.join(outDir, `${vp.label}-${name}.png`);
            await page.screenshot({ path: png });
            const checks = Array.isArray(st.check) && st.check.length ? st.check : defaultChecks;
            const shotRec = { viewport: vp.label, name: st.shot, png, checks: [] };
            for (const sel of checks) {
              const r = await page.evaluate(auditInPage, { sel, minContrast });
              shotRec.checks.push(r);
              for (const iss of r.issues || []) report.issues.push({ viewport: vp.label, shot: st.shot, selector: sel, ...iss });
            }
            report.shots.push(shotRec);
            if (log) log(`${where} shot ${st.shot} → ${png}`);
            for (const c of shotRec.checks) {
              const ok = c.exists && c.issues.length === 0;
              if (log) log(`${where}   check ${c.selector}: ${ok ? "OK" : "ISSUE"} — surface alpha=${c.info && c.info.bgAlpha} hit=${c.info && c.info.hitRatio} texts=${c.info && c.info.textCount} rect=${c.info && (c.info.rect || []).join(",")}`);
            }
          }
        } catch (e) {
          const msg = `step ${JSON.stringify(st).slice(0, 140)} 失败：${e.message}`;
          report.issues.push({ viewport: vp.label, shot: null, selector: null, code: "STEP_FAILED", detail: msg });
          if (log) log(`${where} ISSUE STEP_FAILED ${msg}`);
        }
      }

      for (const e of [...new Set(pageErrors)]) report.issues.push({ viewport: vp.label, code: "PAGE_ERROR", detail: e.slice(0, 400) });
      for (const e of [...new Set(consoleErrors)]) {
        if (allowConsole.some((re) => new RegExp(re, "i").test(e))) continue;
        report.issues.push({ viewport: vp.label, code: "CONSOLE_ERROR", detail: e.slice(0, 400) });
      }
      for (const e of [...new Set(resourceErrors)]) report.warnings.push({ viewport: vp.label, code: "RESOURCE_LOAD", detail: e.slice(0, 200) });
      await ctx.close();
    }
  } finally {
    await browser.close().catch(() => {});
  }

  report.pass = report.issues.length === 0 && report.shots.length > 0;
  report.finishedAt = new Date().toISOString();
  report.durationMs = Date.now() - startedAt;
  report.reportPath = path.join(outDir, "report.json");
  fs.writeFileSync(report.reportPath, JSON.stringify(report, null, 2), "utf8");
  return report;
}

export function printVisualSummary(report, log = console.log) {
  log("\n== ui-visual-gate ==");
  log(`shots: ${report.shots.length}  |  issues: ${report.issues.length}  |  warnings: ${report.warnings.length}`);
  for (const i of report.issues) log(`  ISSUE [${i.code}] ${i.viewport || ""} ${i.selector || ""} — ${i.detail}`);
  for (const w of report.warnings.slice(0, 10)) log(`  warn  [${w.code}] ${w.viewport || ""} — ${w.detail}`);
  log(`report: ${report.reportPath}`);
  log(report.pass ? "VERDICT: PASS（程序能测的过了）" : "VERDICT: FAIL（先修 issues，再重跑）");
  log("NEXT（必做）：用 read_image 打开上面每一张 PNG 逐张看——有没有叠字/遮挡/难看/错位，CLI 看不出来。没看图就不许说「真机实测」。");
}
