// 逻辑层：跑项目自己的测试命令（vitest / jest / pytest / node:test / 任意脚本），解析摘要。
import { spawn } from "node:child_process";

export function stripAnsi(s) {
  return String(s ?? "").replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "");
}

function pickCounts(line) {
  const num = (re) => { const m = line.match(re); return m ? Number(m[1]) : 0; };
  return {
    passed: num(/(\d+)\s+passed/i),
    failed: num(/(\d+)\s+failed/i),
    skipped: num(/(\d+)\s+(?:skipped|todo|cancelled)/i),
  };
}

/**
 * 从测试输出里解析通过/失败/跳过数。解析不了就返回 null（不瞎编）。
 * 支持：vitest / jest（「Tests  ...」行）、pytest（「=== N passed in 0.12s ===」）、node:test（「ℹ pass N」/「# pass N」）。
 */
export function parseTestCounts(raw) {
  const text = stripAnsi(raw);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // vitest:  Tests  5591 passed | 7 skipped (5598)
  // jest:    Tests:       12 passed, 12 total
  for (let i = lines.length - 1; i >= 0; i--) {
    const ln = lines[i];
    if (!/^Tests(?:\s*[:：]|\s{2,})/.test(ln)) continue;
    const c = pickCounts(ln);
    let total = null;
    const mt = ln.match(/\((\d+)\)\s*$/);
    if (mt) total = Number(mt[1]);
    else { const mt2 = ln.match(/(\d+)\s+total/i); if (mt2) total = Number(mt2[1]); }
    let files = null;
    for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
      if (/^Test Files\s{2,}/.test(lines[j])) {
        const fc = pickCounts(lines[j]);
        const ft = lines[j].match(/\((\d+)\)\s*$/);
        files = { line: lines[j], ...fc, total: ft ? Number(ft[1]) : null };
        break;
      }
    }
    if (c.passed || c.failed || c.skipped || total != null) {
      return { framework: /total/i.test(ln) && /,\s*\d+\s+passed|total\s*$/i.test(ln) && !/\|/.test(ln) ? "jest/ts-jest" : "vitest/jest", line: ln, ...c, total, ...(files ? { files } : {}) };
    }
  }

  // pytest: "=== 1 failed, 2 passed, 1 skipped in 0.12s ===" / "3 passed in 0.12s"
  for (let i = lines.length - 1; i >= 0; i--) {
    const ln = lines[i];
    if (!/\bin\s+[\d.]+s\b/.test(ln)) continue;
    if (!/(passed|failed|error|no tests ran)/i.test(ln)) continue;
    if (!/^=+.*=+$|\bin\s+[\d.]+s/.test(ln)) continue;
    const c = pickCounts(ln);
    if (c.passed || c.failed || c.skipped || /no tests ran/i.test(ln)) {
      const total = c.passed + c.failed + c.skipped;
      return { framework: "pytest", line: ln.replace(/=+$/g, "").trim(), ...c, total };
    }
  }

  // node:test: "ℹ pass 2" / "# pass 2"（spec / tap reporter）
  {
    const get = (re) => { const m = text.match(re); return m ? Number(m[1]) : null; };
    const passed = get(/^[ℹ#]\s*pass\s+(\d+)\s*$/m);
    const failed = get(/^[ℹ#]\s*fail\s+(\d+)\s*$/m);
    if (passed != null || failed != null) {
      const tests = get(/^[ℹ#]\s*tests\s+(\d+)\s*$/m);
      const skipped = get(/^[ℹ#]\s*skipped\s+(\d+)\s*$/m) || 0;
      const cancelled = get(/^[ℹ#]\s*cancelled\s+(\d+)\s*$/m) || 0;
      return {
        framework: "node:test",
        line: `tests ${tests ?? (passed ?? 0) + (failed ?? 0) + skipped} · pass ${passed ?? 0} · fail ${failed ?? 0} · skipped ${skipped}`,
        passed: passed ?? 0, failed: failed ?? 0, skipped: skipped + cancelled,
        total: tests ?? (passed ?? 0) + (failed ?? 0) + skipped + cancelled,
      };
    }
  }
  return null;
}

/**
 * 跑一条测试命令。永不 reject；结果里带 status: "pass" | "fail"。
 * @param {{command: string, cwd?: string, timeoutMs?: number}} o
 */
export function runTestLayer(o) {
  return new Promise((resolve) => {
    const started = Date.now();
    const command = String(o.command || "").trim();
    if (!command) {
      resolve({ status: "fail", command, exitCode: null, durationMs: 0, error: "没有配置测试命令（test.command）" });
      return;
    }
    let stdout = "", stderr = "", child, timedOut = false, done = false;
    try {
      child = spawn(command, { cwd: o.cwd || process.cwd(), shell: true, windowsHide: true, env: process.env });
    } catch (e) {
      resolve({ status: "fail", command, exitCode: null, durationMs: Date.now() - started, error: e.message });
      return;
    }
    const timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : 600000;
    const timer = setTimeout(() => {
      timedOut = true;
      try { if (process.platform === "win32" && child.pid) spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); } catch { /* ignore */ }
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
    }, timeoutMs);
    child.stdout?.on("data", (d) => { stdout += d.toString(); });
    child.stderr?.on("data", (d) => { stderr += d.toString(); });
    const finish = (code, signal, err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const combined = stripAnsi(stdout + "\n" + stderr);
      const counts = parseTestCounts(combined);
      const tail = combined.split(/\r?\n/).map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim().length > 0).slice(-60);
      const ok = code === 0 && !timedOut && !err;
      resolve({
        status: ok ? "pass" : "fail",
        command,
        exitCode: code === undefined ? null : code,
        signal: signal || null,
        timedOut,
        durationMs: Date.now() - started,
        counts,
        summaryLine: counts ? counts.line : (tail[tail.length - 1] || ""),
        tail,
        ...(err ? { error: String(err) } : {}),
        ...(timedOut ? { error: `超时（${Math.round(timeoutMs / 1000)}s）已终止` } : {}),
      });
    };
    child.on("error", (e) => finish(null, null, e.message));
    child.on("close", (code, signal) => finish(code, signal));
  });
}

export function printTestSummary(layer, log = console.log) {
  if (layer.status === "skipped") { log(`[逻辑] 跳过（${layer.reason || "未配置"}）`); return; }
  const secs = (layer.durationMs / 1000).toFixed(1);
  log(`[逻辑] ${layer.command} → ${layer.status.toUpperCase()}（exit ${layer.exitCode}）${secs}s${layer.counts ? " — " + layer.counts.line : ""}${layer.error ? " — " + layer.error : ""}`);
}
