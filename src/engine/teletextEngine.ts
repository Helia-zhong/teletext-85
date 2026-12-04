// ─────────────────────────────────────────────────────────────────────────────
//  TELETEXT-85 Engine  —  pure functions, zero side-effects, zero React imports
//  All five PBT invariants are enforced here and verified in teletext.pbt.test.ts
// ─────────────────────────────────────────────────────────────────────────────

export const COLS = 40
export const ROWS = 24
export const MAX_BYTES = 2048
export const BASELINE_BYTES = 2_560_000 // typical modern web page (2.5 MB)

// ── Types ────────────────────────────────────────────────────────────────────

export type TeletextColor =
  | 'black' | 'red' | 'green' | 'yellow'
  | 'blue'  | 'magenta' | 'cyan' | 'white'

export type FastextColor = 'red' | 'green' | 'yellow' | 'blue'

export interface FastextLink {
  colour: FastextColor
  label:  string   // ≤ 20 chars
  page:   number   // 100–899
}

export interface TeletextFrame {
  pageNumber: number        // 100–899
  title:      string
  rows:       string[]      // length ≤ ROWS, each display-width ≤ COLS
  byteSize:   number        // UTF-8 byte count of joined payload
  fastext:    FastextLink[] // exactly 4
  glitchMode: boolean       // true only for P666
  subPage:    number        // 1-based, used for multi-frame channels
  totalPages: number
}

export class FrameOverflowError extends Error {
  constructor(public readonly byteSize: number) {
    super(
      `Frame payload ${byteSize} B exceeds ${MAX_BYTES}-byte budget`
    )
    this.name = 'FrameOverflowError'
  }
}

// ── Character width (CJK-aware) ──────────────────────────────────────────────

/**
 * Returns the display width of a single Unicode code point.
 * CJK ideographs and fullwidth forms count as 2 columns.
 */
export function charDisplayWidth(ch: string): 1 | 2 {
  const cp = ch.codePointAt(0) ?? 0
  if (
    (cp >= 0x1100 && cp <= 0x115F) ||   // Hangul Jamo
    (cp >= 0x2E80 && cp <= 0x303E) ||   // CJK Radicals / Kangxi
    (cp >= 0x3041 && cp <= 0x33FF) ||   // Hiragana / Katakana / enclosed CJK
    (cp >= 0x3400 && cp <= 0x4DBF) ||   // CJK Extension A
    (cp >= 0x4E00 && cp <= 0x9FFF) ||   // CJK Unified Ideographs
    (cp >= 0xA000 && cp <= 0xA4CF) ||   // Yi
    (cp >= 0xAC00 && cp <= 0xD7AF) ||   // Hangul Syllables
    (cp >= 0xF900 && cp <= 0xFAFF) ||   // CJK Compatibility Ideographs
    (cp >= 0xFE10 && cp <= 0xFE1F) ||   // Vertical forms
    (cp >= 0xFE30 && cp <= 0xFE4F) ||   // CJK Compatibility Forms
    (cp >= 0xFF01 && cp <= 0xFF60) ||   // Fullwidth Forms
    (cp >= 0xFFE0 && cp <= 0xFFE6) ||   // Fullwidth Signs
    (cp >= 0x1F004 && cp <= 0x1F0CF) || // Mahjong/Playing Cards
    (cp >= 0x1F300 && cp <= 0x1F9FF) || // Misc Symbols / Emoji
    (cp >= 0x20000 && cp <= 0x2A6DF) || // CJK Extension B
    (cp >= 0x2A700 && cp <= 0x2CEAF)    // CJK Extension C/D/E
  ) {
    return 2
  }
  return 1
}

/** Sum of display widths of all characters in a string */
export function displayWidth(s: string): number {
  let w = 0
  for (const ch of s) w += charDisplayWidth(ch)
  return w
}

// ── Line splitter ─────────────────────────────────────────────────────────────

/**
 * Splits `text` into lines of at most `maxCols` display columns.
 * Hard newlines in the source are always honoured.
 * Words are wrapped; a single word wider than maxCols is force-split.
 */
