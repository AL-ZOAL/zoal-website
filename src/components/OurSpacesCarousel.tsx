import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, Shirt, Cookie, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AUTOPLAY_INTERVAL_MS,
  SWIPE_THRESHOLD_PX,
  goNextIndex,
  goPrevIndex,
  arrowKeyAction,
  swipeAction,
  computeDiff,
  depthTransform,
  isActive as isActiveDiff,
  isAdjacent as isAdjacentDiff,
  isFar as isFarDiff,
} from '../lib/ourSpacesCarousel';

const OUR_SPACE_STATIC = {
  coffee: '/assets/our-space/coffee.webp',
  bakery: '/assets/our-space/bakery.webp',
  market: '/assets/our-space/market.webp',
  fashion: '/assets/our-space/premium.webp',
  thobes: '/assets/our-space/thobes.webp',
};

const OUR_SPACE_FALLBACK: Record<string, string> = {
  coffee: 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/homepage-editorial/desktop/1785803661088_make_image_similer_202608040211.jpeg',
  bakery: 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/homepage-editorial/desktop/1785794479972_backery_snackes.jpeg',
  market: 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/homepage-editorial/desktop/1785799226821_market.groucery.jpeg',
  fashion: 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/homepage-editorial/desktop/1785794789944_priuem_collection.jpeg',
  thobes: 'https://jglveforpqhioxpambbq.supabase.co/storage/v1/object/public/homepage-editorial/desktop/1785800025664_thoves.jpeg',
};

const ThobeIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M7 2h10l3 7h-3v13H7V9H4z" />
    <path d="M12 2v6" />
  </svg>
);

export interface OurSpacesPillar {
  id: string;
  name: string;
  desc: string;
  icon: React.ComponentType<any>;
  img: string;
}

interface OurSpacesCarouselProps {
  pillars: OurSpacesPillar[];
  isAr: boolean;
  setCurrentPage: (page: string) => void;
  setSelectedCategoryFilter?: (cat: string) => void;
  t: (key: string, opts?: any) => string;
}

// Reusable card rendering for both the reduced-motion grid and the depth stage.
interface SpaceCardProps {
  pillar: OurSpacesPillar;
  index: number;
  variant: 'grid' | 'stage';
  isAr: boolean;
  t: (key: string, opts?: any) => string;
  isActive?: boolean;
  isAdjacent?: boolean;
  isFar?: boolean;
  onActivate?: () => void;
  onClick?: () => void;
}

