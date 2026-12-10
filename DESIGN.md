# Ballast design system (v2 — new visual identity)

## References (niche, dark-first analytics)
CoinGecko, DexScreener, Birdeye, DefiLlama, Arkham, Nansen, Dune, Token Terminal, Solscan, Rugcheck.

What makes them work: near-black bases with one cool accent; dense but aligned data grids; monospace numbers; hairline borders; no gradients; status colors only for verdicts.

## Tokens (max 5 colors)
- `--bg` #0a0d12 (page)
- `--surface` #12171e (cards)
- `--raised` #1a2029 (hover/chips)
- `--text` #e6edf3
- `--muted` #7d8a99
- `--accent` #2dd4bf (teal) — single accent, used sparingly
- `--ok` #34d399 · `--warn` #fbbf24 · `--block` #f87171 (verdicts only)

## Typography
- UI: Inter (400/500). Display 600 only at 48px+.
- Numbers: JetBrains Mono.
- Scale: 12 / 14 / 16 / 20 / 24 / 32 / 48.
- Weights: 400 body, 500 labels, 600 display only.

## Spacing
4 / 8 / 12 / 16 / 24 / 32 / 48 / 64. Max content width 1200px, 24px gutter.

## Radius
6px (s), 10px (m), 14px (l). No larger.

## Motion
- Lenis smooth scroll. Reveal on scroll (fade + 8px translateY, 200ms). No looping animations except functional curve marker.
- Reduced-motion: disable all.

## Rules
- No gradients, glows, colored shadows, emoji labels, badges, all-caps wide labels.
- Hairline borders (`1px solid var(--line)`), no box-shadows except focus rings.
- Every number carries source + UTC timestamp. Missing data = `Unavailable`, never `0`/`—`.
- Verdict grammar: CLEAR / WARN / BLOCK.

## Layout
- Navbar: logo left, links center, wallet button right.
- Cards: surface bg, hairline border, 10px radius, 24px padding.
- Tables: monospace numbers, right-aligned, sticky header.
- Mobile: stack columns at 640px.


Hackathon reminder
One week left to submit
Hi VATER,

Submissions for Long Tail: A Solana Hackathon close on 15 December 2026, 23:59 UTC, on Superteam Earn. Here's what to have ready.

 
What a submission needs
 	
A live link to your project

 	
A public GitHub repo

 	
A demo video of up to 3 minutes

 	
Short answers on how you used Coingecko and Solana

 
Details are on each track page. One project, one track. Working builds only: slides, mock-ups, concept videos and lightly reskinned templates or Builder Kit recipes won't be considered for prizes.



