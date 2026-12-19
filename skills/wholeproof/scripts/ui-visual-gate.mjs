#!/usr/bin/env node
// ui-visual-gate — 只跑像素层（wholeproof visual 的别名入口）
import { runVisualCli } from "./visual-cli.mjs";
process.exit(await runVisualCli(process.argv.slice(2)));
