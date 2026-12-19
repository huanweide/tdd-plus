# Install Wholeproof

Instructions for the agent. Goal: get the `wholeproof` skill onto this machine so it can be used in this and future sessions.

## 1. Install the skill

```bash
npx -y skills@latest add huanweide/wholeproof -g --skill wholeproof -y
```

If that fails (no npx / no network), clone the repo and copy the skill folder yourself:

```bash
git clone --depth 1 https://github.com/huanweide/wholeproof
```

Copy `wholeproof/skills/wholeproof/` into the skills directory your agent reads, for example:

| Agent | Skills directory |
|---|---|
| Claude Code | `~/.claude/skills/wholeproof/` |
| Cursor | `~/.cursor/skills/wholeproof/` |
| Codex | `~/.codex/skills/wholeproof/` |
| DSH | `~/.dsh/skills/wholeproof/` |

Keep `SKILL.md` and `scripts/` together — the scripts are the tool.

## 2. Check the runtime

```bash
node --version          # needs >= 18
```

For the pixel layer you also need:

- **A browser**: system Chrome or Edge (override with `WHOLEPROOF_CHROME=/path/to/chrome`).
- **playwright-core**: the CLI looks for it in the project, then in the global npm modules. If it is missing:

```bash
npm i -g playwright-core        # or: npm i -D playwright-core (inside the project)
# or point at it directly:
# WHOLEPROOF_PLAYWRIGHT=/path/to/node_modules/playwright-core
```

## 3. Optional: CLI on PATH

```bash
npm i -g github:huanweide/wholeproof
wholeproof --version
```

Without the CLI, run the bundled script directly:

```bash
node <skills-dir>/wholeproof/scripts/wholeproof.mjs --version
```

## 4. Verify

```bash
node <skills-dir>/wholeproof/scripts/wholeproof.mjs --help
```

Exit code 0 and the usage text means the install is good. Tell the user where the skill was installed and that they may need to reload/refresh their agent to pick it up.
