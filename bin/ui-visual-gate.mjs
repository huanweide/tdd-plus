#!/usr/bin/env node
// ui-visual-gate — 只跑像素层（tdd-all visual 的别名入口）
import { runVisualCli } from "../src/visual-cli.mjs";
process.exit(await runVisualCli(process.argv.slice(2)));
