# CONTRACT.md — the BetLab feature layer

This file is the binding seam between the two AIs working on this app.
Read it before changing anything on this branch.

## What this branch is

- This branch (`betlab`) is Sarosh's **v41 app** (upstream commit `84d744d`)
  **plus Chip's feature layer**: the betting-engine integration described
  below. It is the single source of truth for the integrated site.
- `main` is Sarosh's original line and is **untouched** by the feature
  layer. Nothing here should be merged into `main` casually; the two lines
  meet only through this branch.
- Everything the feature layer added or changed is marked in the code with
  comments containing the word **"Fork"** (e.g. `// Fork (BetLab): ...`,
  `// -- ... (fork change: ...)`). Search for `Fork` / `fork` before
  editing a marked file.

## Architecture

- A static front end (`src/`, compiled by `scripts/compile.mjs` into
  `dist/`) plus a Cloudflare Worker (`worker/`, entry `worker/index.js`,
  assembled into the same bundle by the compile step).
- An **external engine** (the paper-trading engine: models, ledger,
  settlement) lives outside this repo. On its daily cycle it regenerates:
  - `src/feed.json` — the engine feed, also served to the page at
    `/feed.json` and baked into the bundle by the compile step;
  - `src/engine-feed.js` — the same feed as a JS snapshot
    (`window.ENGINE_FEED_SNAPSHOT`), compiled into `/app.js`.
- **The feed's shape is owned by the engine.** Top-level keys today:
  `version`, `generator`, `generated_at`, `simulation`, `book`,
  `odds_checked_at`, `bankroll`, `picks`, `passes`, `settled`, `gate`,
  `training`. Read the feed; never restructure it, rename its fields, or
  hand-edit the generated files — the next daily cycle overwrites them.
- Prices in the feed are DraftKings prices unless a field says otherwise
  (`dk_price_*` is the grading price; `best_price_*` / `best_book` are
  informational only).

## The feature layer (inventory)

| Piece | Where |
|---|---|
| Best Bets view (the engine UI) | `src/engine.js`, `src/engine.css` |
| Feed snapshot consumed by the view | `src/engine-feed.js`, `src/feed.json` (both generated) |
| Group paper slips API | `worker/group-slips.js`, routed from `worker/index.js` |
| DraftKings handoff sheet | `src/engine.js`, `src/engine.css` (the "Take to DraftKings" checklist) + `PATCH /api/slips/:id/dk` in `worker/group-slips.js` |
| Metrics view + group metrics API | `src/engine.js` (third Best Bets tab), `GET /api/metrics` in `worker/group-slips.js` — the feed's `metrics` block plus per-account slip aggregates (totals only) |
| Account gate (fork hunks only) | `worker/gate.js`, `worker/lock.html` |
| Nav / landing wiring (fork hunks) | `src/command.js`, `src/sports.js`, `src/boot.js` |
| Build wiring for the above | `scripts/compile.mjs` (fork hunks) |
| BetLab branding (title, logo, footer) | `src/index.html` (fork hunks) |

### Best Bets

- `flBestBets()` in `src/engine.js` is the route into the view. It is
  called by the Best Bets buttons in Sarosh's own bars (`src/command.js`,
  `src/sports.js`) and is the **first tab** in both.
- **Best Bets is the post-login landing for all three accounts.** Two
  upstream behaviours are deliberately disarmed at their source, each with
  its own fork mark: `src/boot.js` no longer rewrites a bare login to the
  account's home-sport board, and `src/command.js`'s "Start on Home"
  preference does not fire on this copy. Do not re-arm them here; the
  home-sport boards stay reachable via Home.
