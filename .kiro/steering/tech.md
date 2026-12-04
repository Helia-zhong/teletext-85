# TELETEXT-85 — Technical Steering

## Stack
| Layer | Choice | Rationale |
|-------|--------|-----------|
| Bundler | **Vite 5** | Near-instant HMR; native ESM; tiny output |
| UI | **React 18 + TypeScript 5** | Strict typing enforces grid invariants at compile time |
| Styling | **CSS Modules** (no Tailwind) | Zero runtime overhead; CRT effects via pure CSS |
| Testing | **Vitest + fast-check** | Property-Based Testing across 100+ random inputs per invariant |
| Audio | **Web Audio API** (built-in) | Zero dependency synthesized clicks |

## Grid Invariants — enforced in `src/engine/teletextEngine.ts`
```
COLS  = 40   // characters per row
ROWS  = 24   // rows per page
MAX_BYTES = 2048  // UTF-8 encoded payload per frame
```
These constants are exported and imported by every component and test.
No magic numbers elsewhere in the codebase.

## Character Width Rules
- ASCII printable (U+0020–U+007E): width 1
- CJK Unified Ideographs & fullwidth forms: width 2
- All other Unicode: width 1 (conservative; no half-width CJK)
Wrapping happens at the **column** count, not the byte count.

## Encoding Pipeline
```
raw text
  → splitIntoLines(text, COLS)   // respects CJK double-width
  → paginateLines(lines, ROWS)   // chunks into 24-row pages
  → encodeFrame(rows)            // UTF-8 encode, assert ≤ 2048 bytes
  → TeletextFrame                // { pageNumber, rows, byteSize, fastext }
```

## Byte Budget Accounting
- `byteSize` is computed with `new TextEncoder().encode(payload).length`
- `payload` is the joined row strings (newline-separated)
- Frames that exceed 2048 bytes are **rejected** with a typed error — never silently truncated

## Fastext Links
Every `TeletextFrame` carries exactly 4 Fastext entries:
```ts
type FastextLink = { colour: 'red'|'green'|'yellow'|'blue'; label: string; page: number }
```
Page numbers must be in [100, 899]. The engine validates this at construction.

## Property-Based Tests (fast-check, 5 invariants)
1. **ColWidth** — no row in any output frame exceeds 40 display columns
2. **RowCount** — no frame has more than 24 rows
3. **ByteBudget** — `byteSize ≤ 2048` for every frame
4. **RouterDeterminism** — same page number always routes to same frame (pure function)
5. **FastextIntegrity** — every Fastext link's `page` ∈ [100, 899] and `label` ≤ 20 chars

Each property runs ≥ 100 randomised examples via `fc.assert(fc.property(...))`.

## File Layout
```
src/
  engine/
    teletextEngine.ts        # pure encoder, no React
    __tests__/
      teletext.pbt.test.ts   # fast-check PBT suite
  components/
    CRTMonitor.tsx           # CRT shell, scanlines, remote
    CRTMonitor.module.css
  App.tsx
  main.tsx
.kiro/
  steering/product.md
  steering/tech.md
  specs/teletext-85/
    requirements.md
    design.md
    tasks.md
  hooks/run-pbt-on-save.kiro.hook
```

## CI / Build
- `npm test`  — Vitest (runs PBT suite, must be 100% green)
- `npm run build` — Vite production build (must succeed with 0 errors)
- `npm run lint` — ESLint strict (optional, non-blocking for demo)
