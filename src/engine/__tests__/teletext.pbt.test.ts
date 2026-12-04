// ─────────────────────────────────────────────────────────────────────────────
//  TELETEXT-85  —  Property-Based Tests  (fast-check + vitest)
//
//  Five invariants, ≥100 random runs each:
//    P1  Column Width    — no row exceeds COLS display columns
//    P2  Row Count       — no frame page exceeds ROWS rows
//    P3  Byte Budget     — byteSize ≤ MAX_BYTES for every valid frame
//    P4  Router Determ.  — routePage(n) is pure and deterministic
//    P5  Fastext Integ.  — 4 links, page ∈ [100,899], label ≤ 20 chars
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'

import {
  COLS,
  ROWS,
  MAX_BYTES,
  charDisplayWidth,
  displayWidth,
  splitIntoLines,
  paginateLines,
  encodeFrame,
  routePage,
  bandwidthSaving,
  type FastextLink,
} from '../teletextEngine'

// ── helpers ───────────────────────────────────────────────────────────────────

/** Arbitrary safe printable ASCII string — guaranteed to encode within budget */
const safeText = fc.string({ unit: 'grapheme', minLength: 0, maxLength: 300 })
  .filter(s => new TextEncoder().encode(s).length <= MAX_BYTES)

/** Valid page number in [100, 899] */
const validPage = fc.integer({ min: 100, max: 899 })

/** Safe fastext links: 4 entries, page ∈ [100,899], label ≤ 20 chars */
const safeFastext: fc.Arbitrary<FastextLink[]> = fc.tuple(
  fc.integer({ min: 100, max: 899 }),
  fc.integer({ min: 100, max: 899 }),
  fc.integer({ min: 100, max: 899 }),
  fc.integer({ min: 100, max: 899 }),
).map(([r, g, y, b]) => [
  { colour: 'red'    as const, label: 'Red Link',    page: r },
  { colour: 'green'  as const, label: 'Green Link',  page: g },
  { colour: 'yellow' as const, label: 'Yellow Link', page: y },
  { colour: 'blue'   as const, label: 'Blue Link',   page: b },
])

// ── P1  Column Width Invariant ────────────────────────────────────────────────

describe('P1 — Column Width Invariant', () => {
  it('every row produced by splitIntoLines has display width ≤ COLS', () => {
    fc.assert(
      fc.property(safeText, (text) => {
        const lines = splitIntoLines(text, COLS)
        for (const line of lines) {
          const w = displayWidth(line)
          expect(w).toBeLessThanOrEqual(COLS)
        }
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('holds for arbitrary column widths 2–40', () => {
    // min 2: a col=1 grid cannot fit any double-width character (e.g. CJK, emoji)
    // — that is a physical impossibility, not a bug. The minimum sensible grid is 2.
    fc.assert(
      fc.property(
        safeText,
        fc.integer({ min: 2, max: 40 }),
        (text, cols) => {
          const lines = splitIntoLines(text, cols)
          for (const line of lines) {
            expect(displayWidth(line)).toBeLessThanOrEqual(cols)
          }
        }
      ),
      { numRuns: 150, verbose: false }
    )
  })

  it('charDisplayWidth returns 1 or 2 for every code point', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme', minLength: 1, maxLength: 1 }), (ch) => {
        const w = charDisplayWidth(ch)
        expect(w === 1 || w === 2).toBe(true)
      }),
      { numRuns: 200, verbose: false }
    )
  })
})

// ── P2  Row Count Invariant ───────────────────────────────────────────────────

describe('P2 — Row Count Invariant', () => {
  it('every page from paginateLines has ≤ ROWS rows', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { maxLength: 500 }),
        (lines) => {
          const pages = paginateLines(lines, ROWS)
          for (const page of pages) {
            expect(page.length).toBeLessThanOrEqual(ROWS)
          }
        }
      ),
      { numRuns: 200, verbose: false }
    )
  })

  it('holds for arbitrary page sizes 1–24', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { maxLength: 200 }),
        fc.integer({ min: 1, max: 24 }),
        (lines, maxRows) => {
          const pages = paginateLines(lines, maxRows)
          for (const page of pages) {
            expect(page.length).toBeLessThanOrEqual(maxRows)
          }
        }
      ),
      { numRuns: 150, verbose: false }
    )
  })

  it('total row count is preserved across pagination', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string(), { minLength: 1, maxLength: 200 }),
        (lines) => {
          const pages = paginateLines(lines, ROWS)
          const totalRows = pages.reduce((s, p) => s + p.length, 0)
          expect(totalRows).toBe(lines.length)
        }
      ),
      { numRuns: 150, verbose: false }
    )
  })
})

// ── P3  Byte Budget Invariant ─────────────────────────────────────────────────

