import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const season = process.env.NBA_SEASON || "2025-26";
const seasonTypes = ["Regular Season", "Playoffs"];
const outRoot = path.resolve("data", "nba", season);
const appDataPath = path.resolve("src", "data", "nbaSeasonSnapshot.json");

const slateGames = [
  {
    id: "0042500207",
    label: "CLE @ DET",
    away: "Cleveland Cavaliers",
    awayCode: "CLE",
    awayTeamId: 1610612739,
    home: "Detroit Pistons",
    homeCode: "DET",
    homeTeamId: 1610612765,
    time: "8:00 PM ET",
    series: "Game 7: Series tied 3-3",
    round: "East Conf. Semifinals",
    venue: "Little Caesars Arena",
    city: "Detroit, MI",
    sourceUrl: "https://www.nba.com/game/cle-vs-det-0042500207",
  },
];

const officialInjuryReport = {
  generatedFrom: "NBA Official Injury Report: 05/15/26 06:00 PM ET (latest available checked for CLE/DET)",
  sourceUrl: "https://ak-static.cms.nba.com/referee/injury/Injury-Report_2026-05-15_06_00PM.pdf",
  statuses: [
    { playerName: "Kevin Huerter", team: "DET", status: "Questionable", reason: "Left adductor strain" },
    { playerName: "Caris LeVert", team: "DET", status: "Questionable", reason: "Right heel contusion" },
    { playerName: "Duncan Robinson", team: "DET", status: "Questionable", reason: "Low back soreness" },
  ],
};

const nbaHeaders = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Connection: "keep-alive",
  Host: "stats.nba.com",
  Origin: "https://www.nba.com",
  Referer: "https://www.nba.com/",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "x-nba-stats-origin": "stats",
  "x-nba-stats-token": "true",
};

const measureTypes = ["Base", "Advanced", "Misc", "Four Factors", "Scoring", "Opponent", "Usage"];
const trackingMeasureTypes = ["Drives", "PullUpShot", "CatchShoot", "Passing", "Rebounding", "SpeedDistance", "Defense"];
const playTypes = [
  { id: "PRBallHandler", label: "Pick-and-roll ball handler" },
  { id: "Isolation", label: "Isolation" },
  { id: "Spotup", label: "Spot-up" },
  { id: "Transition", label: "Transition" },
  { id: "Handoff", label: "Handoff" },
  { id: "Cut", label: "Cut" },
  { id: "Postup", label: "Post-up" },
  { id: "OffScreen", label: "Off-screen" },
  { id: "OffRebound", label: "Putback" },
];

