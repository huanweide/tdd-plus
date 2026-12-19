// 读 wholeproof.config.json 的小工具
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export class ConfigError extends Error {}

export function loadConfig({ cwd = process.cwd(), config } = {}) {
  const configPath = config ? path.resolve(cwd, config) : path.join(cwd, "wholeproof.config.json");
  if (!fs.existsSync(configPath)) return { exists: false, configPath, dir: cwd, config: {} };
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (e) {
    throw new ConfigError(`配置文件不是合法 JSON：${configPath} — ${e.message}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ConfigError(`配置文件顶层要是一个对象：${configPath}`);
  return { exists: true, configPath, dir: path.dirname(configPath), config: raw };
}

export function resolveFromDir(dir, p) {
  return path.isAbsolute(p) ? p : path.resolve(dir, p);
}

/** url 可以是 http(s)://、file:// 或相对配置目录的本地文件路径 */
export function resolveUrl(dir, url) {
  const s = String(url || "");
  if (/^(https?|file):/i.test(s)) return s;
  return pathToFileURL(resolveFromDir(dir, s)).href;
}

export const DEFAULT_STEPS = [
  { waitFor: ".my-drawer" },
  { shot: "initial", check: [".my-drawer"] },
];

export const DEFAULT_CONFIG = {
  name: "my-app",
  test: { command: "npm test" },
  visual: {
    url: "http://localhost:3000/",
    steps: "wholeproof.steps.json",
    check: [".my-drawer"],
    viewports: ["1280x720"],
    minContrast: 3,
  },
  report: { out: ".wholeproof" },
};
