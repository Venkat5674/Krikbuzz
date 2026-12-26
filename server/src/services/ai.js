import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

const COMMENTARY_TIMEOUT_MS = 4000;
const MODERATION_TIMEOUT_MS = 4000;
const QA_TIMEOUT_MS = 12000;

// Fast deterministic pre-check for obvious profanity, slurs, threats, and spam links.
const LOCAL_ABUSE_PATTERNS = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|dickhead|motherfucker|cunt|whore|slut)\b/i,
  /\b(nigger|nigga|faggot|retard|kike|chink|spic|paki)\b/i,
  /\b(kill yourself|kys|i will kill you|die bitch|bomb threat)\b/i,
  /(https?:\/\/\S+|www\.\S+|t\.me\/\S+|bit\.ly\/\S+)/i,
];

let cachedClient = null;
let cachedKey = '';
let rejectedApiKey = '';
let commentaryCooldownUntil = 0;

function extractErrorText(error) {
  const parts = [];
  if (error?.body !== undefined && error?.body !== null) {
    parts.push(typeof error.body === 'string' ? error.body : JSON.stringify(error.body));
  }
  if (error?.message) {
    parts.push(String(error.message));
  }
  if (error?.error?.message) {
    parts.push(String(error.error.message));
  }
  return parts.join(' ').trim() || String(error || 'Unknown error');
}

function isInvalidKeyError(error) {
  const text = extractErrorText(error);
  const status = error?.status ?? error?.statusCode;
  return (
    text.includes('API_KEY_INVALID') ||
    text.includes('API key not valid') ||
    text.includes('API key expired') ||
    text.includes('PERMISSION_DENIED') ||
    status === 401 ||
    status === 403
  );
}

function handleAiError(error, scopeLabel) {
  if (isInvalidKeyError(error)) {
    if (rejectedApiKey !== env.geminiApiKey) {
      rejectedApiKey = env.geminiApiKey;
      console.warn(
        `[ai] GEMINI_API_KEY rejected — switching ${scopeLabel} (and other AI features) to built-in fallbacks until a valid key is set.`
      );
    }
    return;
  }
  const summary = formatAiError(error);
  if (summary.startsWith('429')) {
    commentaryCooldownUntil = Date.now() + 25_000;
  }
  console.warn(`[ai] ${scopeLabel} fallback (${summary})`);
}

function formatAiError(error) {
  const status = error?.status ?? error?.statusCode;
  const fullText = extractErrorText(error);

  if (status === 429 || fullText.includes('429') || fullText.includes('RESOURCE_EXHAUSTED')) {
    return '429 Free Tier RPM limit reached — using template fallback';
  }
  if (status === 503 || fullText.includes('503') || fullText.includes('UNAVAILABLE')) {
    return '503 Gemini service temporarily busy — using fallback';
  }

  let readable = String(error?.message || error || 'Unknown error');
  if (error?.body && typeof error.body === 'string') {
    try {
      const parsed = JSON.parse(error.body);
      const first = Array.isArray(parsed) ? parsed[0] : parsed;
      if (first?.error?.message) {
        readable = `${status ? `${status} ` : ''}${first.error.message}`;
      }
    } catch {
      readable = error.body;
    }
  }

  return readable.length > 140 ? `${readable.slice(0, 140)}...` : readable;
}

function hasUsableApiKey() {
  const key = env.geminiApiKey.trim();
  if (!key || key.startsWith('your-') || key === 'placeholder') {
    return false;
  }
  if (rejectedApiKey && rejectedApiKey === env.geminiApiKey) {
    return false;
  }
  return true;
}

