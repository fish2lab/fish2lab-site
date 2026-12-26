---
name: Editorial
colors:
  paper: "#faf8f4"
  surface: "#f5f3ee"
  ink: "#26231f"
  ink-soft: "#5a544c"
  muted: "#696259"
  rule: "#ddd6ca"
  accent: "#b71c1c"
  glass: "#ffffff"
  hero-bloom: "#6fa8bf"
typography:
  h1:
    fontFamily: "Gelasio"
    fontSize: 2.5rem
  body-md:
    fontFamily: "Gelasio"
    fontSize: 1rem
  label-caps:
    fontFamily: "Ubuntu Mono"
    fontSize: 0.8125rem
  sourceScale: "12/13/14/16/18/24/28/32/40/48/60"
  leading:
    display: 1.15
    body-en: 1.65
    body: 1.7
  tracking:
    label-tight: 0.14em
    label: 0.18em
    label-wide: 0.24em
  fonts:
    gelasio:
      styles: ["normal", "italic"]
    notoSerifSC:
      weights: [400, 600]
    ubuntuMono:
      weights: [400]
  weights: "400, 600"
rounded:
  none: 0px
shadows:
  lift: "0 10px 30px rgba(38, 35, 31, 0.08)"
neobar:
  top: 0.75rem
  side: 1.5rem
  height: 3.25rem
  space: 4rem
containers:
  status: 36.25rem
measures:
  read: 44rem
  plate: 52rem
  index: 60rem
  cover: 76rem
spacing:
  sm: 8px
  md: 16px
  sourceScale: "8pt baseline grid"
---

## Overview

Warm, magazine-inspired editorial layout with refined serif typography, square corners (`0px` radius), alternating warm paper grounds, and bilingual Latin/CJK reading rhythm. Design tokens are defined in `src/app/globals.css` (`@theme`). Font loading is route-scoped: `Noto_Serif_SC` loads after the `load` event via `<ZhFont>` in `src/app/layout.tsx`, while `Gelasio` and `Ubuntu_Mono` load in `src/app/(main)/layout.tsx`, `src/app/not-found.tsx`, and `src/app/error.tsx`.

## Style Foundations

- **Visual style:** warm, editorial
- **Corner geometry:** square corners (`0px` radius throughout; circular geometry is reserved for the hero bloom pseudo-element)
- **Typography scale:** `12px` (`--text-2xs`), `13px` (`--text-xs`), `14px` (`--text-sm`), `16px` (`--text-base`), `18px` (`--text-lg`), `24px` (`--text-xl`), `28px` (`--text-series`), `32px` (`--text-2xl`), `40px` (`--text-3xl`), `48px` (`--text-4xl`), `60px` (`--text-5xl`) (`--text-6xl` and `--text-7xl` are disabled with `initial` to keep the ladder monotonic)
- **Leading & label tracking:** `--leading-display` (`1.15`), `--leading-body-en` (`1.65`), `--leading-body` (`1.7`), `--tracking-label-tight` (`0.14em`), `--tracking-label` (`0.18em`), `--tracking-label-wide` (`0.24em`)
- **Typography fonts:**
  - `Gelasio` (`normal`, `italic`) — Latin display and body serif (`--font-serif`), loaded in `src/app/(main)/layout.tsx`, `src/app/not-found.tsx`, and `src/app/error.tsx`
  - `Noto_Serif_SC` (`400`, `600`) — self-hosted Chinese serif fallback after system Songti SC / STSong (`--font-zh`), mounted in `src/app/layout.tsx`; its `@font-face` index loads after the `load` event via `<ZhFont>`, never as a render-blocking stylesheet
  - `Ubuntu_Mono` (`400`) — labels, kickers, metadata, and code (`--font-mono`), loaded in `src/app/(main)/layout.tsx`, `src/app/not-found.tsx`, and `src/app/error.tsx`
- **Typography weights:** `Gelasio` normal and italic, `Noto_Serif_SC` `400` and `600`, `Ubuntu_Mono` `400`
- **Elevation:** `--shadow-lift` (`0 10px 30px rgba(38, 35, 31, 0.08)`)
- **NeoBar geometry:** `--neobar-top` (`0.75rem`), `--neobar-side` (`1.5rem`), `--neobar-height` (`3.25rem`), `--neobar-space` (`4rem`)
- **Containers & measures:** `--container-status` (`36.25rem` / `580px`), `--measure-read` (`44rem` / `704px`), `--measure-plate` (`52rem` / `832px`), `--measure-index` (`60rem` / `960px`), `--measure-cover` (`76rem` / `1216px`)
- **Spacing scale:** 8pt baseline grid
- **CSS cascade:** `@theme` tokens, `@layer base` element defaults, and `@layer components` component classes so Tailwind utilities in `@layer utilities` always override component declarations without `!important`.

## Colors

- **Paper (`--color-paper`, `#faf8f4`):** Primary warm paper page ground.
- **Surface (`--color-surface`, `#f5f3ee`):** Lifted warm band and alternate card ground.
- **Ink (`--color-ink`, `#26231f`):** Warm near-black primary text and active controls.
- **Ink Soft (`--color-ink-soft`, `#5a544c`):** Secondary body copy, blockquotes, and scroll cues.
- **Muted (`--color-muted`, `#696259`):** Metadata labels, captions, and inactive navigation links.
- **Rule (`--color-rule`, `#ddd6ca`):** Warm hairline borders, dividers, and frame rules.
- **Accent (`--color-accent`, `#b71c1c`):** Editorial red for kickers, focus rings, prose links, and current-section markers.
- **Glass (`--color-glass`, `#ffffff`):** Translucent tint and lit edge highlights for the floating `.neobar` pane.
- **Hero Bloom (`--color-hero-bloom`, `#6fa8bf`):** Soft radial halo behind `.hero-mark`.

## MDX Primitives

Editorial article components live in `src/components/mdx.tsx` and are styled under `.prose` in `src/app/globals.css`:

- **`Callout` (`.prose-callout`):** `<aside>` block with `variant` (`"note"` default, `"abstract"`, or `"warning"`) and optional `label`. Uses `--color-surface` ground, `--color-rule` border, `2px` left accent border (`--color-ink-soft` for `note`, `--color-accent` for `abstract` and `warning`), and uppercase mono label (`.prose-callout-label`).
- **`ContentImage`:** Renders responsive grounded images (`.plate-ground` via `GroundedImg`) and wraps them in `<figure>` with `<figcaption>` when `caption` is provided.
- **`.prose-table`:** Keyboard-focusable (`tabIndex={0}`, `role="region"`) horizontal scroll container wrapping `<table>` with `2px solid var(--color-accent)` `:focus-visible` outlines and `tabular-nums` alignment.
- **`details` / `summary`:** Hairline-bounded disclosure blocks with mono `summary` labels, rotating `▸` marker, and tinted `--color-surface` body panels.
- **`[data-footnotes]`:** GFM footnote section separated by a top `--color-rule` hairline, paired with accent-colored mono `[data-footnote-ref]` superscripts and muted `[data-footnote-backref]` return links.
- **`kbd`:** Square-cornered mono keycap inline element on `--color-surface` with a `2px` bottom `--color-rule` edge.