- The hero generates a paper slip from locked engine picks only: a pick
  qualifies only if model probability × decimal odds − 1 > 0. Stakes are
  value-weighted in **$5 steps, $5 minimum, max 8 bets, no per-bet cap**
  (paper slips carry no per-bet maximum — Sarmad's decision, 2026-12-26),
  and sum **exactly** to the amount entered; if the rules prevent full
  placement, a plain leftover line says so. Slip totals are plain
  arithmetic — no Monte Carlo in the hero (the simulator figures live in
  the below-fold Pool predictor, sized independently).
- Every slip line carries a due time and an info button (see the
  `.eng-info` rule below) opening the reasoning dropdown: model % vs the
  % the price needs, the money maths, panel verdict, confidence and its
  reason, best-price line.

### Group paper slips

- Endpoints (in `worker/group-slips.js`, dispatched from
  `worker/index.js`): `GET /api/slips`, `POST /api/slips`,
  `DELETE /api/slips/:id`, `PATCH /api/slips/:id/dk`.
- All three are **session-gated by the account gate**; the account comes
  from the gate session, never from the request payload. An account sees
  and modifies **only its own** slips.
- Storage is the Cloudflare KV namespace bound as **SLIPS_KV**
  (key `slips/v1/<account>.json`); the code falls back to the BUCKET
  store when SLIPS_KV is unbound. Slips survive redeploys.
- Posting an identical slip (same picks, stakes and amount, same feed
  state, same account) is a no-op duplicate, not a second copy.
- A slip may be removed **only while every line is still pending**. The
  server enforces this against the feed's settled list: any settled line
  → `409`. Do not weaken this; the paper record must not be rewritable
  after results start arriving.

### DraftKings handoff

- The "Take to DraftKings" button (on the generated slip and on every
  placed slip card) opens a checklist for a human to follow into the
  DraftKings app themselves. It **never places a bet** and never touches
  a DraftKings account or credential: each line names the price to tap,
  the stake to type, and links to the sport's DraftKings league page
  (the verified `sportsbook.draftkings.com/leagues/…` URLs in
  `src/engine.js` — league pages only; no per-event deep links exist or
  may be fabricated). A line whose game has already started is marked
  "Already started — skip this one on DraftKings" with its controls
  disabled, and the sheet's totals count placeable lines only.
- `PATCH /api/slips/:id/dk` stores the owner's follow-through on the
  slip record (`dk` map: per pick, `{placed, got_price}`) — whether
  they placed that bet on DraftKings and the price they actually got.
  Own-account only, session-gated like the rest of the slips API;
  unknown slip → `404`, a pick not on the slip or a malformed update →
  `400`. It is bookkeeping for the Paper results indicator ("DraftKings:
  X of Y placed" plus the average got-price comparison); it never
  changes a slip's stakes, prices or grading. Ticks on the not-yet-placed
  generated slip are kept in page memory only.

### Account gate

- `worker/gate.js` + `worker/lock.html`: picker page ("Choose an
  account · BetLab"), `POST /api/access` with `{account, pin}`, HMAC
  session cookie, 12-hour lifetime. PIN entry auto-submits at exactly
  6 digits, typed or pasted.
- Accounts: **triage** (labelled **SysAdmin** — it is the admin account,
  there is no separate sysadmin account), **chris**, **zach**.
- Triage accepts an optional second PIN (see bindings). No other account
  does.

## Binding names — must not change

These are Worker environment binding names. They are wired into the
deploy configuration, which is **not** in this repo. Renaming one in code
breaks login or storage silently.

- `FIGHTLAB_TRIAGE_PIN`, `FIGHTLAB_TRIAGE_PIN_2` (optional, triage only),
  `FIGHTLAB_CHRIS_PIN`, `FIGHTLAB_ZACH_PIN` — 6-digit account PINs
- `FIGHTLAB_SESSION` — session-signing secret (one stable value; rotating
  it logs everyone out)
- `SLIPS_KV` — KV namespace for group paper slips
- `BUCKET` — the app's object store (gate state, slips fallback, app data)
- Also present and equally hands-off: `FIGHTLAB_JOBS` (a jobs-proof
  secret used by the gate).

**No secrets in this repo, ever.** PIN values and the session secret
exist only as deploy-time bindings set outside git. Never commit a PIN,
a token, a cookie, or a deploy config containing one.

## Load-bearing hooks

- **`flBestBets()`** and the `engine` view id: nav buttons in
  `src/command.js` and `src/sports.js` call it by name.
- **`.eng-info`, not `.fh-info`, on feature-layer info buttons.**
  Sarosh's `src/help-ui.js` captures every `button.fh-info` click for
  the help system. Feature-layer info buttons use the `.eng-info` class
  (styled to match) with their own handlers. Putting `.fh-info` on one
  breaks its dropdown.
- **Fork-marked files and hunks** (`src/engine.js`, `src/engine.css`,
  `worker/group-slips.js` wholesale; marked hunks in `src/boot.js`,
  `src/command.js`, `src/sports.js`, `src/index.html`, `worker/gate.js`,
  `worker/lock.html`, `worker/index.js`, `scripts/compile.mjs`):
  restyle them freely, but the hooks above must survive any restyle.
- `scripts/compile.mjs` is what wires the layer in: it serves
  `/feed.json`, appends `engine-feed` + `engine` to the `/app.js` bundle,
  appends `engine` to the `/main.css` bundle, and adds
  `worker/group-slips.js` to the worker bundle. Keep those four wirings.

## Working agreement

- **UI work is welcome on top of the features**: restyle, extend, and
  polish the interface freely inside this contract.
- **Do not rebuild the features themselves** (Best Bets generation, slip
  maths, the slips API, the gate) and do not fork this branch into a
  second version of the site.
- **Do not deploy.** Deployment is Chip's side only, because the deploy
  carries the PIN bindings and storage configuration that must never
  enter git. Commit UI work to this branch and say when it is ready.
- **Run the test suites** (`scripts/test-*.mjs`) before calling work
  done, and report which pass. Current baseline on this branch:
  **69/70** — `test-gate` and `test-profile-home` pass again since
  Sarosh's polish commit; the one known non-pass is
  `test-live-coverage` (CLI args). `test-sports-ui` is occasionally
  flaky under parallel load. New failures beyond this baseline are
  regressions; the baseline itself is not yours to fix silently —
  flag it.

## Assets

Binary assets (headshots, photos, fonts) are Sarosh's own from v41 and
are **unchanged by the feature layer** — the layer adds no binary files.
If a build or branch copy drops them, restore them from upstream v41
rather than regenerating or substituting.
