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
- **Describe your situation**: write a few sentences under "Your scenario". A free reader in
  the browser picks out the options you're weighing, fixed moments every path passes through
  (a lease ending, a due date), pressures and blockers, the type of decision, and the layout
  that fits best. Add each finding with one click, or all at once. **Read my scenario** asks
  Claude (Haiku 5.5) to read it more carefully; see "Reading with Claude" below.
- **Time horizon**: 6 months to 30 years, from presets or a custom value in months or years.

Everything is deterministic: the same variables, seed and forks always grow the same tree.
Settings are saved in the browser (localStorage).

## Code

- `src/variables.js`: the variable definitions
- `src/engine.js`: the simulation (events, drift, traps, archetypes)
- `src/layoutEngine.js`: the layout router, Possibilities and Compare, and the shared
  anti-clutter rules (no overlaps, framing)
- `src/plan.js`: the path to an outcome (route, odds per turn, levers); `src/PlanCanvas.jsx` draws it
- `src/saved.js`: saved items and their settings; `src/SavedPanel.jsx` draws the list
- `src/reader.js`: the free reader for the description, and the layout that fits it
- `api/read-scenario.js`: the Vercel function behind "Read my scenario"
- `src/App.jsx`: the 3D view and panels (react-force-graph-3d + three.js bloom)

## Run

```
npm install
npm run dev     # http://localhost:5180
```

## Accounts

Nobody needs an account to use the map; the work stays on their device. After signing up, the map on
screen goes into the new account. Signing out clears the device. The website and the iPhone app
differ a little (`isNative` in `src/native.js`):

- Website: opens on the map. Every save offers sign-up. The workspace needs an account.
- iPhone app: opens on a home page with one button into the map. Sign-up is offered once a visit.
  The workspace works without an account.

People sign up or log in with a one-time code or link sent to their email (Supabase Auth; no
passwords). Signing up requires ticking the User Agreement and the Privacy Policy, which are also
public at `/terms` and `/privacy`. Environments save to the account as you work; the environments
drawer (its chip is in the top bar) also has sign out and delete account.

- `src/legal.js`: the text of both documents. **Have a lawyer review it before launch.** Changing `LEGAL_VERSION` asks everyone to agree again.
- `src/cloud.js`: the Supabase connection and saved environments
- `src/auth.js`: sign-in and the agreement record; `src/AuthGate.jsx` draws the screens
- `supabase/migrations/`: the agreement table and the delete-account function

To switch it on, in the Supabase project:

1. Run the SQL in `supabase/migrations/` (already done on the `1000-realities` project).
2. **Authentication > URL Configuration**: set the Site URL to the live address, and add it (with a
   trailing `/`) and `http://localhost:5180/` to the redirect URLs.
3. **Authentication > SMTP**: connect an email provider (Resend, Postmark...). Until then Supabase
   only emails members of your own Supabase team.
4. **Authentication > Email Templates**: paste `supabase/templates/sign-in.html` into both
   *Magic link or OTP* and *Confirm sign up*, so each email has a code and a link.

To use another Supabase project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Reading with Claude

"Read my scenario" calls `api/read-scenario.js`, a Vercel serverless function, so the API key
never reaches the browser. To switch it on, add `ANTHROPIC_API_KEY` to the Vercel project's
environment variables and redeploy. Without it the button says it isn't switched on and the
free reader carries on.

Costs are kept small: Claude Haiku 5.5 at low effort, 1,500 characters at most, only on a
button press, the same text never read twice (cached in the browser and on the server), and
10 readings per visitor per day (`READ_DAILY_LIMIT` to change it; counted per server
instance, so it's a brake rather than a wall). Set a monthly spend limit on the Anthropic
account as the hard cap. The description is sent to Anthropic only when the button is pressed.

## Next

War-game mode: several players or rivals moving in the same arena.
