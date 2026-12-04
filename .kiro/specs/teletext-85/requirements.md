# TELETEXT-85 — Requirements (EARS Format)

## Functional Requirements

### FR-1 Grid Encoding
**WHEN** the engine encodes any text input,
**THE SYSTEM SHALL** wrap lines at exactly 40 display columns,
respecting CJK double-width characters,
**SO THAT** every output row is renderable on authentic 1985 Teletext hardware.

### FR-2 Frame Pagination
**WHEN** encoded lines exceed 24 rows,
**THE SYSTEM SHALL** automatically paginate them into sequential frames,
**SO THAT** no single frame exceeds the 24-row limit.

### FR-3 Byte Budget Enforcement
**WHEN** a frame is constructed,
**THE SYSTEM SHALL** reject any frame whose UTF-8 payload exceeds 2 048 bytes
by throwing a typed `FrameOverflowError`,
**SO THAT** the application never silently serves an oversized frame.

### FR-4 Channel Routing
**WHEN** a user navigates to page number N (100 ≤ N ≤ 899),
**THE SYSTEM SHALL** deterministically return the same frame for the same N,
**SO THAT** bookmarking and back-navigation are reliable.

### FR-5 Fastext Navigation
**WHEN** a frame is rendered,
**THE SYSTEM SHALL** display exactly 4 Fastext links (Red, Green, Yellow, Blue)
each with a label ≤ 20 characters and a valid page number in [100, 899],
**SO THAT** users can navigate without typing.

### FR-6 Page Channels
**WHEN** the application starts,
**THE SYSTEM SHALL** provide channels P100 (Index), P200 (AI Research Digest),
P300 (Paper-to-Teletext Compressor), P400 (Study Flashcards),
P500 (Offline Emergency Guide), and P666 (Haunted CRT Glitch Diagnostics),
**SO THAT** judges can explore the full feature set without configuration.

### FR-7 Bandwidth Savings HUD
**WHEN** any frame is displayed,
**THE SYSTEM SHALL** show a HUD with the frame's byte size and the calculated
percentage saving versus a 2 560 000-byte (2.5 MB) baseline,
**SO THAT** the resource-efficiency story is immediately visible.

### FR-8 Auto-Demo
**WHEN** the user activates the "▶ 15s JUDGE AUTO-DEMO" button,
**THE SYSTEM SHALL** automatically tour P100 → P200 → P300 (with live compression) → P666
over approximately 15 seconds,
**SO THAT** judges can evaluate the full experience in one click.

### FR-9 CRT Fidelity
**WHEN** the application renders,
**THE SYSTEM SHALL** present an authentic CRT monitor shell with:
- 8-colour Teletext palette (Black, Red, Green, Yellow, Blue, Magenta, Cyan, White)
- Toggleable scanline overlay
- Keyboard input (0–9 digits) and on-screen remote for 3-digit page entry
- WebAudio synthesized click sounds (opt-in)
**SO THAT** the nostalgic 1985 aesthetic is preserved.

### FR-10 P300 Live Compression
**WHEN** a user pastes or types arbitrary text into P300,
**THE SYSTEM SHALL** compress it into one or more valid Teletext frames
(≤ 40 cols, ≤ 24 rows, ≤ 2 048 bytes each) in real time,
**SO THAT** any modern content can be experienced as 1985 broadcast data.

## Non-Functional Requirements

### NFR-1 Performance
**THE SYSTEM SHALL** complete page transitions within 100 ms on a mid-range 2024 device,
**SO THAT** the experience feels as instant as a real Teletext decoder.

### NFR-2 Correctness by Construction
**THE SYSTEM SHALL** pass all 5 Property-Based Tests (≥ 100 runs each) in Vitest + fast-check
on every `npm test` invocation,
**SO THAT** the grid invariants are machine-verified, not just asserted by eye.

### NFR-3 Bundle Size
**THE SYSTEM SHALL** produce a production build with a total JS bundle < 300 KB (gzipped),
**SO THAT** the irony of a bandwidth-saving tool being bloated is avoided.

### NFR-4 Accessibility
**THE SYSTEM SHALL** provide ARIA labels for all interactive controls,
**SO THAT** keyboard-only and screen-reader users can navigate every channel.
