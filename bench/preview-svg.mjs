#!/usr/bin/env node
// 把 SVG 渲染成 PNG 预览（自检数据图用）。用法：node bench/preview-svg.mjs docs/assets/benchmark.svg out.png
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadPlaywright, findBrowser } from "../skills/tdd-plus/scripts/visual-gate.mjs";

const [svg, out] = process.argv.slice(2);
if (!svg || !out) { console.error("usage: node bench/preview-svg.mjs <in.svg> <out.png>"); process.exit(2); }
const src = fs.readFileSync(path.resolve(svg), "utf8");
const m = src.match(/<svg[^>]*\bwidth="([\d.]+)"[^>]*\bheight="([\d.]+)"/);
const w = m ? Math.ceil(parseFloat(m[1])) : 980;
const h = m ? Math.ceil(parseFloat(m[2])) : 440;
const { chromium } = loadPlaywright();
const browser = await chromium.launch({ headless: true, executablePath: findBrowser() || undefined, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: w + 20, height: h + 20 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.resolve(svg)).href, { waitUntil: "load" });
await page.screenshot({ path: path.resolve(out), clip: { x: 0, y: 0, width: w, height: h } });
await browser.close();
console.log("wrote " + path.resolve(out));