function getGenAIClient() {
  if (!hasUsableApiKey()) {
    return null;
  }
  if (!cachedClient || cachedKey !== env.geminiApiKey) {
    cachedKey = env.geminiApiKey;
    cachedClient = new GoogleGenAI({
      apiKey: cachedKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

async function withTimeout(promise, timeoutMs, label) {
  let timer = null;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function buildTemplateCommentary(ball) {
  const overLabel = `${Math.max(0, (ball.over || 1) - 1)}.${ball.ballInOver || 1}`;
  if (ball.isWicket) {
    return `${overLabel}: WICKET! ${ball.bowler} removes ${ball.batter} (${ball.dismissalType || 'out'})!`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: Wide delivery from ${ball.bowler}, extra run gifted to the batting side.`;
  }
  if (ball.extraType === 'noball') {
    return `${overLabel}: No-ball by ${ball.bowler} and ${ball.batter} collects ${ball.totalRuns} runs!`;
  }
  if (ball.runs === 6) {
    return `${overLabel}: MASSIVE SIX! ${ball.batter} launches ${ball.bowler} over the ropes!`;
  }
  if (ball.runs === 4) {
    return `${overLabel}: CRACKING FOUR! ${ball.batter} threads the gap off ${ball.bowler}!`;
  }
  if (ball.runs === 0) {
    return `${overLabel}: Dot ball — ${ball.bowler} keeps ${ball.batter} quiet.`;
  }
  return `${overLabel}: ${ball.batter} rotates strike off ${ball.bowler} for ${ball.runs}.`;
}

/**
 * Generates concise 1-line delivery commentary via Gemini Flash-Lite.
 * Falls back cleanly to a deterministic template on missing key, timeout > 4s, or 429.
 */
export async function generateBallCommentary(ball) {
  const client = getGenAIClient();
  if (!client || Date.now() < commentaryCooldownUntil) {
    return buildTemplateCommentary(ball);
  }

  const deliveryFacts = {
    over: ball.over,
    ballInOver: ball.ballInOver,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.runs,
    extraRuns: ball.extraRuns || 0,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType || 'none',
    isLegal: Boolean(ball.isLegal),
    isWicket: Boolean(ball.isWicket),
    dismissalType: ball.dismissalType || null,
  };

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.geminiModelFast,
        contents: JSON.stringify(deliveryFacts),
        config: {
          systemInstruction:
            'You are a crisp T20 cricket commentator. Write exactly ONE energetic sentence (max 18 words) describing ONLY the provided delivery JSON. Never invent players, scores, or match history not in the JSON.',
          temperature: 0.4,
          maxOutputTokens: 150,
        },
      }),
      COMMENTARY_TIMEOUT_MS,
      'Gemini commentary'
    );

    const text = response?.text?.trim();
    return text || buildTemplateCommentary(ball);
  } catch (error) {
    handleAiError(error, 'Commentary');
    return buildTemplateCommentary(ball);
  }
}

export function checkLocalModeration(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }
  for (const pattern of LOCAL_ABUSE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message blocked by moderation policy (abusive language or spam link)',
      };
    }
  }
  return { allowed: true, reason: 'ok' };
}

/**
 * Moderates fan chat using fast local pre-checks followed by Gemini Flash-Lite JSON classification.
 * Returns { allowed: boolean, reason: string }.
 */
export async function moderateChatMessage(text) {
  const localResult = checkLocalModeration(text);
  if (!localResult.allowed) {
    return localResult;
  }

  const client = getGenAIClient();
  if (!client) {
    return localResult;
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.geminiModelFast,
        contents: `Classify this fan chat message:\n${JSON.stringify({ text })}`,
        config: {
          systemInstruction:
            'You are a sports chat moderator. Block hate speech, slurs, harassment, threats, spam links, or explicit abuse. Friendly cricket banter and cheering are ALLOWED. Respond with strict JSON: {"allowed": true|false, "reason": "..."}.',
          responseMimeType: 'application/json',
          temperature: 0,
          maxOutputTokens: 150,
        },
      }),
      MODERATION_TIMEOUT_MS,
      'Gemini moderation'
    );

    const raw = (response?.text || '').trim().replace(/^```json\s*|\s*```$/g, '');
    const parsed = JSON.parse(raw);

    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason: parsed.reason || (parsed.allowed ? 'ok' : 'Flagged by AI moderation'),
      };
    }

    return { allowed: true, reason: 'ok' };
  } catch (error) {
    // On LLM timeout, 429, or invalid key, fail open only because local profanity pre-check already passed.
    handleAiError(error, 'Moderation');
    return localResult;
  }
}

function buildDeterministicQaFallback(question, statsSnapshot) {
  const q = String(question || '').toLowerCase();
  const sc = statsSnapshot.scorecard;

  if (/\b(top scorer|most runs|highest runs|leading scorer|best batter)\b/.test(q)) {
    if (!statsSnapshot.topScorer) {
      return 'No deliveries have been recorded yet in this match, so there is no top scorer available.';
    }
    const top = statsSnapshot.topScorer;
    return `${top.name} is the top scorer with ${top.runs} runs off ${top.ballsFaced} balls (SR ${top.strikeRate}) in innings ${top.innings}.`;
  }

  if (/\b(score|scorecard|run rate|overs|wickets|runs)\b/.test(q)) {
    return `${statsSnapshot.title} is currently ${sc.runs}/${sc.wickets} in ${sc.overs} overs (Innings ${sc.currentInnings}, Run Rate ${sc.runRate}).`;
  }

  if (/\b(bowler|bowling|economy|wickets taken)\b/.test(q)) {
    if (!statsSnapshot.bowlers?.length) {
      return 'No bowling figures are available yet because no deliveries have been recorded.';
    }
    const lead = statsSnapshot.bowlers[0];
    return `${lead.name} has the best bowling figures so far with ${lead.wickets} wicket(s) for ${lead.runsConceded} runs in ${lead.overs} overs (Econ ${lead.economy}).`;
  }

  return 'I cannot answer that question from the available match data. The live match snapshot only contains recorded scores, overs, run rate, batter stats, bowler figures, and phase totals.';
}

/**
 * Answers fan questions strictly grounded in the deterministic MongoDB statsSnapshot.
 * Refuses any question the snapshot cannot answer without fabricating data.
 */
export async function answerMatchQuestion(question, statsSnapshot) {
  const client = getGenAIClient();
  if (!client) {
    return buildDeterministicQaFallback(question, statsSnapshot);
  }

  try {
    const promptPayload = JSON.stringify({
      question,
      MATCH_DATA: statsSnapshot,
    });

    const qaConfig = {
      systemInstruction:
        "You are Krikbuzz Live's match analyst. Answer the user's question STRICTLY using ONLY the provided MATCH_DATA JSON snapshot. NEVER invent, estimate, or extrapolate any number, player, or event. If MATCH_DATA does not contain enough information to answer the question, explicitly refuse by stating that the available match data does not support answering it.",
      temperature: 0.1,
      maxOutputTokens: 512,
    };

    if (!env.geminiModelQa.includes('lite')) {
      qaConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    const response = await withTimeout(
      client.models.generateContent({
        model: env.geminiModelQa,
        contents: promptPayload,
        config: qaConfig,
      }),
      QA_TIMEOUT_MS,
      'Gemini Q&A'
    );

    const answer = response?.text?.trim();
    return answer || buildDeterministicQaFallback(question, statsSnapshot);
  } catch (error) {
    handleAiError(error, 'Q&A');
    return buildDeterministicQaFallback(question, statsSnapshot);
  }
}

export function buildLivePulseFromSnapshot(statsSnapshot, recentBalls = []) {
  const sc = statsSnapshot?.scorecard || { runs: 0, wickets: 0, overs: '0.0', runRate: '0.00', currentInnings: 1 };
  const teams = statsSnapshot?.teams?.length >= 2 ? statsSnapshot.teams : ['IND', 'AUS'];
  const battingTeam = sc.currentInnings === 1 ? teams[0] : teams[1];
  const latest = recentBalls[recentBalls.length - 1] || null;
  const lastSixRuns = recentBalls.slice(-6).reduce((sum, b) => sum + Number(b.totalRuns ?? b.runs ?? 0), 0);
  const lastSixWickets = recentBalls.slice(-6).filter((b) => b.isWicket).length;
  const boundaries = recentBalls.slice(-6).filter((b) => b.runs === 4 || b.runs === 6).length;

  let headline = `${battingTeam} are ${sc.runs}/${sc.wickets} after ${sc.overs} overs (RR ${sc.runRate})`;
  if (!latest) {
    headline = `${statsSnapshot?.title || 'Live Match'} is ready for the opening delivery`;
  } else if (latest.isWicket) {
    headline = `Wicket! ${latest.bowler} strikes to remove ${latest.batter} — ${battingTeam} ${sc.runs}/${sc.wickets}`;
  } else if (latest.runs === 6) {
    headline = `Massive six by ${latest.batter}! ${battingTeam} surge to ${sc.runs}/${sc.wickets} (${sc.overs} ov)`;
  } else if (latest.runs === 4) {
    headline = `Boundary for ${latest.batter}! ${battingTeam} move to ${sc.runs}/${sc.wickets} at ${sc.runRate} RPO`;
  }

  const updates = [];
  if (recentBalls.length > 0) {
    updates.push({
      label: 'Recent Momentum',
      text: `${lastSixRuns} runs${boundaries > 0 ? ` (${boundaries} boundar${boundaries === 1 ? 'y' : 'ies'})` : ''} and ${lastSixWickets} wicket${lastSixWickets === 1 ? '' : 's'} from the last ${Math.min(6, recentBalls.length)} deliveries.`,
    });
  } else {
    updates.push({
      label: 'Recent Momentum',
      text: 'Waiting for the first delivery to compute scoring tempo and phase splits.',
    });
  }

  if (statsSnapshot?.topScorer) {
    const top = statsSnapshot.topScorer;
    updates.push({
      label: 'Top Batter',
      text: `${top.name} leads with ${top.runs} runs off ${top.ballsFaced} balls (SR ${top.strikeRate}).`,
    });
  } else {
    updates.push({
      label: 'Top Batter',
      text: 'Batting leaders will appear as soon as the first ball is bowled.',
    });
  }

  if (statsSnapshot?.bowlers?.length > 0) {
    const bw = statsSnapshot.bowlers[0];
    updates.push({
      label: 'Lead Bowler',
      text: `${bw.name} holds figures of ${bw.wickets}/${bw.runsConceded} in ${bw.overs} overs (Econ ${bw.economy}).`,
    });
  } else {
    updates.push({
      label: 'Lead Bowler',
      text: 'Bowling figures update automatically after each legal delivery.',
    });
  }

  return {
    headline,
    summary: latest
      ? `Latest ball (${Math.max(0, (latest.over || 1) - 1)}.${latest.ballInOver || 1}): ${latest.commentary || `${latest.batter} scored ${latest.totalRuns ?? latest.runs ?? 0} off ${latest.bowler}.`}`
      : 'Live match stream connected. Updates refresh automatically as deliveries arrive.',
    updates,
    source: 'stats',
    model: 'live-stats',
    notice: 'Live Gemini updates require a valid GEMINI_API_KEY in Settings > Secrets. Showing real-time computed match pulse.',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Generates a structured live game pulse update using the Gemini Interactions API (`gemini-helium`).
 * Returns honest source metadata and never invents numbers outside MATCH_DATA.
 */
export async function generateLiveGamePulse(statsSnapshot, recentBalls = []) {
  const client = getGenAIClient();
  if (!client) {
    return buildLivePulseFromSnapshot(statsSnapshot, recentBalls);
  }

  const compactRecent = recentBalls.slice(-8).map((b) => ({
    seq: b.seq,
    over: `${Math.max(0, (b.over || 1) - 1)}.${b.ballInOver || 1}`,
    batter: b.batter,
    bowler: b.bowler,
    runs: b.runs,
    totalRuns: b.totalRuns,
    extraType: b.extraType || 'none',
    isWicket: Boolean(b.isWicket),
  }));

  try {
    const configuredModel = String(env.geminiModelQa || '').trim();
    const isModernModel =
      configuredModel.startsWith('gemini-helium') ||
      configuredModel.startsWith('gemini-4-') ||
      configuredModel.startsWith('gemini-3.5-flash-lite');
    const pulseModel = isModernModel ? configuredModel : 'gemini-helium';

    const interaction = await withTimeout(
      client.interactions.create({
        model: pulseModel,
        store: false,
        system_instruction:
          'You are Krikbuzz Live broadcast desk AI. Write concise, exciting, strictly factual live match updates using ONLY the provided MATCH_DATA and RECENT_BALLS JSON. Never invent players, venues, or numbers. Return JSON matching the schema with a punchy headline (max 14 words), 1-sentence summary, and exactly 3 short updates.',
        input: JSON.stringify({
          MATCH_DATA: statsSnapshot,
          RECENT_BALLS: compactRecent,
        }),
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: { type: 'string' },
              summary: { type: 'string' },
              updates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    text: { type: 'string' },
                  },
                  required: ['label', 'text'],
                },
              },
            },
            required: ['headline', 'summary', 'updates'],
          },
        },
      }),
      QA_TIMEOUT_MS,
      'Gemini live pulse'
    );

    const raw = (interaction?.output_text || '').trim().replace(/^```json\s*|\s*```$/g, '');
    const parsed = JSON.parse(raw);

    if (parsed?.headline && Array.isArray(parsed?.updates) && parsed.updates.length > 0) {
      return {
        headline: String(parsed.headline),
        summary: String(parsed.summary || ''),
        updates: parsed.updates.slice(0, 3).map((u) => ({
          label: String(u.label || 'Live Update'),
          text: String(u.text || ''),
        })),
        source: 'gemini',
        model: pulseModel,
        notice: null,
        updatedAt: new Date().toISOString(),
      };
    }

    return buildLivePulseFromSnapshot(statsSnapshot, recentBalls);
  } catch (error) {
    handleAiError(error, 'Live Pulse');
    return buildLivePulseFromSnapshot(statsSnapshot, recentBalls);
  }
}

export function buildInningsSummaryFallback(snapshot, fallbackInnings) {
  // Accept either the dedicated single-innings snapshot (G2) or the full match stats snapshot.
  const isDedicated =
    snapshot &&
    typeof snapshot.runs === 'number' &&
    snapshot.boundaries &&
    !snapshot.scorecard;

  const innings = Number(fallbackInnings ?? snapshot?.innings ?? 1);
  const battingTeam = isDedicated
    ? snapshot.battingTeam || (innings === 1 ? 'IND' : 'AUS')
    : (snapshot?.teams?.[innings === 1 ? 0 : 1] || (innings === 1 ? 'IND' : 'AUS'));
  const bowlingTeam = isDedicated
    ? snapshot.bowlingTeam || (innings === 1 ? 'AUS' : 'IND')
    : (snapshot?.teams?.[innings === 1 ? 1 : 0] || (innings === 1 ? 'AUS' : 'IND'));

  const sc = isDedicated
    ? snapshot
    : snapshot?.scorecard?.innings?.[innings] || snapshot?.scorecard || {
        runs: 0,
        wickets: 0,
        overs: '0.0',
        runRate: '0.00',
        extras: 0,
      };

  const topBatter = isDedicated
    ? snapshot.topBatter
    : (snapshot?.batters || []).find((b) => b.innings === innings) || snapshot?.topScorer || null;
  const topBowler = isDedicated
    ? snapshot.topBowler
    : (snapshot?.bowlers || []).find((b) => b.innings === innings) || snapshot?.bowlers?.[0] || null;

  const boundaries = isDedicated
    ? snapshot.boundaries
    : { fours: 0, sixes: 0, total: 0 };

  const createdAt = new Date().toISOString();

  const highlights = [
    `${battingTeam} finished innings ${innings} at ${sc.runs}/${sc.wickets} in ${sc.overs} overs (RR ${sc.runRate}) with ${boundaries.total} boundaries (${boundaries.fours}x4, ${boundaries.sixes}x6).`,
    topBatter
      ? `${topBatter.name} led the batting with ${topBatter.runs} off ${topBatter.ballsFaced} balls (SR ${topBatter.strikeRate}).`
      : `Batting contributions were shared across the ${battingTeam} lineup.`,
    topBowler
      ? `${topBowler.name} led ${bowlingTeam}'s attack with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs (Econ ${topBowler.economy}).`
      : `${bowlingTeam} completed their overs across all phases.`,
  ];

  return {
    innings,
    title: `Innings ${innings} Summary · ${battingTeam} ${sc.runs}/${sc.wickets} (${sc.overs})`,
    highlights,
    source: 'stats',
    createdAt,
  };
}

/**
 * Generates a grounded 3-bullet innings summary when an innings ends (G2).
 * Accepts a deterministic JSON snapshot computed from MongoDB so the model cannot fabricate facts.
 */
export async function generateInningsSummary(snapshot, fallbackInnings) {
  const fallback = buildInningsSummaryFallback(snapshot, fallbackInnings);
  const client = getGenAIClient();
  if (!client) {
    return fallback;
  }

  try {
    const response = await withTimeout(
      client.models.generateContent({
        model: env.geminiModelQa,
        contents: JSON.stringify({
          INNINGS_SNAPSHOT: snapshot,
        }),
        config: {
          systemInstruction:
            'Produce exactly 3 short, punchy highlight bullet points based strictly on the provided JSON snapshot. Never invent player names, numbers, or events not present in the data. Return strict JSON: {"highlights": ["...", "...", "..."]}.',
          responseMimeType: 'application/json',
          temperature: 0.2,
          maxOutputTokens: 300,
        },
      }),
      QA_TIMEOUT_MS,
      'Gemini innings summary'
    );

    const raw = (response?.text || '').trim().replace(/^```json\s*|\s*```$/g, '');
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed?.highlights) && parsed.highlights.length >= 3) {
      return {
        ...fallback,
        highlights: parsed.highlights.slice(0, 3).map((line) => String(line).trim()).filter(Boolean),
        source: 'gemini',
        createdAt: new Date().toISOString(),
      };
    }

    return fallback;
  } catch (error) {
    handleAiError(error, 'Innings Summary');
    return fallback;
  }
}

