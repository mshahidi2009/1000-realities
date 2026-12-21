# 1000 Realities

A scenario-modelling tool and philosophical game. Set the variables of a modern life
or venture, and watch about 1,000 realities grow over the horizon you choose, as a 3D tree you can drill into.

## How it works

- **Variables** (left panel), in four groups: Player Stats, The Engine, The Arena and
  Chaos Multipliers. Every change regrows the tree.
- **Time horizon** (top of the Variables panel): 1–30 years, default 10. The tree always has
  five steps after Now, spaced like 6 months → 1 → 2 → 5 → 10 years on a 10-year horizon.
- **The tree**: four branches
  per step (1,024 realities at the horizon). Each branch is an event (a price war, an AI
  windfall, a moonshot that blows up…) weighted by your variables.
- **Space**: X is time, Y is material upside (log scale), and Z is fulfilment or stress
  load (toggle at the top).
- **Colour** = archetype: Asymmetric Breakout, Steady Compounding, Quiet Freedom,
  Weird Pivot, Stall / Drift, Burnout / Collapse.
- **Branch thickness** = probability weight.
- **Second-order traps**: delayed rules. For example, maxed execution speed on low
  energy blooms early, then fractures about 18 months in.
- **Drill-down**: click a node to select it and click again to drill in. Esc goes up a level.
- **What-if fork**: pin any node, flip variables for that branch only, and watch
  new sub-realities sprout (six branches per step below the fork).
- **Reroll fate**: same variables, different luck.
- **Asking** (top bar): pick the question and the map switches to the view that answers it.
  *What could happen?* opens Possibilities, *How does it unfold?* opens Strands, *What drives
  what?* opens the Mind map, and *Which option?* opens Compare. *Pick for me* chooses Compare
  once you have two directions, and Possibilities otherwise.
- **Possibilities**: every ending on a Fibonacci sphere. Likely, steady endings sit near the
  core, and long shots and wild swings sit on the outer shell. Each kind of ending takes its
  own band, with the commonest kind at the top.
- **Compare**: your directions sit at opposite poles. Each kind of ending sits nearest the
  direction that makes it likelier, as if both were equally favoured. With fewer than two
  directions, it shows the trade-off between upside and wellbeing instead.
- **Calm movement**: nodes glide to their new places, and they turn smoothly if you move a
  slider again mid-glide. In the views where dots float freely, no two overlap. The camera
  keeps the shape framed as it grows or shrinks, without changing your viewing angle.

Everything is deterministic: the same variables, seed and forks always grow the same tree.
Settings are saved in the browser (localStorage).

## Code

- `src/variables.js`: the variable definitions
- `src/engine.js`: the simulation (events, drift, traps, archetypes)
- `src/layoutEngine.js`: the layout router, Possibilities and Compare, and the shared
  anti-clutter rules (no overlaps, framing)
- `src/App.jsx`: the 3D view and panels (react-force-graph-3d + three.js bloom)

## Run

```
npm install
npm run dev     # http://localhost:5180
```

## Next

War-game mode: several players or rivals moving in the same arena.