export function splitIntoLines(text: string, maxCols: number = COLS): string[] {
  const hardLines = text.split('\n')
  const result: string[] = []

  for (const hard of hardLines) {
    if (hard.trim() === '') {
      result.push('')
      continue
    }
    const words = hard.split(' ')
    let current = ''
    let currentWidth = 0

    for (const word of words) {
      const wordWidth = displayWidth(word)
      const spaceNeeded = current.length > 0 ? 1 : 0

      if (currentWidth + spaceNeeded + wordWidth <= maxCols) {
        // fits on current line
        if (current.length > 0) {
          current += ' '
          currentWidth += 1
        }
        current += word
        currentWidth += wordWidth
      } else if (wordWidth > maxCols) {
        // word wider than a full line — push partial line, then force-split word
        if (current.length > 0) {
          result.push(current)
          current = ''
          currentWidth = 0
        }
        // force-split character by character
        let chunk = ''
        let chunkWidth = 0
        for (const ch of word) {
          const cw = charDisplayWidth(ch)
          if (chunkWidth + cw > maxCols) {
            result.push(chunk)
            chunk = ch
            chunkWidth = cw
          } else {
            chunk += ch
            chunkWidth += cw
          }
        }
        if (chunk.length > 0) {
          current = chunk
          currentWidth = chunkWidth
        }
      } else {
        // doesn't fit — start a new line
        if (current.length > 0) result.push(current)
        current = word
        currentWidth = wordWidth
      }
    }
    if (current.length > 0) result.push(current)
  }

  return result
}

// ── Paginator ─────────────────────────────────────────────────────────────────

/** Chunk an array of lines into pages of at most `maxRows` rows each */
export function paginateLines(lines: string[], maxRows: number = ROWS): string[][] {
  if (lines.length === 0) return [[]]
  const pages: string[][] = []
  for (let i = 0; i < lines.length; i += maxRows) {
    pages.push(lines.slice(i, i + maxRows))
  }
  return pages
}

// ── Frame encoder ─────────────────────────────────────────────────────────────

const encoder = new TextEncoder()

/**
 * Assembles a TeletextFrame and validates the byte budget.
 * Throws FrameOverflowError if the UTF-8 payload exceeds MAX_BYTES.
 */
export function encodeFrame(
  pageNumber: number,
  title: string,
  rows: string[],
  fastext: FastextLink[],
  glitchMode = false,
  subPage = 1,
  totalPages = 1,
): TeletextFrame {
  const payload = rows.join('\n')
  const byteSize = encoder.encode(payload).length

  if (byteSize > MAX_BYTES) throw new FrameOverflowError(byteSize)

  return { pageNumber, title, rows, byteSize, fastext, glitchMode, subPage, totalPages }
}

// ── Bandwidth calculator ──────────────────────────────────────────────────────

export function bandwidthSaving(byteSize: number): {
  frameKB: string
  baselineKB: string
  savedKB: string
  percent: string
} {
  const saved = BASELINE_BYTES - byteSize
  const pct   = (saved / BASELINE_BYTES) * 100
  return {
    frameKB:    (byteSize / 1024).toFixed(2),
    baselineKB: (BASELINE_BYTES / 1024).toFixed(0),
    savedKB:    (saved / 1024).toFixed(0),
    percent:    pct.toFixed(2),
  }
}

// ── Channel content ───────────────────────────────────────────────────────────

function fastext(
  r: [string, number],
  g: [string, number],
  y: [string, number],
  b: [string, number],
): FastextLink[] {
  return [
    { colour: 'red',    label: r[0].slice(0, 20), page: r[1] },
    { colour: 'green',  label: g[0].slice(0, 20), page: g[1] },
    { colour: 'yellow', label: y[0].slice(0, 20), page: y[1] },
    { colour: 'blue',   label: b[0].slice(0, 20), page: b[1] },
  ]
}

