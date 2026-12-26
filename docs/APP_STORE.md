# 1000 Realities: App Store version

Decisions and changes to make for the App Store release.

## Scope of the first App Store version

> For the initial App Store version, I would implement Level 1 and a lightweight version of
> Levels 2 and 3. A sophisticated manual node editor can come later.

The three levels of interaction with the realities on the map:

1. **Discover a reality** (AI-assisted exploration). The engine generates possible futures.
   The user explores, compares and saves interesting outcomes without building anything.
   *Launch: full.*
2. **Influence a reality** (human-directed simulation). The user changes a decision,
   assumption, resource or constraint along a path and sees how the realities downstream
   change. *Launch: lightweight.*
3. **Construct a reality** (human-authored strategy). The user picks a destination, works
   backward to its prerequisites, and writes their own sequence of decisions and milestones.
   *Launch: lightweight. A full manual node editor comes later.*

## Also required

- **Every node has a classification:** Decision (something you can choose), Action (something
  you can actively do), Opportunity (something you can prepare for or pursue), External event
  (something outside your direct control), Emergent outcome (something that develops from
  several conditions).
- **A live model of the user's environment** that keeps four kinds of input apart:
  evidence-based inputs (historical data, research, documented trends, facts the user gives),
  AI-estimated assumptions (plausible but possibly uncalibrated), computed results (what the
  model calculates from the inputs and assumptions), and user-defined priorities (how
  desirable each outcome is to this person).
- **User accounts**, as in Strategy Atlas. In their account a user sees their saved sessions
  and the live model of their environment.
