const TOKEN_KEY = 'krikbuzz_token';
const USER_KEY = 'krikbuzz_user';

function resolveApiBase() {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    return 'http://localhost:5000';
  }
  return '';
}

function resolveWsBase() {
  const configured = import.meta.env.VITE_WS_URL?.trim();
  if (configured) {
    const cleaned = configured.replace(/\/+$/, '');
    if (typeof window !== 'undefined' && window.location.protocol === 'https:' && cleaned.startsWith('ws://')) {
      return cleaned.replace(/^ws:\/\//i, 'wss://');
    }
    return cleaned;
  }
  if (typeof window !== 'undefined') {
    if (window.location.port === '5173') {
      return 'ws://localhost:5000';
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}`;
  }
  return 'ws://localhost:5000';
}

export const API_BASE = resolveApiBase();
export const WS_BASE = resolveWsBase();

export function getStoredAuth() {
  try {
    const token = localStorage.getItem(TOKEN_KEY) || '';
    const rawUser = localStorage.getItem(USER_KEY);
    const user = rawUser ? JSON.parse(rawUser) : null;
    if (!token || !user) {
      return { token: '', user: null };
    }
    return { token, user };
  } catch {
    return { token: '', user: null };
  }
}

export function saveStoredAuth(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function createApiError({ status, message, reason, retryAfterSeconds }) {
  const err = new Error(message || 'Request failed');
  err.status = status;
  err.reason = reason || message || '';
  if (retryAfterSeconds !== undefined) {
    err.retryAfterSeconds = retryAfterSeconds;
  }
  return err;
}

export async function apiFetch(path, { method = 'GET', body, token, signal } = {}) {
  const headers = {};
  const authToken = token ?? getStoredAuth().token;

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (networkErr) {
    throw createApiError({
      status: 0,
      message: networkErr?.name === 'AbortError'
        ? 'Request cancelled'
        : 'Unable to reach the live match server. Check your connection and try again.',
      reason: 'network_error',
    });
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    const text = await response.text().catch(() => '');
    data = text ? { message: text } : null;
  }

  if (!response.ok) {
    const retryHeader = Number.parseInt(response.headers.get('retry-after') || '', 10);
    const retryAfterSeconds =
      Number.isFinite(data?.retryAfterSeconds) && data.retryAfterSeconds > 0
        ? data.retryAfterSeconds
        : Number.isFinite(retryHeader) && retryHeader > 0
          ? retryHeader
          : undefined;

    const message =
      data?.error ||
      data?.message ||
      (response.status === 401
        ? 'Please sign in to continue.'
        : response.status === 403
          ? 'You do not have permission for this action.'
          : response.status === 409
            ? 'This over is already locked or you have already submitted a prediction for it.'
            : response.status === 429
              ? 'Too many messages sent too quickly. Please wait a few seconds.'
              : response.status === 422
                ? 'Message blocked by moderation policy.'
                : `Request failed (${response.status})`);

    throw createApiError({
      status: response.status,
      message,
      reason: data?.reason || data?.error || message,
      retryAfterSeconds,
    });
  }

  return data;
}

export async function loginRequest({ email, password }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export async function signupRequest({ name, email, password }) {
  return apiFetch('/api/auth/signup', {
    method: 'POST',
    body: { name, email, password },
  });
}

export async function fetchMatches() {
  return apiFetch('/api/matches');
}

export async function fetchMatchBalls(matchId = 'demo', since = 0) {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`);
}

export async function simulateMatch(matchId = 'demo', action = 'step', token) {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: 'POST',
    body: { action },
    token,
  });
}

export async function submitPrediction(matchId = 'demo', { innings, over, bucket }, token) {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
    method: 'POST',
    body: { innings, over, bucket },
    token,
  });
}

export async function fetchLeaderboard(matchId = 'demo') {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`);
}

export async function fetchChatHistory(matchId = 'demo') {
  try {
    const data = await apiFetch(`/api/matches/${encodeURIComponent(matchId)}/chat`);
    return Array.isArray(data?.messages) ? data.messages : [];
  } catch (err) {
    // Some deployments only expose POST /chat + live WS broadcasts.
    if (err.status === 404 || err.status === 405) {
      return [];
    }
    throw err;
  }
}

export async function sendChatMessage(matchId = 'demo', text, token) {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
    method: 'POST',
    body: { text },
    token,
  });
}

export async function askMatch(matchId = 'demo', question, token) {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    body: { question },
    token,
  });
}

export async function fetchLivePulse(matchId = 'demo') {
  return apiFetch(`/api/matches/${encodeURIComponent(matchId)}/live-pulse`);
}

export async function wakeBackend() {
  try {
    return await apiFetch('/api/health');
  } catch {
    return null;
  }
}
