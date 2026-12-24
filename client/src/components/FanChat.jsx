import { useState, useEffect, useRef } from 'react';
import { Send, MessageSquare, AlertTriangle, ShieldAlert, Loader2 } from 'lucide-react';
import { sendChatMessage } from '../services/api.js';

const QUICK_CHEERS = [
  'What a shot!',
  'Great bowling spell right here',
  'Momentum is shifting fast',
  'Big over coming up',
];

function formatMessageTime(isoDate) {
  if (!isoDate) return '';
  try {
    const date = new Date(isoDate);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getInitials(name) {
  const clean = String(name || 'Fan').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export default function FanChat({
  matchId = 'demo',
  messages,
  user,
  token,
  loading,
  onRequireAuth,
  onMessageSent,
  expanded = false,
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [rateLimitSec, setRateLimitSec] = useState(0);
  const [rateLimitMsg, setRateLimitMsg] = useState('');
  const [moderationMsg, setModerationMsg] = useState('');
  const [generalError, setGeneralError] = useState('');

  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => {
    if (rateLimitSec <= 0) {
      if (rateLimitMsg) setRateLimitMsg('');
      return undefined;
    }
    const timer = setTimeout(() => {
      setRateLimitSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [rateLimitSec, rateLimitMsg]);

  async function submitText(rawMessage) {
    setModerationMsg('');
    setGeneralError('');

    if (!user || !token) {
      onRequireAuth();
      return;
    }

    const trimmed = String(rawMessage ?? text).trim();
    if (!trimmed || sending || rateLimitSec > 0) return;

    setSending(true);
    try {
      const data = await sendChatMessage(matchId, trimmed, token);
      setText('');
      if (data?.message) {
        onMessageSent?.(data.message);
      }
    } catch (err) {
      if (err.status === 401) {
        onRequireAuth();
        return;
      }
      if (err.status === 429) {
        const waitSec = err.retryAfterSeconds || 5;
        setRateLimitSec(waitSec);
        setRateLimitMsg(err.message || 'Rate limit reached: max 5 messages per 10 seconds.');
        return;
      }
      if (err.status === 422) {
        setModerationMsg(err.message || 'Message blocked by AI moderation policy.');
        return;
      }
      setGeneralError(err.message || 'Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live fan chat"
      className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-base">
            Fan Chat
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'} · Moderated live · 5 msgs / 10s
          </p>
        </div>
      </div>

      {/* Scrollable conversation stream */}
      <div
        className={`kb-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-5 ${
          expanded ? 'min-h-[340px] max-h-[540px]' : 'min-h-[260px] max-h-[460px]'
        }`}
      >
        {loading && messages.length === 0 ? (
          <div className="space-y-4" aria-label="Loading chat messages">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-start gap-3">
                <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-slate-200 dark:bg-zinc-800" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-24 animate-pulse rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100 dark:bg-zinc-900" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center py-8 text-center">
            <MessageSquare className="h-8 w-8 text-slate-400 dark:text-zinc-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-zinc-200">
              Start the live conversation
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-zinc-500">
              Share your reactions to boundaries, wickets, and tactical moves with fellow fans.
            </p>
          </div>
        ) : (
          <ul className="space-y-3.5">
            {messages.map((msg, idx) => {
              const key = msg.id || msg._id || `${msg.userName}-${msg.createdAt}-${idx}`;
              const isSelf = user && msg.userId && msg.userId === user.id;
              return (
                <li
                  key={key}
                  className={`kb-enter flex items-start gap-3 ${isSelf ? 'flex-row-reverse' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      isSelf
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                        : 'bg-slate-100 text-slate-700 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    {getInitials(msg.userName)}
                  </span>
                  <div className={`max-w-[78%] ${isSelf ? 'items-end text-right' : 'items-start'}`}>
                    <div className={`flex items-baseline gap-2 text-[11px] ${isSelf ? 'justify-end' : ''}`}>
                      <span
                        className={`font-semibold ${
                          isSelf ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-900 dark:text-zinc-200'
                        }`}
                      >
                        {isSelf ? 'You' : msg.userName || 'Fan'}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                        {formatMessageTime(msg.createdAt)}
                      </span>
                    </div>
                    <p
                      className={`mt-1 inline-block rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed break-words ${
                        isSelf
                          ? 'rounded-tr-sm bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                          : 'rounded-tl-sm bg-slate-100 text-slate-800 dark:bg-zinc-900 dark:text-zinc-200'
                      }`}
                    >
                      {msg.text}
                    </p>
                  </div>
                </li>
              );
            })}
            <li ref={listEndRef} aria-hidden="true" />
          </ul>
        )}
      </div>

      {/* Inline error / rate-limit / moderation alerts */}
      {(rateLimitSec > 0 || moderationMsg || generalError) && (
        <div className="space-y-2 border-t border-slate-100 px-4 pt-3 dark:border-zinc-800">
          {rateLimitSec > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/12 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                {rateLimitMsg} Cooldown:{' '}
                <strong className="font-mono tabular-nums">{rateLimitSec}s</strong>.
              </span>
            </div>
          )}

          {moderationMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/12 dark:text-rose-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>{moderationMsg}</span>
            </div>
          )}

          {generalError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-200"
            >
              {generalError}
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitText();
        }}
        className="border-t border-slate-100 p-3.5 sm:p-4 dark:border-zinc-800"
      >
        {expanded && user && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {QUICK_CHEERS.map((cheer) => (
              <button
                key={cheer}
                type="button"
                disabled={sending || rateLimitSec > 0}
                onClick={() => void submitText(cheer)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-50 dark:border-zinc-800 dark:bg-black dark:text-zinc-300 dark:hover:border-emerald-500/60 dark:hover:text-emerald-300 cursor-pointer"
              >
                {cheer}
              </button>
            ))}
          </div>
        )}

        {user ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <label htmlFor="fan-chat-input" className="sr-only">
                Chat message
              </label>
              <input
                id="fan-chat-input"
                type="text"
                maxLength={300}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  rateLimitSec > 0
                    ? `Cooldown active (${rateLimitSec}s)...`
                    : 'Share a message about the match...'
                }
                disabled={sending}
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-black dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <button
                type="submit"
                disabled={sending || !text.trim() || rateLimitSec > 0}
                aria-label="Send chat message"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <div className="flex items-center justify-between px-1 text-[11px] text-slate-400 dark:text-zinc-500">
              <span>Press Enter to send</span>
              <span className="font-mono tabular-nums">{text.length}/300</span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400 cursor-pointer"
          >
            Sign in to join fan chat
          </button>
        )}
      </form>
    </section>
  );
}