function endpointUrl(endpoint, params) {
  const url = new URL(`https://stats.nba.com/stats/${endpoint}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

function commonPlayerParams(seasonType, measureType) {
  return {
    College: "",
    Conference: "",
    Country: "",
    DateFrom: "",
    DateTo: "",
    Division: "",
    DraftPick: "",
    DraftYear: "",
    GameScope: "",
    GameSegment: "",
    Height: "",
    LastNGames: "0",
    LeagueID: "00",
    Location: "",
    MeasureType: measureType,
    Month: "0",
    OpponentTeamID: "0",
    Outcome: "",
    PORound: "0",
    PaceAdjust: "N",
    PerMode: "PerGame",
    Period: "0",
    PlayerExperience: "",
    PlayerPosition: "",
    PlusMinus: "N",
    Rank: "N",
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    ShotClockRange: "",
    StarterBench: "",
    TeamID: "0",
    TwoWay: "0",
    VsConference: "",
    VsDivision: "",
    Weight: "",
  };
}

function commonTeamParams(seasonType, measureType) {
  return {
    Conference: "",
    DateFrom: "",
    DateTo: "",
    Division: "",
    GameScope: "",
    GameSegment: "",
    LastNGames: "0",
    LeagueID: "00",
    Location: "",
    MeasureType: measureType,
    Month: "0",
    OpponentTeamID: "0",
    Outcome: "",
    PORound: "0",
    PaceAdjust: "N",
    PerMode: "PerGame",
    Period: "0",
    PlayerExperience: "",
    PlayerPosition: "",
    PlusMinus: "N",
    Rank: "N",
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    ShotClockRange: "",
    StarterBench: "",
    TeamID: "0",
    TwoWay: "0",
    VsConference: "",
    VsDivision: "",
  };
}

function shotLocationParams(seasonType, measureType = "Base") {
  return {
    ...commonPlayerParams(seasonType, measureType),
    DistanceRange: "By Zone",
  };
}

function teamShotLocationParams(seasonType, measureType = "Base") {
  return {
    ...commonTeamParams(seasonType, measureType),
    DistanceRange: "By Zone",
  };
}

function playerGameLogParams(seasonType, measureType = "Base") {
  return {
    DateFrom: "",
    DateTo: "",
    GameSegment: "",
    LastNGames: "0",
    LeagueID: "00",
    Location: "",
    MeasureType: measureType,
    Month: "0",
    OpponentTeamID: "0",
    Outcome: "",
    PORound: "0",
    PerMode: "PerGame",
    Period: "0",
    PlayerID: "",
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    ShotClockRange: "",
    TeamID: "0",
    VsConference: "",
    VsDivision: "",
  };
}

function commonTeamRosterParams(teamId) {
  return {
    LeagueID: "00",
    Season: season,
    TeamID: String(teamId),
  };
}

function playerTrackingParams(seasonType, ptMeasureType) {
  return {
    College: "",
    Conference: "",
    Country: "",
    DateFrom: "",
    DateTo: "",
    Division: "",
    DraftPick: "",
    DraftYear: "",
    GameScope: "",
    Height: "",
    LastNGames: "0",
    LeagueID: "00",
    Location: "",
    Month: "0",
    OpponentTeamID: "0",
    Outcome: "",
    PORound: "0",
    PerMode: "PerGame",
    PlayerExperience: "",
    PlayerOrTeam: "Player",
    PlayerPosition: "",
    PtMeasureType: ptMeasureType,
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    StarterBench: "",
    TeamID: "0",
    VsConference: "",
    VsDivision: "",
    Weight: "",
  };
}

function hustleParams(seasonType) {
  return {
    College: "",
    Conference: "",
    Country: "",
    DateFrom: "",
    DateTo: "",
    Division: "",
    DraftPick: "",
    DraftYear: "",
    Height: "",
    LeagueID: "00",
    Location: "",
    Month: "0",
    OpponentTeamID: "0",
    Outcome: "",
    PORound: "0",
    PerMode: "PerGame",
    PlayerExperience: "",
    PlayerPosition: "",
    Season: season,
    SeasonSegment: "",
    SeasonType: seasonType,
    TeamID: "0",
    VsConference: "",
    VsDivision: "",
    Weight: "",
  };
}

function synergyParams(seasonType, playType) {
  return {
    LeagueID: "00",
    PerMode: "PerGame",
    PlayType: playType,
    PlayerOrTeam: "P",
    SeasonType: seasonType,
    SeasonYear: season,
    TypeGrouping: "offensive",
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(name, url) {
  let response;
  let text;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      response = await fetch(url, { headers: nbaHeaders });
      text = await response.text();
      if (!response.ok && response.status >= 500 && attempt < 3) {
        await sleep(1400 * attempt);
        continue;
      }
      break;
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(1200 * attempt);
    }
  }

  if (!response.ok) {
    throw new Error(`${name} failed: ${response.status} ${response.statusText} ${text.slice(0, 180)}`);
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${name} returned non-JSON: ${text.slice(0, 180)}`);
  }
}

function getResultSet(payload) {
  if (Array.isArray(payload.resultSets)) return payload.resultSets[0];
  return payload.resultSets || payload.resultSet;
}

function dedupeHeaders(headers) {
  const seen = new Map();
  return headers.map((header) => {
    const count = seen.get(header) || 0;
    seen.set(header, count + 1);
    return count === 0 ? header : `${header}_${count + 1}`;
  });
}

function flattenShotLocationHeaders(headers) {
  const categoryHeader = headers.find((header) => header.name === "SHOT_CATEGORY");
  const columnsHeader = headers.find((header) => header.name === "columns");
  if (!categoryHeader || !columnsHeader) return dedupeHeaders(columnsHeader?.columnNames || []);

  const base = columnsHeader.columnNames.slice(0, categoryHeader.columnsToSkip);
  const statNames = ["FGM", "FGA", "FG_PCT"];
  const categories = categoryHeader.columnNames.flatMap((category) =>
    statNames.map((stat) => `${category.toUpperCase().replaceAll(" ", "_").replaceAll("(", "").replaceAll(")", "").replaceAll("-", "_")}_${stat}`),
  );

  return dedupeHeaders([...base, ...categories]);
}

function normalizeRows(payload) {
  const resultSet = getResultSet(payload);
  if (!resultSet) return [];

  const headers = Array.isArray(resultSet.headers?.[0])
    ? resultSet.headers[0]
    : Array.isArray(resultSet.headers) && typeof resultSet.headers[0] === "object"
      ? flattenShotLocationHeaders(resultSet.headers)
      : dedupeHeaders(resultSet.headers || []);

  return (resultSet.rowSet || []).map((row) =>
    Object.fromEntries(headers.map((header, index) => [header, row[index] ?? null])),
  );
}

function compactSeasonType(seasonType) {
  return seasonType.toLowerCase().replaceAll(" ", "-");
}

function slug(value) {
  return value.toLowerCase().replaceAll(" ", "-");
}

function topRows(rows, metric, limit = 12, minGames = 1) {
  return rows
    .filter((row) => Number(row.GP || row.G) >= minGames && Number.isFinite(Number(row[metric])))
    .sort((a, b) => Number(b[metric]) - Number(a[metric]))
    .slice(0, limit);
}

