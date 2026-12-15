# B-Side of Nowhere

A five-act 3D third-person narrative rock & roll adventure built with **Three.js**, **React 19**, **TypeScript**, and procedural **WebAudio**, deployed on **GitHub Pages**.

**Play Live:** https://mehmetcc.github.io/b-side-of-nowhere/

---

## Story & Vibe

Pinehaven, October. **Peyton Vance** (19) — charcoal sketchbook under one arm, vintage band tee under a scuffed leather jacket, keys to her late mother's red **1963 Mercury Comet** in the other — is still trying to survive a town where *"people always leave."*

When a crack in her late mother's **1984 Walkman** lets her rewind moments in time while keeping what she learned, Peyton and her bandmate **Jude** pull on a thread connecting an underground indie venue (*The Static Room*), a missing best friend (**Mara**), a pirate radio frequency (**KPINE 91.7 FM**), and a stolen B-side master tape.

---

## Features

- **5 Hand-Crafted 3D Acts & Environments**
  1. *Act I — Side A: October Static*: Golden-hour bedroom, charcoal mural wall, porch, autumn driveway & 1963 Mercury Comet.
  2. *Act II — Feedback Loop*: Underground indie club *The Static Room*, neon bar, backstage greenroom & live rock setpiece.
  3. *Act III — The B-Side of Nowhere*: Rain-drenched Pinehaven Pier, animated ocean surf, sweeping lighthouse beam & Mara's teal van.
  4. *Act IV — Needle in the Red*: KPINE 91.7 FM broadcast console & red-safelit darkroom vinyl vault.
  5. *Act V — People Always Leave (Unless They Don't)*: Surreal Ink-and-Vinyl Memory Corridor & storm-lashed rooftop finale with **4 distinct endings**.
- **Painterly Hand-Painted 3D Art Style**: 27 procedural brushstroke `CanvasTexture` surfaces, custom Fresnel rim-lit materials, volumetric sunbeams & lighthouse beams, drifting autumn leaves, rain, and lightning.
- **Analog Tape-Rewind (`Hold [R]`)**: Rewinds world state, broken props, and conversations while preserving Peyton's clues, inventory, and `↺ REWIND INSIGHT` dialogue options.
- **8 Original Procedural WebAudio Tracks**: Acoustic indie folk, club shoegaze, garage punk, coastal piano elegy, and post-rock finale — playable in-world, during the live gig, and in Peyton's Walkman Jukebox.
- **Interactive Minigames & Sketchbook**: Live club gig beat performance (`LiveGigOverlay`), 91.7 FM 4-track tape splice tuner (`TapeSpliceOverlay`), 15 custom inline SVG charcoal sketches, dynamic diary entries, Polaroid character bios, and 5 Moments of Calm.

---

## Controls

| Action | Input |
| --- | --- |
| Move Peyton | `W A S D` or `Arrow Keys` |
| Orbit Camera | `Mouse Drag` or `Q` / `C` |
| Interact / Talk / Sit | `E` or `Click` hotspot prompt |
| Rewind Time (Walkman) | `Hold R` (or HUD button) |
| Dialogue Choices / Advance | `1`–`4` / `Space` / `Enter` / `Click` |
| Open Sketchbook / Journal / Jukebox | `Tab` |
| Pause / Saves / Settings | `Esc` |

---

## Development

```bash
pnpm install
pnpm dev       # Start local Vite dev server
pnpm test      # Run Vitest suite (story graph, rewind/save, 3D scenes, audio, UI smoke)
pnpm run build # Type-check (tsc --noEmit) & build production bundle
pnpm run preview
```
