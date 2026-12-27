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

## Submission checklist

Built (in the app):
- In-app account deletion: account panel, Delete account. Removes the account, environments and agreement records.
- User Agreement, Privacy Policy and Help and support pages at `/terms`, `/privacy` and `/support` on www.1000-realities.com. Use these as the App Store URLs.
- Permission before "Read my scenario" sends anything to Anthropic, with a way to withdraw it in the account panel.
- The iPhone and iPad app (Capacitor, folder `ios/`), bundle ID `com.areteonlabs.realities`, icon and launch screen.
- `codemagic.yaml`: builds on Codemagic's Macs and uploads to TestFlight, so no Mac is needed.

To do (owner):
- D-U-N-S number, then the Apple Developer Program as Areteon Labs LLC ($99 a year).
- App Store Connect: create the app with the bundle ID above. The bundle ID can't change after the first upload.
- Codemagic: connect the GitHub repo, add the App Store Connect key, set `APP_STORE_APPLE_ID` in `codemagic.yaml`. Push a tag starting `ios-` to build.
- App privacy answers: email address (account), user content (scenarios), linked to the user, not used for tracking. Descriptions are sent to Anthropic only with permission.
- Screenshots: iPhone 6.9" and iPad 13" (or make the app iPhone-only to skip iPad).
- Review notes: paste the text under "Notes for the reviewer" below, and add a demo login for the account features (Apple asks for one whenever an app has accounts; sign-in is by emailed code, so this still needs setting up).

Decided:
- In the iPhone app, nobody needs an account (guideline 5.1.1). The home page has one button into the map; saving, plans and the workspace work without signing up. An account adds syncing across devices and more than one environment. The reviewed app is the same as the released one (guideline 2.3.1 forbids hidden differences). The website still opens on the map and keeps the workspace for accounts.

Notes for the reviewer:

> No login is needed. Press "Explore the map" on the home page. Name a scenario under Inputs, tap a point on the map, then open Build under Reality to make a Pursuit or Defense plan and pin it. It appears under Workspace. The first time you save, the app offers an account; "Keep exploring without an account" dismisses it. An account is optional and only adds syncing across devices and more than one environment. It is free, and there are no in-app purchases. "Read my scenario" asks permission before sending the scenario's name and description to Anthropic's Claude AI. To delete an account: account button (under More on iPhone), then Delete account.

Updating the iPhone app after web changes: `npm run ios:sync` (needs Node 24, fetched automatically).
