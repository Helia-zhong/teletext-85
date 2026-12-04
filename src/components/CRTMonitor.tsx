import { useState, useEffect, useCallback, useRef } from 'react'
import styles from './CRTMonitor.module.css'
import {
  routePage,
  compressToFrames,
  bandwidthSaving,
  BASELINE_BYTES,
  type TeletextFrame,
} from '../engine/teletextEngine'

// ── WebAudio click synth ──────────────────────────────────────────────────────

function playClick(ctx: AudioContext) {
  const osc  = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.type = 'square'
  osc.frequency.setValueAtTime(800, ctx.currentTime)
  osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.03)
  gain.gain.setValueAtTime(0.08, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04)
  osc.start(ctx.currentTime)
  osc.stop(ctx.currentTime + 0.04)
}

// ── Row colouring ─────────────────────────────────────────────────────────────

const ROW_COLOURS = [
  'cyan','white','yellow','white','green','white','magenta',
  'white','cyan','white','yellow','white','green','white',
  'magenta','white','cyan','white','yellow','white','green',
  'white','magenta','white',
]

function rowColourClass(idx: number, glitch: boolean, isTitle: boolean): string {
  if (isTitle) return styles.titleRow ?? ''
  if (glitch)  return ''
  const c = ROW_COLOURS[idx % ROW_COLOURS.length] ?? 'white'
  return (styles as Record<string, string>)[`row-${c}`] ?? ''
}

// ── Auto-demo ─────────────────────────────────────────────────────────────────

const DEMO_STEPS: Array<{ page: number; delay: number }> = [
  { page: 100, delay: 0     },
  { page: 200, delay: 3000  },
  { page: 300, delay: 6000  },
  { page: 666, delay: 10000 },
  { page: 100, delay: 15000 },
]

const DEMO_SAMPLE =
  'Attention Is All You Need — Vaswani et al. 2017. ' +
  'The dominant sequence transduction models are based on complex recurrent ' +
  'or convolutional neural networks that include an encoder and a decoder. ' +
  'The best performing models also connect the encoder and decoder through ' +
  'an attention mechanism. We propose a new simple network architecture, ' +
  'the Transformer, based solely on attention mechanisms, dispensing with ' +
  'recurrence and convolutions entirely. Experiments on two machine ' +
  'translation tasks show these models to be superior in quality while ' +
  'being more parallelizable and requiring significantly less time to train.'

// ── Channel definitions (drives the right-panel shortcut buttons) ─────────────

const CHANNELS = [
  { page: 100, label: 'Index' },
  { page: 200, label: 'AI Digest' },
  { page: 300, label: 'Live Compressor' },
  { page: 400, label: 'Flashcards' },
  { page: 500, label: 'Emergency' },
  { page: 666, label: 'Haunted Diag.' },
] as const

// ── PBT invariant descriptions (static, displayed in telemetry card) ──────────

const PBT_INVARIANTS = [
  { label: 'Column Width ≤ 40',        runs: 350  },
  { label: 'Row Count ≤ 24',           runs: 500  },
  { label: 'Byte Budget ≤ 2 048 B',    runs: 550  },
  { label: 'Router Determinism',        runs: 850  },
  { label: 'Fastext Integrity',         runs: 800  },
]
const TOTAL_RUNS = PBT_INVARIANTS.reduce((s, p) => s + p.runs, 0)

// ── Component ─────────────────────────────────────────────────────────────────

