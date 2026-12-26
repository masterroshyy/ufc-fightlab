# FightLab Sports Dashboard

Version 40 covers UFC and 33 other competitions. Choose Home in the sport picker to open the Command Center. Use Customize to arrange widgets, select competitions and set the starting view for your profile.

## Version 40

Use **Home → Models** for the comparison across 34 competitions. The dashboard distinguishes completed, upcoming and ungraded forecasts. Missing results stay ungraded. Select a golf or racing competition to run a historical comparison. **Home → League → Enter blind mode** opens voting without odds or forecasts. **Home → Multiview → Focus** opens a matchup in a full-window view. Browser fullscreen is optional.

See the [v40 implementation and validation checklist](V40.md) for the tests, assumptions and limits. This repository contains source code. A GitHub update does not change a separately hosted dashboard.

## What's new since version 17

- Follow teams, fighters and price targets in My hub. Multiview shows up to four pinned matchups with optional score delays, TV mode and floating scores.
- Use Ringside for UFC round estimates, strike targets, personal scoring and replay. Hide results to reveal one matchup at a time. While protected viewing is on, current pages with results require leaving protection.
- Compare earlier and current forecasts in each competition’s Model report. Golf and racing use field simulations and historical finish comparisons. Open Results to review forecasts recorded before an event.
- Compare the UFC round model with alternative forecasts under Models. The existing round model remains primary. Evidence tracks observed DraftKings prices and model results separately from historical simulations.
- Select a career year in the UFC simulator, compare Fighter DNA and test round scenarios. The Analyst answers supported questions using loaded data.
- Explore linked tickets and drawdown scenarios under Risk. Try example uses sample tickets. League supports blind predictions, standings and opt-in challenges.

## Build and test

The build uses Node.js and Bash. The following checks run with bundled data and test fixtures. They were verified on Node.js 24.

```bash
set -e
npm run build
npm run validate
node scripts/verify.mjs
node scripts/verify-lab.mjs
node scripts/check-matchups.mjs
for check in scripts/test-*.mjs; do
  if [ "$check" != scripts/test-client.mjs ] && [ "$check" != scripts/test-live-coverage.mjs ]; then
    node "$check"
  fi
done
```

The local preview uses demonstration profiles and in-memory storage. The live coverage script contacts external data providers and requires an explicit competition ID or the argument `all`. The repository contains a portable hosting manifest. Keep deployment settings, secrets and user records outside source control.

## UFC data and models

FightLab combines UFCStats fight facts from Greco1899/scrape_ufc_stats, FightMatrix rankings and linked career histories, and DraftKings data as identified by ESPN. The data panel and model report describe attribution, dates, limitations and sampling. N. Bair UFC Data v0.1.1 (CC BY 4.0, https://doi.org/10.5281/zenodo.23458636) supplies matched and reordered opening prices through October 10, 2026. ESPN DraftKings openings complete the test window. Athlete images from ESPN. Font licenses in assets.

The optional scripts/train.mjs reproduces weights and test rows using Python with scikit-learn and Node. Run node scripts/length.mjs after training for the optional five-round model. Run node scripts/check-matchups.mjs after building to exercise both formats. Keep the validation set chronological and do not use it to tune the model. The primary round model excludes sportsbook prices and FightMatrix records. The separate challenger compares a blend of six forecasts with an optional market-informed variant. Run `node scripts/train-intelligence.mjs` to reproduce the fit with the original dataset. The training split ends before 2024, model selection uses 2024, and the holdout starts in 2025.

## Replaying selections

`scripts/test-slips.mjs` verifies the winner sets and net results against the frozen fixture, with test dates beginning in 2025. It checks both bankrolls and both parlay lengths. The manual snapshots used for testing never represent current offers. Run `node scripts/verify-lab.mjs` for reconstruction of frozen probabilities from strictly earlier fight inputs.

## Multi-sport dashboard

Each profile has a default sport. The sport picker offers all 34 competitions and uses routes like `#sport/nba/board` for the other competitions. The catalog lives in `src/leagues.json`. Dashboard requests use the existing session gate. Athlete search, game summaries, schedules and directory data use publicly accessible sports feeds. ESPN supplies named DraftKings game markets. BettingPros supplies selected DraftKings player lines. Unavailable entries are omitted. Draft slips use local storage. Journal records and preferences sync by profile when durable storage is configured. UFC and other sports have separate journals. The portfolio view combines open stakes across sports.

Board refreshes run while the corresponding views are open. The worker stores per-league feeds and dated line observations in the existing bucket. The bundled snapshots provide initial views and dated fallbacks. A snapshot is never a current quote for the value screen. Rosters are indexed at build time and supplemented with individual team and athlete lookups on demand. School and CFL roster supplements link to the original public profiles. Some leagues, international events and offseason slates have limited data.

Each model report explains the available evidence. Historical testing of paired events uses results from earlier days only and excludes current season summaries and rankings. Live estimates may use extra current information. Golf and racing compare prior finishes among returning competitors. Each test describes its own observed sample and cannot establish future returns.

After building, run `node scripts/test-sports-ui.mjs`, `node scripts/test-team-feeds.mjs`, `node scripts/test-players-feed.mjs` and `node scripts/test-solo-feed.mjs`. The corresponding data rebuild scripts are `team-seed.mjs`, `players-seed.mjs`, `supplement-rosters.mjs` and `solo-seed.mjs`. Review coverage changes before replacing a snapshot.

### Weather and matchup factors

The scoreboard and simulator use game-hour weather for scheduled games within seven days. The worker resolves an event from the selected league board and queries Open-Meteo for hourly temperatures, sustained winds, gusts, precipitation and snowfall, with the U.S. National Weather Service as a fallback. The weather cache lasts 15 minutes per fixture, with invalidation for changed locations or start times. A known venue takes priority over a qualified city match. No visitor location or sportsbook account is used.

The weather panel displays base versus adjusted model odds and market-specific probabilities conditional on no push. Weather adjustments to scoring are explicit sensitivity assumptions in src/weather-model.js. They are excluded from backtests. Fixed roofs block weather effects. Unknown and retractable roofs need an explicit open-air scenario. Matchup scenarios are held in browser memory only, and are excluded from value rankings and the optimizer. Rest intervals and injuries are shown as context, not assigned automatic player-level values.

See the [Open-Meteo documentation](https://open-meteo.com/en/docs) and the [National Weather Service API documentation](https://www.weather.gov/documentation/services-web-api).
