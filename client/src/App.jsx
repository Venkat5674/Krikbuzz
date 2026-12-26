import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Radio,
  Trophy,
  MessageSquare,
  Sparkles,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Database,
} from 'lucide-react';
import {
  getStoredAuth,
  saveStoredAuth,
  clearStoredAuth,
  fetchMatches,
  fetchMatchBalls,
  fetchLeaderboard,
  fetchChatHistory,
  fetchLivePulse,
  simulateMatch,
  wakeBackend,
} from './services/api.js';
import { useMatchSocket } from './hooks/useMatchSocket.js';
import { BLOG_ARTICLES } from './data/cricketContent.js';
import Navbar from './components/Navbar.jsx';
import AuthModal from './components/AuthModal.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import HeroCarousel from './components/HeroCarousel.jsx';
import MatchesStrip from './components/MatchesStrip.jsx';
import LiveGamePulse from './components/LiveGamePulse.jsx';
import InningsSummaryCard from './components/InningsSummaryCard.jsx';
import BallFeed from './components/BallFeed.jsx';
import PredictionsPanel from './components/PredictionsPanel.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import FanChat from './components/FanChat.jsx';
import PlayersSpotlight from './components/PlayersSpotlight.jsx';
import ArticlesSection, { ArticleModal } from './components/ArticlesSection.jsx';
import AskMatchDrawer, { AskMatchContent } from './components/AskMatchDrawer.jsx';

const MATCH_ID = 'demo';

const CENTRE_TABS = [
  { id: 'feed', label: 'Live Feed', Icon: Radio },
  { id: 'predict', label: 'Predict', Icon: Trophy },
  { id: 'chat', label: 'Fan Chat', Icon: MessageSquare },
  { id: 'ask', label: 'Ask AI', Icon: Sparkles },
];

function mergeBallsBySeq(existing, incoming) {
  const bySeq = new Map();
  for (const ball of existing) {
    if (typeof ball?.seq === 'number') {
      bySeq.set(ball.seq, ball);
    }
  }
  for (const ball of incoming) {
    if (typeof ball?.seq === 'number') {
      const prev = bySeq.get(ball.seq);
      bySeq.set(ball.seq, prev ? { ...prev, ...ball } : ball);
    }
  }
  return Array.from(bySeq.values()).sort((a, b) => b.seq - a.seq);
}

function deriveTopStats(balls = []) {
  const batters = new Map();
  const bowlers = new Map();

  for (const b of balls) {
    if (b.batter) {
      const prev = batters.get(b.batter) || { name: b.batter, runs: 0, balls: 0 };
      prev.runs += Number(b.runs || 0);
      if (b.extraType !== 'wide') prev.balls += 1;
      batters.set(b.batter, prev);
    }
    if (b.bowler) {
      const prev = bowlers.get(b.bowler) || { name: b.bowler, wickets: 0, runs: 0, legalBalls: 0 };
      const extraRuns = b.extraType === 'wide' || b.extraType === 'noball' ? Number(b.extraRuns || 0) : 0;
      prev.runs += Number(b.runs || 0) + extraRuns;
      if (b.isLegal) prev.legalBalls += 1;
      if (b.isWicket) prev.wickets += 1;
      bowlers.set(b.bowler, prev);
    }
  }

  const topBatter = Array.from(batters.values()).sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topBowler =
    Array.from(bowlers.values()).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] || null;

  return { topBatter, topBowler };
}

