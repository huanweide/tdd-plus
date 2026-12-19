// 把一次 wholeproof 运行写成 report.md，并打印控制台摘要

export function fmtSec(ms) {
  return `${(Number(ms || 0) / 1000).toFixed(1)}s`;
}

function layerVerdictText(status) {
  if (status === "pass") return "PASS";
  if (status === "fail") return "FAIL";
  return "跳过";
}

export function renderReportMarkdown(report) {
  const L = [];
  const logic = report.logic;
  const visual = report.visual;
  const images = report.eyeCheck?.images || [];
  L.push(`# wholeproof 验收报告 — ${report.name || ""}`.trim());
  L.push("");
  L.push(`- **结论：${report.verdict === "pass" ? "PASS（程序能测的通过了——还差逐张看图）" : "FAIL（先修问题，再重跑）"}**`);
  L.push(`- 时间：${report.startedAt} → ${report.finishedAt}（${fmtSec(report.durationMs)}）`);
  L.push(`- 目录：\`${report.cwd}\``);
  L.push("");
  L.push("| 层 | 结果 | 依据 |");
  L.push("|---|---|---|");
  L.push(`| 逻辑层（项目测试） | ${layerVerdictText(logic && logic.status)} | ${logic && logic.status !== "skipped" ? `\`${logic.command}\` · exit ${logic.exitCode} · ${fmtSec(logic.durationMs)}${logic.summaryLine ? " · " + logic.summaryLine : ""}` : "未配置或已跳过"} |`);
  L.push(`| 像素层（真实浏览器） | ${layerVerdictText(visual && visual.status)} | ${visual && visual.status !== "skipped" ? `${visual.shots?.length || 0} 张截图 · ${visual.issues?.length || 0} 个 issue · ${fmtSec(visual.durationMs)}` : "未配置或已跳过"} |`);
  L.push(`| 人眼层（逐张看图） | 待看 | ${images.length} 张图（工具无法代替你看） |`);
  L.push("");

  L.push("## 1. 逻辑层（项目自己的测试）");
  L.push("");
  if (logic && logic.status !== "skipped") {
    L.push(`- 命令：\`${logic.command}\``);
    L.push(`- 结果：${logic.exitCode === 0 ? "通过" : "失败"}（exit ${logic.exitCode}${logic.timedOut ? "，超时" : ""}）· ${fmtSec(logic.durationMs)}`);
    if (logic.counts) {
      const c = logic.counts;
      L.push(`- 计数：通过 ${c.passed} · 失败 ${c.failed} · 跳过 ${c.skipped}${c.total != null ? ` · 共 ${c.total}` : ""}（来自 \`${c.framework || "summary"}\` 摘要行）`);
    } else if (logic.summaryLine) {
      L.push(`- 摘要行：${logic.summaryLine}`);
    }
    if (logic.error) L.push(`- 错误：${logic.error}`);
    L.push("");
    L.push("末尾输出：");
    L.push("");
    L.push("```");
    L.push(...(logic.tail || []).slice(-30));
    L.push("```");
  } else {
    L.push(`- 跳过：${logic?.reason || "未配置 test.command"}`);
  }
  L.push("");

  L.push("## 2. 像素层（真实浏览器）");
  L.push("");
  if (visual && visual.status !== "skipped" && visual.url) {
    L.push(`- URL：${visual.url}`);
    L.push(`- 结果：${visual.pass ? "通过" : "失败"} · ${visual.shots?.length || 0} 张截图 · ${visual.issues?.length || 0} 个 issue · ${visual.warnings?.length || 0} 个 warning · ${fmtSec(visual.durationMs)}`);
    if (visual.error) L.push(`- 错误：${visual.error}`);
    L.push("");
    if (visual.issues && visual.issues.length) {
      L.push("问题：");
      L.push("");
      for (const i of visual.issues) L.push(`- \`${i.code}\` ${i.viewport || ""} ${i.selector || ""} — ${i.detail}`);
      L.push("");
    }
    if (visual.shots && visual.shots.length) {
      L.push("截图与体检数字：");
      L.push("");
      for (const s of visual.shots) {
        L.push(`- ![](${s.rel || s.png}) — \`${s.name}\` (${s.viewport})`);
        for (const c of s.checks || []) {
          const ok = c.exists && c.issues.length === 0;
          L.push(`  - ${ok ? "OK" : "ISSUE"} \`${c.selector}\` — alpha=${c.info?.bgAlpha ?? "-"} hit=${c.info?.hitRatio ?? "-"} texts=${c.info?.textCount ?? "-"}`);
        }
      }
    }
  } else {
    L.push(`- 跳过：${visual?.reason || "未配置 visual.url"}`);
  }
  L.push("");

  L.push("## 3. 人眼层（必须逐张看图）");
  L.push("");
  if (images.length) {
    L.push("下面每张图都要亲手打开看过——找叠字、透底、黑带、截断、错位、难看、图文不符：");
    L.push("");
    for (const im of images) L.push(`- [ ] ${im.rel || im.file}（${im.viewport || ""} · ${im.name || ""}）`);
    L.push("");
    L.push("> CLI 的 PASS 只代表「程序能测的那几项」；叠字、错位、难看、图文不符只能靠看图。没看图就写「未看图验证」。");
  } else {
    L.push("（本次没有截图：像素层未运行或失败得一张都没截到。）");
  }
  L.push("");
  return L.join("\n");
}

export function printWholeproofSummary(report, outDir, log = console.log) {
  log("\n== wholeproof ==");
  const logic = report.logic;
  if (logic) {
    if (logic.status === "skipped") log(`[逻辑] 跳过 — ${logic.reason || ""}`);
    else log(`[逻辑] ${logic.command} → ${logic.status.toUpperCase()}（exit ${logic.exitCode}）${fmtSec(logic.durationMs)}${logic.counts ? " — " + logic.counts.line : ""}${logic.error ? " — " + logic.error : ""}`);
  } else log("[逻辑] 未运行");
  const visual = report.visual;
  if (visual) {
    if (visual.status === "skipped") log(`[像素] 跳过 — ${visual.reason || ""}`);
    else log(`[像素] ${visual.pass ? "PASS" : "FAIL"} · ${visual.shots?.length || 0} shot(s) · ${visual.issues?.length || 0} issue(s) · ${fmtSec(visual.durationMs)}${visual.error ? " — " + visual.error : ""}`);
  } else log("[像素] 未运行");
  const images = report.eyeCheck?.images || [];
  log(`[人眼] 待逐张看：${images.length ? images.map((i) => i.rel || i.file).join(" , ") : "（无）"}`);
  log(`报告：${outDir ? outDir + "\\report.md" : ""}`);
  log(report.verdict === "pass" ? "VERDICT: PASS（程序能测的过了——还差你逐张看图）" : "VERDICT: FAIL（先修问题，再重跑）");
}