// P100 — Index
function makeP100(): TeletextFrame {
  const rows = [
    '*** TELETEXT-85  AI TERMINAL ***',
    '   Kiroween 2026 — Resurrection  ',
    '────────────────────────────────────────',
    ' Welcome to TELETEXT-85, the 1985',
    ' CEEFAX experience reborn as an AI',
    ' research terminal. Every page fits',
    ' inside a strict <2 KB frame budget.',
    '────────────────────────────────────────',
    ' CHANNELS',
    ' P100  Index (this page)',
    ' P200  AI Research Digest',
    ' P300  Paper-to-Teletext Compressor',
    ' P400  Study Flashcards',
    ' P500  Offline Emergency Guide',
    ' P666  Haunted CRT Glitch Diag.',
    '────────────────────────────────────────',
    ' KEY:  Type 3 digits to navigate.',
    '       Use Fastext buttons below.',
    '       Toggle scanlines with 📺.',
    '       Enable sounds with 🔊.',
    '────────────────────────────────────────',
    ' Frame budget: <2048 B  Grid: 40x24',
    ' PBT: 5 invariants  100+ runs each',
    ' MIT · github.com/Helia-zhong/teletext-85',
  ]
  return encodeFrame(100, 'TELETEXT-85 INDEX', rows,
    fastext(['AI Digest', 200], ['Compressor', 300], ['Flashcards', 400], ['Emergency', 500]))
}

// P200 — AI Research Digest
function makeP200(): TeletextFrame {
  const rows = [
    '*** P200  AI RESEARCH DIGEST ***',
    '   Updated: Kiroween 2026 Edition   ',
    '────────────────────────────────────────',
    ' FEATURED: Attention Is All You Need',
    ' Vaswani et al. — The Transformer',
    ' architecture replaced RNNs with',
    ' self-attention, cutting training',
    ' time 10x on translation tasks.',
    '────────────────────────────────────────',
    ' ALSO THIS CYCLE:',
    ' > Constitutional AI (Anthropic)',
    '   RLHF + self-critique loops that',
    '   improve harmlessness without',
    '   degrading helpfulness scores.',
    ' > Mamba — linear-time SSM rival',
    '   to Transformers, O(n) inference.',
    '────────────────────────────────────────',
    ' STAT: GPT-4 training ~1e25 FLOPs',
    '       vs 1985 BBC Micro: ~3e8/s',
    '       Ratio: ~33 million x faster',
    '────────────────────────────────────────',
    ' Frame: <2KB   Saved: ~99.95% vs web',
    ' ---- PAGE 1 OF 1 ----',
    ' Press GREEN for Compressor >',
  ]
  return encodeFrame(200, 'AI RESEARCH DIGEST', rows,
    fastext(['Index', 100], ['Compressor', 300], ['Flashcards', 400], ['Emergency', 500]))
}

// P300 — Paper-to-Teletext Compressor (placeholder frame; live version built in UI)
function makeP300(inputText?: string): TeletextFrame {
  if (!inputText || inputText.trim() === '') {
    const rows = [
      '*** P300  PAPER COMPRESSOR ***',
      '  Paste text — watch it shrink!  ',
      '────────────────────────────────────────',
      ' HOW IT WORKS:',
      ' Paste any modern web content or',
      ' research abstract into the box',
      ' below. The engine wraps it into',
      ' strict 40-col x 24-row frames,',
      ' each under 2048 bytes.',
      '────────────────────────────────────────',
      ' TYPICAL SAVINGS:',
      ' A 500-word abstract (~3200 B)',
      ' compresses to 2 Teletext pages',
      ' (~1400 B each) — same info,',
      ' fraction of the bandwidth.',
      '────────────────────────────────────────',
      ' USE THE TEXT BOX BELOW TO',
      ' ENTER YOUR TEXT, THEN PRESS',
      ' [COMPRESS] TO SEE IT AS',
      ' AUTHENTIC TELETEXT FRAMES.',
      '────────────────────────────────────────',
      ' <-- type or paste in the editor',
      ' Frame: <2KB  Grid: 40x24',
      ' Press BLUE for Emergency Guide',
    ]
    return encodeFrame(300, 'PAPER COMPRESSOR', rows,
      fastext(['Index', 100], ['AI Digest', 200], ['Flashcards', 400], ['Emergency', 500]))
  }

  // Live compression
  const header = `*** P300  COMPRESSED OUTPUT ***`
  const sep    = '────────────────────────────────────────'
  const lines  = splitIntoLines(inputText, COLS)
  // reserve 3 rows for header + sep + sep
  const bodyRows = ROWS - 3
  const page1Lines = lines.slice(0, bodyRows)
  const rows = [header, sep, ...page1Lines]
  // pad to exactly ROWS if needed
  while (rows.length < ROWS) rows.push('')

  return encodeFrame(300, 'PAPER COMPRESSOR', rows.slice(0, ROWS),
    fastext(['Index', 100], ['AI Digest', 200], ['Flashcards', 400], ['Emergency', 500]))
}