export default function App() {
  const initialAuth = useMemo(() => getStoredAuth(), []);
  const [token, setToken] = useState(initialAuth.token);
  const [user, setUser] = useState(initialAuth.user);

  const [match, setMatch] = useState(null);
  const [scorecard, setScorecard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [lastOverScored, setLastOverScored] = useState(null);

  const [loadingMatch, setLoadingMatch] = useState(true);
  const [matchError, setMatchError] = useState('');
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState('');
  const [loadingChat, setLoadingChat] = useState(true);

  const [simLoading, setSimLoading] = useState(false);
  const [bannerError, setBannerError] = useState('');

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [askDrawerOpen, setAskDrawerOpen] = useState(false);
  const [activeArticleId, setActiveArticleId] = useState(null);
  const [activeTab, setActiveTab] = useState('feed');

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('krikbuzz_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [livePulse, setLivePulse] = useState(null);
  const [loadingPulse, setLoadingPulse] = useState(true);
  const [refreshingPulse, setRefreshingPulse] = useState(false);
  const [pulseError, setPulseError] = useState('');
  const [inningsSummary, setInningsSummary] = useState(null);
  const [dismissedSummaryKey, setDismissedSummaryKey] = useState('');

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#000000' : '#FFFFFF');
    }
    try {
      localStorage.setItem('krikbuzz_theme', theme);
    } catch {
      // Ignore storage errors.
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const activeArticle = useMemo(
    () => BLOG_ARTICLES.find((item) => item.id === activeArticleId) || null,
    [activeArticleId]
  );

  const { topBatter, topBowler } = useMemo(() => deriveTopStats(balls), [balls]);

  const handleAuthSuccess = useCallback((nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    saveStoredAuth(nextToken, nextUser);
    setBannerError('');
  }, []);

  const handleLogout = useCallback(() => {
    setToken('');
    setUser(null);
    clearStoredAuth();
  }, []);

  const appendChatMessage = useCallback((msg) => {
    if (!msg) return;
    setChatMessages((prev) => {
      const id = msg.id || msg._id;
      const fallbackKey = `${msg.userName || 'Fan'}-${msg.createdAt || ''}-${msg.text || ''}`;
      if (
        prev.some((m) => {
          const existingId = m.id || m._id;
          if (id && existingId) return existingId === id;
          return `${m.userName || 'Fan'}-${m.createdAt || ''}-${m.text || ''}` === fallbackKey;
        })
      ) {
        return prev;
      }
      return [...prev, msg];
    });
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const data = await fetchLeaderboard(MATCH_ID);
      if (Array.isArray(data?.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
      setLeaderboardError('');
    } catch (err) {
      setLeaderboardError(err.message || 'Could not refresh leaderboard.');
    } finally {
      setLoadingLeaderboard(false);
    }
  }, []);

  const handleBallEvent = useCallback((payload) => {
    const incomingBall = payload?.ball;
    if (!incomingBall) return;

    setBalls((prev) => mergeBallsBySeq(prev, [incomingBall]));

    if (payload.scorecard) {
      setScorecard(payload.scorecard);
    }

    setMatch((prev) => {
      const base = prev || { matchId: MATCH_ID, title: 'IND vs AUS — Live T5 Demo', teamA: 'IND', teamB: 'AUS' };
      return {
        ...base,
        currentInnings: incomingBall.innings || payload.scorecard?.currentInnings || base.currentInnings,
        currentOver: incomingBall.over || base.currentOver,
        lastSeq: Math.max(base.lastSeq || 0, payload.seq || incomingBall.seq || 0),
        status:
          payload.status ||
          (incomingBall.innings === 1 && incomingBall.isLegal && incomingBall.ballInOver === 6 && incomingBall.over >= 5
            ? 'innings_break'
            : 'live'),
      };
    });
  }, []);

  const handleCommentaryEvent = useCallback((payload) => {
    const { seq, text } = payload || {};
    if (typeof seq !== 'number' || !text) return;
    setBalls((prev) => prev.map((b) => (b.seq === seq ? { ...b, commentary: text } : b)));
  }, []);

  const handleChatEvent = useCallback(
    (payload) => {
      if (payload?.message) {
        appendChatMessage(payload.message);
      }
    },
    [appendChatMessage]
  );

  const handleLeaderboardEvent = useCallback((payload) => {
    if (Array.isArray(payload?.leaderboard)) {
      setLeaderboard(payload.leaderboard);
    }
    if (typeof payload?.over === 'number') {
      setLastOverScored({
        innings: payload.innings || 1,
        over: payload.over,
        actualRuns: payload.actualRuns ?? 0,
        actualBucket: payload.actualBucket || '',
      });
    }
  }, []);

  const handleLivePulseEvent = useCallback((payload) => {
    if (payload?.pulse) {
      setLivePulse(payload.pulse);
      setPulseError('');
      setLoadingPulse(false);
    }
  }, []);

  const handleInningsSummaryEvent = useCallback((payload) => {
    if (Array.isArray(payload?.highlights) && payload.highlights.length > 0) {
      setInningsSummary({
        innings: payload.innings || 1,
        title: payload.title || `Innings ${payload.innings || 1} Summary`,
        highlights: payload.highlights,
        source: payload.source || 'stats',
        createdAt: payload.createdAt || payload.updatedAt || new Date().toISOString(),
      });
      setDismissedSummaryKey('');
    }
  }, []);

  const refreshLivePulse = useCallback(async ({ manual = false } = {}) => {
    if (manual) {
      setRefreshingPulse(true);
    } else {
      setLoadingPulse(true);
    }
    try {
      const data = await fetchLivePulse(MATCH_ID);
      if (data?.pulse) {
        setLivePulse(data.pulse);
      }
      setPulseError('');
    } catch (err) {
      setPulseError(err.message || 'Could not load live game updates.');
    } finally {
      setLoadingPulse(false);
      setRefreshingPulse(false);
    }
  }, []);

  const { status: wsStatus, syncSeq, resetSeq, reconnectNow } = useMatchSocket({
    matchId: MATCH_ID,
    initialSeq: 0,
    onBall: handleBallEvent,
    onCommentary: handleCommentaryEvent,
    onChat: handleChatEvent,
    onLeaderboard: handleLeaderboardEvent,
    onLivePulse: handleLivePulseEvent,
    onInningsSummary: handleInningsSummaryEvent,
  });

  const bootstrapMatch = useCallback(async () => {
    setLoadingMatch(true);
    setMatchError('');
    try {
      const [matchesData, ballsData] = await Promise.all([
        fetchMatches(),
        fetchMatchBalls(MATCH_ID, 0),
      ]);

      const demoMatch =
        matchesData?.matches?.find((m) => m.matchId === MATCH_ID) ||
        matchesData?.matches?.[0] ||
        null;

      if (demoMatch) {
        setMatch(demoMatch);
        if (demoMatch.scorecard) {
          setScorecard(demoMatch.scorecard);
        }
        if (Array.isArray(demoMatch.inningsSummaries) && demoMatch.inningsSummaries.length > 0) {
          setInningsSummary(demoMatch.inningsSummaries[demoMatch.inningsSummaries.length - 1]);
        }
      }

      const loadedBalls = Array.isArray(ballsData?.balls) ? ballsData.balls : [];
      if (loadedBalls.length > 0) {
        setBalls((prev) => mergeBallsBySeq(prev, loadedBalls));
        const maxSeq = loadedBalls.reduce((max, b) => Math.max(max, b.seq || 0), 0);
        syncSeq(maxSeq);
      }
    } catch (err) {
      setMatchError(err.message || 'Could not load live match data.');
    } finally {
      setLoadingMatch(false);
    }
  }, [syncSeq]);

  useEffect(() => {
    void wakeBackend();
    void bootstrapMatch();
    void refreshLeaderboard();
    void refreshLivePulse();

    let cancelled = false;
    fetchChatHistory(MATCH_ID)
      .then((history) => {
        if (!cancelled && history.length > 0) {
          setChatMessages((prev) => {
            const ids = new Set(prev.map((m) => m.id || m._id).filter(Boolean));
            const merged = [...prev];
            for (const msg of history) {
              const id = msg.id || msg._id;
              if (!id || !ids.has(id)) {
                merged.push(msg);
              }
            }
            return merged;
          });
        }
      })
      .catch(() => {
        // Chat will still stream live via WebSocket.
      })
      .finally(() => {
        if (!cancelled) setLoadingChat(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bootstrapMatch, refreshLeaderboard, refreshLivePulse]);

  async function handleStepBall() {
    if (!token || user?.role !== 'admin') return;
    setSimLoading(true);
    setBannerError('');
    try {
      const result = await simulateMatch(MATCH_ID, 'step', token);
      if (result?.ball) {
        handleBallEvent(result);
        syncSeq(result.seq);
      }
    } catch (err) {
      setBannerError(err.message || 'Failed to simulate delivery.');
    } finally {
      setSimLoading(false);
    }
  }

  async function handleResetMatch() {
    if (!token || user?.role !== 'admin') return;
    setSimLoading(true);
    setBannerError('');
    try {
      const result = await simulateMatch(MATCH_ID, 'reset', token);
      if (result?.match) {
        setMatch(result.match);
        setScorecard({ currentInnings: 1, runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: '0.00', extras: 0, innings: {} });
        setBalls([]);
        setLastOverScored(null);
        setInningsSummary(null);
        setDismissedSummaryKey('');
        resetSeq(result.match.lastSeq || 0);
      }
    } catch (err) {
      setBannerError(err.message || 'Failed to reset match.');
    } finally {
      setSimLoading(false);
    }
  }

  function selectCentreTab(tabId) {
    setActiveTab(tabId);
    document.getElementById('match-centre')?.scrollIntoView({ behavior: 'smooth' });
  }

  const latestBall = balls[0] || null;
  const activeInnings = scorecard?.currentInnings || match?.currentInnings || 1;

  return (
    <div id="top" className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-black dark:text-zinc-100 transition-colors">
      <Navbar
        wsStatus={wsStatus}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
        onStepBall={handleStepBall}
        onResetMatch={handleResetMatch}
        simLoading={simLoading}
        activeTab={activeTab}
        onSelectTab={selectCentreTab}
      />

      {/* Connection / API alert strip (shown only on real errors) */}
      {(bannerError || wsStatus === 'disconnected') && (
        <div className="mx-auto max-w-[1440px] px-4 pt-3 sm:px-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                {bannerError || 'Live WebSocket disconnected. Reconnecting automatically...'}
              </span>
            </span>
            {wsStatus === 'disconnected' && (
              <button
                type="button"
                onClick={reconnectNow}
                className="inline-flex items-center gap-1 rounded-md border border-amber-400 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-400/40 dark:text-amber-200 dark:hover:bg-amber-400/15 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Reconnect
              </button>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pb-24 pt-4 sm:px-6 lg:space-y-8 lg:pb-12 lg:pt-6">
        {/* 1. Hero Image Carousel */}
        <HeroCarousel
          onJumpToLive={() => selectCentreTab('feed')}
          onReadArticle={(id) => setActiveArticleId(id)}
        />

        {/* 2. Live Match Scoreboard directly below the Carousel (responsive across all viewports) */}
        <Scoreboard
          match={match}
          scorecard={scorecard}
          latestBall={latestBall}
          recentBalls={balls}
          wsStatus={wsStatus}
          loading={loadingMatch}
        />

        {/* 3. Current Live & Upcoming International Matches with Country Flags */}
        <MatchesStrip
          liveScorecard={scorecard}
          liveMatch={match}
          onSelectLiveMatch={() => selectCentreTab('feed')}
        />

        {/* 4. Interactive Match Centre Workspace (Tabbed pages for Feed, Predict, Chat, Ask AI) */}
        <section id="match-centre" aria-label="Live match centre" className="scroll-mt-20 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
                Live Match Centre
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Real-time ball stream, over predictions, fan chat, and grounded match Q&amp;A
              </p>
            </div>

            {/* Segmented Workspace Tabs (desktop & tablet; mobile also has bottom bar) */}
            <div
              role="tablist"
              aria-label="Match centre pages"
              className="hidden items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs sm:inline-flex dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
            >
              {CENTRE_TABS.map(({ id, label, Icon }) => {
                const selected = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selected
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* G2: Dismissible AI Innings Summary Card */}
          {inningsSummary &&
            dismissedSummaryKey !==
              `${inningsSummary.innings}:${inningsSummary.createdAt || inningsSummary.updatedAt || ''}` && (
              <InningsSummaryCard
                summary={inningsSummary}
                onDismiss={() =>
                  setDismissedSummaryKey(
                    `${inningsSummary.innings}:${inningsSummary.createdAt || inningsSummary.updatedAt || ''}`
                  )
                }
              />
            )}

          {/* VIEW: Live Feed */}
          {activeTab === 'feed' && (
            <div className="space-y-5">
              <LiveGamePulse
                pulse={livePulse}
                loading={loadingPulse}
                refreshing={refreshingPulse}
                error={pulseError}
                onRefresh={() => void refreshLivePulse({ manual: true })}
              />

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-7 xl:col-span-8">
                  <BallFeed balls={balls} loading={loadingMatch} error={matchError} />
                </div>

                <div className="space-y-5 lg:col-span-5 xl:col-span-4">
                  <PredictionsPanel
                    match={match}
                    balls={balls}
                    user={user}
                    token={token}
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onPredictionSubmitted={refreshLeaderboard}
                    lastOverScored={lastOverScored}
                  />
                  <Leaderboard
                    entries={leaderboard}
                    loading={loadingLeaderboard}
                    error={leaderboardError}
                    currentUserId={user?.id}
                  />
                </div>
              </div>
            </div>
          )}

          {/* VIEW: Predict & Leaderboard (full spacious page) */}
          {activeTab === 'predict' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              <div className="space-y-5 lg:col-span-5">
                <PredictionsPanel
                  match={match}
                  balls={balls}
                  user={user}
                  token={token}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onPredictionSubmitted={refreshLeaderboard}
                  lastOverScored={lastOverScored}
                  expanded
                />

                <section
                  aria-label="Prediction scoring rules"
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">How scoring works</h3>
                  <ul className="mt-3 space-y-2.5 text-xs text-slate-600 dark:text-zinc-400">
                    <li className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <span>Exact bucket match (e.g. predicted 6–10, scored 8)</span>
                      <span className="shrink-0 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">+10 pts</span>
                    </li>
                    <li className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <span>Adjacent bucket (one tier away)</span>
                      <span className="shrink-0 font-mono font-bold text-blue-700 dark:text-sky-400 tabular-nums">+3 pts</span>
                    </li>
                    <li className="flex items-start justify-between gap-4">
                      <span>Locks automatically on the first ball of the over</span>
                      <span className="shrink-0 font-mono text-slate-500 dark:text-zinc-500">Fair play</span>
                    </li>
                  </ul>
                </section>
              </div>

              <div className="lg:col-span-7">
                <Leaderboard
                  entries={leaderboard}
                  loading={loadingLeaderboard}
                  error={leaderboardError}
                  currentUserId={user?.id}
                  expanded
                />
              </div>
            </div>
          )}

          {/* VIEW: Fan Chat (full spacious page) */}
          {activeTab === 'chat' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-8">
                <FanChat
                  matchId={MATCH_ID}
                  messages={chatMessages}
                  user={user}
                  token={token}
                  loading={loadingChat}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  onMessageSent={appendChatMessage}
                  expanded
                />
              </div>

              <aside className="space-y-5 lg:col-span-4">
                <section
                  aria-label="Current crease snapshot"
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Talking points</h3>
                  <dl className="mt-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <dt className="text-slate-500 dark:text-zinc-400">Current score</dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0} ({scorecard?.overs ?? '0.0'})
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <dt className="text-slate-500 dark:text-zinc-400">Deliveries streamed</dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {balls.length}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-zinc-400">Latest matchup</dt>
                      <dd className="truncate font-semibold text-slate-800 dark:text-zinc-200">
                        {latestBall ? `${latestBall.bowler} to ${latestBall.batter}` : 'Waiting for toss'}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section
                  aria-label="Chat guidelines"
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
                >
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-100">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Community guidelines</span>
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                    <li>Keep banter respectful — slurs, harassment, and spam links are blocked automatically.</li>
                    <li>Rate limit is 5 messages every 10 seconds to keep the feed readable during big moments.</li>
                    <li>Messages sync in real time across every connected viewer.</li>
                  </ul>
                </section>
              </aside>
            </div>
          )}

          {/* VIEW: Ask AI (full spacious page) */}
          {activeTab === 'ask' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none">
                <AskMatchContent
                  matchId={MATCH_ID}
                  user={user}
                  token={token}
                  onRequireAuth={() => setAuthModalOpen(true)}
                  showHeader
                  expanded
                />
              </div>

              <aside className="space-y-5 lg:col-span-4">
                <section
                  aria-label="Grounded match snapshot"
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
                >
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-100">
                    <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Grounded match data</span>
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                    Ask AI answers exclusively from these live computed figures.
                  </p>

                  <dl className="mt-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <dt className="text-slate-500 dark:text-zinc-400">Score</dt>
                      <dd className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0} ({scorecard?.overs ?? '0.0'} ov)
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <dt className="text-slate-500 dark:text-zinc-400">Run rate</dt>
                      <dd className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {scorecard?.runRate ?? '0.00'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 dark:border-zinc-900">
                      <dt className="text-slate-500 dark:text-zinc-400">Top scorer</dt>
                      <dd className="truncate font-semibold text-slate-900 dark:text-zinc-100">
                        {topBatter ? `${topBatter.name} (${topBatter.runs})` : '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-zinc-400">Best bowler</dt>
                      <dd className="truncate font-semibold text-slate-900 dark:text-zinc-100">
                        {topBowler ? `${topBowler.name} (${topBowler.wickets}/${topBowler.runs})` : '—'}
                      </dd>
                    </div>
                  </dl>
                </section>
              </aside>
            </div>
          )}
        </section>

        {/* 5. Live Crease Duel & Players Spotlight */}
        <PlayersSpotlight
          balls={balls}
          latestBall={latestBall}
          currentInnings={activeInnings}
        />

        {/* 6. Recent Blogs & Match Articles */}
        <ArticlesSection onOpenArticle={(id) => setActiveArticleId(id)} />
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-white pb-20 lg:pb-0 dark:border-zinc-800 dark:bg-black">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 dark:text-zinc-400 sm:flex-row sm:px-6">
          <p className="font-semibold text-slate-900 dark:text-zinc-200">Krikbuzz Live</p>
          <p>Real-time match centre · December 2026 international coverage</p>
        </div>
      </footer>

      {/* Desktop floating quick Ask AI button (hidden while already on Ask AI tab or drawer open) */}
      {!askDrawerOpen && activeTab !== 'ask' && (
        <button
          type="button"
          onClick={() => setAskDrawerOpen(true)}
          aria-label="Open Ask the Match AI assistant"
          className="fixed bottom-6 right-6 z-30 hidden h-12 items-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white shadow-lg shadow-emerald-900/20 transition-transform hover:scale-[1.02] hover:bg-emerald-500 active:scale-[0.98] dark:bg-emerald-500 dark:text-black dark:shadow-emerald-950/60 dark:hover:bg-emerald-400 lg:inline-flex cursor-pointer"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Ask AI</span>
        </button>
      )}

      {/* Mobile Fixed Bottom Navigation (< 640px) */}
      <nav
        aria-label="Match centre pages"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-black/95 sm:hidden"
      >
        {CENTRE_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectCentreTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Slide-over Ask Match Drawer */}
      <AskMatchDrawer
        isOpen={askDrawerOpen}
        onClose={() => setAskDrawerOpen(false)}
        matchId={MATCH_ID}
        user={user}
        token={token}
        onRequireAuth={() => setAuthModalOpen(true)}
      />

      {/* Article Reader Modal */}
      <ArticleModal article={activeArticle} onClose={() => setActiveArticleId(null)} />

      {/* Login / Signup Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}
