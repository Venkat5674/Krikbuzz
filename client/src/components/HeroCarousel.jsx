import { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import CountryFlag from './CountryFlag.jsx';
import { HERO_SLIDES } from '../data/cricketContent.js';

export default function HeroCarousel({ onJumpToLive, onReadArticle }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = HERO_SLIDES.length;

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (paused) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const timer = setInterval(goNext, 6000);
    return () => clearInterval(timer);
  }, [goNext, paused]);

  const activeSlide = HERO_SLIDES[activeIndex];

  return (
    <section
      aria-label="Featured cricket highlights carousel"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm dark:border-zinc-800 dark:bg-[#0A0A0A] dark:shadow-none"
    >
      <div className="relative h-[260px] w-full sm:h-[310px] lg:h-[340px]">
        {HERO_SLIDES.map((slide, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <div
              key={slide.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                isCurrent ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
              }`}
            >
              <img
                src={slide.image}
                alt={slide.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              {/* Measured contrast scrim for crisp broadcast readability */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/15"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent"
              />
            </div>
          );
        })}

        {/* Active slide content */}
        <div className="relative z-20 flex h-full max-w-2xl flex-col justify-end p-5 sm:p-7 lg:p-9">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-emerald-300">
            <span className="flex items-center gap-1.5">
              <CountryFlag code={activeSlide.teams[0]} size="sm" />
              <span className="text-[11px] font-bold text-slate-300">vs</span>
              <CountryFlag code={activeSlide.teams[1]} size="sm" />
            </span>
            <span aria-hidden="true" className="text-slate-500">·</span>
            <span>{activeSlide.kicker}</span>
          </div>

          <h1
            className="mt-2.5 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            {activeSlide.title}
          </h1>

          <p className="mt-2 line-clamp-2 max-w-xl text-xs leading-relaxed text-slate-200/90 sm:text-sm">
            {activeSlide.summary}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (activeSlide.articleId) {
                  onReadArticle?.(activeSlide.articleId);
                } else {
                  onJumpToLive?.();
                }
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-[#04130D] transition-colors hover:bg-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <span>{activeSlide.ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Prev / Next arrows */}
        <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous featured slide"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-black/55 text-white backdrop-blur-sm transition-colors hover:border-emerald-400/60 hover:bg-black/85 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next featured slide"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-black/55 text-white backdrop-blur-sm transition-colors hover:border-emerald-400/60 hover:bg-black/85 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Slide progress dots */}
        <div
          className="absolute bottom-4 right-5 z-20 flex items-center gap-1.5 sm:bottom-6 sm:right-7"
          role="tablist"
          aria-label="Carousel slide indicators"
        >
          {HERO_SLIDES.map((slide, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  selected ? 'w-7 bg-emerald-400' : 'w-2.5 bg-white/35 hover:bg-white/60'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
