# The Cartographer's Vault

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Abkhas/maze-game-entry-v1/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Abkhas/maze-game-entry-v1/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

An original 2D top-down maze game drawn in ink on parchment, made for the
`best-maze-game-20261212-1200` bounty on [make.fun](https://make.fun).

You are a cartographer inside a five-wing vault. Each wing is a hand-carved maze
that starts unseen: the fog map inks in as you walk. Reach the gold exit door
before the clock runs out. Brass keys open locked shortcut doors. Five tools help:

1. **Key** - opens a locked shortcut door.
2. **Compass** - points toward the exit.
3. **Chalk** - marks a cell on the map.
4. **String** - ties a line back to the junction.
5. **Lantern** - widens the reveal for a while.

Every wrong turn adds 10 seconds. Shortcut doors save time. Keeper Vess, the
rival cartographer, walks the same vault. Ranks run from S (Master Cartographer)
down. Par is 04:24.

On SANDKEEP the vault forks: two routes to the gold door are drawn and priced at
once - route A through a locked shortcut door for one brass key, route B the long
way that Sable knows. Press F or G to choose. The losing leg collapses, and the
margin against Sable's ghost is stamped on the board and itemised on the finish
sheet.

## Run

```
node serve.ts          # serves game/ at http://localhost:8080
```

Open the address in desktop Chrome. Arrow keys or WASD move, 1-5 use a tool,
F/G choose a fork leg, click a corridor to walk toward it, Enter continues, R restarts.

## Hand-in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` writes `out/dossier.json` from `game/` and `screenshots/`.
`screenshots/` holds four shots of the running game, staged with
`?shot=<name>&seed=4` (see `shots.json`).

## Layout

- `game/index.html` - the page.
- `game/src/` - one job per file: vault generation, fog map, ink trail, keeper,
  wrong turns, player, tools, run state, rendering, HUD, finish screens, sound,
  shot staging.
- `vendor/makefun-game.ts` - the kit's dossier library, unchanged.