function SpaceCard({
  pillar,
  index,
  variant,
  isAr,
  t,
  isActive = false,
  isAdjacent = false,
  isFar = false,
  onActivate,
  onClick,
}: SpaceCardProps) {
  const IconComp = pillar.icon;
  if (variant === 'grid') {
    return (
      <button
        onClick={onClick}
        aria-label={t('home.hero.explore_pillar', { name: pillar.name })}
        className="group relative h-[96px] min-[375px]:h-[106px] sm:min-h-[168px] md:h-48 overflow-hidden bg-[#0b0a09] p-2.5 sm:p-5 md:p-6 text-left rtl:text-right cursor-pointer flex flex-col justify-between border border-white/5"
      >
        <div className="absolute inset-0 z-0 bg-[radial-gradient(130%_130%_at_100%_0%,rgba(212,175,55,0.14),transparent_58%),linear-gradient(160deg,#191410_0%,#0e0c0a_58%,#070605_100%)]" />
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={pillar.img}
            alt={pillar.name}
            className="w-full h-full object-cover opacity-70 select-none pointer-events-none"
            loading="lazy"
            onError={(e) => {
              const el = e.currentTarget;
              const fb = OUR_SPACE_FALLBACK[pillar.id];
              if (el.dataset.fallbackApplied !== '1' && fb) {
                el.dataset.fallbackApplied = '1';
                el.src = fb;
                return;
              }
              el.style.display = 'none';
            }}
          />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[88%] bg-gradient-to-t from-black via-black/70 to-transparent z-10 pointer-events-none" />
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/60 via-black/15 to-transparent z-10 pointer-events-none" />
        <div className="relative z-20 flex justify-between items-start w-full">
          <span className="text-[9px] sm:text-[10px] font-mono tracking-widest text-[#D4AF37]/80 font-bold">0{index + 1}</span>
          <div className="p-1 sm:p-2 rounded-full bg-black/40 border border-white/10 flex items-center justify-center">
            <IconComp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300" aria-hidden="true" />
          </div>
        </div>
        <div className="relative z-20 mt-auto pt-1 sm:pt-4">
          <h3 className="text-white text-[9.5px] min-[375px]:text-[10.5px] sm:text-[13px] md:text-sm font-display uppercase tracking-widest font-bold leading-tight block line-clamp-2">{pillar.name}</h3>
          <p className="hidden sm:block text-zinc-400 text-[10px] md:text-[11px] font-sans truncate mt-1.5 w-full">{pillar.desc}</p>
        </div>
      </button>
    );
  }

  // stage variant
  return (
    <button
      onClick={onClick}
      aria-label={t('home.hero.explore_pillar', { name: pillar.name })}
      className={`group relative w-full aspect-[3/4] sm:aspect-[4/5] overflow-hidden bg-[#0b0a09] p-3 sm:p-5 text-left rtl:text-right cursor-pointer flex flex-col justify-between border border-white/10 ${isActive ? 'shadow-[0_20px_60px_rgba(0,0,0,0.6)]' : ''}`}
      style={{ minHeight: 220 }}
    >
      <div className="absolute inset-0 z-0 bg-[radial-gradient(130%_130%_at_100%_0%,rgba(212,175,55,0.14),transparent_58%),linear-gradient(160deg,#191410_0%,#0e0c0a_58%,#070605_100%)]" />
      <div className="absolute inset-0 z-0 overflow-hidden">
        <img
          src={pillar.img}
          alt={pillar.name}
          className="w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-400 scale-100 group-hover:scale-[1.03] select-none pointer-events-none"
          loading="eager"
          onError={(e) => {
            const el = e.currentTarget;
            const fb = OUR_SPACE_FALLBACK[pillar.id];
            if (el.dataset.fallbackApplied !== '1' && fb) {
              el.dataset.fallbackApplied = '1';
              el.src = fb;
              return;
            }
            el.style.display = 'none';
          }}
        />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[88%] bg-gradient-to-t from-black via-black/70 to-transparent z-10 pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/60 via-black/15 to-transparent z-10 pointer-events-none" />
      {isAdjacent || isFar ? (
        <div className="absolute inset-0 z-10 bg-black/30 pointer-events-none" />
      ) : null}

      <div className="relative z-20 flex justify-between items-start w-full">
        <span className="text-[9px] sm:text-[10px] font-mono tracking-widest text-[#D4AF37]/80 font-bold">0{index + 1}</span>
        <div className="p-1 sm:p-2 rounded-full bg-black/40 border border-white/10 flex items-center justify-center">
          <IconComp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300" aria-hidden="true" />
        </div>
      </div>

      <div className="relative z-20 mt-auto pt-1 sm:pt-4">
        <h3 className="text-white text-[9.5px] sm:text-[13px] md:text-sm font-display uppercase tracking-widest font-bold leading-tight block line-clamp-2">{pillar.name}</h3>
        <p className="hidden sm:block text-zinc-400 text-[10px] md:text-[11px] font-sans truncate mt-1.5 w-full">{pillar.desc}</p>
      </div>
    </button>
  );
}

