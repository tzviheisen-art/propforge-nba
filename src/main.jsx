import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Crosshair,
  Database,
  Download,
  Filter,
  Gauge,
  Home,
  Layers,
  LineChart,
  Radio,
  Search,
  Shield,
  Target,
  TrendingDown,
  TrendingUp,
  UserRound,
  Zap,
} from "lucide-react";
import "./styles.css";
import propData from "./data/propResearchData.json";
import liveOdds from "./data/liveOddsSnapshot.json";
import simulationResults from "./data/simulationResults.json";

const statOptions = [
  { id: "points", label: "Points", short: "PTS", key: "pts" },
  { id: "rebounds", label: "Rebounds", short: "REB", key: "reb" },
  { id: "assists", label: "Assists", short: "AST", key: "ast" },
  { id: "3pm", label: "3PM", short: "3PM", key: "fg3m" },
  { id: "pra", label: "PRA", short: "PRA", key: "pra" },
  { id: "steals", label: "Steals", short: "STL", key: "stl" },
  { id: "blocks", label: "Blocks", short: "BLK", key: "blk" },
];

const navItems = [
  { id: "home", label: "Home", icon: Home },
  { id: "check", label: "Check My Prop", icon: Target },
  { id: "explore", label: "Explore Props", icon: BarChart3 },
  { id: "player", label: "Player Research", icon: UserRound },
  { id: "matchup", label: "Matchup Lab", icon: Crosshair },
  { id: "zones", label: "Shot Zones", icon: Layers },
  { id: "simulator", label: "Game Simulator", icon: Activity },
  { id: "sources", label: "Data Sources", icon: Database },
  { id: "backtesting", label: "Backtesting", icon: Activity },
];

const graphWindows = [
  { id: 5, label: "Last 5" },
  { id: 10, label: "Last 10" },
  { id: 15, label: "Last 15" },
  { id: "season", label: "Season" },
];

const filters = [
  "Last 5",
  "Last 10",
  "Last 15",
  "Season",
  "Home",
  "Away",
  "Rest advantage",
  "Back-to-back",
  "High minutes games",
  "High usage games",
  "Opponent defensive rank",
  "Opponent pace",
  "Shot-zone matchup",
  "Similar defensive profile",
];

const zoneConfig = [
  {
    id: "restrictedArea",
    label: "Restricted area",
    strength: "rim scoring",
    playerFga: "restrictedAreaFga",
    playerPct: "restrictedAreaFgPct",
    oppFga: "RESTRICTED_AREA_FGA",
    oppPct: "RESTRICTED_AREA_FG_PCT",
  },
  {
    id: "paint",
    label: "Paint non-restricted",
    strength: "paint touch scoring",
    playerFga: "paintFga",
    playerPct: "paintFgPct",
    oppFga: "IN_THE_PAINT_NON_RA_FGA",
    oppPct: "IN_THE_PAINT_NON_RA_FG_PCT",
  },
  {
    id: "midrange",
    label: "Midrange",
    strength: "midrange volume",
    playerFga: "midRangeFga",
    playerPct: "midRangeFgPct",
    oppFga: "MID_RANGE_FGA",
    oppPct: "MID_RANGE_FG_PCT",
  },
  {
    id: "corner3",
    label: "Corner 3",
    strength: "corner three volume",
    playerFga: "corner3Fga",
    playerPct: "corner3FgPct",
    oppFga: "CORNER_3_FGA",
    oppPct: "CORNER_3_FG_PCT",
  },
  {
    id: "aboveBreak3",
    label: "Above-the-break 3",
    strength: "pull-up or above-the-break three volume",
    playerFga: "aboveBreak3Fga",
    playerPct: "aboveBreak3FgPct",
    oppFga: "ABOVE_THE_BREAK_3_FGA",
    oppPct: "ABOVE_THE_BREAK_3_FG_PCT",
  },
];

const playTypeLabels = [
  "Pick-and-roll ball handler",
  "Isolation",
  "Spot-up",
  "Transition",
  "Handoff",
  "Cut",
  "Post-up",
  "Off-screen",
  "Putback",
];

function statValue(log, statId) {
  if (!log) return 0;
  if (statId === "pra") return Number(log.pts || 0) + Number(log.reb || 0) + Number(log.ast || 0);
  const option = statOptions.find((stat) => stat.id === statId);
  return Number(log[option?.key] || 0);
}

