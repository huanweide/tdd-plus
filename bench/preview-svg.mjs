#!/usr/bin/env node
// 把 SVG 渲染成 PNG 预览（自检数据图用）。用法：node bench/preview-svg.mjs docs/assets/benchmark.svg out.png
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadPlaywright, findBrowser } from "../skills/wholeproof/scripts/visual-gate.mjs";

const [svg, out] = process.argv.slice(2);
if (!svg || !out) { console.error("usage: node bench/preview-svg.mjs <in.svg> <out.png>"); process.exit(2); }
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ headless: true, executablePath: findBrowser() || undefined, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1000, height: 460 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.resolve(svg)).href, { waitUntil: "load" });
await page.screenshot({ path: path.resolve(out), clip: { x: 0, y: 0, width: 980, height: 440 } });
await browser.close();
console.log("wrote " + path.resolve(out));