export default function OurSpacesCarousel({
  pillars,
  isAr,
  setCurrentPage,
  setSelectedCategoryFilter,
  t,
}: OurSpacesCarouselProps) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef<number | null>(null);
  const dragDeltaX = useRef(0);

  const count = pillars.length;

  // Respect prefers-reduced-motion.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const goNext = useCallback(() => {
    setActive((prev) => goNextIndex(prev, count));
  }, [count]);

  const goPrev = useCallback(() => {
    setActive((prev) => goPrevIndex(prev, count));
  }, [count]);

  // Autoplay (gentle) — disabled under reduced motion or when paused.
  useEffect(() => {
    if (reducedMotion || paused || count <= 1) return;
    const timer = setInterval(() => {
      goNext();
    }, AUTOPLAY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [reducedMotion, paused, count, goNext]);

  // Keyboard navigation.
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const action = arrowKeyAction(e.key, isAr);
      if (!action) return;
      e.preventDefault();
      if (action === 'next') goNext();
      else goPrev();
    },
    [isAr, goNext, goPrev]
  );

  // Swipe / drag handlers.
  const onPointerDown = (e: React.PointerEvent) => {
    dragStartX.current = e.clientX;
    dragDeltaX.current = 0;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (dragStartX.current === null) return;
    dragDeltaX.current = e.clientX - dragStartX.current;
  };
  const onPointerUp = () => {
    if (dragStartX.current === null) return;
    const delta = dragDeltaX.current;
    dragStartX.current = null;
    dragDeltaX.current = 0;
    const action = swipeAction(delta, SWIPE_THRESHOLD_PX);
    if (!action) return;
    if (action === 'next') goNext();
    else goPrev();
  };

  const handlePillarClick = (pillar: OurSpacesPillar) => {
    if (setSelectedCategoryFilter) setSelectedCategoryFilter(pillar.id);
    setCurrentPage('store');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Position helpers for depth stacking.
  const positions = useMemo(() => {
    return pillars.map((_, i) => computeDiff(i, active, count));
  }, [pillars, active, count]);

  const dir = isAr ? 'rtl' : 'ltr';

  // Reduced-motion fallback: static accessible grid (no continuous motion).
  if (reducedMotion) {
    return (
      <div dir={dir} className="w-full">
        <div className="grid grid-cols-2 gap-2 sm:gap-4">
          {pillars.map((p, idx) => (
            <SpaceCard
              key={p.id}
              pillar={p}
              index={idx}
              variant="grid"
              isAr={isAr}
              t={t}
              onClick={() => handlePillarClick(p)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      dir={dir}
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) setPaused(false);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="relative w-full select-none overflow-hidden"
      aria-roledescription="carousel"
      aria-label={t('home.hero.our_spaces')}
      style={{ minHeight: 260 }}
    >
      {/* Stage */}
      <div className="relative mx-auto w-full max-w-full" style={{ height: 300 }}>
        {pillars.map((p, i) => {
          const diff = positions[i];
          const activeCard = isActiveDiff(diff);
          const adjacent = isAdjacentDiff(diff);
          const far = isFarDiff(diff);

          // Transform values based on depth.
          const { translateX, scale, opacity, zIndex } = depthTransform(diff, isAr);

          return (
            <div
              key={p.id}
              className="absolute left-1/2 top-1/2 transition-all duration-500 ease-out"
              style={{
                transform: `translate(-50%, -50%) translateX(${translateX}%) scale(${scale})`,
                opacity,
                zIndex,
                pointerEvents: activeCard ? 'auto' : 'none',
                width: '62%',
                maxWidth: 260,
              }}
              aria-hidden={!activeCard}
            >
              <SpaceCard
                pillar={p}
                index={i}
                variant="stage"
                isAr={isAr}
                t={t}
                isActive={activeCard}
                isAdjacent={adjacent}
                isFar={far}
                onClick={() => (activeCard ? handlePillarClick(p) : setActive(i))}
              />
            </div>
          );
        })}
      </div>

      {/* No transport controls or progress indicators per requirements. */}
    </div>
  );
}
