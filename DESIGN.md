# Design System — Trelliser (Glasshouse Spec)

Built in **Operate** mode (code-led) from the **Glasshouse Spec** visual world (`seed:74e17501b5b99c19`): an architectural conservatory slate-iron rail framing a daylight-crisp limestone workspace where physical bed dimensions and live scaled 2D bed blueprints lead over generic KPI templates.

## Color Tokens (`apps/web/src/styles/app.css`)

| Role | Token | Hex | Usage |
|---|---|---|---|
| Conservatory Rail | `--rail-bg` | `#1C2B26` | Persistent 236px desktop sidebar & mobile header |
| Rail Active Surface | `--rail-surface` | `#263B34` | Selected location & active navigation item |
| Rail Hairline | `--rail-border` | `#2D4039` | Sidebar section dividers & location inputs |
| Rail Text / Muted | `--rail-text` / `--rail-muted` | `#E6EFE9` / `#A6BBB1` | High-contrast labels on slate-iron ground |
| Limestone Canvas | `--canvas` | `#F6F7F4` | Page background & 68px top bar (outdoor daylight legible) |
| Workspace Surface | `--surface` | `#FFFFFF` | Hairline-bordered workspace panels (`1px solid #D5DDD7`) |
| Primary / Secondary Ink | `--ink` / `--ink-secondary` | `#1C2B26` / `#4A5E56` | Body text, headings, table cells (>= 6.5:1 contrast) |
| Chlorophyll Growth | `--growth` / `--growth-soft` | `#1D6F42` / `#EAF4EE` | Primary actions, vegetative canopy circles, AI calibration pills |
| Terracotta Harvest | `--harvest` / `--harvest-soft` | `#C2522B` / `#FBECE7` | Harvest action button, yield totals, fruiting plant rings |
| Hydrological Water | `--water` / `--water-soft` | `#3A6EA5` / `#EAF2FA` | Rainfall series, watering tags, Open-Meteo sync actions |
| Warning / Danger | `--warn` / `--danger` | `#B4690E` / `#B42318` | Sunshine metrics, pruning badges, destructive confirmations |

## Typography

- **Primary UI Sans:** `Public Sans` (weights 400, 500, 600, 700) — crisp fixed `rem` scale (`1.25rem` workspace title, `1rem` panel titles, `0.875rem` table/body, `0.75rem` compact controls).
- **Data & Measurements (`.font-data`):** `JetBrains Mono` with `font-variant-numeric: tabular-nums` — reserved strictly for weights, dimensions (`240 × 120 cm`), temperatures, rainfall `mm`, coordinates, API keys, and endpoints.
- **No eyebrows/kickers:** Headings carry their own visual weight without stacked uppercase kickers above them.

## Layout & Responsive Shell

- **Desktop (`>= 1024px`):** Fixed `236px` conservatory slate-iron sidebar (Location switcher + Workspace nav + user footer) + `68px` limestone top bar carrying inline 7-day weather telemetry and quick-log triggers (`Harvest`, `Care Log`, `Photo`).
- **Mobile (`< 1024px`):** Compact slate-iron location switcher header + thumb-friendly 6-item bottom navigation bar + full-width inline quick-log drawers supporting phone camera uploads.

## Signature Component & Craft Rules

- **Scaled 2D Bed Blueprint (`BedBlueprint.tsx`):** Proportional `lengthCm × widthCm` hairline measurement grid with outer cm rulers and interactive plant canopy circles sized from Vision AI spread estimates or manual footprint, supporting click-to-place coordinates.
- **Inline Quick-Log Panels (`QuickLogPanel.tsx`):** Progressive inline forms replace reflexive modals for logging harvests, watering, fertilising, trimming, and camera photos.
- **Browser Surfaces:** Custom `::selection` (`#D6EADF`), green input `caret-color`, `:focus-visible` ring (`2px solid #1D6F42`), `text-underline-offset: 3px`, and subtle limestone scrollbars.
- **Iconography:** Unified `lucide-react` strokes (`1.75–1.8`); zero emojis or unicode glyphs as UI icons.
