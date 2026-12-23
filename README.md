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
- **Asking** (top bar): pick a question and the map switches to the layout that answers it,
  using the same questions as the answer cards. *Pick for me* chooses Compare once you have
  two directions, and the Mind map otherwise.
- **Possibilities**: every ending on a Fibonacci sphere. Likely, steady endings sit near the
  core, and long shots and wild swings sit on the outer shell. Each kind of ending takes its
  own band, with the commonest kind at the top.
- **Compare**: your directions sit at opposite poles. Each kind of ending sits nearest the
  direction that makes it likelier, as if both were equally favoured. With fewer than two
  directions, it shows the trade-off between upside and wellbeing instead.
- **Calm movement**: nodes glide to their new places, and they turn smoothly if you move a
  slider again mid-glide. In the views where dots float freely, no two overlap. The camera
  keeps the shape framed as it grows or shrinks, without changing your viewing angle.
- **Saved**: star a reality or a branch in its details panel, or any set you isolated (a
  storyline, a cliff, a kind of ending) from the bar at the top of the map or the answer card.
  Saved items are grouped by how they end, take a name and a note, and keep the settings that
  grew them, so "Show on map" finds exactly the same realities even after you change things.
- **Plan a path** (desktop): opens a full-screen canvas for a reality, a branch or a whole kind
  of ending. It shows the decision path step by step: what happened, what it changed, what
  could have happened instead, and how each turn moved the odds of reaching the goal, with the
  turn where it gets decided marked. Below it: which of your variables make the goal likelier
  (tick the ones you'll change, then test them), checkpoints, and the risks on the path. You
  write an action and a date for each step; the plan saves as you type, and copies as text.

Everything is deterministic: the same variables, seed and forks always grow the same tree.
Settings are saved in the browser (localStorage).

## Code

- `src/variables.js`: the variable definitions
- `src/engine.js`: the simulation (events, drift, traps, archetypes)
- `src/layoutEngine.js`: the layout router, Possibilities and Compare, and the shared
  anti-clutter rules (no overlaps, framing)
- `src/plan.js`: the path to an outcome (route, odds per turn, levers); `src/PlanCanvas.jsx` draws it
- `src/saved.js`: saved items and their settings; `src/SavedPanel.jsx` draws the list
- `src/App.jsx`: the 3D view and panels (react-force-graph-3d + three.js bloom)

## Run

```
npm install
npm run dev     # http://localhost:5180
```

## Next

War-game mode: several players or rivals moving in the same arena.
