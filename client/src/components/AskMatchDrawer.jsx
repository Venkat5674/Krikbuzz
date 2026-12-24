import { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Send, Sparkles, X, Loader2, AlertCircle, Check, Copy } from 'lucide-react';
import { askMatch } from '../services/api.js';

const SUGGESTED_QUESTIONS = [
  {
    category: 'Scorecard',
    text: 'What is the current score and run rate?',
  },
  {
    category: 'Batting',
    text: 'Who is the top scorer so far?',
  },
  {
    category: 'Bowling',
    text: 'Who has the best bowling figures?',
  },
  {
    category: 'Grounding check',
    text: 'What is the weather tomorrow in Sydney?',
  },
];

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function AskMatchContent({
  matchId = 'demo',
  user,
  token,
  onRequireAuth,
  onClose,
  showHeader = true,
  expanded = false,
}) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const speechSupported = Boolean(getSpeechRecognitionCtor());
  const recognitionRef = useRef(null);
  const endRef = useRef(null);
  const submitRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [history.length, loading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors.
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const submitQuestion = useCallback(
    async (rawQuestion) => {
      const q = String(rawQuestion ?? question).trim();
      setError('');
      setVoiceError('');

      if (!user || !token) {
        onRequireAuth();
        return;
      }
      if (!q || loading) return;

      setLoading(true);
      setQuestion('');
      const itemId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setHistory((prev) => [...prev, { id: itemId, question: q, answer: null, pending: true }]);

      try {
        const data = await askMatch(matchId, q, token);
        const answerText = data?.answer || 'No answer was returned by the match analyst.';
        setHistory((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, answer: answerText, pending: false } : item
          )
        );
      } catch (err) {
        if (err.status === 401) {
          setHistory((prev) => prev.filter((item) => item.id !== itemId));
          onRequireAuth();
          return;
        }
        const msg = err.message || 'Unable to answer right now. Please try again.';
        setError(msg);
        setHistory((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, answer: null, error: msg, pending: false } : item
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [loading, matchId, onRequireAuth, question, token, user]
  );

  useEffect(() => {
    submitRef.current = submitQuestion;
  }, [submitQuestion]);

  function handleCopyAnswer(id, text) {
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }).catch(() => {});
  }

  function toggleVoiceInput() {
    setVoiceError('');
    if (!user || !token) {
      onRequireAuth();
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let latestTranscript = '';

      recognition.onstart = () => {
        setListening(true);
      };

      recognition.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            hasFinal = true;
          }
        }
        latestTranscript = combined.trim();
        setQuestion(latestTranscript);

        if (hasFinal && latestTranscript) {
          setListening(false);
          void submitRef.current?.(latestTranscript);
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Microphone access was blocked. Allow mic permission in your browser.');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceError(`Voice input error (${event.error}). Try typing your question.`);
        }
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setVoiceError('Could not start voice recognition in this browser.');
    }
  }

  return (
    <div className="flex h-full flex-col">
      {showHeader && (
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 sm:text-base">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Ask the Match</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Grounded answers from recorded live deliveries{speechSupported ? ' · Voice enabled' : ''}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask the Match panel"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div
        className={`kb-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-5 ${
          expanded ? 'min-h-[340px] max-h-[540px]' : ''
        }`}
      >
        {history.length === 0 ? (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Ask anything about the live match
              </h3>
              <p className="mt-1 max-w-xl text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                Every response is strictly checked against the live scorecard, batting figures, bowling spells, and recent deliveries. Questions outside the recorded data are declined cleanly instead of guessed.
              </p>
            </div>

            <div>
              <p className="mb-2.5 text-xs font-medium text-slate-500 dark:text-zinc-500">Suggested questions</p>
              <div className={`grid gap-2.5 ${expanded ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                {SUGGESTED_QUESTIONS.map((sample) => (
                  <button
                    key={sample.text}
                    type="button"
                    onClick={() => {
                      if (!user || !token) {
                        onRequireAuth();
                        return;
                      }
                      void submitQuestion(sample.text);
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-emerald-500 hover:bg-emerald-50/40 dark:border-zinc-800 dark:bg-black dark:hover:border-emerald-500/50 dark:hover:bg-zinc-950 cursor-pointer"
                  >
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {sample.category}
                    </p>
                    <p className="mt-1 text-xs sm:text-sm font-medium text-slate-800 dark:text-zinc-200">
                      {sample.text}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <ul className="space-y-5">
            {history.map((item) => (
              <li key={item.id} className="kb-enter space-y-2.5">
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-medium text-white dark:bg-emerald-500 dark:text-black">
                    {item.question}
                  </div>
                </div>
                <div className="flex justify-start">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-800 dark:border-zinc-800 dark:bg-black dark:text-zinc-200">
                    {item.pending ? (
                      <span className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        Checking live match snapshot...
                      </span>
                    ) : item.error ? (
                      <span className="text-xs text-rose-700 dark:text-rose-300">{item.error}</span>
                    ) : (
                      <div>
                        <p>{item.answer}</p>
                        <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-2 text-[11px] text-slate-500 dark:border-zinc-800 dark:text-zinc-500">
                          <span>Grounded in live match snapshot</span>
                          <button
                            type="button"
                            onClick={() => handleCopyAnswer(item.id, item.answer)}
                            aria-label="Copy answer"
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-emerald-700 dark:text-zinc-400 dark:hover:text-emerald-400 cursor-pointer"
                          >
                            {copiedId === item.id ? (
                              <>
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            ))}
            <li ref={endRef} aria-hidden="true" />
          </ul>
        )}
      </div>

      {(error || voiceError || listening) && (
        <div className="space-y-2 border-t border-slate-100 px-4 pt-3 dark:border-zinc-800">
          {listening && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500 dark:bg-emerald-400" aria-hidden="true" />
              <span>Listening... speak your cricket question now.</span>
            </div>
          )}

          {voiceError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{voiceError}</span>
            </div>
          )}

          {error && !voiceError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-200"
            >
              {error}
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion();
        }}
        className="border-t border-slate-100 p-3.5 sm:p-4 dark:border-zinc-800"
      >
        {user ? (
          <div className="flex items-center gap-2">
            <label htmlFor={expanded ? 'ask-match-page-input' : 'ask-match-input'} className="sr-only">
              Ask a question about the match
            </label>
            <input
              id={expanded ? 'ask-match-page-input' : 'ask-match-input'}
              type="text"
              maxLength={300}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about score, top scorer, bowling figures..."
              disabled={loading}
              className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-black dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={loading}
                aria-label={listening ? 'Stop voice input' : 'Ask with voice microphone'}
                aria-pressed={listening}
                title={listening ? 'Stop listening' : 'Voice question'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                  listening
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/60 dark:bg-rose-500/20 dark:text-rose-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-500 hover:text-emerald-700 dark:border-zinc-800 dark:bg-black dark:text-zinc-300 dark:hover:border-emerald-500/60 dark:hover:text-emerald-300'
                }`}
              >
                {listening ? (
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={loading || !question.trim()}
              aria-label="Submit match question"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400 cursor-pointer"
          >
            Sign in to ask the match AI
          </button>
        )}
      </form>
    </div>
  );
}

export default function AskMatchDrawer({ isOpen, onClose, ...props }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs dark:bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Ask the Match AI drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="kb-enter flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0A0A0A]">
        <AskMatchContent {...props} onClose={onClose} showHeader />
      </aside>
    </div>
  );
}