// P400 — Study Flashcards
function makeP400(): TeletextFrame {
  const rows = [
    '*** P400  STUDY FLASHCARDS ***',
    '   AI & CS Fundamentals — Card 1   ',
    '────────────────────────────────────────',
    ' Q: What problem does attention',
    '    solve in sequence models?',
    '────────────────────────────────────────',
    ' A: Vanilla RNNs/LSTMs compress',
    '    all prior context into a fixed',
    '    hidden state, losing distant',
    '    dependencies. Attention lets',
    '    each output position directly',
    '    query any input position,',
    '    with learned relevance weights.',
    '────────────────────────────────────────',
    ' Q: Big-O of Transformer attention?',
    '────────────────────────────────────────',
    ' A: O(n^2 * d) in time and',
    '    O(n^2) in memory — quadratic',
    '    in sequence length n.',
    '    Mamba achieves O(n * d).',
    '────────────────────────────────────────',
    ' [Card 1 / 1]  40x24  <2KB/frame',
    ' RED=Index  GRN=Digest  BLU=Guide',
    ' Press 500 for Emergency Guide',
  ]
  return encodeFrame(400, 'STUDY FLASHCARDS', rows,
    fastext(['Index', 100], ['AI Digest', 200], ['Compressor', 300], ['Emergency', 500]))
}

// P500 — Offline Emergency Guide
function makeP500(): TeletextFrame {
  const rows = [
    '*** P500  OFFLINE EMERGENCY GUIDE **',
    ' Critical reference — no network   ',
    '────────────────────────────────────────',
    ' IF SYSTEM IS UNRESPONSIVE:',
    ' 1. Hard reboot (hold power 10 s)',
    ' 2. Boot to recovery (F8/Shift)',
    ' 3. Run: chkdsk /f /r C:',
    '────────────────────────────────────────',
    ' NETWORK DOWN — DNS FALLBACKS:',
    '  1.1.1.1   (Cloudflare)',
    '  8.8.8.8   (Google)',
    '  9.9.9.9   (Quad9 / filtered)',
    '────────────────────────────────────────',
    ' AI SERVICE UNAVAILABLE:',
    ' > Check status.openai.com',
    ' > Use local Ollama fallback',
    '   ollama run llama3.2',
    '────────────────────────────────────────',
    ' TELETEXT-85 WORKS OFFLINE.',
    ' All frames cached in-browser.',
    ' No external requests required.',
    '────────────────────────────────────────',
    ' Frame <2KB  Offline-first design',
    ' Press 666 for Glitch Diagnostics',
  ]
  return encodeFrame(500, 'OFFLINE EMERGENCY GUIDE', rows,
    fastext(['Index', 100], ['AI Digest', 200], ['Compressor', 300], ['Glitch!', 666]))
}

