import { useEffect } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import CountryFlag from './CountryFlag.jsx';
import { BLOG_ARTICLES } from '../data/cricketContent.js';

export function ArticleModal({ article, onClose }) {
  useEffect(() => {
    if (!article) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [article, onClose]);

  if (!article) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm dark:bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="article-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <article className="kb-enter kb-scroll max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#0A0A0A]">
        <div className="relative h-56 w-full sm:h-64">
          <img
            src={article.image}
            alt={article.title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-white via-white/25 to-transparent dark:from-[#0A0A0A] dark:via-[#0A0A0A]/30"
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close article"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{article.category}</span>
            <span aria-hidden="true">·</span>
            <span>{article.date}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTime}</span>
            <span aria-hidden="true">·</span>
            <span>{article.author}</span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {article.teams.map((code) => (
              <CountryFlag key={code} code={code} size="sm" />
            ))}
          </div>

          <h2 id="article-modal-title" className="mt-3 text-xl font-bold leading-snug text-slate-900 dark:text-white sm:text-2xl">
            {article.title}
          </h2>

          <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-zinc-300">
            {article.body.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}

export default function ArticlesSection({ onOpenArticle }) {
  const [lead, ...rest] = BLOG_ARTICLES;

  return (
    <section id="articles" aria-label="Recent cricket blogs and articles" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-lg">
          Recent Blogs &amp; Match Articles
        </h2>
        <span className="text-xs text-slate-500 dark:text-zinc-400">Editorial coverage</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <article
          onClick={() => onOpenArticle?.(lead.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenArticle?.(lead.id);
            }
          }}
          className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-colors hover:border-blue-400 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none dark:hover:border-zinc-600 lg:col-span-6 cursor-pointer"
        >
          <div className="relative h-56 overflow-hidden sm:h-64">
            <img
              src={lead.image}
              alt={lead.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <span className="font-semibold text-amber-700 dark:text-amber-300">{lead.category}</span>
                <span aria-hidden="true">·</span>
                <span>{lead.date}</span>
                <span aria-hidden="true">·</span>
                <span>{lead.readTime}</span>
              </div>
              <h3 className="mt-2.5 text-lg font-bold leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300 transition-colors">
                {lead.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-zinc-300">{lead.excerpt}</p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 dark:border-zinc-800">
              <div className="flex items-center gap-1.5">
                {lead.teams.map((code) => (
                  <CountryFlag key={code} code={code} size="sm" />
                ))}
                <span className="ml-1 text-xs text-slate-500 dark:text-zinc-400">{lead.author}</span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Read story
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </div>
        </article>

        <div className="flex flex-col gap-4 lg:col-span-6">
          {rest.map((article) => (
            <article
              key={article.id}
              onClick={() => onOpenArticle?.(article.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenArticle?.(article.id);
                }
              }}
              className="group flex flex-1 items-stretch gap-4 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition-colors hover:border-blue-400 dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none dark:hover:border-zinc-600 cursor-pointer"
            >
              <div className="h-24 w-28 shrink-0 overflow-hidden rounded-xl sm:h-28 sm:w-36">
                <img
                  src={article.image}
                  alt={article.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{article.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{article.date}</span>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="hidden sm:inline">{article.readTime}</span>
                  </div>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-bold leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-zinc-100 dark:group-hover:text-emerald-300 transition-colors sm:text-base">
                    {article.title}
                  </h3>
                  <p className="mt-1 hidden line-clamp-2 text-xs text-slate-600 dark:text-zinc-400 sm:block">
                    {article.excerpt}
                  </p>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1.5">
                    {article.teams.map((code) => (
                      <CountryFlag key={code} code={code} size="sm" />
                    ))}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-semibold text-slate-600 group-hover:text-emerald-700 dark:text-zinc-300 dark:group-hover:text-emerald-400">
                    Read
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
