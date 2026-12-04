# 📺 TELETEXT-85

**Resurrecting 1980s Broadcast Teletext (CEEFAX / Minitel) as a &lt;2 KB/page AI Research & Knowledge Terminal**

> *Kiroween 2026 — Resurrection Category*

---

## What It Is

TELETEXT-85 brings the BBC CEEFAX / French Minitel experience back to life as an AI-powered knowledge terminal, but with a hard constraint that the original broadcast engineers faced too: **every page must fit in under 2 048 bytes**.

A typical modern web page weighs 2.5 MB. Each TELETEXT-85 frame is ~1.3 KB. That is a **99.95% bandwidth saving** — displayed live in the HUD.

---

## Live Channels

| Page | Channel | Description |
|------|---------|-------------|
| **P100** | Index | Master directory, like CEEFAX page 100 |
| **P200** | AI Research Digest | Curated AI/ML paper summaries |
| **P300** | Paper Compressor | Paste any text; watch it shrink to Teletext frames |
| **P400** | Study Flashcards | Q&A cards that fit the 40×24 grid |
| **P500** | Offline Emergency Guide | Critical reference, works without network |
| **P666** | Haunted CRT Glitch Diag. | Easter-egg with intentional CRT corruption |

Navigate by typing 3 digits on your keyboard, clicking the on-screen remote, or using the Fastext coloured buttons.

---

## Quick Start

```bash
npm install
npm test          # run PBT suite — must be 100% green
npm run dev       # Vite dev server at http://localhost:5173
npm run build     # production build
```

---

## Kiro Artefacts

This project was designed and built with [Kiro IDE](https://kiro.dev) using three core Kiro features:

### 1. Steering (`/.kiro/steering/`)

Steering files are always-on instructions that shape every Kiro response in this workspace. Two files encode the non-negotiable constraints:

- **`product.md`** — vision, channel list, UX goals, Kiroween category declaration.
- **`tech.md`** — stack choices, the 40×24 grid invariants as code-level constants, the encoding pipeline, Fastext typing, and the five PBT property descriptions.

Because these are in steering, Kiro never forgets that `COLS = 40`, `ROWS = 24`, and `MAX_BYTES = 2048` even across a long conversation.

### 2. Specs (`/.kiro/specs/teletext-85/`)

The spec trio forms the full design record:

- **`requirements.md`** — ten functional requirements in EARS format (*"WHEN … THE SYSTEM SHALL … SO THAT …"*), plus four non-functional requirements. EARS keeps each requirement unambiguous and testable.
- **`design.md`** — the full architecture, all data types, every engine function signature, the five formal PBT correctness properties with their fast-check generator types, the UI layout, the colour palette, the audio synthesis spec, and the auto-demo sequence.
- **`tasks.md`** — a phased checklist (Phase 0 scaffold → Phase 1 engine → Phase 2 PBT → Phase 3 UI → Phase 4 polish) with every task ticked off.

### 3. Hooks (`/.kiro/hooks/`)

**`run-pbt-on-save.kiro.hook`** — fires `npm test` automatically whenever any file under `src/engine/` is saved. The five invariants run in under two seconds, so breaking the byte budget or column width is caught immediately.

```json
{
  "event": "file:save",
  "filters": { "pathPattern": "src/engine/**" },
  "action": { "type": "command", "command": "npm test" }
}
```

---

## Property-Based Tests

Five invariants, each verified with **≥ 200 random inputs** via [fast-check](https://github.com/dubzzz/fast-check):

| # | Invariant | Generator | Assertion |
|---|-----------|-----------|-----------|
| **P1** | Column Width | `fc.string()` × `fc.integer(1,40)` | `displayWidth(row) ≤ cols` for every row |
| **P2** | Row Count | `fc.array(fc.string())` × `fc.integer(1,24)` | `page.length ≤ maxRows` for every page |
| **P3** | Byte Budget | `fc.string({maxLength:200})` ASCII | `frame.byteSize ≤ 2048`; oversized input throws `FrameOverflowError` |
| **P4** | Router Determinism | `fc.integer(100,899)` | `routePage(n)` returns identical `pageNumber`, `title`, `byteSize` on every call |
| **P5** | Fastext Integrity | derived from P4 | exactly 4 links, each `page ∈ [100,899]`, `label.length ≤ 20` |

```bash
npm test
# ✓ P1 — Column Width Invariant (3 properties, 550 runs)
# ✓ P2 — Row Count Invariant (3 properties, 500 runs)
# ✓ P3 — Byte Budget Invariant (3 properties, 550 runs)
# ✓ P4 — Router Determinism Invariant (5 properties, ~850 runs)
# ✓ P5 — Fastext Integrity Invariant (4 properties, 800 runs)
# ✓ bandwidthSaving (2 properties)
```

---

## Architecture

```
src/
  engine/
    teletextEngine.ts        # pure encoder — no React, no side-effects
    __tests__/
      teletext.pbt.test.ts   # fast-check PBT suite
  components/
    CRTMonitor.tsx           # CRT shell, scanlines, remote, HUD
    CRTMonitor.module.css    # 8-colour palette, scanlines, glitch animation
  App.tsx
  main.tsx
  index.css
.kiro/
  steering/
    product.md               # vision & invariants
    tech.md                  # stack & encoding pipeline
  specs/teletext-85/
    requirements.md          # EARS requirements
    design.md                # formal PBT properties + UI design
    tasks.md                 # phased task checklist
  hooks/
    run-pbt-on-save.kiro.hook
```

The engine is **completely pure**: given the same inputs it returns the same outputs, throws `FrameOverflowError` for oversized payloads, and never touches the DOM. This makes the five PBT invariants trivial to express and fast to run.

---

## The CRT Monitor UI

- **8-colour Teletext palette** — exact CEEFAX RGB values as CSS custom properties
- **Scanline overlay** — toggled with the 📺 button, pure CSS `repeating-linear-gradient`
- **3-digit keyboard navigation** — type any page number directly (100–899)
- **On-screen numeric remote** — click the digit pad below the screen
- **Fastext buttons** — Red / Green / Yellow / Blue bar, one-click channel jump
- **WebAudio clicks** — synthesized 800→200 Hz square-wave burst, opt-in via 🔊
- **Bandwidth HUD** — live `~1.3 KB vs 2,560 KB = 99.95% Saved`
- **PBT badge** — `PBT ✓ 5/5 INVARIANTS · 40×24 · <2 KB`
- **▶ 15s JUDGE AUTO-DEMO** — tours P100 → P200 → P300 (with live compression) → P666 → P100

---

## Stack

| Tool | Version | Purpose |
|------|---------|---------|
| Vite | 5 | Bundler + dev server |
| React | 18 | UI |
| TypeScript | 5 | Strict typing for grid invariants |
| Vitest | 2 | Test runner |
| fast-check | 3 | Property-based test generation |

---

## License

MIT — see [LICENSE](./LICENSE).
