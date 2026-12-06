# Design intent

<!-- cspell:ignore WCAG -->

Why the shared theme looks the way it should. [TOKENS.md](./TOKENS.md) covers which
token to use; values live in `src/`.

## Goal

A light, calm, clearly layered interface that reads as a light product when its
screenshot sits on a white page, keeps a hint of warmth, and keeps VeySur
recognisably green.

## Principles

1. No heavy dark blocks or strong beige cast in light mode.
2. Navigation, canvas, properties and the selected element are distinct at a glance.
3. The work is the most prominent area: a white sheet on a tinted canvas.
4. Green marks actions and selection, and sits comfortably with the logo.
5. Text meets WCAG AA (4.5:1), and control states are clearly visible.

## Light mode: "paper on a desk"

| Surface | Treatment |
|---|---|
| Header, footer, side panels | White, separated by hairline borders |
| Editor | Tinted canvas (`--editor-canvas`) with the survey on a white sheet |
| Other pages | Very light off-white page with white cards |
| Neutrals | Barely warm (hue 88, low chroma) |
| Brand green | `oklch(50.5% 0.134 138)`, close to the logo tick |

The canvas tint is local to the editor, so other pages and the sites stay light.

## Dark mode

A deep ground with clearly raised cards: header 0.16, page 0.20, cards 0.255, popovers
0.30 (oklch lightness). Borders (0.38) and input edges (0.45) are visible without glowing,
body text is 0.96 and muted text 0.78 (all above 4.5:1 on cards). Buttons use the brand
green brightened 5%; green text and links use a lighter one (`--link`, 0.78).

## Rejected options

| Option | Why not |
|---|---|
| Dark header | Dominates the screen and a screenshot on a white page |
| Open white (white canvas, faint panels) | Regions barely separate |
| Framed panels (tinted header and panels, white canvas) | Less focus on the survey than a sheet |