function keyBy(rows, key) {
  return new Map(rows.map((row) => [row[key], row]));
}

function buildCompactPlayers(baseRows = [], advancedRows = [], usageRows = [], shotRows = []) {
  const advancedByPlayer = keyBy(advancedRows, "PLAYER_ID");
  const usageByPlayer = keyBy(usageRows, "PLAYER_ID");
  const shotByPlayer = keyBy(shotRows, "PLAYER_ID");

  return baseRows.map((base) => {
    const advanced = advancedByPlayer.get(base.PLAYER_ID) || {};
    const usage = usageByPlayer.get(base.PLAYER_ID) || {};
    const shots = shotByPlayer.get(base.PLAYER_ID) || {};

    return {
      playerId: base.PLAYER_ID,
      playerName: base.PLAYER_NAME,
      team: base.TEAM_ABBREVIATION,
      age: base.AGE,
      gp: base.GP,
      min: base.MIN,
      pts: base.PTS,
      reb: base.REB,
      ast: base.AST,
      stl: base.STL,
      blk: base.BLK,
      fg3m: base.FG3M,
      fta: base.FTA,
      netRating: advanced.NET_RATING,
      offRating: advanced.OFF_RATING,
      defRating: advanced.DEF_RATING,
      pace: advanced.PACE,
      usagePct: advanced.USG_PCT ?? usage.USG_PCT,
      tsPct: advanced.TS_PCT,
      pie: advanced.PIE,
      restrictedAreaFga: shots.RESTRICTED_AREA_FGA,
      restrictedAreaFgPct: shots.RESTRICTED_AREA_FG_PCT,
      paintFga: shots.IN_THE_PAINT_NON_RA_FGA,
      paintFgPct: shots.IN_THE_PAINT_NON_RA_FG_PCT,
      midRangeFga: shots.MID_RANGE_FGA,
      midRangeFgPct: shots.MID_RANGE_FG_PCT,
      aboveBreak3Fga: shots.ABOVE_THE_BREAK_3_FGA,
      aboveBreak3FgPct: shots.ABOVE_THE_BREAK_3_FG_PCT,
      corner3Fga: shots.CORNER_3_FGA,
      corner3FgPct: shots.CORNER_3_FG_PCT,
    };
  });
}

function buildCompactGameLogs(baseRows = [], advancedRows = []) {
  const advancedByGame = new Map(advancedRows.map((row) => [`${row.PLAYER_ID}-${row.GAME_ID}`, row]));

  return baseRows.map((row) => {
    const advanced = advancedByGame.get(`${row.PLAYER_ID}-${row.GAME_ID}`) || {};
    return {
      playerId: row.PLAYER_ID,
      playerName: row.PLAYER_NAME,
      team: row.TEAM_ABBREVIATION,
      gameId: row.GAME_ID,
      gameDate: row.GAME_DATE,
      matchup: row.MATCHUP,
      homeAway: row.MATCHUP?.includes(" vs. ") ? "home" : "away",
      opponent: row.MATCHUP?.split(row.MATCHUP.includes(" vs. ") ? " vs. " : " @ ")[1] || "",
      winLoss: row.WL,
      min: row.MIN,
      pts: row.PTS,
      reb: row.REB,
      ast: row.AST,
      fg3m: row.FG3M,
      stl: row.STL,
      blk: row.BLK,
      fta: row.FTA,
      usagePct: advanced.USG_PCT,
      pace: advanced.PACE,
    };
  });
}

function compactTrackingRows(rows = [], type) {
  return rows.map((row) => ({
    playerId: row.PLAYER_ID,
    playerName: row.PLAYER_NAME,
    team: row.TEAM_ABBREVIATION,
    type,
    gp: row.GP ?? row.G,
    min: row.MIN,
    drives: row.DRIVES,
    drivePts: row.DRIVE_PTS,
    driveAst: row.DRIVE_AST,
    pullUpFga: row.PULL_UP_FGA,
    pullUp3pa: row.PULL_UP_FG3A,
    pullUpFgPct: row.PULL_UP_FG_PCT,
    catchShootFga: row.CATCH_SHOOT_FGA,
    catchShoot3pa: row.CATCH_SHOOT_FG3A,
    catchShootFgPct: row.CATCH_SHOOT_FG_PCT,
    passesMade: row.PASSES_MADE,
    potentialAst: row.POTENTIAL_AST,
    astPointsCreated: row.AST_POINTS_CREATED,
    rebChances: row.REB_CHANCES,
    contestedReb: row.CONT_REB,
    deflections: row.DEFLECTIONS,
    contestedShots: row.CONTESTED_SHOTS,
    speed: row.AVG_SPEED,
    distance: row.DIST_MILES,
  }));
}

