# BetLab and FightLab v43.0.2

## Shared releases

Both sites use the same source and package version. The default build uses BetLab artwork. Set `LAB_BRAND=FightLab` for the FightLab build and its tests. Only the displayed name and artwork change. Each host retains its own sign-in settings, sessions, storage and live feeds.

1. Start with the latest `betlab` commit in the GitHub checkout. Commit the changes once and run the regression suite.
2. Run `bash scripts/push-release.sh` to check both builds locally. Run it with `--push` to check and push the tested commit to both `betlab` and `main` together. It refuses a dirty tree or an unrelated remote. A conflicting branch stops both updates. Reconcile the histories before retrying.
3. With a GitHub connector, use the same tested tree and fast-forward both branch references to that single commit. Verify both heads. For FightLab, preserve the Site manifest, record the GitHub commit in `.openai/fightlab-source.json` in the Site checkout only, and publish the FightLab build to the existing Site. Chip manages publication on yourbetlab.com.

### Sign-in in 43.0.2

The hosted worker redirects HTTP pages to HTTPS and refuses insecure submissions. A delayed session check can retry once without resending the PIN. The login screen distinguishes a missing cookie, a rejected session, a different signed-in profile and a service failure. Both login routes must pass through the same HTTPS host without caching, retain cookie headers and use consistent session configuration. Keep all passcodes and session material out of source control and logs.

## Dashboard

BetLab opens on Best Bets. Use **Home** or the shortcuts under the paper slip to open the new views. The dashboard covers UFC and 33 other competitions. Coverage depends on the event and source.

- **Briefing** brings together the Eastern day’s schedule, followed games and fighters, recent results, watch targets, headlines and recorded price changes. Use **Edit sports** to choose competitions. Saved schedules and historical prices are labeled.
- **Changes** shows updates since the previous visit, including a return after three minutes away. Switch to **Unread** for earlier updates you have not reviewed. **Mark all reviewed** clears the badge and keeps the history. This profile’s browser retains up to 120 updates. It can miss changes between checks.
- **Beat the Model** offers scheduled two-way matchups with a recorded forecast. Choose a winner and confidence, then lock the call before the event starts. UFC calls close at the card start. Each private call can be submitted once per profile and event. This is separate from group league entries and duels.
- **Report card** shows the two records on the same confirmed results. Accuracy, confidence bands, Brier scores and recent trends use paired predictions. Ties and voids do not count. Missing or conflicting results remain pending. Opening the challenge or report checks for results. The paper engine has a separate historical record.
- **My hub → Following** manages exact targets and event reminders. Choose every qualifying update, one per Eastern day, or mute each watch. Frequency settings and read history stay on this device, scoped to your profile. Existing background checks are unchanged.

The challenge uses the current authenticated session and the existing object bucket. No new account, billing, key, scheduled job or storage binding is required. The existing deployment owner handles publishing.

### Fixes in 43.0.1

- Best Bets updates time filters when a game enters the next 48 hours or the Eastern day changes. Review a changed slip before saving. Search gives upcoming matchups priority. Custom paper budgets show unused cents while keeping stakes in $5 increments.
- The UFC board withholds conflicting DraftKings moneylines. A delayed feed can supply an opening line without overwriting fresher prices.
- Picks and price targets now check for cancellations across feeds. League standings account for soccer leg draws, cricket decisions and unresolved results.
- The account picker and dashboard expose the same release in the HTML `application-version` tag. Corrected inconsistent BetLab names in reports, the analyst, help and exports.

### Changes in 43

- **Athlete shortcuts.** From an athlete profile in any of the 33 non-MMA competitions, choose **Pin athlete**. Open **Athletes** in the same league or use global **Search**. Pins belong to this profile on this device. Opening a shortcut searches the current directory. It never restores old stats or changes the simulation pool. To remove a pin, open the athlete profile and choose **Unpin athlete**.
- **Consistent artwork.** Best Bets, Briefing, Home, Multiview, Beat the Model and the league pages use the same team and individual lookups. The release adds 268 source-backed team rows for a total of 2,728 of 2,770 across 23 team competitions. The remaining entries use a locally drawn shield. Unknown athletes get a sport-specific uniform or symbol with their number or initials.
- **Headshots.** Added 1,973 distinct photo references for 2,019 roster entries. The [club index](src/club-photos.json) covers additional FotMob, IPL and Big Bash portraits. The [competition index](src/competition-photos.json) adds rugby and boxing photos from Premiership Rugby, Exeter Chiefs, Scottish Rugby, FOX Sports, ESPN and The Ring. Each entry keeps the athlete name, source and optional display framing for that exact file. Twelve new [AI illustrations](src/illustrations.json) use reference photos of the specific athletes. They carry the AI badge and appear after photo sources fail. Remote availability may change.
- **Profile stats.** Shirt numbers and positions stay in the appearance log and are excluded from performance charts.
- **Build.** The bundled history and rounds use compact columns. A release test reconstructs and compares every value with the source. No new service, recurring job or deployment configuration is required.

### Changes in 42.1

The briefing separates earlier target crossings from fresh prices. Conflicting observations no longer light up the watchlist. The change log remembers when you left and counts the updates in the selected filter. A background refresh keeps your prediction in progress. Grading respects officially adjusted cricket winners, and cancelled or live UFC bouts close to new calls.

## Release checks

Run `bash scripts/build.sh`, `node scripts/validate-artifact.mjs`, all `scripts/test-*.mjs` suites (supply the `all` argument to `test-live-coverage.mjs` for the network check), and the three checks `verify.mjs`, `verify-lab.mjs` and `check-matchups.mjs` in `scripts/`. The v42 suites cover the briefing and history, challenge locks and grading, report calculations, and smart watch settings.

## Athlete portraits in version 41

Search **GSP** or **Georges St-Pierre** in the UFC roster. The default roster search links to matching former fighters under **From the archive**. The full archive and simulator also recognize GSP. His ESPN portrait ships with the dashboard.

The portrait resolver covers 34 competitions. The release adds 442 UFC photo identities and bundles 63 more ESPN photos. See [source links](src/legend-photos.json). Photo IDs stay separate from forecast and market eligibility. If a source fails, the dashboard tries eligible alternatives. For an unmapped former fighter, it can check an archived opponent and event date or validate a unique directory result against a birth date. For supported college rosters, it checks an official athletics profile. An external match or a candidate URL does not guarantee a working photograph.

Version 41 included 36 AI-generated likenesses in the [illustration index](src/illustrations.json). The dashboard shows them only after photo lookup fails and labels them **AI**. A player without a usable source or matching artwork keeps their initials. No team logo or another player's headshot is used as a substitute.

Additional on-demand image generation is off by default. The optional worker path requires storage and server-only settings for `FIGHTLAB_PORTRAIT_KEY`, `FIGHTLAB_PORTRAIT_MODEL` and a positive `FIGHTLAB_PORTRAIT_DAILY_LIMIT`. Enabling it sends the athlete name and sport to the image provider and can incur charges. Attempts count toward the UTC limit even if they fail. Keep all credentials outside the repository.

After building, run `node scripts/test-headshots.mjs` to check the shipped app, local images, labels, session gate, historical mappings and all 36,628 non-UFC roster entries. Those rows include players in multiple competitions. The test checks routing and local delivery, with no promises about third-party availability.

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
