# PropForge NBA

A local NBA prop research dashboard inspired by PropsMadness-style workflows. The current version uses the NBA.com schedule for the next playoff game slate and NBA Stats season/game-log data for analysis.

- NBA.com-verified game slate
- current-roster gate from NBA Stats `commonteamroster`
- official NBA injury-report availability filter
- searchable player/team candidate list
- market tabs
- manual "Check My Prop" line analysis
- shot-type, scheme, and defensive fit cards
- matchup notes and NBA.com preview links
- recent-game graph and hit-rate sections
- individual sportsbook line comparison
- probabilistic game simulation distributions

Run it locally with:

```bash
npm install
npm run ingest:nba
npm run simulate
npm start
```

The official schedule source used for this correction is:

https://www.nba.com/schedule?cal=May&season=Playoffs

The next natural step is connecting official injury and lineup data. The app intentionally avoids sportsbook odds and EV; recommendations are analytics-only.

## NBA Season Data

`npm run ingest:nba` pulls the 2025-26 NBA season from the official NBA Stats API and writes normalized JSON files to `data/nba/2025-26/`.

Included tables:

- Regular season and playoffs
- Player and team base, advanced, misc, scoring, usage, four factors, opponent, and shot-location data where NBA exposes rows
- Player game logs for graph and hit-rate analysis
- Team opponent shot-location data for shot-zone matchup analysis
- Current roster data for the slate teams
- Official NBA injury report statuses for the slate
- App-facing compact snapshot at `src/data/nbaSeasonSnapshot.json`
- Slate-facing prop research snapshot at `src/data/propResearchData.json`

NBA returned server errors for team-level usage, so the importer skips that unsupported table and records it in `data/nba/2025-26/manifest.json`.

The slate-facing app excludes players who are not on the current NBA Stats roster and excludes players listed Out on the official NBA injury report. Questionable players remain searchable but are flagged and penalized in the recommendation logic.

## Live Sportsbook Odds

The app supports live sportsbook odds through The Odds API. The API key stays server-side in the ingest script and is not exposed to the browser.

Run:

```bash
THE_ODDS_API_KEY=your_key npm run ingest:odds
```

Optional filters:

```bash
ODDS_REGIONS=us ODDS_BOOKMAKERS=draftkings,fanduel,betmgm THE_ODDS_API_KEY=your_key npm run ingest:odds
```

The odds snapshot is written to `src/data/liveOddsSnapshot.json`, and line-movement history is stored in `data/odds/oddsHistory.json`.

Supported NBA markets include points, rebounds, assists, threes, PRA, steals, blocks, moneyline, spread, and totals when the provider returns them for the current event.

The app now shows each sportsbook line separately. For each prop market it displays the sportsbook name, line, over odds, under odds, last update, model projection difference, best available line, consensus line, line range, and line movement when historical snapshots are available. Consensus is shown only as context; recommendations remain analytics-first and do not use sportsbook EV.

If the odds API fails or a market is missing, the app shows an unavailable warning instead of creating fake lines.

Audit sportsbook data with:

```bash
npm run audit:odds
```

The audit reports sportsbooks loaded, markets loaded, player prop count, last updated time, stale lines, missing markets, and duplicate lines.

## Game Simulator

`simulation_engine.py` is a probabilistic simulator, not a deterministic box-score predictor. It runs many game paths and writes app-ready distributions to `src/data/simulationResults.json`, an archive copy to `data/simulations/latest_simulation.json`, and a CSV export to `data/simulations/latest_player_distributions.csv`.

Run:

```bash
python3 simulation_engine.py --sims 1000
```

or:

```bash
python3 simulation_engine.py --sims 5000
```

The simulator uses the best available local inputs:

- NBA.com slate, rosters, and player game logs
- team pace, offensive rating, and opponent defensive context
- projected possessions
- recent minutes and minutes volatility
- usage rate and shot volume
- NBA.com shot zones and opponent shot-zone defense
- tracking data for potential assists and rebound chances where available
- hustle data where available
- injury status, including Questionable minutes penalty
- sportsbook lines only for comparison tables, not recommendation scoring

Outputs include team score distributions, projected possessions, team FGA, 3PA, FTA, rebounds, assists, turnovers, player stat distributions, mean, median, 25th percentile, 75th percentile, 90th percentile, volatility rating, most common outcome range, and probability over/under available prop lines.

Simulations are estimates, not guarantees. Missing inputs are shown in the UI and in the audit output. Dunks and Threes impact data is not invented when unavailable from the current pipeline.

Audit simulation output with:

```bash
npm run audit:simulation
```

The audit reports features used, missing features, fallbacks, realism checks, team/player reconciliation checks, and rotation-minute reconciliation.