function average(values) {
  const clean = values.map(Number).filter((value) => Number.isFinite(value));
  if (!clean.length) return 0;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

function stdDev(values) {
  const clean = values.map(Number).filter((value) => Number.isFinite(value));
  const mean = average(clean);
  if (!clean.length) return 0;
  return Math.sqrt(average(clean.map((value) => (value - mean) ** 2)));
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function pct(value, digits = 0) {
  if (!Number.isFinite(Number(value))) return "Unavailable";
  return `${(Number(value) * 100).toFixed(digits)}%`;
}

function num(value, digits = 1) {
  if (!Number.isFinite(Number(value))) return "Unavailable";
  return Number(value).toFixed(digits);
}

function shortDate(value) {
  if (!value) return "Unknown";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function ageLabel(generatedAt) {
  if (!generatedAt) return "Not loaded";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(generatedAt).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} hr ago`;
}

function formatAmerican(value) {
  if (!Number.isFinite(Number(value))) return "Unavailable";
  return Number(value) > 0 ? `+${Number(value)}` : String(Number(value));
}

function hitRate(logs, statId, line, side) {
  if (!logs?.length || !Number.isFinite(Number(line))) return null;
  const hits = logs.filter((log) => (side === "over" ? statValue(log, statId) > line : statValue(log, statId) < line)).length;
  return { hits, total: logs.length, rate: hits / logs.length };
}

function oddsForSelection(player, statId) {
  return liveOdds.props?.find((prop) => prop.playerId === player.playerId && prop.statId === statId);
}

function sportsbookRows(market, projection = null) {
  if (!market?.sides?.length) return [];
  const grouped = new Map();
  for (const side of market.sides) {
    const key = `${side.bookmaker}-${side.line}`;
    const row = grouped.get(key) || {
      player: side.playerName,
      statId: side.statId,
      sportsbook: side.bookmaker,
      bookmakerKey: side.bookmakerKey,
      line: side.line,
      overOdds: null,
      underOdds: null,
      lastUpdated: side.lastUpdate,
    };
    if (side.side === "over") row.overOdds = side.price;
    if (side.side === "under") row.underOdds = side.price;
    row.lastUpdated = side.lastUpdate || row.lastUpdated;
    row.projectionDiff = Number.isFinite(Number(projection)) && Number.isFinite(Number(row.line)) ? projection - Number(row.line) : null;
    grouped.set(key, row);
  }
  return [...grouped.values()].sort((a, b) => a.sportsbook.localeCompare(b.sportsbook) || Number(a.line) - Number(b.line));
}

function bestAvailableLine(rows, side) {
  const clean = rows.filter((row) => Number.isFinite(Number(row.line)));
  if (!clean.length) return null;
  return clean.sort((a, b) => (side === "over" ? Number(a.line) - Number(b.line) : Number(b.line) - Number(a.line)))[0];
}

function marketRange(market) {
  if (!market || market.lowLine == null || market.highLine == null) return "Odds unavailable";
  return `${num(market.lowLine)}-${num(market.highLine)}`;
}

function defaultLine(player, statId) {
  const market = oddsForSelection(player, statId);
  if (market?.consensusLine != null) return String(market.consensusLine);
  const option = statOptions.find((stat) => stat.id === statId);
  const value = statId === "pra" ? Number(player.pts || 0) + Number(player.reb || 0) + Number(player.ast || 0) : Number(player[option?.key] || 0);
  return String(Math.max(0.5, Math.round(value * 2) / 2));
}

function zoneRows(player) {
  const totalPlayerFga = zoneConfig.reduce((sum, zone) => sum + Number(player[zone.playerFga] || 0), 0);
  const totalOpponentFga = zoneConfig.reduce((sum, zone) => sum + Number(player.opponentShotAllowed?.[zone.oppFga] || 0), 0);

  return zoneConfig.map((zone) => {
    const playerFga = Number(player[zone.playerFga] || 0);
    const oppFga = Number(player.opponentShotAllowed?.[zone.oppFga] || 0);
    const playerRate = totalPlayerFga ? playerFga / totalPlayerFga : null;
    const opponentRate = totalOpponentFga ? oppFga / totalOpponentFga : null;
    const playerEfficiency = player[zone.playerPct];
    const opponentEfficiency = player.opponentShotAllowed?.[zone.oppPct];
    const alignment = Number(playerRate || 0) + Number(opponentRate || 0);
    const efficiencyBoost = Number(opponentEfficiency || 0) >= 0.47 ? 0.08 : 0;
    const score = alignment + efficiencyBoost;
    const badge = score >= 0.58 ? "Favorable" : score >= 0.4 ? "Neutral" : "Bad";
    return { ...zone, playerFga, oppFga, playerRate, opponentRate, playerEfficiency, opponentEfficiency, score, badge };
  });
}

function bestZone(player) {
  return [...zoneRows(player)].sort((a, b) => Number(b.playerFga || 0) - Number(a.playerFga || 0))[0];
}

function topPlayType(player) {
  const rows = Object.values(player.playTypes || {}).filter((row) => Number(row.poss || 0) > 0);
  return rows.sort((a, b) => Number(b.poss || 0) - Number(a.poss || 0))[0] || null;
}

function dataConfidence(player) {
  const reasons = [];
  const loadedAdvanced = Boolean(player.opponentShotAllowed && player.tracking && player.hustle && player.playTypes);
  if (!player.recentLogs || player.recentLogs.length < 5) reasons.push("fewer than 5 recent games");
  if (!player.opponentShotAllowed) reasons.push("missing opponent shot-zone data");
  if (!player.tracking) reasons.push("missing player tracking");
  if (!player.hustle) reasons.push("missing hustle and box-out data");
  if (!player.playTypes) reasons.push("missing play-type data");
  if (player.availability?.status === "Questionable") reasons.push(`questionable: ${player.availability.reason}`);
  if (propData.dataHealth?.dunksAndThrees?.loaded === false) reasons.push("Dunks and Threes impact metrics unavailable");

  if (loadedAdvanced && reasons.length === 0) return { label: "High data confidence", level: "high", reasons: ["NBA.com advanced, tracking, shot-zone, and roster validation loaded."] };
  if (player.recentLogs?.length >= 5 && player.opponentShotAllowed && reasons.length <= 3) return { label: "Medium data confidence", level: "medium", reasons };
  return { label: "Low data confidence", level: "low", reasons };
}

function missingDataFor(player) {
  const missing = [...(propData.missingData || [])];
  if (!player.tracking) missing.push("NBA.com player tracking is missing for this player.");
  if (!player.hustle) missing.push("NBA.com hustle and box-out data is missing for this player.");
  if (!player.playTypes) missing.push("NBA.com play-type data is missing for this player.");
  if (!player.opponentDefense) missing.push("Opponent advanced defensive rating is missing.");
  return [...new Set(missing)];
}

function matchupScore(player, statId, side) {
  const zone = bestZone(player);
  const play = topPlayType(player);
  const oppDefense = Number(player.opponentDefense?.defRating || 113);
  const oppPace = Number(player.opponentDefense?.pace || player.pace || 98);
  const zoneAlignment = Number(zone?.score || 0.42);
  let score = 50;

  if (["points", "3pm", "pra"].includes(statId)) {
    score += (zoneAlignment - 0.45) * 90;
    score += Number(play?.percentile || 0.5) * 12 - 6;
  }
  if (statId === "rebounds") {
    score += Number(player.tracking?.Rebounding?.rebChances || 0) * 2.3;
    score += Number(player.hustle?.boxOuts || 0) * 2;
  }
  if (statId === "assists") {
    score += Number(player.tracking?.Passing?.potentialAst || 0) * 2.2;
    score += (oppPace - 98) * 1.1;
  }
  if (statId === "steals" || statId === "blocks") {
    score += Number(player.hustle?.deflections || 0) * 3;
    score += (oppPace - 98) * 1.1;
  }
  if (side === "under") score = 100 - score;
  return clamp(score);
}

function analyzeProp(player, statId, line, side) {
  const logs = player.recentLogs || [];
  const stat = statOptions.find((option) => option.id === statId);
  const values = logs.map((log) => statValue(log, statId));
  const last5 = logs.slice(0, 5);
  const last10 = logs.slice(0, 10);
  const seasonAvg = statId === "pra" ? Number(player.pts || 0) + Number(player.reb || 0) + Number(player.ast || 0) : Number(player[stat?.key] || 0);
  const recentAvg = average(last10.map((log) => statValue(log, statId)));
  const last5Avg = average(last5.map((log) => statValue(log, statId)));
  const projection = seasonAvg ? seasonAvg * 0.34 + recentAvg * 0.46 + last5Avg * 0.2 : recentAvg;
  const minutesAvg = average(last5.map((log) => Number(log.min || 0)));
  const minutesVolatility = stdDev(last10.map((log) => Number(log.min || 0)));
  const roleStability = clamp(minutesAvg * 2.25 - minutesVolatility * 2.8);
  const volumeEdge = side === "over" ? projection - Number(line) : Number(line) - projection;
  const hit10 = hitRate(last10, statId, Number(line), side);
  const recentVolume = clamp(48 + volumeEdge * 8 + Number(hit10?.rate || 0.45) * 16);
  const shotPlayMatchup = matchupScore(player, statId, side);
  const opponentWeakness = clamp(50 + (Number(player.opponentDefense?.defRating || 113) - 113) * 3);
  const paceEnvironment = clamp(50 + (average([player.pace, player.opponentDefense?.pace]) - 98) * 4);
  const advancedContext = clamp(
    43 +
      (player.tracking ? 12 : -8) +
      (player.hustle ? 8 : -6) +
      (player.playTypes ? 10 : -8) +
      (propData.dataHealth?.dunksAndThrees?.loaded ? 8 : -3),
  );
  const availabilityPenalty = player.availability?.status === "Questionable" ? 11 : 0;
  const score = clamp(
    roleStability * 0.25 +
      recentVolume * 0.2 +
      shotPlayMatchup * 0.2 +
      opponentWeakness * 0.15 +
      paceEnvironment * 0.1 +
      advancedContext * 0.1 -
      availabilityPenalty,
  );
  const recommendation = score >= 80 ? "Strong Lean" : score >= 65 ? "Lean" : score >= 50 ? "Pass" : "Avoid";
  const confidence = dataConfidence(player);
  const clearance = Math.abs(projection - Number(line));
  const hitText = hit10 ? `${hit10.hits} of his last ${hit10.total}` : "not enough recent games";
  const zone = bestZone(player);
  const play = topPlayType(player);
  const direction = side === "over" ? "above" : "below";
  const goodBad = recommendation === "Strong Lean" || recommendation === "Lean" ? "supports" : "does not strongly support";
  const bottomLine = `The model ${goodBad} ${player.playerName} ${side} ${line} ${stat.label}, projecting ${num(projection)} with a ${num(clearance)} ${stat.short} cushion.`;

  const why = [
    `He has ${side === "over" ? "cleared" : "stayed below"} this line in ${hitText} games.`,
    `His recent ${stat.label.toLowerCase()} average is ${num(recentAvg)}, compared with the entered line of ${line}.`,
    `His minutes have averaged ${num(minutesAvg)} over the last five, which gives the prop ${minutesVolatility <= 5 ? "a stable role base" : "some role volatility to watch"}.`,
    zone ? `His biggest shot area is ${zone.label.toLowerCase()}, and ${player.opponent} allows ${pct(zone.opponentRate)} of opponent attempts from that zone.` : null,
    play ? `His most-used tracked play type is ${play.playType.toLowerCase()}, with ${num(play.poss)} possessions per game.` : null,
  ].filter(Boolean).slice(0, 4);

  const risks = [
    player.availability?.status === "Questionable" ? `He is Questionable: ${player.availability.reason}. That can change minutes or remove him from the slate.` : null,
    minutesVolatility > 5 ? "His minutes have moved around recently, so the projection needs a wider margin." : "A blowout, foul trouble, or matchup adjustment can still cut into minutes.",
    !player.playTypes ? "Play-type data is unavailable for this player, so the model leans more heavily on logs and shot zones." : null,
    propData.dataHealth?.dunksAndThrees?.loaded === false ? "Dunks and Threes impact metrics were not available, so impact context is limited." : null,
  ].filter(Boolean).slice(0, 3);

  return {
    score,
    recommendation,
    bottomLine,
    projection,
    confidence,
    components: { roleStability, recentVolume, shotPlayMatchup, opponentWeakness, paceEnvironment, advancedContext },
    why,
    risks,
    hitRates: hitRates(player, statId, Number(line), side),
  };
}

function hitRates(player, statId, line, side) {
  const logs = player.recentLogs || [];
  return [
    { label: "Last 5", result: hitRate(logs.slice(0, 5), statId, line, side) },
    { label: "Last 10", result: hitRate(logs.slice(0, 10), statId, line, side) },
    { label: "Last 15", result: hitRate(logs.slice(0, 15), statId, line, side) },
    { label: "Season sample", result: hitRate(logs, statId, line, side) },
    { label: "Home", result: hitRate(logs.filter((log) => log.homeAway === "home"), statId, line, side) },
    { label: "Away", result: hitRate(logs.filter((log) => log.homeAway === "away"), statId, line, side) },
  ];
}

function App() {
  const players = propData.players || [];
  const [activePage, setActivePage] = useState("home");
  const [query, setQuery] = useState("");
  const [selectedPlayerId, setSelectedPlayerId] = useState(players[0]?.playerId);
  const [statId, setStatId] = useState("points");
  const selectedPlayer = players.find((player) => player.playerId === selectedPlayerId) || players[0];
  const [line, setLine] = useState(defaultLine(selectedPlayer, "points"));
  const [side, setSide] = useState("over");
  const [graphWindow, setGraphWindow] = useState(10);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [simulationCount, setSimulationCount] = useState(1000);
  const [customSimulationCount, setCustomSimulationCount] = useState("");

  const analysis = useMemo(() => analyzeProp(selectedPlayer, statId, Number(line), side), [selectedPlayer, statId, line, side]);
  const selectedStat = statOptions.find((stat) => stat.id === statId);
  const selectedOdds = oddsForSelection(selectedPlayer, statId);

  const filteredPlayers = useMemo(() => {
    const value = query.toLowerCase();
    return players.filter((player) => `${player.playerName} ${player.team} ${player.opponent}`.toLowerCase().includes(value)).slice(0, 10);
  }, [players, query]);

  const analyticLeans = useMemo(() => {
    return players
      .filter((player) => player.availability?.status === "Available")
      .flatMap((player) =>
        statOptions.slice(0, 5).map((stat) => {
          const market = oddsForSelection(player, stat.id);
          const propLine = market?.consensusLine ?? Number(defaultLine(player, stat.id));
          const result = analyzeProp(player, stat.id, propLine, "over");
          return { player, stat, line: propLine, side: "over", result };
        }),
      )
      .sort((a, b) => b.result.score - a.result.score)
      .slice(0, 8);
  }, [players]);

  const matchupAdvantages = useMemo(() => {
    return players
      .map((player) => ({ player, zone: bestZone(player), play: topPlayType(player) }))
      .filter((item) => item.zone)
      .sort((a, b) => Number(b.zone.score || 0) - Number(a.zone.score || 0))
      .slice(0, 6);
  }, [players]);

  const warnings = useMemo(() => {
    const injuryWarnings = propData.injuryReport?.statuses?.map((item) => `${item.playerName} (${item.team}) is ${item.status}: ${item.reason}`) || [];
    const missing = propData.missingData || [];
    return [...injuryWarnings, ...missing].slice(0, 5);
  }, []);

  function choosePlayer(playerId) {
    const player = players.find((item) => item.playerId === Number(playerId)) || selectedPlayer;
    setSelectedPlayerId(player.playerId);
    setLine(defaultLine(player, statId));
    setHasAnalyzed(false);
  }

  function chooseStat(nextStat) {
    setStatId(nextStat);
    setLine(defaultLine(selectedPlayer, nextStat));
    setHasAnalyzed(false);
  }

  return (
    <div className="app-frame">
      <Sidebar activePage={activePage} setActivePage={setActivePage} />
      <main className="workbench">
        <Header />

        {activePage === "home" && (
          <HomeDashboard
            players={players}
            selectedPlayer={selectedPlayer}
            filteredPlayers={filteredPlayers}
            query={query}
            setQuery={setQuery}
            choosePlayer={choosePlayer}
            setActivePage={setActivePage}
            analyticLeans={analyticLeans}
            matchupAdvantages={matchupAdvantages}
            warnings={warnings}
          />
        )}
        {activePage === "check" && (
          <CheckPropPage
            players={players}
            selectedPlayer={selectedPlayer}
            choosePlayer={choosePlayer}
            statId={statId}
            chooseStat={chooseStat}
            line={line}
            setLine={setLine}
            side={side}
            setSide={setSide}
            analysis={analysis}
            selectedStat={selectedStat}
            hasAnalyzed={hasAnalyzed}
            setHasAnalyzed={setHasAnalyzed}
            selectedOdds={selectedOdds}
            graphWindow={graphWindow}
            setGraphWindow={setGraphWindow}
          />
        )}
        {activePage === "explore" && <ExplorePropsPage leans={analyticLeans} choosePlayer={choosePlayer} setActivePage={setActivePage} />}
        {activePage === "player" && (
          <PlayerResearchPage
            players={players}
            selectedPlayer={selectedPlayer}
            choosePlayer={choosePlayer}
            statId={statId}
            chooseStat={chooseStat}
            line={line}
            side={side}
            graphWindow={graphWindow}
            setGraphWindow={setGraphWindow}
          />
        )}
        {activePage === "matchup" && <MatchupLabPage player={selectedPlayer} statId={statId} />}
        {activePage === "zones" && <ShotZonesPage player={selectedPlayer} />}
        {activePage === "simulator" && (
          <GameSimulatorPage
            players={players}
            selectedPlayer={selectedPlayer}
            choosePlayer={choosePlayer}
            statId={statId}
            chooseStat={chooseStat}
            line={Number(line)}
            side={side}
            analysis={analysis}
            simulationCount={simulationCount}
            setSimulationCount={setSimulationCount}
            customSimulationCount={customSimulationCount}
            setCustomSimulationCount={setCustomSimulationCount}
          />
        )}
        {activePage === "sources" && <DataSourcesPage />}
        {activePage === "backtesting" && <BacktestingPage player={selectedPlayer} statId={statId} line={Number(line)} side={side} />}
      </main>
    </div>
  );
}

function Sidebar({ activePage, setActivePage }) {
  return (
    <aside className="sidebar">
      <div className="brand-mark">
        <span>PF</span>
        <div>
          <strong>PropForge NBA</strong>
          <em>Research dashboard</em>
        </div>
      </div>
      <nav>
        {navItems.map(({ id, label, icon: Icon }) => (
          <button key={id} className={activePage === id ? "active" : ""} onClick={() => setActivePage(id)}>
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="side-status">
        <DataFreshness compact />
      </div>
    </aside>
  );
}

function Header() {
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">Analytics-first NBA prop research</p>
        <h1>PropForge NBA</h1>
      </div>
      <DataFreshness />
    </header>
  );
}

function DataFreshness({ compact = false }) {
  const generated = new Date(propData.generatedAt);
  const ageHours = Math.max(0, (Date.now() - generated.getTime()) / 36e5);
  const isStale = ageHours > 12;
  const health = propData.dataHealth;

  return (
    <div className={`freshness ${isStale ? "stale" : ""} ${compact ? "compact" : ""}`}>
      {isStale ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
      <div>
        <strong>{isStale ? "Data may be stale" : "Data refreshed"}</strong>
        {!compact && <span>{propData.date} · {propData.scheduleSource}</span>}
        <span>{health?.nbaEndpointsLoaded ?? propData.successfulEndpointCount} NBA.com endpoints loaded</span>
        <span>{propData.activeRosterCount} current roster entries</span>
        <span>{liveOdds.configured ? "Odds context connected" : "Odds context unavailable"} · {ageLabel(liveOdds.generatedAt)}</span>
      </div>
    </div>
  );
}

function HomeDashboard({ selectedPlayer, filteredPlayers, query, setQuery, choosePlayer, setActivePage, analyticLeans, matchupAdvantages, warnings }) {
  return (
    <section className="dashboard-grid">
      <div className="hero-panel">
        <div>
          <p className="eyebrow">Next NBA slate</p>
          <h2>Start with the slate, then drill into the prop.</h2>
          <p>Every recommendation is built from roster-validated NBA.com data, recent logs, shot zones, tracking, matchup context, and clearly listed missing data.</p>
        </div>
        <div className="hero-actions">
          <button onClick={() => setActivePage("check")}>Check a prop</button>
          <button className="ghost" onClick={() => setActivePage("sources")}>View data audit</button>
        </div>
      </div>

      <PlayerSearchCard selectedPlayer={selectedPlayer} filteredPlayers={filteredPlayers} query={query} setQuery={setQuery} choosePlayer={choosePlayer} setActivePage={setActivePage} />

      <section className="card slate-panel">
        <SectionTitle icon={CalendarDays} title="Tonight's Games" />
        <div className="slate-list">
          {propData.games.map((game) => <SlateCard key={game.id} game={game} />)}
        </div>
      </section>

      <section className="card leans-panel">
        <SectionTitle icon={Zap} title="Top Strong Analytic Leans" />
        <div className="lean-stack">
          {analyticLeans.slice(0, 3).map((lean) => <LeanCard key={`${lean.player.playerId}-${lean.stat.id}`} lean={lean} choosePlayer={choosePlayer} setActivePage={setActivePage} />)}
        </div>
      </section>

      <section className="card matchup-panel">
        <SectionTitle icon={Crosshair} title="Strongest Matchup Advantages" />
        <div className="compact-stack">
          {matchupAdvantages.slice(0, 3).map(({ player, zone }) => (
            <SignalRow
              key={`${player.playerId}-${zone.id}`}
              title={`${player.playerName}: ${zone.label}`}
              value={zone.badge}
              detail={`${player.opponent} allows ${pct(zone.opponentRate)} of attempts there. ${player.playerName} uses it for ${pct(zone.playerRate)} of his shot diet.`}
            />
          ))}
        </div>
      </section>

      <section className="card warning-panel">
        <SectionTitle icon={AlertTriangle} title="Injury and Data Warnings" />
        <div className="compact-stack">
          {warnings.map((warning) => <SignalRow key={warning} title={warning} value="Flag" detail="This can affect minutes, usage, or confidence." tone="warning" />)}
        </div>
      </section>

      <section className="card mini-chart-panel">
        <SectionTitle icon={LineChart} title={`${selectedPlayer.playerName} Recent Trend`} />
        <HitRateGraph player={selectedPlayer} statId="points" line={Number(defaultLine(selectedPlayer, "points"))} side="over" graphWindow={5} compact />
      </section>
    </section>
  );
}

function PlayerSearchCard({ selectedPlayer, filteredPlayers, query, setQuery, choosePlayer, setActivePage }) {
  return (
    <section className="card search-panel">
      <SectionTitle icon={Search} title="Player Lookup" />
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tonight's slate..." aria-label="Search tonight's slate" />
      <div className="player-list">
        {filteredPlayers.map((player) => (
          <button
            key={player.playerId}
            className={player.playerId === selectedPlayer.playerId ? "active" : ""}
            onClick={() => {
              choosePlayer(player.playerId);
              setActivePage("player");
            }}
          >
            <strong>{player.playerName}</strong>
            <span>{player.team} vs {player.opponent} · {num(player.min)} min · {pct(player.usagePct, 1)} usage</span>
            <ConfidenceBadge confidence={dataConfidence(player)} />
          </button>
        ))}
      </div>
    </section>
  );
}

function CheckPropPage(props) {
  const {
    players,
    selectedPlayer,
    choosePlayer,
    statId,
    chooseStat,
    line,
    setLine,
    side,
    setSide,
    analysis,
    selectedStat,
    hasAnalyzed,
    setHasAnalyzed,
    selectedOdds,
    graphWindow,
    setGraphWindow,
  } = props;

  return (
    <section className="page-stack" data-testid="check-my-prop">
      <div className="workflow-card">
        <SectionTitle icon={Target} title="Check My Prop" />
        <div className="controls-grid">
          <label>Player
            <select value={selectedPlayer.playerId} onChange={(event) => choosePlayer(event.target.value)}>
              {players.map((player) => <option key={player.playerId} value={player.playerId}>{player.playerName} ({player.team})</option>)}
            </select>
          </label>
          <label>Stat
            <select value={statId} onChange={(event) => chooseStat(event.target.value)}>
              {statOptions.map((stat) => <option key={stat.id} value={stat.id}>{stat.label}</option>)}
            </select>
          </label>
          <label>Prop line
            <input type="number" step="0.5" value={line} onChange={(event) => setLine(event.target.value)} />
          </label>
          <div className="side-toggle" aria-label="Choose over or under">
            <button className={side === "over" ? "active" : ""} onClick={() => setSide("over")}>Over</button>
            <button className={side === "under" ? "active" : ""} onClick={() => setSide("under")}>Under</button>
          </div>
          <button className="primary-action" onClick={() => setHasAnalyzed(true)}>Analyze</button>
        </div>
      </div>

      <AdvancedFilterBar />
      <PropResultCard player={selectedPlayer} stat={selectedStat} line={Number(line)} side={side} analysis={analysis} hasAnalyzed={hasAnalyzed} selectedOdds={selectedOdds} />
      <SportsbookLineComparison player={selectedPlayer} stat={selectedStat} market={selectedOdds} projection={analysis.projection} side={side} />

      <div className="two-column">
        <section className="card">
          <SectionTitle icon={LineChart} title="Performance Graph" />
          <GraphToggle graphWindow={graphWindow} setGraphWindow={setGraphWindow} />
          <HitRateGraph player={selectedPlayer} statId={statId} line={Number(line)} side={side} graphWindow={graphWindow} />
        </section>
        <HitRateSection analysis={analysis} />
      </div>

      <div className="two-column">
        <ShotZoneGrid player={selectedPlayer} />
        <MatchupExplanationCard player={selectedPlayer} statId={statId} />
      </div>
    </section>
  );
}

function PropResultCard({ player, stat, line, side, analysis, hasAnalyzed, selectedOdds }) {
  const missing = missingDataFor(player);
  return (
    <section className="result-shell" data-testid="prop-result-card">
      <div className="result-main">
        <div className="result-topline">
          <RecommendationBadge value={hasAnalyzed ? analysis.recommendation : "Ready"} />
          <ConfidenceBadge confidence={analysis.confidence} />
        </div>
        <h2>{player.playerName} {side} {line} {stat.label}</h2>
        <p className="bottom-line">{hasAnalyzed ? analysis.bottomLine : "Enter a line and run the analysis to get a plain-English recommendation."}</p>
        <div className="metric-grid">
          <MetricCard icon={Gauge} label="Projection" value={num(analysis.projection)} detail={`Line ${line} · difference ${num(analysis.projection - line)}`} />
          <MetricCard icon={BarChart3} label="Analytics score" value={`${num(analysis.score, 0)}/100`} detail="No odds or EV in this score" />
          <MetricCard icon={Shield} label="Availability" value={player.availability.status} detail={player.availability.reason} />
          <MetricCard icon={Radio} label="Market context" value={selectedOdds?.consensusLine != null ? num(selectedOdds.consensusLine) : "No line"} detail={selectedOdds ? `${selectedOdds.books.length} books loaded` : liveOdds.message} />
        </div>
        <ScoreBar score={analysis.score} />
      </div>
      <div className="result-details">
        <PlainList title="Why it looks good" items={analysis.why} />
        <PlainList title="Risks" items={analysis.risks} warning />
        <div className="sub-card">
          <h3>Data Used</h3>
          <div className="chip-row">
            {["minutes", "usage", "recent form", "shot zones", "opponent defense", "pace", "tracking", "play types"].map((item) => <span key={item}>{item}</span>)}
            {propData.dataHealth?.dunksAndThrees?.loaded && <span>Dunks and Threes impact</span>}
          </div>
        </div>
        <PlainList title="Missing Data" items={missing} />
      </div>
    </section>
  );
}

function SportsbookLineComparison({ player, stat, market, projection, side }) {
  const rows = sportsbookRows(market, projection);
  const best = bestAvailableLine(rows, side);

  return (
    <section className="card sportsbook-card">
      <div className="sportsbook-head">
        <SectionTitle icon={Radio} title="Sportsbook Line Comparison" />
        <span className="muted">Market context only. These lines do not drive the analytics recommendation.</span>
      </div>
      {!rows.length ? (
        <div className="empty-state">Odds unavailable for {player.playerName} {stat.label}. No sportsbook lines were invented.</div>
      ) : (
        <>
          <div className="source-grid market-summary-grid">
            <DataSourceHealthCard title="Best Available Line" value={best ? `${best.sportsbook} ${num(best.line)}` : "Unavailable"} detail={best ? `${side.toUpperCase()} context · projection diff ${num(projection - best.line)}` : "No valid book row"} status="loaded" />
            <DataSourceHealthCard title="Market Consensus" value={num(market.consensusLine)} detail={`${market.books.length} books · average line only as context`} status="loaded" />
            <DataSourceHealthCard title="Line Range" value={marketRange(market)} detail="Lowest to highest available line" status="loaded" />
            <DataSourceHealthCard title="Line Movement" value={market.lineMove == null ? "No history" : num(market.lineMove)} detail={market.previousConsensusLine == null ? "Need multiple odds snapshots" : `Previous consensus ${num(market.previousConsensusLine)}`} status={market.lineMove == null ? "warning" : "loaded"} />
          </div>
          <h3 className="table-caption">Projection vs Each Book</h3>
          <div className="book-table">
            <div className="book-row header">
              <span>Sportsbook</span>
              <span>Line</span>
              <span>Over odds</span>
              <span>Under odds</span>
              <span>Projection vs line</span>
              <span>Last updated</span>
            </div>
            {rows.map((row) => (
              <div className="book-row" key={`${row.sportsbook}-${row.line}-${row.overOdds}-${row.underOdds}`}>
                <strong>{row.sportsbook}</strong>
                <span>{num(row.line)}</span>
                <span>{formatAmerican(row.overOdds)}</span>
                <span>{formatAmerican(row.underOdds)}</span>
                <span className={row.projectionDiff >= 0 ? "positive" : "negative"}>{num(row.projectionDiff)}</span>
                <span>{ageLabel(row.lastUpdated)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ExplorePropsPage({ leans, choosePlayer, setActivePage }) {
  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Analytics-only rankings</p>
          <h2>Explore Props</h2>
          <p>No sportsbook EV, no implied probability, and no odds-based sorting. Lines are only context when available.</p>
        </div>
      </div>
      <AdvancedFilterBar />
      <div className="lean-grid">
        {leans.map((lean) => <LeanCard key={`${lean.player.playerId}-${lean.stat.id}-${lean.line}`} lean={lean} choosePlayer={choosePlayer} setActivePage={setActivePage} large />)}
      </div>
    </section>
  );
}

function PlayerResearchPage({ players, selectedPlayer, choosePlayer, statId, chooseStat, line, side, graphWindow, setGraphWindow }) {
  const stat = statOptions.find((option) => option.id === statId);
  const logs = selectedPlayer.recentLogs || [];
  const averages = [5, 10, 15].map((window) => ({ label: `Last ${window}`, value: average(logs.slice(0, window).map((log) => statValue(log, statId))) }));
  averages.push({ label: "Season sample", value: average(logs.map((log) => statValue(log, statId))) });

  return (
    <section className="page-stack">
      <div className="workflow-card">
        <SectionTitle icon={UserRound} title="Player Research" />
        <div className="controls-grid compact-controls">
          <label>Player
            <select value={selectedPlayer.playerId} onChange={(event) => choosePlayer(event.target.value)}>
              {players.map((player) => <option key={player.playerId} value={player.playerId}>{player.playerName} ({player.team})</option>)}
            </select>
          </label>
          <label>Stat
            <select value={statId} onChange={(event) => chooseStat(event.target.value)}>
              {statOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      <section className="player-research-grid">
        <div className="player-profile-card">
          <div>
            <span className="team-chip">{selectedPlayer.team} vs {selectedPlayer.opponent}</span>
            <h2>{selectedPlayer.playerName}</h2>
            <p>{num(selectedPlayer.min)} season minutes · {pct(selectedPlayer.usagePct, 1)} usage · {selectedPlayer.availability.status}</p>
          </div>
          <ConfidenceBadge confidence={dataConfidence(selectedPlayer)} />
          <div className="metric-grid">
            <MetricCard icon={Clock3} label="Minutes L5" value={num(average(logs.slice(0, 5).map((log) => log.min)))} detail="Recent role" />
            <MetricCard icon={Activity} label="Usage L5" value={pct(average(logs.slice(0, 5).map((log) => log.usagePct)), 1)} detail="Recent role" />
            <MetricCard icon={Target} label={`${stat.short} L10`} value={num(average(logs.slice(0, 10).map((log) => statValue(log, statId))))} detail="Recent volume" />
          </div>
        </div>
        <section className="card">
          <SectionTitle icon={BarChart3} title="Averages" />
          <div className="hit-stack">
            {averages.map((row) => <HitRow key={row.label} label={row.label} value={num(row.value)} detail={`${stat.label} average`} />)}
          </div>
        </section>
      </section>

      <div className="two-column">
        <section className="card">
          <SectionTitle icon={LineChart} title={`${stat.label} Trend`} />
          <GraphToggle graphWindow={graphWindow} setGraphWindow={setGraphWindow} />
          <HitRateGraph player={selectedPlayer} statId={statId} line={Number(line)} side={side} graphWindow={graphWindow} />
        </section>
        <TrackingProfile player={selectedPlayer} />
      </div>
      <ShotZoneGrid player={selectedPlayer} />
    </section>
  );
}

function MatchupLabPage({ player, statId }) {
  const zone = bestZone(player);
  const play = topPlayType(player);
  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Plain-English matchup breakdown</p>
          <h2>{player.playerName} vs {player.opponent}</h2>
          <p>Built to explain the matchup, not to bury the pick in abbreviations.</p>
        </div>
        <ConfidenceBadge confidence={dataConfidence(player)} />
      </div>
      <MatchupExplanationCard player={player} statId={statId} />
      <div className="matchup-lab-grid">
        <MatchMetric title="Shot-zone fit" value={zone?.badge || "Neutral"} detail={`${zone?.label || "Shot zone"} is the closest offensive/defensive overlap.`} />
        <MatchMetric title="Pace fit" value={num(average([player.pace, player.opponentDefense?.pace]))} detail="Higher pace can create more chances." />
        <MatchMetric title="Rebounding fit" value={num(player.tracking?.Rebounding?.rebChances)} detail="Tracked rebound chances per game when available." />
        <MatchMetric title="Assist environment" value={num(player.tracking?.Passing?.potentialAst)} detail="Potential assists from NBA tracking when available." />
        <MatchMetric title="Player impact metrics" value={propData.dataHealth?.dunksAndThrees?.loaded ? "Loaded" : "Unavailable"} detail="Dunks and Threes data was unavailable from the current pipeline." />
        <MatchMetric title="Primary play type" value={play?.playType || "Unavailable"} detail={play ? `${num(play.poss)} possessions per game · ${pct(play.percentile, 0)} percentile` : "NBA.com play-type row not found for this player."} />
      </div>
    </section>
  );
}

function ShotZonesPage({ player }) {
  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Shot-zone matchup</p>
          <h2>{player.playerName} shot diet vs {player.opponent}</h2>
          <p>Each zone compares where the player attacks with what the opponent tends to allow.</p>
        </div>
      </div>
      <ShotZoneGrid player={player} />
    </section>
  );
}

function GameSimulatorPage({
  players,
  selectedPlayer,
  choosePlayer,
  statId,
  chooseStat,
  line,
  side,
  analysis,
  simulationCount,
  setSimulationCount,
  customSimulationCount,
  setCustomSimulationCount,
}) {
  const [hasRun, setHasRun] = useState(false);
  const game = simulationResults.games?.[0];
  const simPlayer = simulationResults.players?.[String(selectedPlayer.playerId)];
  const stat = statOptions.find((option) => option.id === statId);
  const statSummary = simPlayer?.stats?.[statId];
  const requestedCount = customSimulationCount ? Number(customSimulationCount) : simulationCount;
  const market = oddsForSelection(selectedPlayer, statId);
  const rows = statSummary?.sportsbookLines || sportsbookRows(market, analysis.projection);
  const csvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(playerSimulationCsv(simPlayer))}`;

  return (
    <section className="page-stack simulator-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Probabilistic game simulation</p>
          <h2>Game Simulator</h2>
          <p>Runs thousands of possible game paths and shows distributions, percentiles, histograms, and prop probabilities. These are estimates, not guarantees.</p>
        </div>
        <ConfidenceBadge confidence={{ label: `${simulationResults.dataConfidence} simulation data confidence`, level: simulationResults.dataConfidence === "Medium" ? "medium" : "low" }} />
      </div>

      <section className="workflow-card">
        <SectionTitle icon={Activity} title="Simulation Controls" />
        <div className="controls-grid simulator-controls">
          <label>Game
            <select value={game?.gameId || ""} onChange={() => {}}>
              {simulationResults.games?.map((item) => <option key={item.gameId} value={item.gameId}>{item.label}</option>)}
            </select>
          </label>
          <label>Player
            <select value={selectedPlayer.playerId} onChange={(event) => choosePlayer(event.target.value)}>
              {players.map((player) => <option key={player.playerId} value={player.playerId}>{player.playerName} ({player.team})</option>)}
            </select>
          </label>
          <label>Stat
            <select value={statId} onChange={(event) => chooseStat(event.target.value)}>
              {statOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label>Simulations
            <select value={simulationCount} onChange={(event) => setSimulationCount(Number(event.target.value))}>
              {[100, 500, 1000, 5000].map((count) => <option key={count} value={count}>{count.toLocaleString()}</option>)}
            </select>
          </label>
          <label>Custom
            <input value={customSimulationCount} onChange={(event) => setCustomSimulationCount(event.target.value)} placeholder="Optional" />
          </label>
          <button className="primary-action" onClick={() => setHasRun(true)}>Run Simulation</button>
        </div>
        {requestedCount !== simulationResults.simulations && (
          <p className="muted">Showing the latest local simulation file with {simulationResults.simulations.toLocaleString()} runs. Regenerate with <code>python3 simulation_engine.py --sims {requestedCount || 1000}</code> to store that exact count locally.</p>
        )}
      </section>

      <div className="source-grid">
        <DataSourceHealthCard title="Simulation Runs" value={hasRun ? simulationResults.simulations.toLocaleString() : "Ready"} detail={`Generated ${ageLabel(simulationResults.generatedAt)} by ${simulationResults.engine}`} status="loaded" />
        <DataSourceHealthCard title="Slate Validation" value={simulationResults.validation?.realSlate ? "Passed" : "Check"} detail="Uses current app slate players and game IDs." status={simulationResults.validation?.realSlate ? "loaded" : "warning"} />
        <DataSourceHealthCard title="Odds Status" value={simulationResults.validation?.oddsCurrent ? "Loaded" : "Unavailable"} detail="Sportsbook rows shown as context, not EV." status={simulationResults.validation?.oddsCurrent ? "loaded" : "warning"} />
        <DataSourceHealthCard title="Missing Inputs" value={simulationResults.missingFeatures?.length || 0} detail={simulationResults.missingFeatures?.[0] || "None"} status={simulationResults.missingFeatures?.length ? "warning" : "loaded"} />
      </div>

      {game && (
        <section className="card">
          <SectionTitle icon={BarChart3} title="Projected Team Score Distribution" />
          <div className="team-sim-grid">
            {Object.entries(game.teamDistributions).map(([team, dist]) => <TeamDistributionCard key={team} team={team} dist={dist} />)}
          </div>
        </section>
      )}

      <div className="two-column">
        <section className="card">
          <SectionTitle icon={UserRound} title={`${selectedPlayer.playerName} ${stat.label} Distribution`} />
          {statSummary ? (
            <>
              <div className="distribution-metrics">
                <MatchMetric title="Mean" value={num(statSummary.mean)} detail="Average simulated result" />
                <MatchMetric title="Median" value={num(statSummary.median)} detail="Middle result" />
                <MatchMetric title="25th / 75th" value={`${num(statSummary.p25)} / ${num(statSummary.p75)}`} detail="Main outcome band" />
                <MatchMetric title="90th percentile" value={num(statSummary.p90)} detail="Ceiling range" />
                <MatchMetric title={`Over ${line}`} value={pct(probabilityForLine(statSummary, line, "over"), 1)} detail={`Under ${pct(probabilityForLine(statSummary, line, "under"), 1)}`} />
                <MatchMetric title="Volatility" value={statSummary.volatility} detail={`Common range ${statSummary.mostCommonRange}`} />
              </div>
              <Histogram summary={statSummary} />
            </>
          ) : (
            <div className="empty-state">Simulation output is unavailable for this player/stat. No simulated values were invented.</div>
          )}
        </section>
        <section className="card">
          <SectionTitle icon={Target} title="Selected Prop Simulation Readout" />
          <div className="sim-readout">
            <RecommendationBadge value={analysis.recommendation} />
            <p><strong>Model projection:</strong> {num(analysis.projection)}</p>
            <p><strong>Simulation mean:</strong> {num(statSummary?.mean)}</p>
            <p><strong>Simulation median:</strong> {num(statSummary?.median)}</p>
            <p><strong>Probability over {line}:</strong> {pct(probabilityForLine(statSummary, line, "over"), 1)}</p>
            <p><strong>Probability under {line}:</strong> {pct(probabilityForLine(statSummary, line, "under"), 1)}</p>
          </div>
          <PlainList title="Main drivers" items={simPlayer?.drivers || []} />
          <PlainList title="Risks" items={simPlayer?.risks || []} warning />
        </section>
      </div>

      <section className="card">
        <div className="sportsbook-head">
          <SectionTitle icon={Radio} title="Simulation vs Sportsbook Lines" />
          <a className="export-link" download={`${selectedPlayer.playerName}-${statId}-simulation.csv`} href={csvHref}><Download size={15} />Export CSV</a>
        </div>
        <SimulationSportsbookTable rows={rows} statSummary={statSummary} projection={analysis.projection} />
      </section>

      <section className="card">
        <SectionTitle icon={Database} title="Simulated Box Score Samples" />
        <div className="sample-grid">
          {(game?.sampleBoxScores || []).slice(0, 3).map((sample) => <SampleBoxScore key={sample.simulation} sample={sample} />)}
        </div>
      </section>
    </section>
  );
}

function TeamDistributionCard({ team, dist }) {
  return (
    <article className="team-dist-card">
      <div>
        <strong>{team}</strong>
        <span>Projected score {num(dist.projectedFinalScore)}</span>
      </div>
      <div className="distribution-metrics compact">
        <MatchMetric title="Possessions" value={num(dist.possessions.mean)} detail={`${num(dist.possessions.p25)}-${num(dist.possessions.p75)}`} />
        <MatchMetric title="FGA" value={num(dist.fga.mean)} detail="Team attempts" />
        <MatchMetric title="3PA" value={num(dist["3pa"].mean)} detail="Team threes" />
        <MatchMetric title="FTA" value={num(dist.fta.mean)} detail="Free throws" />
        <MatchMetric title="Rebounds" value={num(dist.rebounds.mean)} detail="Team total" />
        <MatchMetric title="Assists" value={num(dist.assists.mean)} detail="Team total" />
        <MatchMetric title="Turnovers" value={num(dist.turnovers.mean)} detail="Team total" />
      </div>
      <Histogram summary={dist.score} />
    </article>
  );
}

function Histogram({ summary }) {
  const maxCount = Math.max(...(summary?.histogram || []).map((row) => row.count), 1);
  return (
    <div className="histogram">
      {(summary?.histogram || []).map((row) => (
        <div key={row.range} className="hist-row">
          <span>{row.range}</span>
          <i style={{ width: `${(row.count / maxCount) * 100}%` }} />
          <em>{row.count}</em>
        </div>
      ))}
    </div>
  );
}

function probabilityForLine(summary, line, side) {
  if (!summary || !Number.isFinite(Number(line))) return null;
  if (summary.probabilityOver != null && side === "over") return summary.probabilityOver;
  if (summary.probabilityUnder != null && side === "under") return summary.probabilityUnder;
  if (!summary.mean || !summary.p25 || !summary.p75) return null;
  const sd = Math.max(1, (summary.p75 - summary.p25) / 1.35);
  const z = (line - summary.mean) / sd;
  const over = 1 / (1 + Math.exp(1.7 * z));
  return side === "over" ? over : 1 - over;
}

function SimulationSportsbookTable({ rows, statSummary, projection }) {
  if (!rows?.length) return <div className="empty-state">Odds unavailable. No sportsbook lines were invented.</div>;
  return (
    <div className="book-table">
      <div className="book-row header simulation">
        <span>Sportsbook</span>
        <span>Line</span>
        <span>Over / Under</span>
        <span>Projection diff</span>
        <span>Sim over</span>
        <span>Sim under</span>
      </div>
      {rows.map((row) => {
        const overProb = row.probabilityOver ?? probabilityForLine(statSummary, row.line, "over");
        const underProb = row.probabilityUnder ?? probabilityForLine(statSummary, row.line, "under");
        return (
          <div className="book-row simulation" key={`${row.sportsbook}-${row.line}-${row.overOdds}-${row.underOdds}`}>
            <strong>{row.sportsbook}</strong>
            <span>{num(row.line)}</span>
            <span>{formatAmerican(row.overOdds)} / {formatAmerican(row.underOdds)}</span>
            <span className={projection - row.line >= 0 ? "positive" : "negative"}>{num(projection - row.line)}</span>
            <span>{pct(overProb, 1)}</span>
            <span>{pct(underProb, 1)}</span>
          </div>
        );
      })}
    </div>
  );
}

function SampleBoxScore({ sample }) {
  const topPlayers = [...(sample.players || [])].sort((a, b) => b.points - a.points).slice(0, 6);
  return (
    <article className="sample-card">
      <div>
        <strong>Simulation {sample.simulation}</strong>
        <span>{sample.awayTeam.points} - {sample.homeTeam.points}</span>
      </div>
      <div className="sample-player-list">
        {topPlayers.map((player) => (
          <p key={`${sample.simulation}-${player.playerId}`}>
            <strong>{player.playerName}</strong>
            <span>{player.points} PTS · {player.rebounds} REB · {player.assists} AST · {player.minutes} MIN</span>
          </p>
        ))}
      </div>
    </article>
  );
}

function playerSimulationCsv(simPlayer) {
  if (!simPlayer) return "stat,mean,median,p25,p75,p90,volatility\n";
  const rows = [["stat", "mean", "median", "p25", "p75", "p90", "volatility"]];
  for (const [stat, summary] of Object.entries(simPlayer.stats || {})) {
    rows.push([stat, summary.mean, summary.median, summary.p25, summary.p75, summary.p90, summary.volatility]);
  }
  return rows.map((row) => row.join(",")).join("\n");
}

function DataSourcesPage() {
  const health = propData.dataHealth || {};
  const loaded = health.loadedEndpoints || [];
  const failed = health.failedEndpoints || [];
  return (
    <section className="page-stack" data-testid="data-sources-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Data audit</p>
          <h2>What is real, fresh, and missing</h2>
          <p>This page is intentionally explicit so stale or missing data cannot hide inside the model output.</p>
        </div>
      </div>
      <div className="source-grid">
        <DataSourceHealthCard title="NBA.com Endpoints Loaded" value={health.nbaEndpointsLoaded ?? propData.successfulEndpointCount} detail={`${health.rowsLoaded || "Unknown"} rows loaded`} status="loaded" />
        <DataSourceHealthCard title="Dunks and Threes" value={health.dunksAndThrees?.loaded ? "Loaded" : "Unavailable"} detail={health.dunksAndThrees?.message || "Dunks and Threes data was unavailable from the current pipeline."} status={health.dunksAndThrees?.loaded ? "loaded" : "warning"} />
        <DataSourceHealthCard title="Roster Gate" value={propData.activeRosterCount} detail="Players must be on the current NBA Stats roster." status="loaded" />
        <DataSourceHealthCard title="Odds Context" value={liveOdds.configured ? "Connected" : "Unavailable"} detail={liveOdds.message} status={liveOdds.configured ? "loaded" : "warning"} />
      </div>
      <div className="two-column">
        <section className="card">
          <SectionTitle icon={Database} title="Loaded Sources" />
          <div className="endpoint-list">
            {loaded.slice(0, 24).map((endpoint) => <EndpointRow key={`${endpoint.seasonType}-${endpoint.name}`} endpoint={endpoint} />)}
          </div>
        </section>
        <section className="card warning-card">
          <SectionTitle icon={AlertTriangle} title="Failed or Missing Sources" />
          <div className="endpoint-list">
            {failed.map((endpoint) => <EndpointRow key={`${endpoint.seasonType || "external"}-${endpoint.name}`} endpoint={endpoint} warning />)}
          </div>
        </section>
      </div>
      <div className="two-column">
        <PlainList title="Features Affecting Scoring" items={health.scoringFeatures || []} />
        <PlainList title="Validation Rules" items={[
          "No sample players or fake game IDs are displayed.",
          "Players must be on the next NBA.com slate.",
          "Opponents come from the NBA.com schedule.",
          "Players not on the current roster are excluded.",
          "Out players are excluded; Questionable players are flagged and penalized.",
          "Missing advanced data is shown instead of guessed.",
        ]} />
      </div>
    </section>
  );
}

function BacktestingPage({ player, statId, line, side }) {
  const rows = hitRates(player, statId, line, side);
  return (
    <section className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Historical support</p>
          <h2>{player.playerName} hit-rate backtest</h2>
          <p>This is a simple slate-player backtest from available NBA.com game logs. Similar defensive profile backtesting is listed as missing until that grouping is built.</p>
        </div>
      </div>
      <section className="card">
        <SectionTitle icon={Activity} title={`${side.toUpperCase()} ${line} ${statOptions.find((stat) => stat.id === statId)?.label}`} />
        <div className="hit-stack wide">
          {rows.map(({ label, result }) => <HitRateRow key={label} label={label} result={result} />)}
        </div>
      </section>
    </section>
  );
}

function SectionTitle({ icon: Icon, title }) {
  return (
    <div className="section-title">
      <Icon size={18} />
      <h3>{title}</h3>
    </div>
  );
}

function SlateCard({ game }) {
  return (
    <article className="slate-card">
      <div>
        <strong>{game.label}</strong>
        <span>{game.away} at {game.home}</span>
      </div>
      <div>
        <em>{game.time}</em>
        <span>{game.series}</span>
      </div>
      <small>{game.venue} · NBA.com game ID {game.id}</small>
    </article>
  );
}

function LeanCard({ lean, choosePlayer, setActivePage, large = false }) {
  return (
    <button
      className={`lean-card ${large ? "large" : ""}`}
      onClick={() => {
        choosePlayer(lean.player.playerId);
        setActivePage("check");
      }}
    >
      <div className="lean-top">
        <strong>{lean.player.playerName}</strong>
        <RecommendationBadge value={lean.result.recommendation} />
      </div>
      <p>{lean.side.toUpperCase()} {lean.line} {lean.stat.label}</p>
      <span>{lean.result.bottomLine}</span>
      <ScoreBar score={lean.result.score} compact />
    </button>
  );
}

function SignalRow({ title, value, detail, tone = "default" }) {
  return (
    <article className={`signal-row ${tone}`}>
      <div>
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
      <span>{value}</span>
    </article>
  );
}

function RecommendationBadge({ value }) {
  return <span className={`badge rec ${String(value).toLowerCase().replaceAll(" ", "-")}`}>{value}</span>;
}

function ConfidenceBadge({ confidence }) {
  return <span className={`badge confidence ${confidence.level}`}>{confidence.label}</span>;
}

function MetricCard({ icon: Icon, label, value, detail }) {
  return (
    <div className="metric-card">
      <Icon size={17} />
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{detail}</em>
    </div>
  );
}

function ScoreBar({ score, compact = false }) {
  return (
    <div className={`score-bar ${compact ? "compact" : ""}`}>
      <div>
        <span>Analytics score</span>
        <strong>{num(score, 0)}/100</strong>
      </div>
      <i style={{ width: `${clamp(score)}%` }} />
    </div>
  );
}

function PlainList({ title, items, warning = false }) {
  return (
    <section className={`sub-card ${warning ? "warning-card" : ""}`}>
      <h3>{title}</h3>
      <ul>
        {(items.length ? items : ["Unavailable from the current pipeline."]).map((item) => <li key={item}>{item}</li>)}
      </ul>
    </section>
  );
}

function AdvancedFilterBar() {
  return (
    <div className="filter-bar">
      <Filter size={16} />
      {filters.map((filter) => <button key={filter}>{filter}</button>)}
    </div>
  );
}

function GraphToggle({ graphWindow, setGraphWindow }) {
  return (
    <div className="graph-toggle">
      {graphWindows.map((window) => (
        <button key={window.id} className={graphWindow === window.id ? "active" : ""} onClick={() => setGraphWindow(window.id)}>
          {window.label}
        </button>
      ))}
    </div>
  );
}

function HitRateGraph({ player, statId, line, side, graphWindow, compact = false }) {
  const logs = graphWindow === "season" ? player.recentLogs || [] : (player.recentLogs || []).slice(0, graphWindow);
  const sorted = [...logs].reverse();
  const maxValue = Math.max(line || 0, ...sorted.map((log) => statValue(log, statId)), 1);
  const lineTop = clamp(100 - ((line || 0) / maxValue) * 100, 0, 96);

  return (
    <div className={`hit-graph ${compact ? "compact" : ""}`} style={{ "--line-top": `${lineTop}%` }}>
      <span className="line-marker">Line {line}</span>
      {sorted.map((log) => {
        const value = statValue(log, statId);
        const hit = side === "over" ? value > line : value < line;
        return (
          <div className="bar-wrap" key={log.gameId} title={`${log.matchup}: ${value} · ${num(log.min)} min · usage ${pct(log.usagePct, 1)} · pace ${num(log.pace)}`}>
            <span className={`bar ${hit ? "hit" : "miss"}`} style={{ height: `${Math.max(6, (value / maxValue) * 100)}%` }} />
            <em>{log.opponent}</em>
          </div>
        );
      })}
    </div>
  );
}

function HitRateSection({ analysis }) {
  return (
    <section className="card">
      <SectionTitle icon={Gauge} title="Hit Rates" />
      <div className="hit-stack">
        {analysis.hitRates.map(({ label, result }) => <HitRateRow key={label} label={label} result={result} />)}
        <HitRow label="Similar defensive profile" value="Unavailable" detail="Not connected in current pipeline" />
      </div>
    </section>
  );
}

function HitRateRow({ label, result }) {
  return <HitRow label={label} value={result ? pct(result.rate) : "Unavailable"} detail={result ? `${result.hits}/${result.total}` : "Not enough data"} />;
}

function HitRow({ label, value, detail }) {
  return (
    <div className="hit-row">
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{detail}</em>
    </div>
  );
}

function MatchupExplanationCard({ player, statId }) {
  const zone = bestZone(player);
  const play = topPlayType(player);
  const result = zone?.badge === "Bad" ? "Unfavorable" : zone?.badge || "Neutral";
  const statLabel = statOptions.find((option) => option.id === statId)?.label.toLowerCase();

  return (
    <section className="card matchup-explanation">
      <SectionTitle icon={Crosshair} title="Advanced Matchup" />
      <p><strong>Player Strength:</strong> High {zone?.strength || "recent role"}.</p>
      <p><strong>Opponent Weakness:</strong> {player.opponent} allows {pct(zone?.opponentRate)} of opponent attempts from {zone?.label.toLowerCase() || "the relevant area"}.</p>
      <p><strong>Matchup Result:</strong> <span className={`badge matchup ${result.toLowerCase()}`}>{result}</span></p>
      <p><strong>Plain English:</strong> This matters because the player's main {statLabel} path lines up with what the opponent tends to allow.</p>
      <p><strong>Play Type:</strong> {play ? `${play.playType} is available in the NBA.com play-type layer.` : "Play type data is unavailable for this player from the current NBA.com pipeline."}</p>
    </section>
  );
}

function ShotZoneGrid({ player }) {
  return (
    <section className="card">
      <SectionTitle icon={Layers} title="Shot Zone Matchup" />
      <div className="shot-zone-grid">
        {zoneRows(player).map((zone) => (
          <article className="zone-card" key={zone.id}>
            <div className="zone-head">
              <h3>{zone.label}</h3>
              <span className={`badge zone ${zone.badge.toLowerCase()}`}>{zone.badge}</span>
            </div>
            <dl>
              <dt>Player attempt rate</dt><dd>{pct(zone.playerRate)}</dd>
              <dt>Player efficiency</dt><dd>{pct(zone.playerEfficiency, 1)}</dd>
              <dt>Opponent attempts allowed</dt><dd>{pct(zone.opponentRate)}</dd>
              <dt>Opponent efficiency allowed</dt><dd>{pct(zone.opponentEfficiency, 1)}</dd>
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

function TrackingProfile({ player }) {
  const play = topPlayType(player);
  return (
    <section className="card">
      <SectionTitle icon={Activity} title="Tracking Profile" />
      <div className="tracking-grid">
        <MatchMetric title="Drives" value={num(player.tracking?.Drives?.drives)} detail="Drives per game" />
        <MatchMetric title="Potential assists" value={num(player.tracking?.Passing?.potentialAst)} detail="NBA tracking" />
        <MatchMetric title="Rebound chances" value={num(player.tracking?.Rebounding?.rebChances)} detail="NBA tracking" />
        <MatchMetric title="Deflections" value={num(player.hustle?.deflections)} detail="Hustle data" />
        <MatchMetric title="Primary play type" value={play?.playType || "Unavailable"} detail={play ? `${num(play.poss)} poss/g · ${pct(play.percentile, 0)} percentile` : "Unavailable"} />
      </div>
      {!player.playTypes && <p className="muted">Play type data is unavailable from the current NBA.com pipeline.</p>}
    </section>
  );
}

function MatchMetric({ title, value, detail }) {
  return (
    <div className="match-metric">
      <span>{title}</span>
      <strong>{value}</strong>
      <em>{detail}</em>
    </div>
  );
}

function DataSourceHealthCard({ title, value, detail, status }) {
  return (
    <article className={`source-card ${status}`}>
      <span>{title}</span>
      <strong>{value}</strong>
      <p>{detail}</p>
    </article>
  );
}

function EndpointRow({ endpoint, warning = false }) {
  return (
    <div className={`endpoint-row ${warning ? "warning" : ""}`}>
      <span>{endpoint.name}</span>
      <strong>{endpoint.rows} rows</strong>
      <em>{endpoint.endpoint || endpoint.status}</em>
      {endpoint.reason && <p>{endpoint.reason}</p>}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
