import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Sparkles, MapPin, Coffee, Shirt, Home, Cookie, Cake, ShoppingBag } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { BusinessCategory } from '../types';
import { supabaseClient } from '../lib/supabaseClient';

const OUR_SPACE_STATIC = {
  coffee: '/assets/our-space/optimized/coffee.webp',
  bakery: '/assets/our-space/optimized/bakery.webp',
  market: '/assets/our-space/optimized/market.webp',
  fashion: '/assets/our-space/optimized/premium.webp',
  thobes: '/assets/our-space/optimized/thobes.webp',
};

// Backup photos from the site's own homepage editorial set. They keep the "Our
// Spaces" tiles intact without requesting stock/Unsplash images on first load.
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

interface HeroProps {
  setCurrentPage: (page: string) => void;
  setSelectedCategoryFilter?: (cat: string) => void;
}

const isMobileViewport = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

const pickLocalized = (ar: string | undefined, en: string | undefined, isAr: boolean): string => {
  const arText = typeof ar === 'string' ? ar.trim() : '';
  const enText = typeof en === 'string' ? en.trim() : '';
  return isAr ? (arText || enText) : (enText || arText);
};

const HERO_CACHE_KEY = 'zoal_offline_heroes_cache';
const HERO_IMAGE_LOAD_TIMEOUT_MS = 12000;

// Cached data is only trusted when it looks like a real CMS hero. Older builds
// wrote static/Unsplash slides here, so those entries are discarded.
const isUsableHeroRecord = (hero: any): boolean => {
  if (!hero || typeof hero !== 'object') return false;
  const id = typeof hero.id === 'string' ? hero.id : '';
  if (id.startsWith('static-')) return false;
  const title = typeof hero.hero_title === 'string' ? hero.hero_title.trim() : '';
  const titleAr = typeof hero.hero_title_ar === 'string' ? hero.hero_title_ar.trim() : '';
  const desktop = typeof hero.hero_image_desktop === 'string' ? hero.hero_image_desktop.trim() : '';
  const mobile = typeof hero.hero_image_mobile === 'string' ? hero.hero_image_mobile.trim() : '';
  if ((!title && !titleAr) || (!desktop && !mobile)) return false;
  const images = `${desktop} ${mobile}`.toLowerCase();
  if (images.includes('photo-1528459801416') || images.includes('/local/images/hero-placeholder.webp')) return false;
  return true;
};

const readCachedHeroes = (): any[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HERO_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const valid = Array.isArray(parsed) ? parsed.filter(isUsableHeroRecord) : [];
    if (!Array.isArray(parsed) || valid.length !== parsed.length) {
      if (valid.length > 0) localStorage.setItem(HERO_CACHE_KEY, JSON.stringify(valid));
      else localStorage.removeItem(HERO_CACHE_KEY);
    }
    return valid;
  } catch {
    return [];
  }
};

const getHeroImageUrl = (hero: any, mobile: boolean): string => {
  const desktop = typeof hero?.hero_image_desktop === 'string' ? hero.hero_image_desktop.trim() : '';
  const mobileImage = typeof hero?.hero_image_mobile === 'string' ? hero.hero_image_mobile.trim() : '';
  return mobile ? (mobileImage || desktop) : (desktop || mobileImage);
};

// Resolve true only after the image has loaded and decoded. A failed or slow image
// must never let its headline/CTA appear over a different image.
const preloadHeroImage = (url: string): Promise<boolean> => {
  if (!url || typeof window === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const decodeThenFinish = (cachedImageOk: boolean) => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true)).catch(() => finish(cachedImageOk));
      } else {
        finish(true);
      }
    };
    timer = setTimeout(() => finish(false), HERO_IMAGE_LOAD_TIMEOUT_MS);
    img.onload = () => decodeThenFinish(false);
    img.onerror = () => finish(false);
    img.src = url;
    if (img.complete) {
      if (img.naturalWidth > 0) decodeThenFinish(true);
      else finish(false);
    }
  });
};

