# TDD++ · tdd-plus

**TDD proves the logic. TDD++ proves the whole thing works.**

> The repo, CLI and skill are all named `tdd-plus` (GitHub and npm don't allow `+`); `TDD++` is the brand spelling.

> **In one sentence:** TDD++ = TDD's **logic proof** + **visual judgment** (deterministic browser checks + your eyes on every screenshot). The report tells you whether this is a **logic error** or a **visual error** — fix that layer.

A skill for coding agents (Claude Code · Cursor · Codex · DSH …). One command runs three layers of acceptance: your project's own tests, a real browser, and your own eyes. Only when all three pass may the agent say "done".

`MIT` · `Node ≥ 18` · `system Chrome / Edge` · `npx skills add huanweide/tdd-plus`

## At a glance

| Bad example: unit tests green, drawer still broken | Good example: unit tests green, drawer actually fine |
|---|---|
| ![bad](docs/assets/fixture-bad.png) | ![good](docs/assets/fixture-good.png) |
| Logic layer 2/2 passed. Pixel layer, 2.3 s: `SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST` (background alpha 0.03) | Logic layer 2/2 passed. Pixel layer, 2.3 s: 0 issues |

## What it does

Three layers, one report:

- **Logic layer** — runs your project's own test command (`vitest` / `jest` / `pytest` / `node:test` / anything) and records passed, failed, skipped.
- **Pixel layer** — drives system Chrome through your steps (open, click, screenshot) and checks every container you say must be visible: opaque background, not covered and actually clickable, text contrast, console errors.
- **Eye layer** — the report lists every screenshot from this run. The skill requires the agent to open each one with `read_image`: overlapping text, clipping, dark bands, ugliness, mismatched copy — a program cannot check these.

## What TDD can't see

One real incident (2026-12-19): 425 test files, 5591 tests green, build passed, API 200, page HTML 200. Open the page — the drawer's background was a 3% wash of ink and its header was painted dark glass by a site-wide `header` rule. Dark text on a dark surface: contrast 1.51:1, unreadable.

Not a single logic test caught it. The pixel layer flagged two issues in ~2 seconds and saved screenshots. Then the agent looked at them.

| Problem | TDD logic tests | tdd-plus pixel layer | Eyes on screenshot |
|---|---|---|---|
| Function / state / API wrong | ✓ | — | — |
| Drawer transparent / covered | — | ✓ `SURFACE_*` / `HIT_OUTSIDE` | — |
| Low text contrast | — | ✓ `LOW_CONTRAST` | — |
| Runtime JS error | — | ✓ `PAGE_ERROR` / `CONSOLE_ERROR` | — |
| Button unreachable / flow broken | partial | ✓ `STEP_FAILED` | — |
| Overlap / misalignment / ugly / wrong copy | — | cannot tell | ✓ |

## Install

Give this to your agent:

```md
Install the tdd-plus skill for me, then verify this project with it. Follow the instructions at https://raw.githubusercontent.com/huanweide/tdd-plus/main/INSTALL.md
```

Or install the skill yourself ([`npx skills`](https://github.com/vercel-labs/skills) puts it into your agents):

```bash
npx skills add huanweide/tdd-plus -g
```

For a `tdd-plus` command on PATH (or keep your local shim):

```bash
npm i -g github:huanweide/tdd-plus
```

Or run the script bundled in the skill:

```bash
node skills/tdd-plus/scripts/tdd-plus.mjs --help
```

## Three steps

```bash
tdd-plus init          # writes tdd-plus.config.json + tdd-plus.steps.json
# edit test.command, visual.url, visual.check (the container that must be visible, e.g. .ih-drawer)
tdd-plus               # logic → pixel → report + list of screenshots to look at
```

- `tdd-plus test` runs only the logic layer · `tdd-plus visual …` runs only the pixel layer (same flags as `ui-visual-gate`)
- Reports go to `.tdd-plus/`: `report.md`, `report.json`, `shots/*.png`. `eyeCheck.looked` is always `false` — it only counts once you've looked.
- Exit codes: `0` everything the program can check passed · `1` something failed · `2` usage/environment error

A steps file (`tdd-plus.steps.json`) looks like:

```jsonc
[
  { "waitFor": ".ih-drawer" },
  { "click": "button[aria-label='interact']" },
  { "shot": "cards", "check": [".ih-drawer"] },
  { "click": ".ih-drawer .ih-enter" },
  { "only": "1280x720", "shot": "interaction", "check": [".ih-drawer"] }
]
```

## Things you can say

- "Done — verify it actually works"
- "Is this panel visible on the page? Show me a screenshot"
- "Run the whole acceptance pass before we ship"
- "Unit tests are green but users say the button does nothing"

## Relationship to TDD

**TDD++ = TDD's logic proof + visual judgment (deterministic browser checks + your eyes).** TDD says "the logic is right"; TDD++ also says whether "the visuals are right", and one report names the failing layer — **logic error** → fix the code, **visual error** → fix the UI. No guessing.

Borrowed, with thanks: red→green→refactor from TDD, browser driving from Playwright, and [poteto](https://github.com/poteto)'s idea of generating a project-local verification skill.

What it adds on top of TDD:

1. **One command, one report**: test results, browser checks and the screenshot list side by side.
2. **It asks "is it visible?"**: deterministic checks on container opacity, hit ratio and text contrast — exactly what jsdom tests cannot see.
3. **"Look at the screenshots" is a hard rule in the skill**: `verdict: pass` does not mean shippable; without looking, the agent must write "not visually verified".

## Measured

| Case | Logic layer | Pixel layer | Verdict |
|---|---|---|---|
| demo · good.html | 502 ms · 2 passed | 2.3 s · 1 shot · 0 issues | pass (2.8 s) |
| demo · bad.html | 513 ms · 2 passed | 2.3 s · 1 shot · 2 issues (`SURFACE_MAYBE_TRANSPARENT` + `LOW_CONTRAST`) | fail — with logic tests all green (2.8 s) |
| Real project re-check (Next page) | 2.1 s · 9 passed (subset) | 8.7 s · 3 shots · 0 issues | pass |

![benchmark](docs/assets/benchmark.svg)

Self-test: `npm test` runs 24 end-to-end checks (help, logic pass/fail, pixel good/bad, report JSON keys, timeout, bad config, no config).

## Structure

```text
skills/
  tdd-plus/
    SKILL.md                 # the skill card: when to run, how to read, the hard rules
    scripts/
      tdd-plus.mjs         # CLI: test → visual → report
      ui-visual-gate.mjs     # visual layer only
      visual-gate.mjs        # playwright driver + checks
      audit-in-page.mjs      # in-page audit (opacity / hit-test / contrast)
      visual-cli.mjs · config.mjs · test-layer.mjs · report.mjs
examples/demo/               # good.html, bad.html, a tiny test file, config + steps
bench/                       # benchmark.mjs (real runs), preview-svg.mjs
tests/selftest.mjs           # 24 end-to-end checks
docs/assets · docs/data      # screenshots, benchmark data
.cursor-plugin/plugin.json   # Cursor plugin manifest
INSTALL.md                   # instructions for your agent
```

## Limits

- It does not replace TDD: write the failing test first, still.
- The pixel layer only checks the containers you list, using deterministic metrics (opacity / hit / contrast / errors). Whether it looks good is still for eyes.
- "Looking" is done by the agent's vision tool. When that is unavailable, the skill says to report "not visually verified" and list the images not seen.

## License

MIT
