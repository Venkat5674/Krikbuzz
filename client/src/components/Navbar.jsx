import { LogIn, LogOut, Play, RotateCcw, Wifi, WifiOff, Loader2, Sun, Moon } from 'lucide-react';

const STATUS_META = {
  live: {
    label: 'Live',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  connecting: {
    label: 'Connecting',
    dotClass: 'bg-amber-500 dark:bg-amber-400 animate-pulse',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  reconnecting: {
    label: 'Reconnecting',
    dotClass: 'bg-amber-500 dark:bg-amber-400 animate-pulse',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  disconnected: {
    label: 'Offline',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
};

export default function Navbar({
  wsStatus,
  user,
  theme = 'light',
  onToggleTheme,
  onOpenAuth,
  onLogout,
  onStepBall,
  onResetMatch,
  simLoading,
  activeTab,
  onSelectTab,
}) {
  const isAdmin = user?.role === 'admin';
  const isDark = theme === 'dark';
  const statusInfo = STATUS_META[wsStatus] || STATUS_META.disconnected;

  const navLinkClass = (isActive) =>
    `whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
      isActive
        ? 'text-emerald-700 dark:text-emerald-400 font-bold'
        : 'text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-black/95 transition-colors">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 lg:gap-8 lg:px-6">
        {/* Zone 1: Wordmark + live connection indicator */}
        <div className="flex min-w-0 items-center gap-3.5">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-lg"
          >
            <svg
              className="h-5 w-5 text-emerald-600 dark:text-emerald-400"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
              <path
                d="M7.5 6.5C10.5 9.5 10.5 14.5 7.5 17.5M16.5 6.5C13.5 9.5 13.5 14.5 16.5 17.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span>Krikbuzz Live</span>
          </a>

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${statusInfo.textClass}`}
            aria-live="polite"
            aria-label={`Stream connection status: ${statusInfo.label}`}
            title={`Stream status: ${statusInfo.label}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusInfo.dotClass}`} aria-hidden="true" />
            <span className="hidden xl:inline-flex items-center gap-1">
              {wsStatus === 'disconnected' ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{statusInfo.label}</span>
            </span>
          </span>
        </div>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-xs font-semibold lg:flex">
          <a href="#matches" className={navLinkClass(false)}>
            Matches
          </a>
          <button type="button" onClick={() => onSelectTab?.('feed')} className={navLinkClass(activeTab === 'feed')}>
            Live Feed
          </button>
          <button type="button" onClick={() => onSelectTab?.('predict')} className={navLinkClass(activeTab === 'predict')}>
            Predict
          </button>
          <button type="button" onClick={() => onSelectTab?.('chat')} className={navLinkClass(activeTab === 'chat')}>
            Fan Chat
          </button>
          <button type="button" onClick={() => onSelectTab?.('ask')} className={navLinkClass(activeTab === 'ask')}>
            Ask AI
          </button>
        </nav>

        {/* Zone 3: Admin controls (admin only), theme toggle, auth */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onStepBall}
                disabled={simLoading}
                aria-label="Simulate next delivery"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/35 dark:hover:bg-emerald-500/25"
              >
                {simLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Step Ball</span>
              </button>
              <button
                type="button"
                onClick={onResetMatch}
                disabled={simLoading}
                aria-label="Reset demo match"
                title="Reset demo match"
                className="hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-400 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 sm:inline-flex cursor-pointer dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light theme' : 'Dark theme (Black)'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-900 cursor-pointer shrink-0"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-2 sm:gap-2.5">
              <span className="hidden max-w-[130px] truncate text-xs font-medium text-slate-700 dark:text-zinc-300 md:inline">
                {user.name}
                {isAdmin ? ' · Admin' : ''}
              </span>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-rose-400 hover:text-rose-700 whitespace-nowrap shrink-0 cursor-pointer dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-rose-500/50 dark:hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              aria-label="Sign in or create account"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0 cursor-pointer dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
