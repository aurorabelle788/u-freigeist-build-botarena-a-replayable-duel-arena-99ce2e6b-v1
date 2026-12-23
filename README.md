# BotArena — a replayable duel arena for autonomous bots

[![Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/aurorabelle788/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-v1/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![Reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/aurorabelle788/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b-v1/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

BotArena is a static browser app where two autonomous bot strategies duel
over sealed-bid delivery orders. Watch a duel order by order, replay a loss
from its seed, check the round-robin leaderboard, and compare two versions
of your own bot on identical tasks. Everything is deterministic: the same
seed and the same two bots always produce exactly the same duel log, whose
short hash is shown on the Arena and Replay screens.

## How to open

No build step, no network requests, no dependencies. Either:

- open `game/index.html` directly in desktop Chrome, or
- run `node serve.ts` and open http://localhost:8080

`main.ts` (Node 22, standard library only) is the make.fun hand-in program:
it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored library in `vendor/makefun-game.ts`.
Locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## The duel

- 30 delivery orders per leg; each needs 1–5 capacity units, ceiling 8–28.
- Each bot starts each leg with 24 capacity units; cost is 3 points per unit.
- Both bots submit one hidden integer bid, or pass. A bid is valid only
  above cost, at or below the ceiling, with enough capacity left.
- Lowest valid bid wins; equal bids go to Seat 1 (fixed seat priority).
  An order with no valid bid goes to nobody.
- The winner spends the capacity and earns bid − cost.
- The same order sequence is played twice with the seats swapped; the
  higher total wins, equal totals are a draw.

Screens: **Arena** (live duel: pick bot A, bot B and a seed; play, pause,
step forward/back; bids, winner, capacity and running score visible),
**Replay** (reopen a finished duel from its seed, step every order, read why
each was won or lost, seed + log hash in large type), **Leaderboard**
(round-robin of all built-in bots, each pair in both seat orders on fixed
seeds; W/D/L, 3/1/0 points, average score), **Compare** (version X vs
version Y against the same three opponents on the same seeds, with the
orders where the result changed), **Developer** (bot interface plus JSON
export/import of a full duel log, hash-verified on import).

Built-in deterministic bots: **Sprint** (volume, bids cost + 3), **Marge**
(margin, bids high and passes thin orders), **Taktik** (adaptive, prices by
capacity vs orders left; v1/v2 included for comparison), **Zufall-fix**
(seeded pseudo-random), **Sniper** (only rich orders, taken cheap),
**Vault** (hoards capacity for small rich orders).

## Bot interface

A bot is a JavaScript object `{ id, name, tagline, color, bid(state) }`.
`bid(state)` returns one hidden integer bid, or `null` to pass. The visible
state — and nothing else; a bot never sees the opponent's bid or capacity:

| field | meaning |
| --- | --- |
| `state.orderIndex` | 1–30 within the leg |
| `state.ordersLeft` | orders remaining, including this one |
| `state.leg` / `state.seat` | 1 or 2 (seats swap for leg 2; Seat 1 wins ties) |
| `state.size` | capacity units this order needs (1–5) |
| `state.ceiling` | most points this order pays (8–28) |
| `state.cost` | `3 * size`; a valid bid is above cost, at or below ceiling |
| `state.capacityLeft` | your own capacity left (starts each leg at 24) |
| `state.score` | your own score so far this leg |
| `state.rng()` | seeded random in [0, 1) — same seed, same stream |

## How to add a bot

1. In `game/src/bots-and-bot-interface.js`, write your `bid(state)` and
   register it: `var myBot = defineBot('my-bot', 'MyBot', 'tagline', '#fff', bid);`
   Keep it deterministic — use `state.rng()`, never `Math.random`.
2. Push it into `BUILT_IN_BOTS`. Arena, Replay, Leaderboard and Compare
   pick it up automatically.
3. Reload, check it on the Leaderboard, then A/B it against its previous
   version on the Compare screen. Export any duel log as JSON from the
   Developer page and re-import it later to replay it exactly.

## Layout

- `game/index.html` — page shell and styles
- `game/src/duel-engine.js` — seeded orders, duel rules, log hash, JSON export/import
- `game/src/bots-and-bot-interface.js` — bot interface and built-in bots
- `game/src/app-screens.js` — Arena, Replay, Leaderboard, Compare, Developer
- `main.ts`, `vendor/makefun-game.ts` — make.fun hand-in (dossier)
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare (1280×800)

MIT licensed; see `LICENSE`. No real money, wallets, sign-in, tracking or
network requests anywhere in the app.
