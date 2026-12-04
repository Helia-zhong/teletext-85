# TELETEXT-85 — Product Steering

## Vision
Resurrect 1980s broadcast Teletext (CEEFAX / Minitel) as a living AI Research &
Knowledge Terminal that fits every page inside a strict **<2 KB** budget — the
exact payload limit of a 1985 CEEFAX data-broadcast frame.

## Core Invariants (non-negotiable)
| Invariant | Value |
|-----------|-------|
| Grid width | **40 columns** (characters, not pixels) |
| Grid height | **24 rows** |
| Frame budget | **≤ 2 048 bytes** (UTF-8, encoded payload) |
| Colour palette | 8-colour Teletext: Black, Red, Green, Yellow, Blue, Magenta, Cyan, White |
| Page number space | 100–899 (3-digit, matches BBC CEEFAX numbering) |

## Channels
| Page | Name | Purpose |
|------|------|---------|
| P100 | Index | Master directory, like CEEFAX page 100 |
| P200 | AI Research Digest | Curated AI/ML paper summaries, one per frame |
| P300 | Paper-to-Teletext Compressor | Live AI compression of pasted text into Teletext frames |
| P400 | Study Flashcards | Q&A cards that fit the 40×24 grid |
| P500 | Offline Emergency Guide | Critical reference that works without network |
| P666 | Haunted CRT Glitch Diagnostics | Easter-egg diagnostic with intentional glitch effects |

## User Experience Goals
- Instant feel: sub-100 ms page transitions (no network round-trip in demo mode)
- Authentic CRT monitor shell with optional scanline overlay
- Fastext coloured navigation (Red/Green/Yellow/Blue), matching 1985 hardware
- 3-digit keyboard + on-screen remote for page entry
- Bandwidth Savings HUD showing savings versus a typical 2.5 MB modern web page
- 15-second auto-demo for judges: P100 → P200 → P300 (live compress) → P666
- WebAudio synthesized click sounds (opt-in, respects prefers-reduced-motion)

## Kiroween 2026 — Resurrection Category
This project is entered in the **Resurrection** category: taking a genuinely dead
1980s technology and giving it a coherent second life with modern AI tooling,
strict byte budgets, and property-based testing as the correctness guarantee.
