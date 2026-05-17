import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const provider = "The Odds API";
const sport = "basketball_nba";
const apiKey = process.env.THE_ODDS_API_KEY;
const propDataPath = path.resolve("src", "data", "propResearchData.json");
const snapshotPath = path.resolve("src", "data", "liveOddsSnapshot.json");
const historyPath = path.resolve("data", "odds", "oddsHistory.json");
const regions = process.env.ODDS_REGIONS || "us";
const bookmakers = process.env.ODDS_BOOKMAKERS || "";
const oddsFormat = "american";

const playerMarketMap = {
  points: "player_points",
  rebounds: "player_rebounds",
  assists: "player_assists",
  "3pm": "player_threes",
  pra: "player_points_rebounds_assists",
  steals: "player_steals",
  blocks: "player_blocks",
};

const gameMarkets = ["h2h", "spreads", "totals"];
const playerMarkets = Object.values(playerMarketMap);

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function namesMatch(a, b) {
  const left = normalize(a);
  const right = normalize(b);
  return left === right || left.includes(right) || right.includes(left);
}

function endpoint(pathname, params = {}) {
  const url = new URL(`https://api.the-odds-api.com/v4/${pathname}`);
  url.searchParams.set("apiKey", apiKey);
  Object.entries(params)
    .filter(([, value]) => value !== "")
    .forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

async function writeJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function fetchJson(name, url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${name} failed: ${response.status} ${response.statusText} ${text.slice(0, 220)}`);
  }
  return JSON.parse(text);
}

function matchEvent(events, game) {
  return events.find((event) => {
    const away = event.away_team || event.awayTeam || "";
    const home = event.home_team || event.homeTeam || "";
    return namesMatch(away, game.away) && namesMatch(home, game.home);
  });
}

function flattenGameLines(eventOdds) {
  const rows = [];
  for (const book of eventOdds.bookmakers || []) {
    for (const market of book.markets || []) {
      if (!gameMarkets.includes(market.key)) continue;
      for (const outcome of market.outcomes || []) {
        rows.push({
          bookmaker: book.title,
          bookmakerKey: book.key,
          market: market.key,
          lastUpdate: market.last_update || book.last_update,
          name: outcome.name,
          price: outcome.price,
          point: outcome.point ?? null,
        });
      }
    }
  }
  return rows;
}

function flattenProps(eventOdds, slatePlayers) {
  const slateNames = new Map(slatePlayers.map((player) => [normalize(player.playerName), player]));
  const rows = [];

  for (const book of eventOdds.bookmakers || []) {
    for (const market of book.markets || []) {
      if (!playerMarkets.includes(market.key)) continue;
      const statId = Object.entries(playerMarketMap).find(([, key]) => key === market.key)?.[0];
      for (const outcome of market.outcomes || []) {
        const playerName = outcome.description || outcome.name;
        const player =
          slateNames.get(normalize(playerName)) ||
          slatePlayers.find((candidate) => namesMatch(candidate.playerName, playerName));

        if (!player) continue;

        rows.push({
          playerId: player.playerId,
          playerName: player.playerName,
          team: player.team,
          opponent: player.opponent,
          market: market.key,
          statId,
          bookmaker: book.title,
          bookmakerKey: book.key,
          side: String(outcome.name || "").toLowerCase(),
          line: outcome.point ?? null,
          price: outcome.price,
          lastUpdate: market.last_update || book.last_update,
        });
      }
    }
  }

  return rows;
}

function bestBySide(props) {
  const grouped = new Map();
  for (const prop of props) {
    const key = `${prop.playerId}:${prop.statId}:${prop.side}`;
    const current = grouped.get(key);
    if (!current || Number(prop.price) > Number(current.price)) grouped.set(key, prop);
  }
  return [...grouped.values()];
}

function lineSummary(props) {
  const grouped = new Map();
  for (const prop of props) {
    const key = `${prop.playerId}:${prop.statId}`;
    const item = grouped.get(key) || {
      playerId: prop.playerId,
      playerName: prop.playerName,
      team: prop.team,
      opponent: prop.opponent,
      statId: prop.statId,
      market: prop.market,
      books: new Set(),
      lines: [],
      sides: [],
      lastUpdate: prop.lastUpdate,
    };
    item.books.add(prop.bookmaker);
    if (Number.isFinite(Number(prop.line))) item.lines.push(Number(prop.line));
    item.sides.push(prop);
    item.lastUpdate = prop.lastUpdate || item.lastUpdate;
    grouped.set(key, item);
  }

  return [...grouped.values()].map((item) => ({
    ...item,
    books: [...item.books],
    lowLine: item.lines.length ? Math.min(...item.lines) : null,
    highLine: item.lines.length ? Math.max(...item.lines) : null,
    consensusLine: item.lines.length ? item.lines.reduce((sum, value) => sum + value, 0) / item.lines.length : null,
    bestPrices: bestBySide(item.sides),
  }));
}

function movementFromHistory(summary, history) {
  const previous = [...history].reverse().find((snapshot) => snapshot.props?.length);
  if (!previous) return summary.map((item) => ({ ...item, previousConsensusLine: null, lineMove: null }));

  return summary.map((item) => {
    const prior = previous.props.find((old) => old.playerId === item.playerId && old.statId === item.statId);
    return {
      ...item,
      previousConsensusLine: prior?.consensusLine ?? null,
      lineMove: prior?.consensusLine != null && item.consensusLine != null ? item.consensusLine - prior.consensusLine : null,
    };
  });
}

async function main() {
  const propData = await readJson(propDataPath, null);
  const now = new Date().toISOString();

  if (!apiKey) {
    await writeJson(snapshotPath, {
      provider,
      configured: false,
      status: "missing_api_key",
      message: "Set THE_ODDS_API_KEY and run npm run ingest:odds to load live sportsbook odds.",
      generatedAt: now,
      sport,
      event: propData?.games?.[0] || null,
      markets: [...gameMarkets, ...playerMarkets],
      books: [],
      props: [],
      gameLines: [],
      history: [],
      errors: [],
    });
    console.log("THE_ODDS_API_KEY is not set. Wrote a disconnected odds snapshot.");
    return;
  }

  const game = propData.games?.[0];
  if (!game) throw new Error("No current game found in src/data/propResearchData.json");

  const events = await fetchJson("NBA events", endpoint(`sports/${sport}/events`));
  const event = matchEvent(events, game);
  if (!event) {
    await writeJson(snapshotPath, {
      provider,
      configured: true,
      status: "event_not_found",
      message: `Could not match ${game.label} to a ${provider} event.`,
      generatedAt: now,
      sport,
      event: null,
      markets: [...gameMarkets, ...playerMarkets],
      books: [],
      props: [],
      gameLines: [],
      history: [],
      errors: [`No matching event for ${game.away} at ${game.home}`],
    });
    console.log(`No matching odds event found for ${game.label}.`);
    return;
  }

  const params = {
    regions,
    markets: [...gameMarkets, ...playerMarkets].join(","),
    oddsFormat,
    bookmakers,
  };
  const eventOdds = await fetchJson(
    "NBA event odds",
    endpoint(`sports/${sport}/events/${event.id}/odds`, params),
  );

  const rawProps = flattenProps(eventOdds, propData.players || []);
  const summary = lineSummary(rawProps);
  const history = await readJson(historyPath, []);
  const props = movementFromHistory(summary, history);
  const gameLines = flattenGameLines(eventOdds);
  const books = [...new Set([...(eventOdds.bookmakers || []).map((book) => book.title)])];
  const snapshot = {
    provider,
    configured: true,
    status: props.length ? "ok" : "no_player_props",
    message: props.length
      ? `Loaded ${props.length} player prop markets from ${books.length} books.`
      : "Game odds loaded, but player props were not returned for this event yet.",
    generatedAt: now,
    sport,
    event: {
      id: event.id,
      commenceTime: event.commence_time,
      homeTeam: event.home_team,
      awayTeam: event.away_team,
      matchedAppGame: game.label,
    },
    markets: [...gameMarkets, ...playerMarkets],
    books,
    props,
    rawPropCount: rawProps.length,
    gameLines,
    history: history.slice(-6),
    errors: [],
  };

  await writeJson(snapshotPath, snapshot);
  await writeJson(historyPath, [...history, { generatedAt: now, event: snapshot.event, props }].slice(-30));
  console.log(snapshot.message);
}

main().catch(async (error) => {
  const now = new Date().toISOString();
  await writeJson(snapshotPath, {
    provider,
    configured: Boolean(apiKey),
    status: "error",
    message: error.message,
    generatedAt: now,
    sport,
    event: null,
    markets: [...gameMarkets, ...playerMarkets],
    books: [],
    props: [],
    gameLines: [],
    history: [],
    errors: [error.message],
  });
  console.error(error);
  process.exitCode = 1;
});