function compactHustleRows(rows = []) {
  return rows.map((row) => ({
    playerId: row.PLAYER_ID,
    playerName: row.PLAYER_NAME,
    team: row.TEAM_ABBREVIATION,
    gp: row.G,
    min: row.MIN,
    contestedShots: row.CONTESTED_SHOTS,
    contestedShots3pt: row.CONTESTED_SHOTS_3PT,
    deflections: row.DEFLECTIONS,
    screenAssists: row.SCREEN_ASSISTS,
    looseBallsRecovered: row.LOOSE_BALLS_RECOVERED,
    boxOuts: row.BOX_OUTS,
    boxOutPlayerRebs: row.BOX_OUT_PLAYER_REBS,
  }));
}

function compactPlayTypeRows(rows = [], playType) {
  return rows.map((row) => ({
    playerId: row.PLAYER_ID,
    playerName: row.PLAYER_NAME,
    team: row.TEAM_ABBREVIATION,
    playType,
    gp: row.GP,
    possPct: row.POSS_PCT,
    poss: row.POSS,
    ppp: row.PPP,
    percentile: row.PERCENTILE,
    fgPct: row.FG_PCT,
    efgPct: row.EFG_PCT,
    tovPossPct: row.TOV_POSS_PCT,
    scorePossPct: row.SCORE_POSS_PCT,
  }));
}

function statValue(log, stat) {
  if (stat === "points") return Number(log.pts || 0);
  if (stat === "rebounds") return Number(log.reb || 0);
  if (stat === "assists") return Number(log.ast || 0);
  if (stat === "3pm") return Number(log.fg3m || 0);
  if (stat === "pra") return Number(log.pts || 0) + Number(log.reb || 0) + Number(log.ast || 0);
  if (stat === "steals") return Number(log.stl || 0);
  if (stat === "blocks") return Number(log.blk || 0);
  return 0;
}

function average(values) {
  const clean = values.map(Number).filter((value) => Number.isFinite(value));
  if (!clean.length) return null;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

function normalizeRosterRows(team, payload) {
  const rosterSet = getResultSet(payload);
  const headers = rosterSet?.headers || [];
  return (rosterSet?.rowSet || []).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? null]))).map((row) => ({
    team,
    playerId: row.PLAYER_ID,
    playerName: row.PLAYER,
    position: row.POSITION,
    number: row.NUM,
  }));
}

async function fetchSlateRosters(manifest) {
  const entries = slateGames.flatMap((game) => [
    { team: game.awayCode, teamId: game.awayTeamId },
    { team: game.homeCode, teamId: game.homeTeamId },
  ]);

  const rosters = [];
  for (const entry of entries) {
    const payload = await fetchJson(
      `${entry.team} current roster`,
      endpointUrl("commonteamroster", commonTeamRosterParams(entry.teamId)),
    );
    rosters.push(...normalizeRosterRows(entry.team, payload));
    await sleep(450);
  }

  manifest.files.push("NBA Stats commonteamroster endpoint");
  return rosters;
}