describe('P3 — Byte Budget Invariant', () => {
  it('encodeFrame byteSize ≤ MAX_BYTES for all valid short inputs', () => {
    // Use only ASCII strings short enough to fit without overflow
    const asciiText = fc.string({ unit: 'binary', minLength: 0, maxLength: 200 })
      .filter(s => /^[\x20-\x7E\n]*$/.test(s))

    fc.assert(
      fc.property(asciiText, safeFastext, (text, ft) => {
        const lines = splitIntoLines(text, COLS)
        const pages = paginateLines(lines, ROWS)
        // Test first page only
        const rows = pages[0] ?? []
        const frame = encodeFrame(200, 'TEST', rows, ft)
        expect(frame.byteSize).toBeLessThanOrEqual(MAX_BYTES)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('byteSize is a non-negative integer', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.string({ unit: 'binary' }).map(s => s.slice(0, 40)),
          { maxLength: ROWS }
        ),
        safeFastext,
        (rows, ft) => {
          try {
            const frame = encodeFrame(100, 'TITLE', rows.slice(0, ROWS), ft)
            expect(Number.isInteger(frame.byteSize)).toBe(true)
            expect(frame.byteSize).toBeGreaterThanOrEqual(0)
          } catch (e: unknown) {
            // FrameOverflowError is the correct response to oversized input
            expect((e as Error).name).toBe('FrameOverflowError')
          }
        }
      ),
      { numRuns: 150, verbose: false }
    )
  })

  it('FrameOverflowError is thrown for genuinely oversized payloads', () => {
    // Construct a payload guaranteed to exceed 2048 bytes
    const bigRows = Array.from({ length: ROWS }, () => 'A'.repeat(COLS))
    // Even this may fit — craft a truly large one using 3-byte UTF-8 chars
    const oversized = Array.from({ length: ROWS }, (_, i) =>
      `Row${i}: ${'█'.repeat(35)}` // █ is 3 bytes in UTF-8 × 35 × 24 ≈ 2520 bytes
    )
    expect(() => encodeFrame(100, 'T', oversized, [
      { colour: 'red',    label: 'R', page: 100 },
      { colour: 'green',  label: 'G', page: 200 },
      { colour: 'yellow', label: 'Y', page: 300 },
      { colour: 'blue',   label: 'B', page: 400 },
    ])).toThrow()
    // verify it throws with the correct error name, not just any error
    try {
      encodeFrame(100, 'T', oversized, [
        { colour: 'red',    label: 'R', page: 100 },
        { colour: 'green',  label: 'G', page: 200 },
        { colour: 'yellow', label: 'Y', page: 300 },
        { colour: 'blue',   label: 'B', page: 400 },
      ])
      expect.fail('should have thrown')
    } catch (e: unknown) {
      expect((e as Error).name).toBe('FrameOverflowError')
    }
    // also check small rows don't throw
    expect(() => encodeFrame(100, 'T', bigRows, [
      { colour: 'red',    label: 'R', page: 100 },
      { colour: 'green',  label: 'G', page: 200 },
      { colour: 'yellow', label: 'Y', page: 300 },
      { colour: 'blue',   label: 'B', page: 400 },
    ])).not.toThrow()
  })
})

// ── P4  Router Determinism Invariant ─────────────────────────────────────────

describe('P4 — Router Determinism Invariant', () => {
  it('routePage(n) returns the same pageNumber every call', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const f1 = routePage(n)
        const f2 = routePage(n)
        expect(f1.pageNumber).toBe(f2.pageNumber)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('routePage(n).pageNumber is in [100, 899]', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const frame = routePage(n)
        expect(frame.pageNumber).toBeGreaterThanOrEqual(100)
        expect(frame.pageNumber).toBeLessThanOrEqual(899)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('routePage(n) title is the same on repeated calls', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const f1 = routePage(n)
        const f2 = routePage(n)
        expect(f1.title).toBe(f2.title)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('routePage(n) byteSize is deterministic', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const f1 = routePage(n)
        const f2 = routePage(n)
        expect(f1.byteSize).toBe(f2.byteSize)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('all known channels have byteSize ≤ MAX_BYTES', () => {
    for (const page of [100, 200, 300, 400, 500, 666]) {
      const frame = routePage(page)
      expect(frame.byteSize).toBeLessThanOrEqual(MAX_BYTES)
    }
  })
})

// ── P5  Fastext Integrity Invariant ──────────────────────────────────────────

describe('P5 — Fastext Integrity Invariant', () => {
  it('every frame from routePage has exactly 4 fastext links', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const frame = routePage(n)
        expect(frame.fastext).toHaveLength(4)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('every fastext link page is in [100, 899]', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const frame = routePage(n)
        for (const link of frame.fastext) {
          expect(link.page).toBeGreaterThanOrEqual(100)
          expect(link.page).toBeLessThanOrEqual(899)
        }
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('every fastext link label is ≤ 20 characters', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const frame = routePage(n)
        for (const link of frame.fastext) {
          expect(link.label.length).toBeLessThanOrEqual(20)
        }
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('fastext colours are exactly red, green, yellow, blue in that order', () => {
    fc.assert(
      fc.property(validPage, (n) => {
        const frame = routePage(n)
        const colours = frame.fastext.map(l => l.colour)
        expect(colours).toEqual(['red', 'green', 'yellow', 'blue'])
      }),
      { numRuns: 200, verbose: false }
    )
  })
})

// ── Extra: bandwidthSaving ────────────────────────────────────────────────────

describe('bandwidthSaving', () => {
  it('percent saving is always 0–100', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_BYTES }), (byteSize) => {
        const r = bandwidthSaving(byteSize)
        const pct = parseFloat(r.percent)
        expect(pct).toBeGreaterThanOrEqual(0)
        expect(pct).toBeLessThanOrEqual(100)
      }),
      { numRuns: 200, verbose: false }
    )
  })

  it('a frame of 1300 bytes saves ≥ 99.9% vs baseline', () => {
    const r = bandwidthSaving(1300)
    expect(parseFloat(r.percent)).toBeGreaterThanOrEqual(99.9)
  })
})
