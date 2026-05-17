#!/usr/bin/env python3
"""Audit local simulation output for realism and reconciliation."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SIM_PATH = ROOT / "src" / "data" / "simulationResults.json"


def within(value, low, high):
    return value is not None and low <= float(value) <= high


def main():
    sim = json.loads(SIM_PATH.read_text())
    checks = []
    warnings = []

    checks.append(("has_games", bool(sim.get("games"))))
    checks.append(("has_players", bool(sim.get("players"))))
    checks.append(("uses_real_slate", bool(sim.get("validation", {}).get("realSlate"))))
    checks.append(("no_fake_players", sim.get("validation", {}).get("fakePlayers") is False))
    checks.append(("no_fake_games", sim.get("validation", {}).get("fakeGames") is False))

    for game in sim.get("games", []):
        for team, dist in game.get("teamDistributions", {}).items():
            score = dist.get("score", {}).get("mean")
            poss = dist.get("possessions", {}).get("mean")
            fga = dist.get("fga", {}).get("mean")
            fta = dist.get("fta", {}).get("mean")
            rebounds = dist.get("rebounds", {}).get("mean")
            checks.append((f"{team}_score_realistic", within(score, 85, 135)))
            checks.append((f"{team}_possessions_realistic", within(poss, 86, 108)))
            checks.append((f"{team}_fga_realistic", within(fga, 70, 105)))
            checks.append((f"{team}_fta_realistic", within(fta, 8, 38)))
            checks.append((f"{team}_rebounds_realistic", within(rebounds, 34, 62)))
            if not within(rebounds, 37, 56):
                warnings.append(f"{team} rebound mean is high/low but still inside hard bounds: {rebounds}")

    minute_totals = {}
    for sample in sim.get("samples", [])[:3]:
        by_team = {}
        for player in sample.get("players", []):
            by_team[player["team"]] = by_team.get(player["team"], 0) + player.get("minutes", 0)
        minute_totals.update(by_team)
    for team, minutes in minute_totals.items():
        checks.append((f"{team}_minutes_reconcile", within(minutes, 236, 244)))

    report = {
        "engine": sim.get("engine"),
        "simulations": sim.get("simulations"),
        "featuresUsed": sim.get("featuresUsed", []),
        "missingFeatures": sim.get("missingFeatures", []),
        "fallbacksUsed": sim.get("fallbacksUsed", []),
        "dataConfidence": sim.get("dataConfidence"),
        "checks": [{"name": name, "passed": bool(passed)} for name, passed in checks],
        "warnings": warnings,
        "passed": all(passed for _, passed in checks),
    }
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
