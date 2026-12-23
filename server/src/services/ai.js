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
let commentaryCooldownUntil = 0;

function formatAiError(error) {
  const msg = String(error?.message || error || 'Unknown error');
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return '429 Free Tier RPM limit reached — using template fallback';
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
    return '503 Gemini service temporarily busy — using fallback';
  }
  return msg.length > 140 ? `${msg.slice(0, 140)}...` : msg;
}

function hasUsableApiKey() {
  const key = env.geminiApiKey.trim();
  return Boolean(key && !key.startsWith('your-') && key !== 'placeholder');
}

function getGenAIClient() {
  if (!hasUsableApiKey()) {
    return null;
  }
  if (!cachedClient || cachedKey !== env.geminiApiKey) {
    cachedKey = env.geminiApiKey;
    cachedClient = new GoogleGenAI({ apiKey: cachedKey });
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
    const summary = formatAiError(error);
    if (summary.startsWith('429')) {
      commentaryCooldownUntil = Date.now() + 25_000;
    }
    console.warn(`[ai] Commentary fallback (${summary})`);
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
    // On LLM timeout or 429, fail open only because local profanity pre-check already passed.
    console.warn(`[ai] Moderation fallback after local pass (${formatAiError(error)})`);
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
    console.warn(`[ai] Q&A fallback (${formatAiError(error)})`);
    return buildDeterministicQaFallback(question, statsSnapshot);
  }
}
