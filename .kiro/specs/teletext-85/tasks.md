# TELETEXT-85 — Tasks

## Phase 0: Scaffold
- [x] T-01 Initialise Vite + React + TypeScript project (`npm create vite`)
- [x] T-02 Add Vitest and fast-check dependencies
- [x] T-03 Configure `vitest.config.ts` with jsdom environment
- [x] T-04 Create `.kiro/` steering, specs, and hooks

## Phase 1: Engine
- [x] T-10 Implement `COLS`, `ROWS`, `MAX_BYTES`, `BASELINE_BYTES` constants
- [x] T-11 Implement `charDisplayWidth` (CJK-aware)
- [x] T-12 Implement `splitIntoLines` (word-wrap respecting display width)
- [x] T-13 Implement `paginateLines`
- [x] T-14 Implement `encodeFrame` with `FrameOverflowError`
- [x] T-15 Implement channel content for P100, P200, P300, P400, P500, P666
- [x] T-16 Implement `routePage` deterministic router
- [x] T-17 Implement `bandwidthSaving` calculator

## Phase 2: Property-Based Tests
- [x] T-20 PBT P1 — Column Width Invariant (100 runs)
- [x] T-21 PBT P2 — Row Count Invariant (100 runs)
- [x] T-22 PBT P3 — Byte Budget Invariant (100 runs)
- [x] T-23 PBT P4 — Router Determinism Invariant (100 runs)
- [x] T-24 PBT P5 — Fastext Integrity Invariant (100 runs)
- [x] T-25 Verify `npm test` passes 100%

## Phase 3: UI
- [x] T-30 Implement `CRTMonitor.tsx` base layout
- [x] T-31 Add 8-colour Teletext CSS palette and frame renderer
- [x] T-32 Add scanline toggle
- [x] T-33 Add 3-digit keyboard navigation and on-screen remote
- [x] T-34 Add Fastext coloured buttons
- [x] T-35 Add Bandwidth Savings HUD
- [x] T-36 Add PBT Invariant Status badge
- [x] T-37 Add WebAudio synthesized click sounds (opt-in)
- [x] T-38 Add `▶ 15s JUDGE AUTO-DEMO` button and sequence
- [x] T-39 Wire P300 live compression textarea

## Phase 4: Polish & Docs
- [x] T-40 Write `README.md`
- [x] T-41 Verify `npm run build` succeeds
- [x] T-42 Final `npm test` green check