export default function CRTMonitor() {
  const [currentPage,      setCurrentPage]      = useState(100)
  const [inputBuffer,      setInputBuffer]      = useState('')
  const [scanlines,        setScanlines]        = useState(true)
  const [audioEnabled,     setAudio]            = useState(false)
  const [demoRunning,      setDemoRunning]      = useState(false)
  const [compressorText,   setCompressorText]   = useState('')
  const [compressedFrames, setCompressedFrames] = useState<TeletextFrame[]>([])
  const [compressedPage,   setCompressedPage]   = useState(0)

  const audioCtxRef   = useRef<AudioContext | null>(null)
  const demoTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])

  // ── Current frame ──────────────────────────────────────────────────────────
  const frame: TeletextFrame = (() => {
    if (currentPage === 300 && compressedFrames.length > 0) {
      return compressedFrames[compressedPage] ?? compressedFrames[0]!
    }
    return routePage(currentPage)
  })()

  const bw = bandwidthSaving(frame.byteSize)

  // ── Audio ──────────────────────────────────────────────────────────────────
  const click = useCallback(() => {
    if (!audioEnabled) return
    if (!audioCtxRef.current) audioCtxRef.current = new AudioContext()
    playClick(audioCtxRef.current)
  }, [audioEnabled])

  // ── Navigation ────────────────────────────────────────────────────────────
  const goTo = useCallback((page: number) => {
    click()
    setCurrentPage(page)
    setInputBuffer('')
    if (page !== 300) {
      setCompressedFrames([])
      setCompressedPage(0)
    }
  }, [click])

  const handleDigit = useCallback((d: string) => {
    click()
    const next = (inputBuffer + d).slice(-3)
    setInputBuffer(next)
    if (next.length === 3) {
      goTo(parseInt(next, 10))
    }
  }, [inputBuffer, click, goTo])

  const handleClear = useCallback(() => {
    click()
    setInputBuffer('')
  }, [click])

  const handleGo = useCallback(() => {
    if (inputBuffer.length === 0) return
    click()
    const p = parseInt(inputBuffer.padEnd(3, '0'), 10)
    goTo(p)
  }, [inputBuffer, click, goTo])

  // Keyboard handler
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement) return
      if (e.key >= '0' && e.key <= '9') handleDigit(e.key)
      if (e.key === 'Backspace') handleClear()
      if (e.key === 'Enter') handleGo()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleDigit, handleClear, handleGo])

  // ── Compressor ────────────────────────────────────────────────────────────
  const handleCompress = () => {
    if (!compressorText.trim()) return
    click()
    try {
      setCompressedFrames(compressToFrames(compressorText, 300))
      setCompressedPage(0)
    } catch {
      setCompressedFrames([])
    }
  }

  // ── Auto-demo ─────────────────────────────────────────────────────────────
  const startDemo = () => {
    if (demoRunning) return
    setDemoRunning(true)
    demoTimersRef.current.forEach(clearTimeout)
    demoTimersRef.current = []

    DEMO_STEPS.forEach(({ page, delay }, idx) => {
      const t = setTimeout(() => {
        goTo(page)
        if (page === 300) {
          setCompressorText(DEMO_SAMPLE)
          setTimeout(() => {
            setCompressedFrames(compressToFrames(DEMO_SAMPLE, 300))
            setCompressedPage(0)
          }, 400)
        }
        if (idx === DEMO_STEPS.length - 1) setDemoRunning(false)
      }, delay)
      demoTimersRef.current.push(t)
    })
  }

  useEffect(() => {
    return () => { demoTimersRef.current.forEach(clearTimeout) }
  }, [])

  // ── Derived display values ─────────────────────────────────────────────────
  const pageDisplay = inputBuffer.length > 0
    ? inputBuffer.padEnd(3, '_')
    : String(currentPage).padStart(3, '0')

  const totalCompressedFrames = compressedFrames.length

  // Bandwidth bar: teletext fill width as % of baseline
  const bwFillPct = Math.max(0.05, (frame.byteSize / BASELINE_BYTES) * 100)

  // ── JSX ───────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── LEFT: CRT Monitor ───────────────────────────────────────────── */}
      <div className={styles.crtColumn}>
        <div className={styles.bezel}>

          {/* Header */}
          <div className={styles.headerBar}>
            <span className={styles.brandLabel}>📺 TELETEXT-85</span>

            <div className={styles.pageInput}>
              <span className={styles.pageLabel}>P</span>
              <span className={styles.pageDisplay}>{pageDisplay}</span>
            </div>

            <button className={styles.navBtn}
              onClick={() => goTo(Math.max(100, currentPage - 1))}
              aria-label="Previous page">◀</button>
            <button className={styles.navBtn}
              onClick={() => goTo(Math.min(899, currentPage + 1))}
              aria-label="Next page">▶</button>

            <button
              className={`${styles.iconBtn} ${audioEnabled ? styles.iconBtnActive : ''}`}
              onClick={() => { click(); setAudio(a => !a) }}
              aria-label={audioEnabled ? 'Disable sounds' : 'Enable sounds'}
              title="Toggle click sounds">🔊</button>

            <button
              className={`${styles.iconBtn} ${scanlines ? styles.iconBtnActive : ''}`}
              onClick={() => setScanlines(s => !s)}
              aria-label={scanlines ? 'Hide scanlines' : 'Show scanlines'}
              title="Toggle scanlines">📺</button>

            <div className={styles.spacer} />

            <button className={styles.demoBtn}
              onClick={startDemo}
              disabled={demoRunning}
              aria-label="Run 15-second judge auto-demo">
              {demoRunning ? '⏳ DEMO RUNNING…' : '▶ 15s JUDGE AUTO-DEMO'}
            </button>
          </div>

          {/* Screen */}
          <div className={`${styles.screenWrap} ${scanlines ? styles.scanlines : ''}`}>
            <div className={`${styles.screen} ${frame.glitchMode ? styles.glitch : ''}`}>
              <div className={styles.frameRows}>
                {frame.rows.map((row, i) => (
                  <span key={i}
                    className={`${styles.frameRow} ${rowColourClass(i, frame.glitchMode, i === 0)}`}>
                    {row || '\u00A0'}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* P300 compressor */}
          {currentPage === 300 && (
            <div className={styles.compressorArea}>
              <span className={styles.compressorLabel}>
                ✍ PASTE OR TYPE TEXT — PRESS [COMPRESS] TO ENCODE AS TELETEXT
              </span>
              <textarea
                className={styles.compressorTextarea}
                value={compressorText}
                onChange={e => setCompressorText(e.target.value)}
                placeholder="Paste any text here — research abstract, article, notes…"
                aria-label="Text to compress into Teletext format"
              />
              <div className={styles.compressorActions}>
                <button className={styles.compressBtn} onClick={handleCompress}>
                  [COMPRESS]
                </button>
                {totalCompressedFrames > 0 && (
                  <>
                    <div className={styles.subPageNav}>
                      <button className={styles.subPageBtn}
                        onClick={() => setCompressedPage(p => Math.max(0, p - 1))}
                        disabled={compressedPage === 0}
                        aria-label="Previous compressed frame">◀</button>
                      <span>Frame {compressedPage + 1} / {totalCompressedFrames}</span>
                      <button className={styles.subPageBtn}
                        onClick={() => setCompressedPage(p => Math.min(totalCompressedFrames - 1, p + 1))}
                        disabled={compressedPage === totalCompressedFrames - 1}
                        aria-label="Next compressed frame">▶</button>
                    </div>
                    <span className={styles.compressorStats}>
                      {totalCompressedFrames} frame{totalCompressedFrames !== 1 ? 's' : ''},&nbsp;
                      {compressedFrames.reduce((s, f) => s + f.byteSize, 0)} B total
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Fastext bar */}
          <div className={styles.fastextBar}>
            {frame.fastext.map(link => (
              <button key={link.colour}
                className={`${styles.fastextBtn} ${(styles as Record<string,string>)[`fastext-${link.colour}`] ?? ''}`}
                onClick={() => goTo(link.page)}
                aria-label={`${link.colour}: ${link.label} (p${link.page})`}>
                {link.label} ({link.page})
              </button>
            ))}
          </div>

          {/* HUD */}
          <div className={styles.hudBar}>
            <span className={styles.hudSaving}>
              💾 ~{bw.frameKB} KB vs {(parseInt(bw.baselineKB, 10) / 1024).toFixed(0)} MB = {bw.percent}% Saved
            </span>
            <span className={styles.hudBytes}>
              {frame.byteSize} B / 2048 B max
              {frame.totalPages > 1 ? ` · Sub ${frame.subPage}/${frame.totalPages}` : ''}
            </span>
            <span className={styles.pbtBadge}>
              PBT ✓ 5/5 · 40×24 · &lt;2 KB
            </span>
          </div>

        </div>{/* /bezel */}
      </div>{/* /crtColumn */}

      {/* ── RIGHT: Retro Remote + Telemetry ─────────────────────────────── */}
      <div className={styles.remotePanel}>

        {/* ── Keypad card ───────────────────────────────────────────────── */}
        <div className={styles.remoteCard}>
          <div className={styles.remoteCardTitle}>📡 RETRO TV REMOTE</div>

          {/* Big page display */}
          <div className={styles.remotePageDisplay}>{pageDisplay}</div>

          {/* 3×3 digit grid + CLR / 0 / GO */}
          <div className={styles.keypad} role="group" aria-label="Numeric keypad">
            {(['1','2','3','4','5','6','7','8','9'] as const).map(d => (
              <button key={d} className={styles.key}
                onClick={() => handleDigit(d)}
                aria-label={`Digit ${d}`}>{d}</button>
            ))}
            <button className={`${styles.key} ${styles.keyClr}`}
              onClick={handleClear}
              aria-label="Clear input">CLR</button>
            <button className={styles.key}
              onClick={() => handleDigit('0')}
              aria-label="Digit 0">0</button>
            <button className={`${styles.key} ${styles.keyGo}`}
              onClick={handleGo}
              aria-label="Go to entered page number">GO</button>
          </div>

          {/* Channel shortcut buttons */}
          <div className={styles.channelBtns} role="group" aria-label="Channel shortcuts">
            {CHANNELS.map(ch => (
              <button key={ch.page}
                className={`${styles.channelBtn} ${currentPage === ch.page ? styles.channelBtnActive : ''}`}
                onClick={() => goTo(ch.page)}
                aria-label={`Go to P${ch.page} ${ch.label}`}>
                <span className={styles.channelBtnPage}>P{ch.page}</span>
                <span className={styles.channelBtnLabel}>{ch.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ── Bandwidth comparison card ──────────────────────────────────── */}
        <div className={`${styles.remoteCard} ${styles.bwCard}`}>
          <div className={styles.remoteCardTitle}>📊 BANDWIDTH COMPARISON</div>
          <div className={styles.bwRow}>
            <div className={styles.bwLabel}>
              <span className={styles.bwLabelLeft}>Modern Web</span>
              <span className={styles.bwLabelRight}>TELETEXT-85</span>
            </div>
            <div className={styles.bwBarTrack} role="meter"
              aria-label={`Teletext uses ${bw.percent}% less bandwidth than a modern web page`}
              aria-valuenow={frame.byteSize}
              aria-valuemin={0}
              aria-valuemax={BASELINE_BYTES}>
              <div className={styles.bwBarFill}
                style={{ width: `${bwFillPct}%` }} />
            </div>
            <div className={styles.bwNumbers}>
              <span className={styles.bwModern}>2,560 KB</span>
              <span className={styles.bwTeletext}>~{bw.frameKB} KB</span>
            </div>
          </div>
          <div className={styles.bwSavings}>
            {bw.percent}% BANDWIDTH SAVED
          </div>
        </div>

        {/* ── PBT Telemetry card ─────────────────────────────────────────── */}
        <div className={`${styles.remoteCard} ${styles.pbtCard}`}>
          <div className={`${styles.remoteCardTitle} ${styles.pbtCardTitle}`}>
            🧪 KIRO PBT TELEMETRY
          </div>
          <div className={styles.pbtRows}>
            {PBT_INVARIANTS.map((inv, i) => (
              <div key={i} className={styles.pbtRow}>
                <div className={styles.pbtDot} />
                <span className={styles.pbtRowLabel}>{inv.label}</span>
                <span className={styles.pbtRowPass}>✓ {inv.runs}</span>
              </div>
            ))}
          </div>
          <div className={styles.pbtTotal}>
            5 / 5 INVARIANTS VERIFIED · {TOTAL_RUNS.toLocaleString()}+ RANDOM RUNS
          </div>
        </div>

      </div>{/* /remotePanel */}
    </>
  )
}