export default React.memo(function Hero({ setCurrentPage, setSelectedCategoryFilter }: HeroProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const { t, i18n } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [dbSlides, setDbSlides] = useState<any[]>(() => readCachedHeroes());
  const [isHeroReady, setIsHeroReady] = useState(false);
  const activeSlideRef = useRef(0);
  const displayedSlidesRef = useRef<any[]>(dbSlides);
  const heroReadyRef = useRef(false);
  const applySeqRef = useRef(0);
  const navSeqRef = useRef(0);
  const cacheApplyStartedRef = useRef(false);
  const preloadedSlideUrlsRef = useRef<Set<string>>(new Set());
  const [isMobile, setIsMobile] = useState(isMobileViewport);
  const [activeSpaceIndex, setActiveSpaceIndex] = useState(0);
  const spaceTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Carousel configuration settings
  const [carouselSettings, setCarouselSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('zoal_hero_carousel_settings');
      return saved ? JSON.parse(saved) : {
        autoplay: true,
        duration: 6, // seconds
        loop: true,
        effect: 'fade', // 'fade' | 'slide' | 'zoom'
        speed: 1000 // ms
      };
    } catch {
      return { autoplay: true, duration: 6, loop: true, effect: 'fade', speed: 1000 };
    }
  });

  const [loadAllSlides, setLoadAllSlides] = useState(false);

  useEffect(() => {
    // Defer rendering of secondary slides to guarantee zero network competition during initial paint
    if (typeof window !== 'undefined') {
      if ('requestIdleCallback' in window) {
        const id = window.requestIdleCallback(() => setLoadAllSlides(true));
        return () => window.cancelIdleCallback(id);
      } else {
        const id = setTimeout(() => setLoadAllSlides(true), 1500);
        return () => clearTimeout(id);
      }
    }
  }, []);

  useEffect(() => {
    const handleSettingsUpdate = () => {
      try {
        const saved = localStorage.getItem('zoal_hero_carousel_settings');
        if (saved) setCarouselSettings(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading carousel settings:', e);
      }
    };
    window.addEventListener('zoal_hero_settings_updated', handleSettingsUpdate);
    return () => window.removeEventListener('zoal_hero_settings_updated', handleSettingsUpdate);
  }, []);

  // Select Desktop hero_image_desktop vs Mobile hero_image_mobile at the sm breakpoint.
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const handleChange = () => setIsMobile(media.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const persistHeroes = (heroes: any[]) => {
      try {
        localStorage.setItem(HERO_CACHE_KEY, JSON.stringify(heroes));
      } catch {
        // Storage can be blocked in private mode; in-memory slides still work.
      }
    };

    const applyHeroes = async (heroes: any[], options: { persist: boolean }) => {
      if (cancelled || !Array.isArray(heroes) || heroes.length === 0) return;
      const seq = ++applySeqRef.current;
      const mobileNow = isMobileViewport();

      if (heroReadyRef.current) {
        const currentIndex = activeSlideRef.current;
        const currentSlide = displayedSlidesRef.current[currentIndex];
        const currentImg = currentSlide ? getHeroImageUrl(currentSlide, mobileNow) : '';
        const sameImageIndex = Math.min(currentIndex, heroes.length - 1);

        // The active image is already painted, so refreshed copy can swap safely.
        if (currentImg && getHeroImageUrl(heroes[sameImageIndex], mobileNow) === currentImg) {
          navSeqRef.current += 1;
          displayedSlidesRef.current = heroes;
          activeSlideRef.current = sameImageIndex;
          setDbSlides(heroes);
          setActiveSlide(sameImageIndex);
          if (options.persist) persistHeroes(heroes);
          return;
        }

        // A new CMS image must decode before its slide is swapped in.
        const order = [sameImageIndex, ...heroes.map((_, index) => index).filter((index) => index !== sameImageIndex)];
        for (const index of order) {
          const imageUrl = getHeroImageUrl(heroes[index], mobileNow);
          if (!imageUrl) continue;
          const ready = await preloadHeroImage(imageUrl);
          if (cancelled || seq !== applySeqRef.current) return;
          if (!ready) continue;

          navSeqRef.current += 1;
          preloadedSlideUrlsRef.current = new Set([imageUrl]);
          displayedSlidesRef.current = heroes;
          activeSlideRef.current = index;
          setDbSlides(heroes);
          setActiveSlide(index);
          if (options.persist) persistHeroes(heroes);
          return;
        }

        console.warn('[Hero] New CMS hero images did not decode; keeping the current slide.');
        return;
      }

      // First reveal: keep the skeleton until one complete slide (image + copy) is ready.
      for (let index = 0; index < heroes.length; index += 1) {
        const imageUrl = getHeroImageUrl(heroes[index], mobileNow);
        if (!imageUrl) continue;
        const ready = await preloadHeroImage(imageUrl);
        if (cancelled || seq !== applySeqRef.current) return;
        if (!ready) continue;

        navSeqRef.current += 1;
        preloadedSlideUrlsRef.current = new Set([imageUrl]);
        displayedSlidesRef.current = heroes;
        activeSlideRef.current = index;
        heroReadyRef.current = true;
        setDbSlides(heroes);
        setActiveSlide(index);
        setIsHeroReady(true);
        if (options.persist) persistHeroes(heroes);
        return;
      }

      console.warn('[Hero] No CMS hero image could be loaded; the skeleton stays visible.');
    };

    const loadHeroes = () => {
      fetch('/api/homepage-heroes', { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error('Failed to fetch');
          const contentType = res.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            return res.json();
          }
          throw new Error('Response is not JSON');
        })
        .then((data) => {
          if (cancelled) return;
          if (!Array.isArray(data)) data = [];

          const now = new Date();
          // Only active, non-future, and non-expired Hero appears.
          const activeHeroes = data.filter((h: any) => {
            if (!h.active) return false;
            
            if (h.start_date) {
              const start = new Date(h.start_date);
              if (!isNaN(start.getTime()) && start > now) {
                return false; // Future Hero: automatically inactive
              }
            }
            
            if (h.end_date) {
              let end = new Date(h.end_date);
              if (h.end_date.length === 10) {
                // YYYY-MM-DD format: treat as end of day
                end = new Date(`${h.end_date}T23:59:59.999`);
              }
              if (!isNaN(end.getTime()) && end < now) {
                return false; // Expired Hero: automatically deactivated
              }
            }
            
            return true;
          });
          
          // Automatically sort by priority (descending, higher first) and display_order (ascending)
          activeHeroes.sort((a: any, b: any) => {
            const pA = a.priority ?? 0;
            const pB = b.priority ?? 0;
            if (pA !== pB) {
              return pB - pA; // highest priority first
            }
            const dA = a.display_order ?? 0;
            const dB = b.display_order ?? 0;
            return dA - dB; // lowest display order index first
          });

          if (activeHeroes.length > 0) {
            void applyHeroes(activeHeroes, { persist: true });
          }
        })
        .catch((err) => {
          if (cancelled || (err as any)?.name === 'AbortError') return;
          console.warn('Error fetching homepage heroes, recovering from valid offline cache:', err);
          const cached = readCachedHeroes();
          if (cached.length > 0 && !heroReadyRef.current && !cacheApplyStartedRef.current) {
            cacheApplyStartedRef.current = true;
            void applyHeroes(cached, { persist: false });
          }
        });
    };

    // A valid cached CMS hero can be shown only after its first image decodes.
    const initialCache = displayedSlidesRef.current;
    if (initialCache.length > 0) {
      cacheApplyStartedRef.current = true;
      void applyHeroes(initialCache, { persist: false });
    }

    // Initial load
    loadHeroes();

    // Supabase Realtime Channel Subscription for zoal_homepage_heroes
    const channel = supabaseClient
      .channel('zoal_homepage_heroes_realtime_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'zoal_homepage_heroes' },
        () => loadHeroes()
      )
      .subscribe();

    // Cross-tab and manual synchronization listeners
    const handleCustomUpdate = () => loadHeroes();
    const handleStorageUpdate = (e: StorageEvent) => {
      if (e.key === 'zoal_hero_last_update') {
        loadHeroes();
      }
    };
    window.addEventListener('zoal_hero_settings_updated', handleCustomUpdate);
    window.addEventListener('storage', handleStorageUpdate);

    return () => {
      cancelled = true;
      controller.abort();
      supabaseClient.removeChannel(channel);
      window.removeEventListener('zoal_hero_settings_updated', handleCustomUpdate);
      window.removeEventListener('storage', handleStorageUpdate);
    };
  }, []);

  const isAr = i18n.language === 'ar';

  // The blackletter display font reads best in Title Case. CMS values may be stored in ALL CAPS.
  const SMALL_WORDS = /^(a|an|and|at|by|for|in|of|on|or|the|to)$/i;
  // Title Case across the whole headline: small words stay lowercase, except the first word of line 1.
  const heroLine = (text: string, isFirstLine = false) => {
    if (isAr || !text) return text;
    return text
      .toLowerCase()
      .split(/\s+/)
      .map((word, index) =>
        SMALL_WORDS.test(word) && !(isFirstLine && index === 0)
          ? word
          : word.replace(/(^|[-\u2019'])(\p{L})/gu, (_m, prefix, ch) => prefix + ch.toUpperCase())
      )
      .join(' ');
  };

  const slides = useMemo(() => dbSlides.map((h) => {
    const titleParts = pickLocalized(h.hero_title_ar, h.hero_title, isAr).split('|');

    return {
      line1: titleParts[0] || '',
      line2: titleParts[1] || '',
      line3: titleParts[2] || '',
      line4: titleParts[3] || '',
      tag: pickLocalized(h.hero_subtitle_ar, h.hero_subtitle, isAr),
      subtitle: pickLocalized(h.hero_description_ar, h.hero_description, isAr),
      img: getHeroImageUrl(h, isMobile),
      cta_text: pickLocalized(h.cta_text_ar, h.cta_text, isAr) || t('home.hero.shop_button'),
      cta_link: h.cta_link || 'store',
    };
  }), [dbSlides, isAr, isMobile, t]);

  // Next / Previous navigation: preload the target image so copy never lands on the wrong photo.
  const requestSlideChange = useCallback(async (direction: 1 | -1) => {
    if (!isHeroReady || slides.length === 0) return;
    const from = activeSlideRef.current;
    let target = from + direction;
    if (target >= slides.length) target = carouselSettings.loop ? 0 : from;
    if (target < 0) target = carouselSettings.loop ? slides.length - 1 : from;
    if (target === from) return;

    const imageUrl = slides[target]?.img;
    if (!imageUrl) return;
    const token = ++navSeqRef.current;

    if (!preloadedSlideUrlsRef.current.has(imageUrl)) {
      const ready = await preloadHeroImage(imageUrl);
      if (token !== navSeqRef.current) return;
      if (!ready) {
        console.warn('[Hero] Target slide image is not ready; keeping the current slide.');
        return;
      }
      preloadedSlideUrlsRef.current.add(imageUrl);
    }

    if (token !== navSeqRef.current) return;
    activeSlideRef.current = target;
    setActiveSlide(target);
  }, [carouselSettings.loop, isHeroReady, slides]);

  const handleNext = useCallback(() => {
    void requestSlideChange(1);
  }, [requestSlideChange]);

  const handlePrev = useCallback(() => {
    void requestSlideChange(-1);
  }, [requestSlideChange]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        if (isAr) handlePrev(); else handleNext();
      }
      if (e.key === 'ArrowLeft') {
        if (isAr) handleNext(); else handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev, isAr]);

  // Touch Swipe handlers
  const touchStartRef = useRef<number | null>(null);
  const touchEndRef = useRef<number | null>(null);
  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    touchEndRef.current = null;
    touchStartRef.current = e.targetTouches[0].clientX;
    setIsPaused(true);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    touchEndRef.current = e.targetTouches[0].clientX;
  };

  const onTouchEnd = () => {
    const start = touchStartRef.current;
    const end = touchEndRef.current;
    touchStartRef.current = null;
    touchEndRef.current = null;
    setIsPaused(false);
    if (start === null || end === null) return;
    const distance = start - end;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isAr ? isLeftSwipe : isRightSwipe) handlePrev();
    else if (isAr ? isRightSwipe : isLeftSwipe) handleNext();
  };

  // Warm the remaining slide images after the first slide is visible, so carousel
  // transitions can swap image and copy together without a loading gap.
  useEffect(() => {
    if (!isHeroReady || slides.length <= 1) return;
    let cancelled = false;
    const warmSlides = () => {
      slides.forEach((slide) => {
        if (!slide.img || preloadedSlideUrlsRef.current.has(slide.img)) return;
        void preloadHeroImage(slide.img).then((ready) => {
          if (!cancelled && ready) preloadedSlideUrlsRef.current.add(slide.img);
        });
      });
    };

    let initialTimer: ReturnType<typeof setTimeout> | undefined;
    let idleId: number | undefined;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      idleId = window.requestIdleCallback(warmSlides, { timeout: 2500 });
    } else {
      initialTimer = setTimeout(warmSlides, 600);
    }

    return () => {
      cancelled = true;
      if (initialTimer !== undefined) clearTimeout(initialTimer);
      if (idleId !== undefined && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [isHeroReady, slides]);

  // Autoplay timer
  useEffect(() => {
    if (!carouselSettings.autoplay || isPaused || slides.length <= 1 || !isHeroReady || !carouselSettings.duration || carouselSettings.duration === 0) return;
    const timer = setInterval(() => {
      handleNext();
    }, carouselSettings.duration * 1000);
    return () => clearInterval(timer);
  }, [carouselSettings.autoplay, carouselSettings.duration, slides.length, isHeroReady, isPaused, handleNext]);

  const pillars = [
    { id: 'coffee', name: t('home.categories.coffee'), tag: t('home.categories.coffee_tag'), icon: Coffee, img: OUR_SPACE_STATIC.coffee },
    { id: 'bakery', name: t('home.categories.bakery'), tag: t('home.categories.bakery_tag'), icon: Cookie, img: OUR_SPACE_STATIC.bakery },
    { id: 'market', name: t('home.categories.market'), tag: t('home.categories.market_tag'), icon: ShoppingBag, img: OUR_SPACE_STATIC.market },
    { id: 'fashion', name: t('home.categories.fashion'), tag: t('home.categories.fashion_tag'), icon: Shirt, img: OUR_SPACE_STATIC.fashion },
    { id: 'thobes', name: t('home.categories.thobes'), tag: t('home.categories.thobes_tag'), icon: ThobeIcon, img: OUR_SPACE_STATIC.thobes },
  ];

  const currentSlide = isHeroReady ? slides[activeSlide] : null;

  const moveSpace = (direction: 1 | -1) => {
    setActiveSpaceIndex((current) => (current + direction + pillars.length) % pillars.length);
  };

  const handleSpaceTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const touch = e.touches[0];
    if (touch) spaceTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleSpaceTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
  };

  const handleSpaceTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const start = spaceTouchStartRef.current;
    spaceTouchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy)) return;
    const goNext = isAr ? dx > 0 : dx < 0;
    moveSpace(goNext ? 1 : -1);
  };

  const handleSpaceTouchCancel = (e: React.TouchEvent) => {
    e.stopPropagation();
    spaceTouchStartRef.current = null;
  };

  if (!currentSlide) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={isAr ? 'جارٍ تحميل العروض المميزة' : 'Loading featured collections'}
        dir={isAr ? 'rtl' : 'ltr'}
        className="relative min-h-[100svh] bg-[#01020B] overflow-hidden flex flex-col justify-between"
      >
        <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_55%_at_50%_35%,rgba(212,175,55,0.10),rgba(1,2,11,0)_65%)]" />
          <div className="absolute inset-x-[5%] top-[18%] bottom-[12%] rounded-sm border border-[#D4AF37]/15" />
        </div>

        <div
          aria-hidden="true"
          className="relative z-20 flex-grow flex items-center px-4 sm:px-6 lg:px-10 pt-[88px] sm:pt-[96px] lg:pt-[108px] pb-10 sm:pb-14"
        >
          <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-10 xl:gap-16 items-center">
            <div className="lg:col-span-6 xl:col-span-7 flex flex-col space-y-6">
              <div className="h-3 w-36 sm:w-48 rounded-full border border-[#D4AF37]/25 bg-[#D4AF37]/10 animate-pulse" />
              <div className="min-h-[190px] sm:min-h-[250px] md:min-h-[290px] rounded-sm border border-[#D4AF37]/20 bg-[linear-gradient(135deg,rgba(212,175,55,0.06),rgba(1,2,11,0.2)_45%,rgba(212,175,55,0.03))] px-5 sm:px-7 py-6 flex flex-col justify-center gap-4 animate-pulse">
                <div className="h-7 sm:h-12 w-[78%] rounded-sm bg-[#D4AF37]/10" />
                <div className="h-7 sm:h-12 w-[58%] rounded-sm bg-[#D4AF37]/10" />
                <div className="h-7 sm:h-12 w-[68%] rounded-sm bg-[#D4AF37]/20" />
              </div>
              <div className="space-y-2.5 animate-pulse">
                <div className="h-3 sm:h-3.5 w-[86%] sm:w-[70%] max-w-lg rounded-full bg-white/[0.06]" />
                <div className="h-3 sm:h-3.5 w-[62%] sm:w-[48%] max-w-lg rounded-full bg-white/[0.05]" />
              </div>
              <div className="h-11 sm:h-12 w-44 sm:w-56 rounded-sm border border-[#D4AF37]/25 bg-[#D4AF37]/20 animate-pulse" />
            </div>

            <div className="lg:col-span-6 xl:col-span-5 w-full min-w-0">
              <div className="h-4 w-32 mb-5 rounded-full bg-white/[0.06] animate-pulse" />
              <div dir={isAr ? 'rtl' : 'ltr'} className="relative w-full overflow-hidden" style={{ aspectRatio: '25 / 12' }}>
                {[-1, 0, 1].map((offset) => (
                  <div
                    key={offset}
                    className={`absolute left-1/2 top-1/2 aspect-[4/3] w-[64%] overflow-hidden rounded-sm border animate-pulse ${offset === 0 ? 'border-[#D4AF37]/20 bg-[linear-gradient(145deg,rgba(212,175,55,0.08),rgba(10,10,10,0.35)_55%,rgba(0,0,0,0.25))]' : 'border-[#D4AF37]/10 bg-black/40'}`}
                    style={{ transform: `translate3d(calc(-50% + ${offset * 58}%), -50%, 0) scale(${offset === 0 ? 1 : 0.93})`, zIndex: offset === 0 ? 20 : 10 }}
                  >
                    {offset === 0 && (
                      <>
                        <div className="absolute top-3 start-3 h-6 w-12 rounded-full border border-[#D4AF37]/20 bg-black/30" />
                        <div className="absolute inset-x-3 bottom-3 h-2 w-2/5 rounded-full bg-[#D4AF37]/15" />
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="relative min-h-[100svh] bg-black overflow-hidden flex flex-col justify-between"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      
      {/* Background cinematic fading images */}
      <div className="absolute inset-0 z-0">
        {slides.map((slide, index) => {
          const isCurrent = index === activeSlide;
          if (!isCurrent && !loadAllSlides) return null;
          const speedSec = (carouselSettings.speed || 1000) / 1000;
          const effectClass = carouselSettings.effect === 'zoom'
            ? (isCurrent ? 'opacity-65 scale-100' : 'opacity-0 scale-105')
            : carouselSettings.effect === 'slide'
            ? (isCurrent ? 'opacity-65 translate-x-0' : 'opacity-0 translate-x-8')
            : (isCurrent ? 'opacity-65' : 'opacity-0');

          return (
            <div
              key={index}
              className={`absolute inset-0 ${isCurrent ? '' : 'transition-all ease-in-out'} ${effectClass}`}
              style={isCurrent ? { opacity: 1 } : { transitionDuration: `${speedSec}s` }}
            >
              {/* Cinematic top-and-bottom gradient plus a soft-light blend mask for rich presence */}
              <div className="absolute inset-0 bg-gradient-to-b from-black/90 via-[#000000]/40 to-black z-10" />
              <div className="absolute inset-0 bg-[#0c0c0c]/15 mix-blend-soft-light z-10 pointer-events-none" />
              <img
                src={slide.img}
                alt={isCurrent ? `${slide.tag} - ${slide.line1} ${slide.line2} ${slide.line3}` : ''}
                aria-hidden={!isCurrent}
                loading={isCurrent ? 'eager' : 'lazy'}
                fetchPriority={isCurrent ? 'high' : 'low'}
                decoding={isCurrent ? 'sync' : 'async'}
                draggable={false}
                className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
              />
            </div>
          );
        })}
      </div>

      {/* Floating Gold Flare Particles Layer */}
      <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden mix-blend-screen opacity-50 [&>*]:motion-reduce:animate-none" aria-hidden="true">
        <div className="absolute top-[20%] left-[15%] w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-ping" style={{ animationDuration: '3s' }} />
        <div className="absolute top-[60%] left-[80%] w-1 h-1 rounded-full bg-amber-200/40 animate-pulse" style={{ animationDuration: '4s' }} />
        <div className="absolute top-[80%] left-[30%] w-1.5 h-1.5 rounded-full bg-[#D4AF37]/20 animate-ping" style={{ animationDuration: '5s' }} />
        <div className="absolute top-[40%] left-[70%] w-1.5 h-1.5 bg-amber-100 rounded-full opacity-30 animate-pulse" style={{ animationDuration: '6s' }} />
      </div>

      {/* Hero Editorial Divided Grid */}
      <div className="relative z-20 flex-grow flex items-center px-4 sm:px-6 lg:px-10 pt-[88px] sm:pt-[96px] lg:pt-[108px] pb-10 sm:pb-14">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-10 xl:gap-16 items-center">
          
          {/* Left Column: Hero Typography */}
          <div 
            className={`lg:col-span-6 xl:col-span-7 flex w-full flex-col items-stretch justify-center ${isAr ? 'text-right' : 'text-left'}`}
            dir={isAr ? "rtl" : "ltr"}
          >
            
            {/* Tagline Indicator - Fade in and slide slightly */}
            <motion.div 
              key={`tag-${activeSlide}`}
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className={`text-[#D4AF37] text-xs ${isAr ? 'tracking-[0.2em]' : 'tracking-[0.45em]'} uppercase font-display select-none flex w-full items-center justify-start gap-2 mb-4 sm:mb-5`}
            >
              <span className="w-2 h-2 shrink-0 rounded-full bg-[#D4AF37] animate-pulse rtl:order-2"></span>
              <span className="rtl:order-1">{currentSlide.tag}</span>
            </motion.div>

            {/* Majestic Main Heading - Heritage calligraphic display, Title rises from bottom! */}
            <h1
              aria-label={[currentSlide.line1, currentSlide.line2, currentSlide.line3, currentSlide.line4].filter(Boolean).join(' ')}
              className="w-full max-w-full min-h-[150px] sm:min-h-[250px] md:min-h-[290px] flex flex-col justify-center overflow-visible text-start font-normal normal-case tracking-normal break-words"
              style={{
                fontFamily: isAr
                  ? "'Aref Ruqaa', 'Amiri', serif"
                  : "'UnifrakturMaguntia', 'UnifrakturCook', 'Pirata One', serif",
                fontSize: isAr ? 'clamp(2.2rem, 8vw, 5.25rem)' : 'clamp(2.4rem, 8.6vw, 6rem)',
                lineHeight: isAr ? 1.28 : 1.02,
                fontWeight: 400,
                textShadow: '0 2px 28px rgba(0,0,0,0.55)',
              }}
            >
              <span className="block pb-0.5">
                <motion.span 
                  key={`l1-${activeSlide}`}
                  initial={{ opacity: 0.9 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="block text-[#F8F8F8]"
                >
                  {heroLine(currentSlide.line1, true)}
                </motion.span>
              </span>
              <span className="block py-0.5">
                <motion.span 
                  key={`l2-${activeSlide}`}
                  initial={{ opacity: 0.9 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                  className="block text-[#F8F8F8] select-none"
                >
                  {heroLine(currentSlide.line2)}
                </motion.span>
              </span>
              <span className="block pt-0.5">
                <motion.span 
                  key={`l3-${activeSlide}`}
                  initial={{ opacity: 0.9 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                  className="block text-[#D4AF37]"
                >
                  {heroLine(currentSlide.line3)}
                </motion.span>
              </span>
              {currentSlide.line4 && (
                <span className="block pt-0.5">
                  <motion.span 
                    key={`l4-${activeSlide}`}
                    initial={{ opacity: 0.9 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="block text-[#D4AF37]"
                  >
                    {heroLine(currentSlide.line4)}
                  </motion.span>
                </span>
              )}
            </h1>

            {/* Subtitle description - Fades in gently */}
            <div className="mt-4 sm:mt-5 min-h-[52px] sm:min-h-[64px] w-full">
              <motion.p 
                key={`sub-${activeSlide}`}
                initial={{ opacity: 0.9 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className={`text-zinc-200 w-full max-w-[34rem] text-start text-sm sm:text-base md:text-[17px] leading-7 sm:leading-8 ${isAr ? 'tracking-normal' : 'tracking-[0.01em]'} font-sans [text-shadow:0_1px_16px_rgba(0,0,0,0.65)]`}
              >
                {currentSlide.subtitle}
              </motion.p>
            </div>

            {/* CTA action buttons - Fixed across all slides */}
            <motion.div 
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 sm:mt-8 flex w-full flex-col sm:flex-row items-stretch sm:items-center justify-start gap-3 sm:gap-4"
            >
              <button
                onClick={() => {
                  if (setSelectedCategoryFilter) setSelectedCategoryFilter('all');
                  setCurrentPage(currentSlide.cta_link || 'store');
                }}
                className={`inline-flex min-h-[52px] sm:min-h-[54px] w-full sm:w-auto items-center justify-center px-6 sm:px-10 py-3.5 sm:py-4 bg-[#D4AF37] text-black border border-[#D4AF37] text-xs sm:text-[11px] font-display font-bold ${isAr ? 'tracking-normal' : 'tracking-[0.18em] sm:tracking-[0.22em]'} uppercase whitespace-nowrap hover:bg-white hover:text-black hover:border-white transition-all duration-300 cursor-pointer shadow-[0_0_24px_rgba(212,175,55,0.28)] hover:shadow-[0_0_34px_rgba(255,255,255,0.4)]`}
              >
                {currentSlide.cta_text}
              </button>
            </motion.div>

            {/* Geographic Location Indicator */}
            <div className="flex w-full flex-wrap items-center justify-start gap-4 mt-6 sm:mt-8">
              <motion.div 
                initial={{ opacity: 0.85 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className={`flex items-center gap-2 text-zinc-400 text-[9px] sm:text-[10px] uppercase ${isAr ? 'tracking-[0.12em]' : 'tracking-[0.22em]'} font-mono select-none`}
              >
                <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#D4AF37]/60" />
                <span>{t('home.hero.location')}</span>
              </motion.div>
            </div>

          </div>

          {/* Right Column: Our Spaces grid */}
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="lg:col-span-6 xl:col-span-5 w-full min-w-0"
          >
            <div className="mb-4 sm:mb-5 flex w-full items-center justify-between gap-3">
              <motion.div
                initial={{ opacity: 0.85, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                className={`flex min-w-0 items-center gap-3 text-[10px] uppercase text-zinc-200 font-display [text-shadow:0_1px_8px_rgba(0,0,0,0.9)] ${isAr ? 'tracking-[0.14em]' : 'tracking-[0.4em]'}`}
              >
                <span className="h-px w-6 shrink-0 bg-[#D4AF37]/60" aria-hidden="true" />
                <span className="truncate">{t('home.hero.our_spaces')}</span>
              </motion.div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => moveSpace(-1)}
                  aria-label={t('home.hero.spaces_prev')}
                  title={t('home.hero.spaces_prev')}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-[#F0D78A] backdrop-blur-md transition-[color,background-color,border-color] duration-300 hover:border-[#D4AF37]/70 hover:bg-[#D4AF37]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] motion-reduce:transition-none"
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSpace(1)}
                  aria-label={t('home.hero.spaces_next')}
                  title={t('home.hero.spaces_next')}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/35 text-[#F0D78A] backdrop-blur-md transition-[color,background-color,border-color] duration-300 hover:border-[#D4AF37]/70 hover:bg-[#D4AF37]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] motion-reduce:transition-none"
                >
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Depth carousel: the active card sits centered and forward, with peeking side cards behind. */}
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              role="region"
              aria-roledescription={isAr ? 'عرض شرائح' : 'carousel'}
              aria-label={t('home.hero.our_spaces')}
              onTouchStart={handleSpaceTouchStart}
              onTouchMove={handleSpaceTouchMove}
              onTouchEnd={handleSpaceTouchEnd}
              onTouchCancel={handleSpaceTouchCancel}
              className="relative isolate w-full touch-pan-y overflow-hidden"
              style={{ aspectRatio: '25 / 12' }}
            >
              <div className="absolute inset-0 overflow-hidden">
                {pillars.map((p, idx) => {
                const IconComp = p.icon;
                const rawDelta = (idx - activeSpaceIndex + pillars.length) % pillars.length;
                const offset = rawDelta === 0 ? 0 : rawDelta <= 2 ? rawDelta : rawDelta - pillars.length;
                const visualDelta = isAr ? -offset : offset;
                const absOffset = Math.abs(offset);
                const isActiveSpace = offset === 0;
                const isSideSpace = absOffset === 1;
                const isFarSpace = absOffset >= 2;
                const translatePercent = isActiveSpace ? 0 : isSideSpace ? visualDelta * 58 : visualDelta * 120;
                const cardScale = isActiveSpace ? 1 : isSideSpace ? 0.93 : 0.86;
                const cardOpacity = isActiveSpace ? 1 : isSideSpace ? 0.78 : 0;
                const cardFilter = isActiveSpace ? 'none' : isSideSpace ? 'brightness(0.72) saturate(0.88)' : 'brightness(0.5)';
                const cardTransform = `translate3d(calc(-50% + ${translatePercent}%), -50%, 0) scale(${cardScale})`;
                const arrowShiftClass = isActiveSpace && !reduceMotion ? 'translate-x-0.5 rtl:-translate-x-0.5' : '';

                return (
                  <button
                    key={p.id}
                    type="button"
                    tabIndex={isFarSpace ? -1 : 0}
                    aria-hidden={isFarSpace || undefined}
                    aria-label={isActiveSpace ? t('home.hero.explore_pillar', { name: p.name }) : t('home.hero.spaces_show', { name: p.name })}
                    aria-current={isActiveSpace ? 'true' : undefined}
                    data-space-active={isActiveSpace ? 'true' : 'false'}
                    data-space-offset={offset}
                    onClick={() => {
                      if (!isActiveSpace) {
                        setActiveSpaceIndex(idx);
                        return;
                      }
                      if (setSelectedCategoryFilter) {
                        setSelectedCategoryFilter(p.id);
                      }
                      setCurrentPage('store');
                      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
                    }}
                    style={{
                      transform: cardTransform,
                      opacity: cardOpacity,
                      filter: cardFilter,
                      zIndex: isActiveSpace ? 20 : isSideSpace ? 10 : 0,
                      pointerEvents: isFarSpace ? 'none' : 'auto',
                      transition: reduceMotion
                        ? 'none'
                        : 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease, filter 500ms ease',
                      willChange: reduceMotion ? undefined : 'transform, opacity, filter',
                    }}
                    className={`group absolute left-1/2 top-1/2 flex aspect-[4/3] w-[64%] cursor-pointer flex-col justify-between overflow-hidden rounded-sm border bg-[#0b0a09] p-4 text-start shadow-[0_18px_50px_rgba(0,0,0,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37] motion-reduce:transition-none ${isActiveSpace ? 'border-[#D4AF37]/70' : 'border-white/10'}`}
                  >
                    {/* Warm fallback surface so each tile reads as a finished card while its photo loads. */}
                    <div className="absolute inset-0 z-0 bg-[radial-gradient(130%_130%_at_100%_0%,rgba(212,175,55,0.14),transparent_58%),linear-gradient(160deg,#191410_0%,#0e0c0a_58%,#070605_100%)]" />

                    {/* Uniform 4:3 framed image slot for all five spaces */}
                    <div className="absolute inset-0 z-0 overflow-hidden">
                      <img
                        src={p.img}
                        alt={p.name}
                        className={`h-full w-full object-cover object-center transition-[translate,scale,opacity] duration-700 ease-out group-hover:scale-[1.06] group-hover:translate-x-1 group-hover:opacity-90 group-focus-visible:scale-[1.06] group-focus-visible:translate-x-1 group-focus-visible:opacity-90 rtl:group-hover:-translate-x-1 rtl:group-focus-visible:-translate-x-1 select-none pointer-events-none motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:translate-x-0 motion-reduce:group-focus-visible:scale-100 motion-reduce:group-focus-visible:translate-x-0 motion-reduce:rtl:group-hover:translate-x-0 motion-reduce:rtl:group-focus-visible:translate-x-0 ${isActiveSpace ? 'opacity-90' : 'opacity-65'}`}
                        width={640}
                        height={480}
                        decoding="async"
                        loading="eager"
                        onError={(e) => {
                          const el = e.currentTarget;
                          const fallback = OUR_SPACE_FALLBACK[p.id];
                          // Swap a broken bundled file for the site editorial backup once, then hide it.
                          if (el.dataset.fallbackApplied !== '1' && fallback) {
                            el.dataset.fallbackApplied = '1';
                            el.src = fallback;
                            return;
                          }
                          el.style.display = 'none';
                        }}
                      />
                    </div>

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-4/5 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1/3 bg-gradient-to-b from-black/35 via-black/5 to-transparent" />
                    <div className="pointer-events-none absolute inset-0 z-10 bg-black/15 opacity-0 transition-opacity duration-500 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                    <span aria-hidden="true" className={`pointer-events-none absolute inset-x-3 top-0 z-30 h-px bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent transition-opacity duration-300 motion-reduce:transition-none ${isActiveSpace ? 'opacity-100' : 'opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100'}`} />
                    <span aria-hidden="true" className={`pointer-events-none absolute inset-0 z-20 rounded-sm border transition-opacity duration-300 motion-reduce:transition-none ${isActiveSpace ? 'border-[#D4AF37]/70 opacity-100' : 'border-[#D4AF37]/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`} />

                    <div className="relative z-20 flex w-full items-start justify-between gap-2">
                      <span dir="ltr" aria-hidden="true" className="inline-flex items-center rounded-full border border-[#D4AF37]/35 bg-black/35 px-2 py-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-[#F0D78A] tabular-nums backdrop-blur-md">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] backdrop-blur-md transition-colors duration-300 group-hover:border-[#D4AF37]/60 group-hover:bg-[#D4AF37]/10 group-focus-visible:border-[#D4AF37]/60 group-focus-visible:bg-[#D4AF37]/10 motion-reduce:transition-none">
                        <IconComp className="h-4 w-4 text-white/85 transition-colors duration-300 group-hover:text-[#F0D78A] group-focus-visible:text-[#F0D78A] motion-reduce:transition-none" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="relative z-20 mt-auto w-full">
                      <h3 className={`block min-h-[2.4rem] break-words pb-0.5 font-display font-bold uppercase text-white transition-colors duration-300 group-hover:text-[#F0D78A] group-focus-visible:text-[#F0D78A] motion-reduce:transition-none line-clamp-2 ${isAr ? 'text-[12px] leading-[1.45] tracking-normal sm:text-[13px]' : 'text-[11px] leading-tight tracking-[0.1em] sm:text-[12px] lg:text-[12px]'}`}>
                        {p.name}
                      </h3>
                      <div className="mt-1.5 flex w-full items-center justify-between gap-2">
                        <p className="min-w-0 flex-1 truncate font-sans text-[10px] leading-5 text-zinc-300/85 transition-colors duration-300 group-hover:text-zinc-200 motion-reduce:transition-none sm:text-[11px]" title={p.tag}>
                          {p.tag}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-[#F0D78A]">
                          <span className={`font-mono text-[8px] uppercase ${isAr ? 'tracking-[0.06em]' : 'tracking-[0.18em]'}`}>
                            {t('home.actions.explore')}
                          </span>
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] backdrop-blur-md transition-colors duration-300 group-hover:border-[#D4AF37]/60 group-hover:bg-[#D4AF37]/10 group-focus-visible:border-[#D4AF37]/60 group-focus-visible:bg-[#D4AF37]/10 motion-reduce:transition-none">
                            <ArrowRight aria-hidden="true" className={`h-3.5 w-3.5 transition-[translate] duration-300 group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 rtl:group-focus-visible:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-focus-visible:translate-x-0 motion-reduce:rtl:group-hover:translate-x-0 motion-reduce:rtl:group-focus-visible:translate-x-0 ${arrowShiftClass}`} />
                          </span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
                })}
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* Decorative vertical spacer / scroll prompt */}
      <motion.div 
        initial={{ opacity: 0.8, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="relative z-20 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pb-6 sm:pb-8 flex flex-col items-center"
      >
        {/* Scroll indicator with bounce animation */}
        <div className="flex flex-col items-center justify-center text-zinc-500 hover:text-[#D4AF37] transition-all duration-300">
          <span className="text-[9px] uppercase tracking-[0.3em] mb-2 pointer-events-none select-none">
            {t('home.hero.deepen_experience')}
          </span>
          <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none text-[#D4AF37]" />
        </div>
      </motion.div>

    </div>
  );
});
