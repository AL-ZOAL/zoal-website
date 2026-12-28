import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Cookie,
  X,
  Settings,
  ShieldCheck,
  BarChart2,
  Sparkles,
  Sliders,
  Lock,
  Check
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function CookieConsent() {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';

  const [isVisible, setIsVisible] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Custom preference toggle states
  const [analytics, setAnalytics] = useState(true);
  const [marketing, setMarketing] = useState(true);
  const [preferences, setPreferences] = useState(true);

  useEffect(() => {
    // Check if user has already stored consent
    const stored = localStorage.getItem('zoal_cookie_preferences');
    if (!stored) {
      // Show banner on first visit
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      try {
        const parsed = JSON.parse(stored);
        if (!parsed.accepted) {
          setIsVisible(true);
        } else {
          // Sync internal toggle states
          setAnalytics(parsed.analytics !== false);
          setMarketing(parsed.marketing !== false);
          setPreferences(parsed.preferences !== false);
        }
      } catch (e) {
        setIsVisible(true);
      }
    }

    // Listen to external events (e.g. from footer link or policy page to re-open settings)
    const handleOpenSettings = () => {
      const current = localStorage.getItem('zoal_cookie_preferences');
      if (current) {
        try {
          const parsed = JSON.parse(current);
          setAnalytics(parsed.analytics !== false);
          setMarketing(parsed.marketing !== false);
          setPreferences(parsed.preferences !== false);
        } catch (e) {
          // ignore
        }
      }
      setShowModal(true);
    };

    const handlePreferencesChange = () => {
      const updated = localStorage.getItem('zoal_cookie_preferences');
      if (updated) {
        try {
          const parsed = JSON.parse(updated);
          if (parsed.accepted) {
            setIsVisible(false);
            setAnalytics(parsed.analytics !== false);
            setMarketing(parsed.marketing !== false);
            setPreferences(parsed.preferences !== false);
          }
        } catch (e) {
          // ignore
        }
      }
    };

    window.addEventListener('zoal-open-cookie-settings', handleOpenSettings);
    window.addEventListener('zoal-cookie-preferences-changed', handlePreferencesChange);

    return () => {
      window.removeEventListener('zoal-open-cookie-settings', handleOpenSettings);
      window.removeEventListener('zoal-cookie-preferences-changed', handlePreferencesChange);
    };
  }, []);

  const savePreferences = (analyticsVal: boolean, marketingVal: boolean, preferencesVal: boolean) => {
    const prefs = {
      accepted: true,
      essential: true,
      analytics: analyticsVal,
      marketing: marketingVal,
      preferences: preferencesVal,
      timestamp: Date.now()
    };
    localStorage.setItem('zoal_cookie_preferences', JSON.stringify(prefs));
    setIsVisible(false);
    setShowModal(false);

    // Dispatch event to notify other components
    window.dispatchEvent(new Event('zoal-cookie-preferences-changed'));
  };

  const handleAcceptAll = () => {
    savePreferences(true, true, true);
  };

  const handleEssentialOnly = () => {
    savePreferences(false, false, false);
  };

  const handleSaveModalPreferences = () => {
    savePreferences(analytics, marketing, preferences);
  };

  return (
    <>
      {/* 1. LUXURY BOTTOM COOKIE BANNER */}
      <AnimatePresence>
        {isVisible && !showModal && (
          <motion.div
            id="zoal-cookie-consent-banner"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-3 bottom-3 z-[50] max-h-[75dvh] overflow-y-auto rounded-xl border border-[#D4AF37] bg-[#030303] p-3.5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.9),0_0_20px_rgba(212,175,55,0.1)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-full sm:max-w-md sm:rounded-lg sm:p-5 md:max-w-xl lg:max-w-4xl"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            {/* Top gold accent thread line */}
            <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />

            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="shrink-0 rounded-full border border-[#D4AF37]/20 bg-[#D4AF37]/10 p-1.5 text-[#D4AF37]">
                  <Cookie className="h-4 w-4" />
                </div>
                <h3 className="truncate text-sm font-display font-bold uppercase tracking-wider text-white">
                  {isAr ? 'الخصوصية وملفات تعريف الارتباط' : 'Privacy & Cookies'}
                </h3>
              </div>
              <button
                onClick={handleEssentialOnly}
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-sm p-2 text-zinc-500 transition-colors hover:text-white"
                title={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-3 line-clamp-2 text-xs leading-snug text-zinc-300 text-start sm:line-clamp-none">
              {isAr
                ? 'نستخدم ملفات تعريف الارتباط لتحسين تجربة التصفح، وتخصيص المحتوى، وتحليل الزيارات.'
                : 'We use cookies to improve your browsing experience, personalise content, and analyse traffic.'}
            </p>

            <div className="flex flex-col gap-2 border-t border-white/5 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex min-h-[40px] items-center self-start text-xs font-mono text-zinc-400 underline transition-colors hover:text-[#D4AF37] sm:self-center"
              >
                {isAr ? 'إعدادات الكوكيز' : 'Cookie Settings'}
              </button>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-nowrap sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={handleEssentialOnly}
                  className="min-h-[40px] rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-xs font-mono uppercase tracking-wider text-zinc-300 transition-all hover:border-white/20 hover:text-white whitespace-nowrap"
                >
                  {isAr ? 'الأساسية فقط' : 'Essential Only'}
                </button>
                <button
                  type="button"
                  onClick={handleEssentialOnly}
                  className="min-h-[40px] rounded-md border border-white/10 bg-zinc-900 px-3 py-2 text-xs font-mono uppercase tracking-wider text-zinc-300 transition-all hover:border-white/20 hover:text-white whitespace-nowrap"
                >
                  {isAr ? 'رفض الكل' : 'Reject All'}
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="col-span-2 min-h-[40px] rounded-md bg-[#D4AF37] px-4 py-2 text-xs font-mono font-semibold uppercase tracking-wider text-black shadow-md shadow-[#D4AF37]/10 transition-all hover:bg-[#e0b83e] whitespace-nowrap sm:col-span-1"
                >
                  {isAr ? 'قبول الكل' : 'Accept All'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. LIGHTWEIGHT PREFERENCES MODAL */}
      <AnimatePresence>
        {showModal && (
          <div
            id="zoal-cookie-preferences-modal"
            className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4"
            dir={isAr ? 'rtl' : 'ltr'}
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
              onClick={() => setShowModal(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />

            {/* Modal Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-lg max-h-[85dvh] overflow-y-auto overscroll-contain rounded-lg border border-[#D4AF37] bg-[#0a0a0a] p-4 text-white shadow-2xl sm:p-6"
            >
              {/* Top gold bar */}
              <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />

              {/* Header */}
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-2 text-[#D4AF37]">
                    <Settings className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-display font-bold uppercase tracking-wider text-white">
                      {isAr ? 'تفضيلات ملفات تعريف الارتباط' : 'Privacy & Cookie Preferences'}
                    </h3>
                    <p className="text-xs font-mono text-zinc-400">AL ZOAL AL RAQI Sovereign Experience</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-sm p-2 text-zinc-400 transition-colors hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Category Toggles List */}
              <div className="mb-6 max-h-[60vh] space-y-3 overflow-y-auto pe-1">
                {/* 1. Essential Cookies */}
                <div className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-zinc-900/80 p-3.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-white">
                        {isAr ? 'ملفات تعريف الارتباط الأساسية' : 'Essential Cookies'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-normal text-zinc-400">
                      {isAr
                        ? 'ضرورية لعمل الموقع بشكل صحيح، بما في ذلك الأمان والسلة وتسجيل الدخول.'
                        : 'Necessary for the website to function properly, including security, shopping cart, and authentication.'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded border border-[#D4AF37]/20 bg-[#D4AF37]/10 px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-[#D4AF37] flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    {isAr ? 'مُفعّلة دائماً' : 'Always Enabled'}
                  </span>
                </div>

                {/* 2. Analytics Cookies */}
                <div className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-zinc-900/50 p-3.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <BarChart2 className="h-4 w-4 shrink-0 text-zinc-400" />
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-white">
                        {isAr ? 'ملفات تحليلات الأداء' : 'Analytics Cookies'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-normal text-zinc-400">
                      {isAr
                        ? 'تساعدنا في فهم كيفية استخدام الزوار للموقع لتحسين الأداء والخدمة.'
                        : 'Help us understand how visitors interact with the website to improve user experience and performance.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnalytics(!analytics)}
                    aria-label={isAr ? 'ملفات تحليلات الأداء' : 'Analytics Cookies'}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer self-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none after:absolute after:-inset-3 after:content-['']"
                    style={{ backgroundColor: analytics ? '#D4AF37' : '#27272a' }}
                  >
                    <span
                      className="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow-lg ring-0 transition duration-200 ease-in-out"
                      style={{ transform: analytics ? (isAr ? 'translateX(-1rem)' : 'translateX(1rem)') : 'translateX(0)' }}
                    />
                  </button>
                </div>

                {/* 3. Marketing Cookies */}
                <div className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-zinc-900/50 p-3.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-zinc-400" />
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-white">
                        {isAr ? 'ملفات التسويق' : 'Marketing Cookies'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-normal text-zinc-400">
                      {isAr
                        ? 'تُستخدم لتقديم إعلانات وعروض مخصصة تتناسب مع اهتماماتك.'
                        : 'Used to deliver tailored advertisements and offer luxury recommendations based on your preferences.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMarketing(!marketing)}
                    aria-label={isAr ? 'ملفات التسويق' : 'Marketing Cookies'}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer self-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none after:absolute after:-inset-3 after:content-['']"
                    style={{ backgroundColor: marketing ? '#D4AF37' : '#27272a' }}
                  >
                    <span
                      className="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow-lg ring-0 transition duration-200 ease-in-out"
                      style={{ transform: marketing ? (isAr ? 'translateX(-1rem)' : 'translateX(1rem)') : 'translateX(0)' }}
                    />
                  </button>
                </div>

                {/* 4. Preference Cookies */}
                <div className="flex items-start justify-between gap-3 rounded-md border border-white/10 bg-zinc-900/50 p-3.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Sliders className="h-4 w-4 shrink-0 text-zinc-400" />
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-white">
                        {isAr ? 'ملفات التفضيلات الشخصية' : 'Preference Cookies'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-normal text-zinc-400">
                      {isAr
                        ? 'تسمح للموقع بتذكر خياراتك مثل اللغة والعملة والنسق المفضل.'
                        : 'Allow the website to remember choices you make such as language, currency, and theme preferences.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreferences(!preferences)}
                    aria-label={isAr ? 'ملفات التفضيلات الشخصية' : 'Preference Cookies'}
                    className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer self-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none after:absolute after:-inset-3 after:content-['']"
                    style={{ backgroundColor: preferences ? '#D4AF37' : '#27272a' }}
                  >
                    <span
                      className="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-black shadow-lg ring-0 transition duration-200 ease-in-out"
                      style={{ transform: preferences ? (isAr ? 'translateX(-1rem)' : 'translateX(1rem)') : 'translateX(0)' }}
                    />
                  </button>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2.5 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={handleSaveModalPreferences}
                  className="w-full rounded-md border border-white/15 bg-zinc-900 px-4 py-2.5 text-center text-xs font-mono uppercase tracking-wider text-zinc-300 transition-all hover:border-white/30 hover:text-white sm:w-auto"
                >
                  {isAr ? 'حفظ التفضيلات' : 'Save Preferences'}
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="w-full rounded-md bg-[#D4AF37] px-5 py-2.5 text-center text-xs font-mono font-semibold uppercase tracking-wider text-black shadow-md shadow-[#D4AF37]/10 transition-all hover:bg-[#e0b83e] sm:w-auto"
                >
                  {isAr ? 'قبول الكل' : 'Accept All'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