// P666 — Haunted CRT Glitch Diagnostics
function makeP666(): TeletextFrame {
  const rows = [
    '█▓▒░ P666  HAUNTED DIAGNOSTICS ░▒▓█',
    '  !! SIGNAL CORRUPTION DETECTED !!  ',
    '▓▒░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░▓',
    ' CEEFAX GHOST SIGNAL: 1985-10-31',
    ' Carrier: 625-line PAL  Clock: ??',
    ' H▒▓▒▓▒SY▓▒▓NC L▒O▒S▓T..........',
    '▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░▒░',
    ' MEMORY DUMP (hex):',
    ' 0x0000: DE AD BE EF CA FE BA BE',
    ' 0x0008: 48 41 55 4E 54 45 44 21',
    ' 0x0010: ff ff ff 00 ff 00 ff 00',
    '▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓▒▓',
    ' GHOST CHANNELS DETECTED:',
    '  > P???  [SIGNAL LOST]',
    '  > P???  ████████████████████',
    '  > P???  N̷O̷ ̷C̷A̷R̷R̷I̷E̷R̷',
    '████████████████████████████████████',
    ' ALL TELETEXT INVARIANTS: HAUNTED',
    ' COLS:40 ✓  ROWS:24 ✓  BYTES<2048 ✓',
    ' PBT: GHOSTS CANNOT BREAK THE SPEC',
    '████████████████████████████████████',
    ' This page intentionally corrupted.',
    ' Fast-check still passes. >:)',
    ' RED=Index  ...if you dare...',
  ]
  return encodeFrame(666, 'HAUNTED DIAGNOSTICS', rows,
    fastext(['Return...', 100], ['Digest', 200], ['Compress', 300], ['Safety!', 500]),
    true)
}

// ── Channel router ────────────────────────────────────────────────────────────

/**
 * Deterministic router: same page number always returns same frame content.
 * This is the core of PBT Invariant P4.
 */
export function routePage(page: number, compressorText?: string): TeletextFrame {
  if (page === 100) return makeP100()
  if (page === 200) return makeP200()
  if (page === 300) return makeP300(compressorText)
  if (page === 400) return makeP400()
  if (page === 500) return makeP500()
  if (page === 666) return makeP666()

  // Unknown page — return a valid "not found" frame
  const rows: string[] = [
    `*** PAGE ${page} NOT FOUND ***`,
    '────────────────────────────────────────',
    ` Page ${page} is not in service.`,
    ' Available channels:',
    ' P100  Index',
    ' P200  AI Research Digest',
    ' P300  Paper Compressor',
    ' P400  Study Flashcards',
    ' P500  Emergency Guide',
    ' P666  Haunted Diagnostics',
    '────────────────────────────────────────',
    ' Press RED to return to Index.',
  ]
  while (rows.length < ROWS) rows.push('')
  return encodeFrame(
    page < 100 || page > 899 ? 100 : page,
    `PAGE ${page} NOT FOUND`,
    rows.slice(0, ROWS),
    fastext(['Index', 100], ['AI Digest', 200], ['Compressor', 300], ['Emergency', 500]),
  )
}

// ── Compress arbitrary text into multiple frames ───────────────────────────────

/**
 * Compresses raw text into an array of Teletext frames (one per 24-row page).
 * Each frame is validated against the byte budget.
 */
export function compressToFrames(text: string, startPage = 300): TeletextFrame[] {
  const lines = splitIntoLines(text, COLS)
  const pages = paginateLines(lines, ROWS - 2) // -2 for header + sep rows
  const totalPages = pages.length

  return pages.map((pageLines, idx) => {
    const rows = [
      `*** P${startPage} COMPRESSED [${idx + 1}/${totalPages}] **`,
      '────────────────────────────────────────',
      ...pageLines,
    ]
    while (rows.length < ROWS) rows.push('')

    return encodeFrame(
      startPage,
      `COMPRESSED OUTPUT ${idx + 1}/${totalPages}`,
      rows.slice(0, ROWS),
      fastext(['Index', 100], ['AI Digest', 200], ['Flashcards', 400], ['Emergency', 500]),
      false,
      idx + 1,
      totalPages,
    )
  })
}
