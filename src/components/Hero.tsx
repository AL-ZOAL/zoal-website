import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Sparkles, MapPin, Coffee, Shirt, Home, Cookie, Cake, ShoppingBag } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { BusinessCategory } from '../types';
import { supabaseClient } from '../lib/supabaseClient';

const OUR_SPACE_STATIC = {
  coffee: '/assets/our-space/coffee.webp',
  bakery: '/assets/our-space/bakery.webp',
  market: '/assets/our-space/market.webp',
  fashion: '/assets/our-space/premium.webp',
  thobes: '/assets/our-space/thobes.webp',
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
  const renderTime = performance.now();
  console.count("[Audit] Hero render");
  console.log(`[Audit] Hero rendering. time: ${renderTime.toFixed(2)}ms`);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const { t, i18n } = useTranslation();
  const [dbSlides, setDbSlides] = useState<any[]>(() => readCachedHeroes());
  const [isHeroReady, setIsHeroReady] = useState(false);
  const activeSlideRef = useRef(0);
  const displayedSlidesRef = useRef<any[]>(dbSlides);
  const heroReadyRef = useRef(false);
  const applySeqRef = useRef(0);
  const navSeqRef = useRef(0);
  const cacheApplyStartedRef = useRef(false);
  const preloadedSlideUrlsRef = useRef<Set<string>>(new Set());
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' ? window.innerWidth < 640 : false);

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

  // Responsive logic to select between Desktop -> hero_image_desktop and Mobile -> hero_image_mobile
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640); // 640px is Tailwind's sm breakpoint
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [realtimeLatency, setRealtimeLatency] = useState<number | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<string>('connected');

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const isCurrentViewMobile = () => typeof window !== 'undefined' && window.innerWidth < 640;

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
      const mobileNow = isCurrentViewMobile();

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

    const loadHeroes = (isRealtime = false) => {
      const startTime = performance.now();
      fetch('/api/homepage-heroes', { signal: controller.signal })
        .then(async (res) => {
          console.log(`[Audit] Hero CMS fetch started at ${performance.now().toFixed(2)}ms`);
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
          const endTime = performance.now();
          console.log(`[Audit] Hero CMS data received. count: ${data.length}, time: ${endTime.toFixed(2)}ms`);
          if (isRealtime) {
            const latency = Math.round(endTime - startTime);
            setRealtimeLatency(latency);
            setRealtimeStatus('connected');
            console.log(`[Realtime Hero] Instant update received from Supabase. Propagation latency: ${latency}ms`);
          }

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
          setRealtimeStatus('offline-recovery');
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
    loadHeroes(false);

    // Supabase Realtime Channel Subscription for zoal_homepage_heroes
    const channel = supabaseClient
      .channel('zoal_homepage_heroes_realtime_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'zoal_homepage_heroes' },
        (payload) => {
          console.log('[Supabase Realtime] Hero table mutation detected:', payload);
          loadHeroes(true);
        }
      )
      .subscribe((status) => {
        console.log('[Supabase Realtime] Channel status:', status);
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('reconnecting');
        }
      });

    // Cross-tab and manual synchronization listeners
    const handleCustomUpdate = () => loadHeroes(true);
    const handleStorageUpdate = (e: StorageEvent) => {
      if (e.key === 'zoal_hero_last_update') {
        loadHeroes(true);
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
    // Localization switch with fallback only if the translation is missing (prevents cross-language leakage).
    const rawTitle = isAr
      ? (h.hero_title_ar && h.hero_title_ar.trim() ? h.hero_title_ar : h.hero_title)
      : (h.hero_title && h.hero_title.trim() ? h.hero_title : h.hero_title_ar);

    const titleParts = (rawTitle || '').split('|');

    const tag = isAr
      ? (h.hero_subtitle_ar && h.hero_subtitle_ar.trim() ? h.hero_subtitle_ar : h.hero_subtitle)
      : (h.hero_subtitle && h.hero_subtitle.trim() ? h.hero_subtitle : h.hero_subtitle_ar);

    const subtitle = isAr
      ? (h.hero_description_ar && h.hero_description_ar.trim() ? h.hero_description_ar : h.hero_description)
      : (h.hero_description && h.hero_description.trim() ? h.hero_description : h.hero_description_ar);

    const ctaText = isAr
      ? (h.cta_text_ar && h.cta_text_ar.trim() ? h.cta_text_ar : h.cta_text)
      : (h.cta_text && h.cta_text.trim() ? h.cta_text : h.cta_text_ar);

    return {
      line1: titleParts[0] || '',
      line2: titleParts[1] || '',
      line3: titleParts[2] || '',
      line4: titleParts[3] || '',
      tag: tag || '',
      subtitle: subtitle || '',
      img: getHeroImageUrl(h, isMobile),
      cta_text: ctaText || '',
      cta_link: h.cta_link || 'store',
      category: h.category,
    };
  }), [dbSlides, isAr, isMobile]);

  // SEO metadata is owned by components/SEO.tsx. The hero used to rewrite the
  // document head on every slide change, which produced duplicate and
  // contradictory tags (including a second canonical and a second JSON-LD block).
  useEffect(() => {
    return;
    if (slides.length === 0 || activeSlide >= slides.length) return;

    let seoTitle = '';
    let seoDesc = '';
    let ogImg = '';
    let twitterImg = '';
    let canonicalUrl = '';
    let jsonLdRaw = '';
    
    const currentRawHero = dbSlides.length > 0 ? dbSlides[activeSlide] : null;

    const makeAbsolute = (url: string) => {
      if (!url) return '';
      if (url.startsWith('http://') || url.startsWith('https://')) return url;
      return window.location.origin + url;
    };

    if (currentRawHero) {
      seoTitle = isAr
        ? (currentRawHero.seo_title_ar && currentRawHero.seo_title_ar.trim() ? currentRawHero.seo_title_ar : currentRawHero.seo_title)
        : (currentRawHero.seo_title && currentRawHero.seo_title.trim() ? currentRawHero.seo_title : currentRawHero.seo_title_ar);

      seoDesc = isAr
        ? (currentRawHero.seo_description_ar && currentRawHero.seo_description_ar.trim() ? currentRawHero.seo_description_ar : currentRawHero.seo_description)
        : (currentRawHero.seo_description && currentRawHero.seo_description.trim() ? currentRawHero.seo_description : currentRawHero.seo_description_ar);

      ogImg = isAr
        ? (currentRawHero.seo_og_image_ar && currentRawHero.seo_og_image_ar.trim() ? currentRawHero.seo_og_image_ar : currentRawHero.seo_og_image)
        : (currentRawHero.seo_og_image && currentRawHero.seo_og_image.trim() ? currentRawHero.seo_og_image : currentRawHero.seo_og_image_ar);

      if (!ogImg) {
        ogImg = isAr
          ? (currentRawHero.hero_image_mobile || currentRawHero.hero_image_desktop)
          : (currentRawHero.hero_image_desktop || currentRawHero.hero_image_mobile);
      }

      twitterImg = isAr
        ? (currentRawHero.seo_twitter_image_ar && currentRawHero.seo_twitter_image_ar.trim() ? currentRawHero.seo_twitter_image_ar : currentRawHero.seo_twitter_image)
        : (currentRawHero.seo_twitter_image && currentRawHero.seo_twitter_image.trim() ? currentRawHero.seo_twitter_image : currentRawHero.seo_twitter_image_ar);

      canonicalUrl = currentRawHero.seo_canonical_url || '';
      jsonLdRaw = currentRawHero.seo_json_ld || '';
    } else {
      // Hardcoded fallback sliders translated SEO content (no leakage)
      const defaultSeoTitles = isAr
        ? [
            'الزول الراقي | مجموعة أزياء الرجال الفاخرة',
            'الزول الراقي | قهوة مختصة سودانية أصيلة',
            'الزول الراقي | فخامة التصاميم والديكورات العريقة',
          ]
        : [
            'Al Zoal Al Raqi | Premium Traditional Menswear',
            'Al Zoal Al Raqi | Specialty Sudanese Coffee Beans',
            'Al Zoal Al Raqi | Bespoke Interior Designs & Decor',
          ];

      const defaultSeoDescs = isAr
        ? [
            'اكتشف أفخم الأثواب والعبايات والملابس الرجالية المطرزة بدقة وجودة عالية في الخرطوم ولندن.',
            'تذوق القهوة السودانية المختصة الفاخرة من حبوب البن المحمصة بعناية وبطابع تقليدي عريق.',
            'ديكورات ومساحات فخمة تجمع بين التراث السوداني الأصيل والحداثة العالمية المبهرة.',
          ]
        : [
            'Explore fine bespoke thobes, handcrafted apparel, and premium menswear representing Sudanese dignity.',
            'Indulge in authentic specialty coffee crafted with absolute passion and roasted to perfection.',
            'Experience handpicked artisan products and luxury interior aesthetics inspired by heritage.',
          ];

      seoTitle = defaultSeoTitles[activeSlide] || '';
      seoDesc = defaultSeoDescs[activeSlide] || '';
    }

    // 1. Title tag
    /*
    if (seoTitle) {
      document.title = seoTitle;
    } else {
      document.title = isAr ? 'الزول الراقي | فخامة الأزياء الرجالية والقهوة' : 'Al Zoal Al Raqi | Luxury Menswear & Coffee';
    }
    */

    // Helper functions for meta tags and links
    const setMetaTag = (propertyOrName: string, content: string, isProperty = true) => {
      const selector = isProperty ? `meta[property="${propertyOrName}"]` : `meta[name="${propertyOrName}"]`;
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(isProperty ? 'property' : 'name', propertyOrName);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const setLinkTag = (rel: string, href: string, hreflang?: string) => {
      const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`;
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        if (hreflang) el.setAttribute('hreflang', hreflang);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    // 2. Standard Meta Description tag
    const finalDesc = seoDesc || (isAr ? 'أثواب رجالية فاخرة، عطور شرقية، ومساحات قهوة مختصة متميزة.' : 'Luxury bespoke thobes, oriental fragrances, and premium specialty coffee.');
    setMetaTag('description', finalDesc, false);

    // 3. OpenGraph Tags
    const resolvedOgImg = makeAbsolute(ogImg || '/images/collections/thobes.jpeg');
    setMetaTag('og:title', document.title);
    setMetaTag('og:description', finalDesc);
    setMetaTag('og:image', resolvedOgImg);
    setMetaTag('og:type', 'website');
    setMetaTag('og:url', canonicalUrl || window.location.href);

    // 4. Twitter Card Tags
    const resolvedTwitterImg = makeAbsolute(twitterImg || resolvedOgImg);
    setMetaTag('twitter:card', 'summary_large_image', false);
    setMetaTag('twitter:title', document.title, false);
    setMetaTag('twitter:description', finalDesc, false);
    setMetaTag('twitter:image', resolvedTwitterImg, false);

    // 5. Canonical link tag
    const finalCanonicalUrl = canonicalUrl || (window.location.origin + (isAr ? '/?lng=ar' : '/?lng=en'));
    setLinkTag('canonical', finalCanonicalUrl);

    // 6. Dynamic alternate hreflangs
    setLinkTag('alternate', window.location.origin + '/?lng=en', 'en');
    setLinkTag('alternate', window.location.origin + '/?lng=ar', 'ar');
    setLinkTag('alternate', window.location.origin + '/', 'x-default');

    // 7. Structured JSON-LD Data Schema
    let jsonLdObj: any = null;
    if (jsonLdRaw) {
      try {
        jsonLdObj = JSON.parse(jsonLdRaw);
      } catch (e) {
        console.warn('Failed to parse custom SEO JSON-LD schema:', e);
      }
    }

    if (!jsonLdObj) {
      const isFashion = activeSlide === 0;
      const isCoffee = activeSlide === 1;
      jsonLdObj = {
        "@context": "https://schema.org",
        "@type": isFashion ? "Store" : isCoffee ? "Cafe" : "LocalBusiness",
        "name": isAr ? "الزول الراقي" : "Al Zoal Al Raqi",
        "description": finalDesc,
        "url": finalCanonicalUrl,
        "image": resolvedOgImg,
        "telephone": "+966567699315",
        "priceRange": "$$$",
        "address": {
          "@type": "PostalAddress",
          "streetAddress": "Al Hofuf",
          "addressLocality": "Al Hofuf",
          "addressRegion": "Eastern Province",
          "addressCountry": "SA"
        }
      };
    }

    let scriptEl = document.querySelector('script[type="application/ld+json"]#hero-seo-jsonld');
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.setAttribute('type', 'application/ld+json');
      scriptEl.setAttribute('id', 'hero-seo-jsonld');
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(jsonLdObj, null, 2);

    // Cleanup when component unmounts
    return () => {
      // Remove dynamically generated elements if necessary
      const jsonLdScript = document.querySelector('script[type="application/ld+json"]#hero-seo-jsonld');
      if (jsonLdScript) jsonLdScript.remove();
    };
  }, [activeSlide, slides, isAr, dbSlides]);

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
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev]);

  // Touch Swipe handlers
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
    setIsPaused(true);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrev();
    }
    setIsPaused(false);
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
    { id: 'coffee', name: t('home.categories.coffee'), desc: t('home.categories.coffee_desc'), icon: Coffee, img: OUR_SPACE_STATIC.coffee },
    { id: 'bakery', name: t('home.categories.bakery'), desc: t('home.categories.bakery_desc'), icon: Cookie, img: OUR_SPACE_STATIC.bakery },
    { id: 'market', name: t('home.categories.market'), desc: t('home.categories.market_desc'), icon: ShoppingBag, img: OUR_SPACE_STATIC.market },
    { id: 'fashion', name: t('home.categories.fashion'), desc: t('home.categories.fashion_desc'), icon: Shirt, img: OUR_SPACE_STATIC.fashion },
    { id: 'thobes', name: t('home.categories.thobes'), desc: t('home.categories.thobes_desc'), icon: ThobeIcon, img: OUR_SPACE_STATIC.thobes },
  ];

  const currentSlide = isHeroReady ? slides[activeSlide] : null;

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
          <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-7 flex flex-col space-y-6">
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

            <div className="lg:col-span-5 w-full">
              <div className="h-2.5 w-36 mx-auto lg:mx-0 mb-6 rounded-full bg-white/[0.06] animate-pulse" />
              <div className="grid grid-cols-2 gap-2 sm:gap-4">
                {[0, 1, 2, 3, 4].map((tile) => (
                  <div
                    key={tile}
                    className={`relative overflow-hidden h-[96px] min-[375px]:h-[106px] sm:h-[168px] md:h-48 border border-[#D4AF37]/15 bg-[linear-gradient(145deg,rgba(212,175,55,0.08),rgba(10,10,10,0.35)_55%,rgba(0,0,0,0.25))] animate-pulse ${tile === 4 ? 'col-span-2' : ''}`}
                  >
                    <div className="absolute top-3 right-3 rtl:right-auto rtl:left-3 h-7 w-7 rounded-full border border-[#D4AF37]/20 bg-black/30" />
                    <div className="absolute inset-x-3 bottom-3 h-2 w-2/5 rounded-full bg-[#D4AF37]/15" />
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
      <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden mix-blend-screen opacity-50">
        <div className="absolute top-[20%] left-[15%] w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-ping" style={{ animationDuration: '3s' }} />
        <div className="absolute top-[60%] left-[80%] w-1 h-1 rounded-full bg-amber-200/40 animate-pulse" style={{ animationDuration: '4s' }} />
        <div className="absolute top-[80%] left-[30%] w-1.5 h-1.5 rounded-full bg-[#D4AF37]/20 animate-ping" style={{ animationDuration: '5s' }} />
        <div className="absolute top-[40%] left-[70%] w-1.5 h-1.5 bg-amber-100 rounded-full opacity-30 animate-pulse" style={{ animationDuration: '6s' }} />
      </div>

      {/* Hero Editorial Divided Grid */}
      <div className="relative z-20 flex-grow flex items-center px-4 sm:px-6 lg:px-10 pt-[88px] sm:pt-[96px] lg:pt-[108px] pb-10 sm:pb-14">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-16 items-center">
          
          {/* Left Column: Hero Typography (60% equivalent: col-span-7) */}
          <div 
            className={`lg:col-span-7 flex flex-col justify-center space-y-6 ${isAr ? 'text-right items-end' : 'text-left items-start'}`}
            dir={isAr ? "rtl" : "ltr"}
          >
            
            {/* Tagline Indicator - Fade in and slide slightly */}
            <motion.div 
              key={`tag-${activeSlide}`}
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="text-[#D4AF37] text-xs tracking-[0.45em] uppercase font-display select-none flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-pulse"></span>
              {currentSlide.tag}
            </motion.div>

            {/* Majestic Main Heading - Heritage calligraphic display, Title rises from bottom! */}
            <h1
              aria-label={[currentSlide.line1, currentSlide.line2, currentSlide.line3, currentSlide.line4].filter(Boolean).join(' ')}
              className="w-full max-w-full min-h-[150px] sm:min-h-[250px] md:min-h-[290px] flex flex-col justify-center overflow-visible font-normal normal-case tracking-normal break-words"
              style={{
                fontFamily: isAr
                  ? "'Aref Ruqaa', 'Amiri', serif"
                  : "'UnifrakturMaguntia', 'UnifrakturCook', 'Pirata One', serif",
                fontSize: isAr ? 'clamp(2rem, 7.5vw, 5rem)' : 'clamp(2.25rem, 8vw, 5.5rem)',
                lineHeight: isAr ? 1.3 : 1.05,
                fontWeight: 400,
              }}
            >
              <span className="sr-only">ZOAL | زول — </span>
              <span className="block pb-1">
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
              <span className="block py-1">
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
              <span className="block pt-1">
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
                <span className="block pt-1">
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
            <div className="min-h-[48px] sm:min-h-[60px]">
              <motion.p 
                key={`sub-${activeSlide}`}
                initial={{ opacity: 0.9 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                className="text-zinc-300 w-[90%] sm:w-auto text-[11px] sm:text-sm tracking-wide max-w-lg leading-relaxed font-sans bg-black/10 backdrop-blur-xs p-1 rounded-sm"
              >
                {currentSlide.subtitle}
              </motion.p>
            </div>

            {/* CTA action buttons - Fixed across all slides */}
            <motion.div 
              initial={{ opacity: 0.92 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col sm:flex-row items-center gap-4 pt-1 sm:pt-4 sm:mt-auto"
            >
              <button
                onClick={() => {
                  if (setSelectedCategoryFilter) setSelectedCategoryFilter('all');
                  setCurrentPage(currentSlide.cta_link || 'store');
                }}
                className="inline-flex min-h-[44px] w-auto items-center justify-center px-4 py-2 sm:w-auto sm:px-10 sm:py-4 bg-[#D4AF37] text-black text-[11px] sm:text-[10px] font-bold tracking-widest sm:tracking-[0.2em] uppercase whitespace-nowrap hover:bg-white hover:text-black transition-all duration-300 cursor-pointer shadow-[0_0_20px_rgba(212,175,55,0.2)] hover:shadow-[0_0_30px_rgba(255,255,255,0.4)]"
              >
                {(() => {
                  const defaultText = currentSlide.cta_text || t('home.hero.shop_button');
                  if ((currentSlide as any)?.category === 'thobes' || (defaultText && defaultText.toUpperCase().includes('THOBES'))) {
                    return 'EXPLORE COLLECTION';
                  }
                  return defaultText;
                })()}
              </button>
            </motion.div>

            {/* Geographic Location Indicator */}
            <div className="flex flex-wrap items-center gap-4 mt-8 sm:mt-0 pt-2 sm:pt-6">
              <motion.div 
                initial={{ opacity: 0.85 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.2 }}
                className="flex items-center gap-1.5 sm:gap-2 text-zinc-500 text-[8px] sm:text-[9px] uppercase tracking-[0.25em] font-mono select-none"
              >
                <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#D4AF37]/60" />
                <span>{t('home.hero.location')}</span>
              </motion.div>
            </div>

          </div>

          {/* Right Column: Visual Experience Grid as the interactive Pillars (40% equivalent: col-span-5) */}
          <div className="lg:col-span-5 w-full">
            <motion.div 
              initial={{ opacity: 0.85, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="text-[10px] tracking-[0.4em] uppercase text-zinc-300 mb-6 font-display text-center lg:text-left [text-shadow:0_1px_8px_rgba(0,0,0,0.9)]"
            >
              {t('home.hero.our_spaces')}
            </motion.div>
            
            {/* Staggered container for pillars */}
            <div 
              className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-2 gap-2 sm:gap-4 h-full"
            >
              {pillars.map((p, idx) => {
                const IconComp = p.icon;
                
                // If there's an odd number of pillars (e.g. 5), the last one spans 2 columns
                const isLastAndOdd = idx === pillars.length - 1 && pillars.length % 2 !== 0;
                const gridClass = isLastAndOdd ? "col-span-2 md:col-span-2" : "";
                
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      if (setSelectedCategoryFilter) {
                        setSelectedCategoryFilter(p.id);
                      }
                      setCurrentPage('store');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    aria-label={t('home.hero.explore_pillar', { name: p.name })}
                    className={`group relative h-[96px] min-[375px]:h-[106px] sm:min-h-[168px] md:h-48 overflow-hidden bg-[#0b0a09] p-2.5 sm:p-5 md:p-6 text-left rtl:text-right transition-[transform,box-shadow] duration-400 hover:shadow-[0_14px_34px_rgba(0,0,0,0.55)] hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between ${gridClass}`}
                  >
                    {/* Warm fallback surface so the tile reads as a finished card when no photo loads */}
                    <div className="absolute inset-0 z-0 bg-[radial-gradient(130%_130%_at_100%_0%,rgba(212,175,55,0.14),transparent_58%),linear-gradient(160deg,#191410_0%,#0e0c0a_58%,#070605_100%)]" />

                    {/* Protected Static Image for OUR SPACE */}
                    <div className="absolute inset-0 z-0 overflow-hidden">
                      <img
                        src={p.img}
                        alt={p.name}
                        className="w-full h-full object-cover opacity-70 group-hover:opacity-90 transition-all duration-400 scale-100 group-hover:scale-[1.03] select-none pointer-events-none"
                        loading="eager"
                        onError={(e) => {
                          const el = e.currentTarget;
                          const fallback = OUR_SPACE_FALLBACK[p.id];
                          // Swap a broken bundled file for the local backup once, then hide it.
                          if (el.dataset.fallbackApplied !== '1' && fallback) {
                            el.dataset.fallbackApplied = '1';
                            el.src = fallback;
                            return;
                          }
                          el.style.display = 'none';
                        }}
                      />
                    </div>
                    
                    <div className="absolute inset-x-0 bottom-0 h-[88%] bg-gradient-to-t from-black via-black/70 to-transparent z-10" />
                    <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/60 via-black/15 to-transparent z-10 pointer-events-none" />

                    <div className="relative z-20 flex justify-between items-start w-full">
                      <span className="text-[9px] sm:text-[10px] font-mono tracking-widest text-[#D4AF37]/80 font-bold group-hover:text-[#D4AF37] transition-colors mt-0.5 sm:mt-1">
                        0{idx + 1}
                      </span>
                      <div className="flex items-center gap-2 sm:gap-3">
                        <span className="opacity-0 translate-x-2 group-hover:translate-x-0 group-hover:opacity-100 transition-all duration-400 text-[#D4AF37] text-[8px] sm:text-[9px] uppercase tracking-widest font-mono hidden sm:inline-block mt-0.5">
                          {t('home.actions.explore')} &rarr;
                        </span>
                        <div className="p-1 sm:p-2 rounded-full bg-black/40 border border-white/10 group-hover:border-[#D4AF37]/50 backdrop-blur-sm transition-all duration-400 group-hover:bg-[#D4AF37]/10 flex items-center justify-center">
                          <IconComp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-300 group-hover:text-[#D4AF37] transition-colors" aria-hidden="true" />
                        </div>
                      </div>
                    </div>

                    <div className="relative z-20 mt-auto pt-1 sm:pt-4">
                      <h3 className="text-white text-[9.5px] min-[375px]:text-[10.5px] sm:text-[13px] md:text-sm font-display uppercase tracking-widest font-bold group-hover:text-[#D4AF37] duration-400 leading-tight block line-clamp-2">
                        {p.name}
                      </h3>
                      <p className="hidden sm:block text-zinc-400 text-[10px] md:text-[11px] font-sans truncate mt-1.5 group-hover:text-zinc-300 transition-colors w-full">
                        {p.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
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
          <ChevronDown className="w-4 h-4 animate-bounce text-[#D4AF37]" />
        </div>
      </motion.div>

    </div>
  );
});
