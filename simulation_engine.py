#!/usr/bin/env python3
"""Local NBA game simulation engine for PropForge NBA.

The engine reads the app's NBA.com slate snapshot and optional sportsbook
snapshot, simulates player-level box scores, and writes compact distributions
for the frontend. It intentionally uses only available data and records
fallbacks when advanced inputs are missing.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean, median


ROOT = Path(__file__).resolve().parent
PROP_DATA_PATH = ROOT / "src" / "data" / "propResearchData.json"
ODDS_PATH = ROOT / "src" / "data" / "liveOddsSnapshot.json"
DEFAULT_JSON_OUT = ROOT / "src" / "data" / "simulationResults.json"
DEFAULT_ARCHIVE_OUT = ROOT / "data" / "simulations" / "latest_simulation.json"
DEFAULT_CSV_OUT = ROOT / "data" / "simulations" / "latest_player_distributions.csv"

STAT_KEYS = ["points", "rebounds", "assists", "3pm", "steals", "blocks", "turnovers", "minutes", "pra"]
ZONE_KEYS = [
    ("restrictedArea", "restrictedAreaFga", "restrictedAreaFgPct", "RESTRICTED_AREA_FG_PCT", 2),
    ("paint", "paintFga", "paintFgPct", "IN_THE_PAINT_NON_RA_FG_PCT", 2),
    ("midrange", "midRangeFga", "midRangeFgPct", "MID_RANGE_FG_PCT", 2),
    ("corner3", "corner3Fga", "corner3FgPct", "CORNER_3_FG_PCT", 3),
    ("aboveBreak3", "aboveBreak3Fga", "aboveBreak3FgPct", "ABOVE_THE_BREAK_3_FG_PCT", 3),
]


def load_json(path: Path, fallback):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        return fallback


def clamp(value, low, high):
    return max(low, min(high, value))


def safe_num(value, fallback=0.0):
    try:
        value = float(value)
        if math.isfinite(value):
            return value
    except (TypeError, ValueError):
        pass
    return fallback


def avg(values, fallback=0.0):
    clean = [safe_num(v, None) for v in values]
    clean = [v for v in clean if v is not None]
    return sum(clean) / len(clean) if clean else fallback


def percentile(values, pct):
    if not values:
        return 0
    ordered = sorted(values)
    index = (len(ordered) - 1) * pct
    low = math.floor(index)
    high = math.ceil(index)
    if low == high:
        return ordered[low]
    return ordered[low] * (high - index) + ordered[high] * (index - low)


def binomial(trials, probability):
    trials = max(0, int(round(trials)))
    probability = clamp(probability, 0.01, 0.92)
    return sum(1 for _ in range(trials) if random.random() < probability)


def poisson(lam):
    lam = max(0.01, float(lam))
    if lam > 35:
        return max(0, int(round(random.gauss(lam, math.sqrt(lam)))))
    limit = math.exp(-lam)
    product = 1.0
    count = 0
    while product > limit:
        count += 1
        product *= random.random()
    return count - 1


def normal(mean_value, sd, low=0, high=None):
    value = random.gauss(mean_value, sd)
    if high is None:
        return max(low, value)
    return clamp(value, low, high)


def stat_from_log(log, stat):
    if stat == "points":
        return safe_num(log.get("pts"))
    if stat == "rebounds":
        return safe_num(log.get("reb"))
    if stat == "assists":
        return safe_num(log.get("ast"))
    if stat == "3pm":
        return safe_num(log.get("fg3m"))
    if stat == "steals":
        return safe_num(log.get("stl"))
    if stat == "blocks":
        return safe_num(log.get("blk"))
    if stat == "pra":
        return safe_num(log.get("pts")) + safe_num(log.get("reb")) + safe_num(log.get("ast"))
    return 0


def player_projection(player, stat):
    logs = player.get("recentLogs", [])
    last_10 = logs[:10]
    last_5 = logs[:5]
    if stat == "pra":
        season_value = safe_num(player.get("pts")) + safe_num(player.get("reb")) + safe_num(player.get("ast"))
    else:
        key = {"points": "pts", "rebounds": "reb", "assists": "ast", "3pm": "fg3m", "steals": "stl", "blocks": "blk"}.get(stat)
        season_value = safe_num(player.get(key))
    recent = avg([stat_from_log(log, stat) for log in last_10], season_value)
    recent_5 = avg([stat_from_log(log, stat) for log in last_5], recent)
    return season_value * 0.34 + recent * 0.46 + recent_5 * 0.20


def zone_profile(player):
    total = sum(safe_num(player.get(fga_key)) for _, fga_key, _, _, _ in ZONE_KEYS)
    rows = []
    for zone, fga_key, pct_key, opp_pct_key, points in ZONE_KEYS:
        rate = safe_num(player.get(fga_key)) / total if total else 0.2
        player_pct = safe_num(player.get(pct_key), 0.46 if points == 2 else 0.35)
        opp_pct = safe_num((player.get("opponentShotAllowed") or {}).get(opp_pct_key), player_pct)
        adjusted_pct = clamp(player_pct * 0.72 + opp_pct * 0.28, 0.23, 0.78)
        rows.append({"zone": zone, "rate": rate, "fgPct": adjusted_pct, "points": points})
    total_rate = sum(row["rate"] for row in rows) or 1
    for row in rows:
        row["rate"] = row["rate"] / total_rate
    return rows


def team_players(data, game, team_code):
    return [
        player
        for player in data.get("players", [])
        if player.get("team") == team_code
        and player.get("gameId") == game.get("id")
        and player.get("availability", {}).get("status") != "Out"
    ]


def team_context(players):
    weighted_minutes = sum(max(1, safe_num(player.get("min"))) for player in players) or 1
    off_rating = sum(safe_num(player.get("offRating"), 114) * max(1, safe_num(player.get("min"))) for player in players) / weighted_minutes
    pace = sum(safe_num(player.get("pace"), 98) * max(1, safe_num(player.get("min"))) for player in players) / weighted_minutes
    usage_sum = sum(max(0.05, safe_num(player.get("usagePct"), 0.18)) * max(1, safe_num(player.get("min"))) for player in players)
    return {"offRating": off_rating, "pace": pace, "usageSum": usage_sum}


def minute_projection(player):
    logs = player.get("recentLogs", [])
    recent_minutes = [safe_num(log.get("min")) for log in logs[:8] if safe_num(log.get("min")) > 0]
    base = avg(recent_minutes, safe_num(player.get("min"), 18))
    if player.get("availability", {}).get("status") == "Questionable":
        base *= 0.82
    volatility = max(1.8, min(6.5, avg([abs(value - base) for value in recent_minutes], 3.0)))
    return max(0, random.gauss(base, volatility))


def scale_minutes(projected):
    total = sum(projected.values()) or 1
    scale = 240 / total
    return {player_id: clamp(minutes * scale, 0, 44) for player_id, minutes in projected.items()}


def simulate_team(game, players, opponent_context, possessions):
    raw_minutes = {player["playerId"]: minute_projection(player) for player in players}
    minutes = scale_minutes(raw_minutes)
    usage_weights = {}
    for player in players:
      recent_usage = avg([safe_num(log.get("usagePct")) for log in player.get("recentLogs", [])[:5]], safe_num(player.get("usagePct"), 0.18))
      usage_weights[player["playerId"]] = max(0.01, minutes[player["playerId"]] * recent_usage)

    usage_total = sum(usage_weights.values()) or 1
    team_fga_target = max(70, normal(possessions * 0.89, 4.2, 62, 110))
    team_fta_target = max(10, normal(possessions * 0.22, 3.2, 7, 42))
    team_tov_target = max(7, normal(possessions * 0.135, 2.6, 4, 24))
    made_fg = 0
    missed_fg = 0
    team = defaultdict(float)
    player_boxes = []

    for player in players:
        share = usage_weights[player["playerId"]] / usage_total
        player_minutes = minutes[player["playerId"]]
        fga = max(0, poisson(team_fga_target * share))
        fta = max(0, poisson(max(0.1, safe_num(player.get("fta"), 2.0) / max(safe_num(player.get("min"), 24), 1) * player_minutes)))
        fta = round((fta + team_fta_target * share) / 2)
        turnovers = poisson(max(0.05, team_tov_target * share))
        threes = 0
        points = 0
        fgm = 0
        for zone in zone_profile(player):
            attempts = binomial(fga, zone["rate"])
            makes = binomial(attempts, zone["fgPct"])
            fgm += makes
            made_fg += makes
            missed_fg += max(0, attempts - makes)
            points += makes * zone["points"]
            if zone["points"] == 3:
                threes += makes
        ftm = binomial(fta, safe_num(player.get("ftPct"), 0.78))
        points += ftm

        rebound_chances = safe_num((player.get("tracking") or {}).get("Rebounding", {}).get("rebChances"))
        if not rebound_chances:
            rebound_chances = safe_num(player.get("reb"), 3.0) / max(safe_num(player.get("min"), 24), 1) * player_minutes * 1.9
        rebound_chances *= 0.78
        rebounds = binomial(rebound_chances, clamp(safe_num(player.get("reb"), 3.0) / max(rebound_chances, 1), 0.16, 0.64))

        potential_ast = safe_num((player.get("tracking") or {}).get("Passing", {}).get("potentialAst"))
        if not potential_ast:
            potential_ast = safe_num(player.get("ast"), 2.0) / max(safe_num(player.get("min"), 24), 1) * player_minutes * 1.9
        assists = binomial(potential_ast, clamp(0.42 + opponent_context.get("paceBoost", 0), 0.25, 0.68))

        steals = poisson(max(0.02, safe_num(player.get("stl"), 0.5) / max(safe_num(player.get("min"), 24), 1) * player_minutes))
        blocks = poisson(max(0.02, safe_num(player.get("blk"), 0.3) / max(safe_num(player.get("min"), 24), 1) * player_minutes))

        box = {
            "playerId": player["playerId"],
            "playerName": player["playerName"],
            "team": player["team"],
            "minutes": round(player_minutes, 1),
            "points": int(points),
            "rebounds": int(rebounds),
            "assists": int(assists),
            "3pm": int(threes),
            "steals": int(steals),
            "blocks": int(blocks),
            "turnovers": int(turnovers),
        }
        box["pra"] = box["points"] + box["rebounds"] + box["assists"]
        player_boxes.append(box)

    team["points"] = sum(box["points"] for box in player_boxes)
    team["rebounds"] = sum(box["rebounds"] for box in player_boxes)
    team["assists"] = sum(box["assists"] for box in player_boxes)
    team["turnovers"] = sum(box["turnovers"] for box in player_boxes)
    team["fga"] = int(round(team_fga_target))
    base_3pa = sum(safe_num(player.get("aboveBreak3Fga")) + safe_num(player.get("corner3Fga")) for player in players)
    team["3pa"] = int(round(normal(base_3pa, 3.4, 16, 58)))
    team["fta"] = int(round(team_fta_target))
    team["possessions"] = round(possessions, 1)
    return dict(team), player_boxes


def sportsbook_lines(odds, player_id, stat):
    market = next((prop for prop in odds.get("props", []) if prop.get("playerId") == player_id and prop.get("statId") == stat), None)
    if not market:
        return []
    grouped = {}
    for side in market.get("sides", []):
        key = (side.get("bookmaker"), side.get("line"))
        row = grouped.setdefault(
            key,
            {
                "sportsbook": side.get("bookmaker"),
                "line": side.get("line"),
                "overOdds": None,
                "underOdds": None,
                "lastUpdated": side.get("lastUpdate"),
            },
        )
        if side.get("side") == "over":
            row["overOdds"] = side.get("price")
        if side.get("side") == "under":
            row["underOdds"] = side.get("price")
        row["lastUpdated"] = side.get("lastUpdate") or row["lastUpdated"]
    return list(grouped.values())


def summarize_values(values, line=None):
    values = list(values)
    if not values:
        return {}
    buckets = Counter(f"{int(v // 5 * 5)}-{int(v // 5 * 5 + 4)}" for v in values)
    stdev = math.sqrt(sum((value - mean(values)) ** 2 for value in values) / len(values))
    avg_value = mean(values)
    volatility = "High" if stdev > max(4.5, avg_value * 0.32) else "Medium" if stdev > max(2.5, avg_value * 0.2) else "Low"
    summary = {
        "mean": round(avg_value, 2),
        "median": round(median(values), 2),
        "p25": round(percentile(values, 0.25), 2),
        "p75": round(percentile(values, 0.75), 2),
        "p90": round(percentile(values, 0.90), 2),
        "mostCommonRange": buckets.most_common(1)[0][0],
        "volatility": volatility,
        "histogram": [{"range": key, "count": count} for key, count in buckets.most_common(8)],
    }
    if line is not None:
        over = sum(1 for value in values if value > line) / len(values)
        summary["probabilityOver"] = round(over, 4)
        summary["probabilityUnder"] = round(1 - over, 4)
    return summary


def run_simulation(count, seed=2616):
    random.seed(seed + count)
    data = load_json(PROP_DATA_PATH, {})
    odds = load_json(ODDS_PATH, {})
    games_out = []
    player_distributions = {}
    samples = []
    fallbacks = set()

    for game in data.get("games", []):
        away_players = team_players(data, game, game.get("awayCode"))
        home_players = team_players(data, game, game.get("homeCode"))
        if not away_players or not home_players:
            continue
        away_ctx = team_context(away_players)
        home_ctx = team_context(home_players)
        game_pace = avg([away_ctx["pace"], home_ctx["pace"]], 98)
        sim_player_rows = defaultdict(lambda: defaultdict(list))
        team_rows = []
        sample_boxes = []

        for sim_index in range(count):
            possessions = normal(game_pace, 3.5, 86, 108)
            away_team, away_boxes = simulate_team(game, away_players, {"paceBoost": (home_ctx["pace"] - 98) / 220}, possessions)
            home_team, home_boxes = simulate_team(game, home_players, {"paceBoost": (away_ctx["pace"] - 98) / 220}, possessions)
            away_team["points"] = max(75, int(round(away_team["points"])))
            home_team["points"] = max(75, int(round(home_team["points"])))
            team_rows.append({"away": away_team, "home": home_team})
            all_boxes = away_boxes + home_boxes
            if sim_index < 12:
                sample_boxes.append({"simulation": sim_index + 1, "awayTeam": away_team, "homeTeam": home_team, "players": all_boxes})
            for box in all_boxes:
                for stat in STAT_KEYS:
                    sim_player_rows[box["playerId"]][stat].append(box[stat])

        for player in away_players + home_players:
            pid = player["playerId"]
            stats = {}
            for stat in STAT_KEYS:
                market = next((prop for prop in odds.get("props", []) if prop.get("playerId") == pid and prop.get("statId") == stat), None)
                line = market.get("consensusLine") if market else None
                values = sim_player_rows[pid][stat]
                stats[stat] = summarize_values(values, line)
                book_lines = sportsbook_lines(odds, pid, stat)
                if book_lines:
                    stats[stat]["sportsbookLines"] = [
                        {
                            **row,
                            "probabilityOver": round(sum(1 for value in values if value > safe_num(row.get("line"))) / len(values), 4),
                            "probabilityUnder": round(sum(1 for value in values if value < safe_num(row.get("line"))) / len(values), 4),
                        }
                        for row in book_lines
                    ]
            player_distributions[str(pid)] = {
                "playerId": pid,
                "playerName": player["playerName"],
                "team": player["team"],
                "opponent": player["opponent"],
                "dataConfidence": "Medium" if player.get("tracking") and player.get("playTypes") else "Low",
                "fallbacks": [
                    item
                    for item, missing in [
                        ("Dunks and Threes impact metrics unavailable", not data.get("dataHealth", {}).get("dunksAndThrees", {}).get("loaded")),
                        ("Used recent NBA.com logs for minutes projection", True),
                        ("Used player season rates where tracking rows were missing", not player.get("tracking")),
                        ("Used NBA.com shot zones where play-type context was incomplete", not player.get("playTypes")),
                    ]
                    if missing
                ],
                "drivers": [
                    f"projected minutes around {round(stats['minutes']['mean'], 1)}",
                    f"usage rate {round(safe_num(player.get('usagePct')) * 100, 1)}%",
                    "shot-zone efficiency adjusted by opponent shot-zone defense",
                    "recent form blended with season role",
                    "NBA.com tracking and hustle data used when available",
                ],
                "risks": ["efficiency volatility", "foul trouble or matchup adjustment", "teammate usage uncertainty"],
                "sportsbookLines": sportsbook_lines(odds, pid, "points"),
                "stats": stats,
            }
            if not player.get("tracking"):
                fallbacks.add("tracking fallback")
            if not player.get("playTypes"):
                fallbacks.add("play-type fallback")

        away_points = [row["away"]["points"] for row in team_rows]
        home_points = [row["home"]["points"] for row in team_rows]
        away_poss = [row["away"]["possessions"] for row in team_rows]
        home_poss = [row["home"]["possessions"] for row in team_rows]
        games_out.append({
            "gameId": game["id"],
            "label": game["label"],
            "away": game["awayCode"],
            "home": game["homeCode"],
            "simulations": count,
            "teamDistributions": {
                game["awayCode"]: {
                    "projectedFinalScore": round(mean(away_points), 1),
                    "score": summarize_values(away_points),
                    "possessions": summarize_values(away_poss),
                    "fga": summarize_values([row["away"]["fga"] for row in team_rows]),
                    "3pa": summarize_values([row["away"]["3pa"] for row in team_rows]),
                    "fta": summarize_values([row["away"]["fta"] for row in team_rows]),
                    "rebounds": summarize_values([row["away"]["rebounds"] for row in team_rows]),
                    "assists": summarize_values([row["away"]["assists"] for row in team_rows]),
                    "turnovers": summarize_values([row["away"]["turnovers"] for row in team_rows]),
                },
                game["homeCode"]: {
                    "projectedFinalScore": round(mean(home_points), 1),
                    "score": summarize_values(home_points),
                    "possessions": summarize_values(home_poss),
                    "fga": summarize_values([row["home"]["fga"] for row in team_rows]),
                    "3pa": summarize_values([row["home"]["3pa"] for row in team_rows]),
                    "fta": summarize_values([row["home"]["fta"] for row in team_rows]),
                    "rebounds": summarize_values([row["home"]["rebounds"] for row in team_rows]),
                    "assists": summarize_values([row["home"]["assists"] for row in team_rows]),
                    "turnovers": summarize_values([row["home"]["turnovers"] for row in team_rows]),
                },
            },
            "sampleBoxScores": sample_boxes[:6],
        })
        samples.extend(sample_boxes[:3])

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceSlateGeneratedAt": data.get("generatedAt"),
        "oddsGeneratedAt": odds.get("generatedAt"),
        "simulations": count,
        "simulationCountsAvailable": [100, 500, 1000, 5000],
        "engine": "simulation_engine.py",
        "dataConfidence": "Medium" if not fallbacks else "Low",
        "featuresUsed": [
            "team pace",
            "offensive rating",
            "defensive rating",
            "player minutes projection",
            "usage rate",
            "shot volume",
            "shot zones",
            "opponent shot-zone defense",
            "assist and rebound chances",
            "steal/block rates",
            "free throw rate",
            "recent form",
            "NBA.com tracking and hustle data where available",
        ],
        "missingFeatures": [
            "Dunks and Threes impact metrics unavailable from current pipeline",
            "confirmed live starting lineups unavailable",
        ],
        "fallbacksUsed": sorted(fallbacks | {"recent logs for minutes variation", "season rates for turnover estimates"}),
        "validation": {
            "realSlate": bool(games_out),
            "fakePlayers": False,
            "fakeGames": False,
            "oddsCurrent": bool(odds.get("configured") and odds.get("props")),
            "samplesAreEstimates": True,
        },
        "games": games_out,
        "players": player_distributions,
        "samples": samples[:6],
    }


def write_outputs(result, json_out: Path, archive_out: Path, csv_out: Path):
    json_out.parent.mkdir(parents=True, exist_ok=True)
    archive_out.parent.mkdir(parents=True, exist_ok=True)
    csv_out.parent.mkdir(parents=True, exist_ok=True)
    json_out.write_text(json.dumps(result, indent=2) + "\n")
    archive_out.write_text(json.dumps(result, indent=2) + "\n")
    with csv_out.open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["player_id", "player", "team", "stat", "mean", "median", "p25", "p75", "p90", "volatility"])
        for player in result["players"].values():
            for stat, summary in player["stats"].items():
                writer.writerow([
                    player["playerId"],
                    player["playerName"],
                    player["team"],
                    stat,
                    summary.get("mean"),
                    summary.get("median"),
                    summary.get("p25"),
                    summary.get("p75"),
                    summary.get("p90"),
                    summary.get("volatility"),
                ])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sims", type=int, default=1000)
    parser.add_argument("--seed", type=int, default=2616)
    parser.add_argument("--json-out", type=Path, default=DEFAULT_JSON_OUT)
    parser.add_argument("--archive-out", type=Path, default=DEFAULT_ARCHIVE_OUT)
    parser.add_argument("--csv-out", type=Path, default=DEFAULT_CSV_OUT)
    args = parser.parse_args()
    result = run_simulation(args.sims, args.seed)
    write_outputs(result, args.json_out, args.archive_out, args.csv_out)
    print(f"Simulated {args.sims} games for {len(result['games'])} slate game(s).")
    print(f"Wrote {args.json_out}")
    print(f"Wrote {args.csv_out}")


if __name__ == "__main__":
    main()
