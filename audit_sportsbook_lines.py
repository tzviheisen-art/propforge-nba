#!/usr/bin/env python3
"""Audit the local sportsbook snapshot for individual book lines."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ODDS_PATH = ROOT / "src" / "data" / "liveOddsSnapshot.json"


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def main():
    odds = json.loads(ODDS_PATH.read_text())
    now = datetime.now(timezone.utc)
    props = odds.get("props", [])
    raw_rows = [side for prop in props for side in prop.get("sides", [])]
    stale = []
    duplicates = []
    seen = set()
    missing_markets = []

    for prop in props:
        if not prop.get("sides"):
            missing_markets.append(f"{prop.get('playerName')} {prop.get('statId')}")
        for side in prop.get("sides", []):
            updated = parse_time(side.get("lastUpdate"))
            if updated and (now - updated).total_seconds() > 6 * 3600:
                stale.append(side)
            key = (side.get("playerId"), side.get("statId"), side.get("bookmaker"), side.get("side"), side.get("line"), side.get("price"))
            if key in seen:
                duplicates.append(side)
            seen.add(key)

    books = sorted({side.get("bookmaker") for side in raw_rows if side.get("bookmaker")})
    markets = Counter(side.get("market") for side in raw_rows)
    by_book = defaultdict(int)
    for side in raw_rows:
        by_book[side.get("bookmaker")] += 1

    report = {
        "provider": odds.get("provider"),
        "status": odds.get("status"),
        "lastUpdated": odds.get("generatedAt"),
        "sportsbooksLoaded": books,
        "sportsbookCount": len(books),
        "marketsLoaded": dict(markets),
        "playerPropMarkets": len(props),
        "individualOutcomeRows": len(raw_rows),
        "outcomesBySportsbook": dict(sorted(by_book.items())),
        "missingMarkets": missing_markets,
        "staleLineCount": len(stale),
        "duplicateLineCount": len(duplicates),
        "hasIndividualSportsbookLines": any(len(prop.get("sides", [])) > 2 for prop in props),
        "warnings": odds.get("errors", []),
    }
    print(json.dumps(report, indent=2))
    if odds.get("configured") and props and raw_rows and not duplicates:
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