function buildSlateDataset(appSnapshot, activeRosterRows) {
  const games = slateGames;
  const slateTeams = new Set(games.flatMap((game) => [game.awayCode, game.homeCode]));
  const activeRosterIds = new Set(activeRosterRows.map((player) => player.playerId));
  const activeRosterById = new Map(activeRosterRows.map((player) => [player.playerId, player]));
  const availabilityByName = new Map(officialInjuryReport.statuses.map((entry) => [entry.playerName, entry]));
  const opponents = Object.fromEntries(games.flatMap((game) => [
    [game.awayCode, game.homeCode],
    [game.homeCode, game.awayCode],
  ]));
  const teamNames = Object.fromEntries(games.flatMap((game) => [
    [game.awayCode, game.away],
    [game.homeCode, game.home],
  ]));
  const gameByTeam = Object.fromEntries(games.flatMap((game) => [
    [game.awayCode, game],
    [game.homeCode, game],
  ]));

  const regular = appSnapshot.seasonTypes["regular-season"];
  const playoffs = appSnapshot.seasonTypes.playoffs;
  const allLogs = [...(regular.gameLogs || []), ...(playoffs.gameLogs || [])].sort((a, b) => new Date(b.gameDate) - new Date(a.gameDate));
  const trackingByPlayer = new Map();
  for (const [type, rows] of Object.entries(regular.tracking || {})) {
    for (const row of rows || []) {
      const current = trackingByPlayer.get(row.playerId) || {};
      current[type] = row;
      trackingByPlayer.set(row.playerId, current);
    }
  }
  const hustleByPlayer = new Map((regular.hustle || []).map((row) => [row.playerId, row]));
  const playTypesByPlayer = new Map();
  for (const [type, rows] of Object.entries(regular.playTypes || {})) {
    for (const row of rows || []) {
      const current = playTypesByPlayer.get(row.playerId) || {};
      current[type] = row;
      playTypesByPlayer.set(row.playerId, current);
    }
  }
  const rawSlatePlayers = regular.players
    .filter((player) => slateTeams.has(player.team) && Number(player.min || 0) >= 12)
    .sort((a, b) => Number(b.min || 0) - Number(a.min || 0));
  const rosterFilteredPlayers = rawSlatePlayers.filter((player) => activeRosterIds.has(player.playerId));
  const excludedPlayers = rawSlatePlayers
    .filter((player) => !activeRosterIds.has(player.playerId) || availabilityByName.get(player.playerName)?.status === "Out")
    .map((player) => {
      const availability = availabilityByName.get(player.playerName);
      return {
        playerId: player.playerId,
        playerName: player.playerName,
        team: player.team,
        reason: !activeRosterIds.has(player.playerId) ? "Not on current NBA Stats roster" : `${availability.status}: ${availability.reason}`,
      };
    });
  const players = rosterFilteredPlayers.filter((player) => availabilityByName.get(player.playerName)?.status !== "Out");

  const teamShotAllowedRows = regular.teamOpponentShotLocations || [];
  const teamShotAllowed = Object.fromEntries(teamShotAllowedRows.map((row) => [row.TEAM_NAME, row]));
  const teamAdvancedRows = regular.teamsAdvanced || [];

  const slatePlayers = players.map((player) => {
    const playerLogs = allLogs.filter((log) => log.playerId === player.playerId);
    const opponent = opponents[player.team];
    const game = gameByTeam[player.team];
    return {
      ...player,
      rosterStatus: activeRosterById.get(player.playerId) ? "Current roster" : "Not on current roster",
      availability: availabilityByName.get(player.playerName) || { status: "Available", reason: "Not listed on official injury report" },
      opponent,
      gameId: game.id,
      gameLabel: game.label,
      gameTime: game.time,
      recentLogs: playerLogs.slice(0, 20),
      recentAverages: {
        last5: average(playerLogs.slice(0, 5).map((log) => log.pts)),
        last10: average(playerLogs.slice(0, 10).map((log) => log.pts)),
        minutesLast5: average(playerLogs.slice(0, 5).map((log) => log.min)),
        usageLast5: average(playerLogs.slice(0, 5).map((log) => log.usagePct)),
      },
      opponentDefense: teamAdvancedRows.find((team) => team.TEAM_ABBREVIATION === opponent) || null,
      opponentShotAllowed: teamShotAllowed[teamNames[opponent]] || null,
      tracking: trackingByPlayer.get(player.playerId) || null,
      hustle: hustleByPlayer.get(player.playerId) || null,
      playTypes: playTypesByPlayer.get(player.playerId) || null,
      impactMetrics: null,
    };
  });

  const allTables = Object.entries(appSnapshot.seasonTypes).flatMap(([seasonType, seasonData]) =>
    Object.entries(seasonData.tables || {}).map(([name, details]) => ({
      seasonType,
      name,
      rows: details.rows || 0,
      status: details.skipped || details.rows === 0 ? "failed" : "loaded",
      endpoint: details.endpoint || name,
      reason: details.reason || null,
    })),
  );
  const successfulEndpointCount = allTables.filter((table) => table.rows > 0).length;
  const failedEndpoints = [
    ...allTables.filter((table) => table.rows === 0),
    { name: "dunks-and-threes-impact", endpoint: "Dunks and Threes", rows: 0, status: "unavailable", reason: "No supported public programmatic feed was available from the current pipeline." },
  ];

  return {
    generatedAt: appSnapshot.generatedAt,
    date: "Sunday, May 17, 2026",
    scheduleSource: "NBA.com Schedule",
    scheduleSourceUrl: "https://www.nba.com/schedule?cal=May&season=Playoffs",
    statsSource: appSnapshot.source,
    season: appSnapshot.season,
    successfulEndpointCount,
    missingData: [
      "Dunks and Threes data was unavailable from the current pipeline.",
      "Similar defensive profile grouping is not connected.",
    ],
    dataHealth: {
      lastUpdated: appSnapshot.generatedAt,
      nbaEndpointsLoaded: successfulEndpointCount,
      rowsLoaded: allTables.reduce((sum, table) => sum + Number(table.rows || 0), 0),
      loadedEndpoints: allTables.filter((table) => table.rows > 0),
      failedEndpoints,
      dunksAndThrees: {
        loaded: false,
        rows: 0,
        message: "Dunks and Threes data was unavailable from the current pipeline.",
      },
      scoringFeatures: [
        "25% role/minutes stability",
        "20% recent stat volume",
        "20% shot-zone or play-type matchup",
        "15% opponent weakness",
        "10% pace/game environment",
        "10% advanced impact/context data when available",
      ],
      missingFeatures: ["Dunks and Threes EPM/impact metrics", "Similar defensive profile grouping"],
    },
    rosterSource: "NBA Stats commonteamroster",
    activeRosterCount: activeRosterRows.length,
    injuryReport: officialInjuryReport,
    excludedPlayers,
    games,
    players: slatePlayers,
  };
}

async function writeJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

