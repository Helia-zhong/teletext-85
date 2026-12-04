# TELETEXT-85 — Design

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│  App.tsx  (state: currentPage, scanlines, audioEnabled) │
│    └── CRTMonitor.tsx  (pure display + interaction)     │
│          └── teletextEngine.ts  (pure functions)        │
└─────────────────────────────────────────────────────────┘
```

The engine is **completely pure** (no React, no side-effects).
React components are **display-only** — they call engine functions and render results.
This separation makes the engine trivially testable with fast-check.

---

## Core Data Types

```typescript
export const COLS = 40;
export const ROWS = 24;
export const MAX_BYTES = 2048;
export const BASELINE_BYTES = 2_560_000; // 2.5 MB modern web page

export type TeletextColor =
  | 'black' | 'red' | 'green' | 'yellow'
  | 'blue'  | 'magenta' | 'cyan' | 'white';

export type FastextLink = {
  colour: 'red' | 'green' | 'yellow' | 'blue';
  label:  string;   // ≤ 20 chars
  page:   number;   // 100–899
};

export type TeletextFrame = {
  pageNumber: number;      // 100–899
  title:      string;
  rows:       string[];    // length ≤ ROWS, each display-width ≤ COLS
  byteSize:   number;      // UTF-8 bytes of joined payload
  fastext:    FastextLink[]; // exactly 4
  glitchMode: boolean;     // true only for P666
};

export class FrameOverflowError extends Error {
  constructor(public readonly byteSize: number) {
    super(`Frame payload ${byteSize} bytes exceeds ${MAX_BYTES}-byte budget`);
  }
}
```

---

## Engine Functions

### `charDisplayWidth(ch: string): 1 | 2`
Returns 2 for CJK Unified Ideographs (U+4E00–U+9FFF), CJK Extension A/B/C/D/E/F,
Fullwidth Forms (U+FF01–U+FF60), and CJK Compatibility Ideographs (U+F900–U+FAFF).
Returns 1 for everything else.

### `splitIntoLines(text: string, maxCols: number): string[]`
Word-wraps `text` respecting `charDisplayWidth`, never breaking inside a CJK character.
Blank input lines become empty strings (preserved intentionally for formatting).

### `paginateLines(lines: string[], maxRows: number): string[][]`
Chunks an array of lines into pages of `maxRows` each.

### `encodeFrame(pageNumber, title, lines, fastext, glitchMode?): TeletextFrame`
Assembles a frame; computes `byteSize` via `TextEncoder`; throws `FrameOverflowError`
if `byteSize > MAX_BYTES`.

### `routePage(page: number): TeletextFrame`
The **channel router** — a deterministic pure function over page number.
Maps [100, 899] to a specific channel handler; unknown pages return a "Not Found" frame
(still a valid frame with page 100 Fastext).

### `bandwidthSaving(byteSize: number): { saved: number; percent: string }`
Returns savings versus `BASELINE_BYTES`.

---

## Five Formal PBT Correctness Properties

### P1 — Column Width Invariant
**For all** arbitrary text strings t and column widths c ∈ [1, 40]:
Every row r produced by `splitIntoLines(t, c)` satisfies
`sum(charDisplayWidth(ch) for ch in r) ≤ c`.

**fast-check generators:** `fc.string()`, `fc.integer({min:1, max:40})`

### P2 — Row Count Invariant
**For all** arrays of lines L and page sizes s ∈ [1, 24]:
Every page p produced by `paginateLines(L, s)` satisfies `p.length ≤ s`.

**fast-check generators:** `fc.array(fc.string())`, `fc.integer({min:1, max:24})`

### P3 — Byte Budget Invariant
**For all** valid text inputs t:
`encodeFrame(pageNumber, title, splitIntoLines(t, 40), fastext).byteSize ≤ 2048`
when the input is sourced from channels whose content is known to be bounded.
(For adversarial inputs that genuinely exceed the budget, `FrameOverflowError` is thrown —
the invariant is that the engine *never silently serves* an oversized frame.)

**fast-check generators:** `fc.string({maxLength: 400})` (Latin, guaranteed to fit)

### P4 — Router Determinism Invariant
**For all** page numbers n ∈ [100, 899]:
`routePage(n).pageNumber === n` and two calls `routePage(n)` return frames with
identical `pageNumber`, `title`, and `byteSize`.

**fast-check generators:** `fc.integer({min:100, max:899})`

### P5 — Fastext Integrity Invariant
**For all** frames f produced by `routePage(n)`:
`f.fastext.length === 4` and
for every link l in `f.fastext`:
  `l.page ∈ [100, 899]` and `l.label.length ≤ 20`.

**fast-check generators:** derived from P4 generator

---

## CRT Monitor UI Design

```
┌────────────────────────────────────────────────────────┐
│  ░ TELETEXT-85  P[___]  [◀][▶]  🔊  📺  [▶ 15s DEMO] │  ← header bar
│ ┌──────────────────────────────────────────────────────┐│
│ │                                                      ││
│ │   40-column × 24-row Teletext frame content          ││
│ │   Rendered in monospace, 8-colour palette            ││
│ │   Scanline overlay (CSS, toggleable)                 ││
│ │                                                      ││
│ └──────────────────────────────────────────────────────┘│
│ [████ RED ████][████ GRN ████][████ YLW ████][BLU ████] │  ← Fastext bar
│  Bandwidth: ~1.3 KB  vs  2 560 KB  =  99.95% Saved  ✓  │  ← HUD
│  PBT: ✓ 5/5 invariants  │  COLS=40 ROWS=24 MAX=2048B   │  ← status
└────────────────────────────────────────────────────────┘
```

### Colour Palette (CSS custom properties)
```css
--tt-black:   #000000;
--tt-red:     #ff0000;
--tt-green:   #00ff00;
--tt-yellow:  #ffff00;
--tt-blue:    #0000ff;
--tt-magenta: #ff00ff;
--tt-cyan:    #00ffff;
--tt-white:   #ffffff;
--tt-bg:      #0a0a1a;   /* CRT off-black */
```

### Scanline Effect (CSS)
```css
.scanlines::after {
  content: '';
  position: absolute; inset: 0;
  background: repeating-linear-gradient(
    to bottom, transparent 0, transparent 2px,
    rgba(0,0,0,0.25) 2px, rgba(0,0,0,0.25) 4px
  );
  pointer-events: none;
}
```

### Audio (WebAudio API)
Synthesized keyclick: short (30 ms) square-wave burst at 800 Hz, gain 0.1.
Triggered on each digit key press and Fastext button click.
Gated behind `audioEnabled` state; never auto-plays on load.

---

## Auto-Demo Sequence
| t=0s  | Navigate to P100 (Index) |
| t=3s  | Navigate to P200 (AI Research Digest) |
| t=6s  | Navigate to P300, inject sample text, trigger compression |
| t=10s | Navigate to P666 (Haunted Glitch Diagnostics) |
| t=15s | Demo ends, return to P100 |