async function readCachedRows(filePath) {
  const cached = JSON.parse(await readFile(filePath, "utf8"));
  return cached.rows || [];
}

async function ingest() {
  const manifest = {
    season,
    generatedAt: new Date().toISOString(),
    source: "NBA Stats API",
    sourceHost: "https://stats.nba.com/stats",
    seasonTypes: {},
    files: [],
    skipped: [],
  };

  const appSnapshot = {
    season,
    generatedAt: manifest.generatedAt,
    source: manifest.source,
    seasonTypes: {},
  };

  for (const seasonType of seasonTypes) {
    const folder = path.join(outRoot, compactSeasonType(seasonType));
    const key = compactSeasonType(seasonType);
    manifest.seasonTypes[key] = { tables: {} };
    appSnapshot.seasonTypes[key] = { tables: {}, leaders: {} };
    const snapshotRows = {};

    for (const measureType of measureTypes) {
      const playerName = `players-${slug(measureType)}`;
      let playerRows = [];
      try {
        const playerPayload = await fetchJson(
          `${seasonType} ${playerName}`,
          endpointUrl("leaguedashplayerstats", commonPlayerParams(seasonType, measureType)),
        );
        playerRows = normalizeRows(playerPayload);
        const playerPath = path.join(folder, `${playerName}.json`);
        await writeJson(playerPath, {
          meta: { season, seasonType, table: playerName, endpoint: "leaguedashplayerstats", measureType },
          rows: playerRows,
        });
        manifest.files.push(playerPath);
        manifest.seasonTypes[key].tables[playerName] = { rows: playerRows.length };
        appSnapshot.seasonTypes[key].tables[playerName] = { rows: playerRows.length };
        snapshotRows[playerName] = playerRows;
      } catch (error) {
        manifest.skipped.push({ seasonType, table: playerName, reason: error.message });
        manifest.seasonTypes[key].tables[playerName] = { rows: 0, skipped: true };
      }

      const teamName = `teams-${slug(measureType)}`;
      let teamRows = [];
      try {
        const teamPayload = await fetchJson(
          `${seasonType} ${teamName}`,
          endpointUrl("leaguedashteamstats", commonTeamParams(seasonType, measureType)),
        );
        teamRows = normalizeRows(teamPayload);
        const teamPath = path.join(folder, `${teamName}.json`);
        await writeJson(teamPath, {
          meta: { season, seasonType, table: teamName, endpoint: "leaguedashteamstats", measureType },
          rows: teamRows,
        });
        manifest.files.push(teamPath);
        manifest.seasonTypes[key].tables[teamName] = { rows: teamRows.length };
        appSnapshot.seasonTypes[key].tables[teamName] = { rows: teamRows.length };
      } catch (error) {
        manifest.skipped.push({ seasonType, table: teamName, reason: error.message });
        manifest.seasonTypes[key].tables[teamName] = { rows: 0, skipped: true };
      }

      if (measureType === "Advanced" && playerRows.length && teamRows.length) {
        appSnapshot.seasonTypes[key].leaders.netRating = topRows(playerRows, "NET_RATING", 15, seasonType === "Regular Season" ? 20 : 1);
        appSnapshot.seasonTypes[key].leaders.usage = topRows(playerRows, "USG_PCT", 15, seasonType === "Regular Season" ? 20 : 1);
        appSnapshot.seasonTypes[key].leaders.teamNetRating = topRows(teamRows, "NET_RATING", 10);
        appSnapshot.seasonTypes[key].teamsAdvanced = teamRows.map((team) => ({
          teamId: team.TEAM_ID,
          team: team.TEAM_ABBREVIATION,
          teamName: team.TEAM_NAME,
          gp: team.GP,
          offRating: team.OFF_RATING,
          defRating: team.DEF_RATING,
          netRating: team.NET_RATING,
          pace: team.PACE,
          rebPct: team.REB_PCT,
          tsPct: team.TS_PCT,
        }));
      }

      await sleep(450);
    }

    const playerShotPayload = await fetchJson(
      `${seasonType} player shot locations`,
      endpointUrl("leaguedashplayershotlocations", shotLocationParams(seasonType)),
    );
    const playerShotRows = normalizeRows(playerShotPayload);
    const playerShotPath = path.join(folder, "players-shot-locations.json");
    await writeJson(playerShotPath, {
      meta: { season, seasonType, table: "players-shot-locations", endpoint: "leaguedashplayershotlocations" },
      rows: playerShotRows,
    });
    manifest.files.push(playerShotPath);
    manifest.seasonTypes[key].tables["players-shot-locations"] = { rows: playerShotRows.length };
    appSnapshot.seasonTypes[key].tables["players-shot-locations"] = { rows: playerShotRows.length };
    snapshotRows["players-shot-locations"] = playerShotRows;

    await sleep(450);

    const teamShotPayload = await fetchJson(
      `${seasonType} team shot locations`,
      endpointUrl("leaguedashteamshotlocations", teamShotLocationParams(seasonType)),
    );
    const teamShotRows = normalizeRows(teamShotPayload);
    const teamShotPath = path.join(folder, "teams-shot-locations.json");
    await writeJson(teamShotPath, {
      meta: { season, seasonType, table: "teams-shot-locations", endpoint: "leaguedashteamshotlocations" },
      rows: teamShotRows,
    });
    manifest.files.push(teamShotPath);
    manifest.seasonTypes[key].tables["teams-shot-locations"] = { rows: teamShotRows.length };
    appSnapshot.seasonTypes[key].tables["teams-shot-locations"] = { rows: teamShotRows.length };

    const teamOpponentShotPayload = await fetchJson(
      `${seasonType} team opponent shot locations`,
      endpointUrl("leaguedashteamshotlocations", teamShotLocationParams(seasonType, "Opponent")),
    );
    const teamOpponentShotRows = normalizeRows(teamOpponentShotPayload);
    const teamOpponentShotPath = path.join(folder, "teams-opponent-shot-locations.json");
    await writeJson(teamOpponentShotPath, {
      meta: { season, seasonType, table: "teams-opponent-shot-locations", endpoint: "leaguedashteamshotlocations", measureType: "Opponent" },
      rows: teamOpponentShotRows,
    });
    manifest.files.push(teamOpponentShotPath);
    manifest.seasonTypes[key].tables["teams-opponent-shot-locations"] = { rows: teamOpponentShotRows.length };
    appSnapshot.seasonTypes[key].tables["teams-opponent-shot-locations"] = { rows: teamOpponentShotRows.length };
    snapshotRows["teams-opponent-shot-locations"] = teamOpponentShotRows;

    await sleep(450);

    const gameLogBasePath = path.join(folder, "player-game-logs-base.json");
    let gameLogBaseRows = [];
    try {
      const gameLogBasePayload = await fetchJson(
        `${seasonType} player game logs base`,
        endpointUrl("playergamelogs", playerGameLogParams(seasonType, "Base")),
      );
      gameLogBaseRows = normalizeRows(gameLogBasePayload);
      await writeJson(gameLogBasePath, {
        meta: { season, seasonType, table: "player-game-logs-base", endpoint: "playergamelogs", measureType: "Base" },
        rows: gameLogBaseRows,
      });
    } catch (error) {
      gameLogBaseRows = await readCachedRows(gameLogBasePath);
      manifest.skipped.push({ seasonType, table: "player-game-logs-base", reason: `${error.message}; used cached rows` });
    }
    manifest.files.push(gameLogBasePath);
    manifest.seasonTypes[key].tables["player-game-logs-base"] = { rows: gameLogBaseRows.length };
    appSnapshot.seasonTypes[key].tables["player-game-logs-base"] = { rows: gameLogBaseRows.length };

    await sleep(450);

    const gameLogAdvancedPath = path.join(folder, "player-game-logs-advanced.json");
    let gameLogAdvancedRows = [];
    try {
      const gameLogAdvancedPayload = await fetchJson(
        `${seasonType} player game logs advanced`,
        endpointUrl("playergamelogs", playerGameLogParams(seasonType, "Advanced")),
      );
      gameLogAdvancedRows = normalizeRows(gameLogAdvancedPayload);
      await writeJson(gameLogAdvancedPath, {
        meta: { season, seasonType, table: "player-game-logs-advanced", endpoint: "playergamelogs", measureType: "Advanced" },
        rows: gameLogAdvancedRows,
      });
    } catch (error) {
      gameLogAdvancedRows = await readCachedRows(gameLogAdvancedPath);
      manifest.skipped.push({ seasonType, table: "player-game-logs-advanced", reason: `${error.message}; used cached rows` });
    }
    manifest.files.push(gameLogAdvancedPath);
    manifest.seasonTypes[key].tables["player-game-logs-advanced"] = { rows: gameLogAdvancedRows.length };
    appSnapshot.seasonTypes[key].tables["player-game-logs-advanced"] = { rows: gameLogAdvancedRows.length };

    appSnapshot.seasonTypes[key].tracking = {};
    for (const trackingMeasure of trackingMeasureTypes) {
      const tableName = `tracking-${slug(trackingMeasure)}`;
      try {
        const trackingPayload = await fetchJson(
          `${seasonType} ${tableName}`,
          endpointUrl("leaguedashptstats", playerTrackingParams(seasonType, trackingMeasure)),
        );
        const trackingRows = normalizeRows(trackingPayload);
        const trackingPath = path.join(folder, `${tableName}.json`);
        await writeJson(trackingPath, {
          meta: { season, seasonType, table: tableName, endpoint: "leaguedashptstats", ptMeasureType: trackingMeasure },
          rows: trackingRows,
        });
        manifest.files.push(trackingPath);
        manifest.seasonTypes[key].tables[tableName] = { rows: trackingRows.length, endpoint: "leaguedashptstats" };
        appSnapshot.seasonTypes[key].tables[tableName] = { rows: trackingRows.length, endpoint: "leaguedashptstats" };
        appSnapshot.seasonTypes[key].tracking[trackingMeasure] = compactTrackingRows(trackingRows, trackingMeasure);
      } catch (error) {
        manifest.skipped.push({ seasonType, table: tableName, reason: error.message });
        manifest.seasonTypes[key].tables[tableName] = { rows: 0, skipped: true, endpoint: "leaguedashptstats", reason: error.message };
        appSnapshot.seasonTypes[key].tables[tableName] = { rows: 0, skipped: true, endpoint: "leaguedashptstats", reason: error.message };
        appSnapshot.seasonTypes[key].tracking[trackingMeasure] = [];
      }
      await sleep(350);
    }

    try {
      const hustlePayload = await fetchJson(
        `${seasonType} player hustle`,
        endpointUrl("leaguehustlestatsplayer", hustleParams(seasonType)),
      );
      const hustleRows = normalizeRows(hustlePayload);
      const hustlePath = path.join(folder, "player-hustle.json");
      await writeJson(hustlePath, {
        meta: { season, seasonType, table: "player-hustle", endpoint: "leaguehustlestatsplayer" },
        rows: hustleRows,
      });
      manifest.files.push(hustlePath);
      manifest.seasonTypes[key].tables["player-hustle"] = { rows: hustleRows.length, endpoint: "leaguehustlestatsplayer" };
      appSnapshot.seasonTypes[key].tables["player-hustle"] = { rows: hustleRows.length, endpoint: "leaguehustlestatsplayer" };
      appSnapshot.seasonTypes[key].hustle = compactHustleRows(hustleRows);
    } catch (error) {
      manifest.skipped.push({ seasonType, table: "player-hustle", reason: error.message });
      manifest.seasonTypes[key].tables["player-hustle"] = { rows: 0, skipped: true, endpoint: "leaguehustlestatsplayer", reason: error.message };
      appSnapshot.seasonTypes[key].tables["player-hustle"] = { rows: 0, skipped: true, endpoint: "leaguehustlestatsplayer", reason: error.message };
      appSnapshot.seasonTypes[key].hustle = [];
    }

    await sleep(450);

    appSnapshot.seasonTypes[key].playTypes = {};
    for (const playType of playTypes) {
      const tableName = `play-type-${slug(playType.label)}`;
      try {
        const playTypePayload = await fetchJson(
          `${seasonType} ${tableName}`,
          endpointUrl("synergyplaytypes", synergyParams(seasonType, playType.id)),
        );
        const playTypeRows = normalizeRows(playTypePayload);
        const playTypePath = path.join(folder, `${tableName}.json`);
        await writeJson(playTypePath, {
          meta: { season, seasonType, table: tableName, endpoint: "synergyplaytypes", playType: playType.id },
          rows: playTypeRows,
        });
        manifest.files.push(playTypePath);
        manifest.seasonTypes[key].tables[tableName] = { rows: playTypeRows.length, endpoint: "synergyplaytypes" };
        appSnapshot.seasonTypes[key].tables[tableName] = { rows: playTypeRows.length, endpoint: "synergyplaytypes" };
        appSnapshot.seasonTypes[key].playTypes[playType.label] = compactPlayTypeRows(playTypeRows, playType.label);
      } catch (error) {
        manifest.skipped.push({ seasonType, table: tableName, reason: error.message });
        manifest.seasonTypes[key].tables[tableName] = { rows: 0, skipped: true, endpoint: "synergyplaytypes", reason: error.message };
        appSnapshot.seasonTypes[key].tables[tableName] = { rows: 0, skipped: true, endpoint: "synergyplaytypes", reason: error.message };
        appSnapshot.seasonTypes[key].playTypes[playType.label] = [];
      }
      await sleep(350);
    }

    appSnapshot.seasonTypes[key].players = buildCompactPlayers(
      snapshotRows["players-base"],
      snapshotRows["players-advanced"],
      snapshotRows["players-usage"],
      snapshotRows["players-shot-locations"],
    );
    appSnapshot.seasonTypes[key].gameLogs = buildCompactGameLogs(gameLogBaseRows, gameLogAdvancedRows);
    appSnapshot.seasonTypes[key].teamOpponentShotLocations = teamOpponentShotRows;

    await sleep(450);
  }

  const activeRosterRows = await fetchSlateRosters(manifest);
  await writeJson(path.resolve("src", "data", "propResearchData.json"), buildSlateDataset(appSnapshot, activeRosterRows));
  await writeJson(path.join(outRoot, "manifest.json"), manifest);
  await writeJson(appDataPath, appSnapshot);

  console.log(`Ingested ${season} NBA advanced season data`);
  console.log(`Manifest: ${path.join(outRoot, "manifest.json")}`);
  console.log(`App snapshot: ${appDataPath}`);
}

ingest().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
