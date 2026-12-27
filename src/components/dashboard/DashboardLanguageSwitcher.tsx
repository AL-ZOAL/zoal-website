import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Check } from 'lucide-react';
import { isArabicLanguage } from '../../i18n';
import { changeAppLanguage } from '../../lib/changeLanguage';

export default function DashboardLanguageSwitcher() {
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isAr = isArabicLanguage(i18n.language);

  const selectLanguage = async (lang: 'en' | 'ar') => {
    await changeAppLanguage(i18n, lang);
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  return (
    <div className="relative inline-block text-start" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="h-[26px] lg:h-[34px] px-2 lg:px-3.5 bg-zinc-950 hover:bg-zinc-900 border border-white/10 hover:border-[#D4AF37]/50 active:border-[#D4AF37] text-zinc-300 hover:text-white rounded-xs text-[8.5px] lg:text-[10px] font-mono uppercase tracking-wide lg:tracking-[0.25em] font-semibold transition-all duration-300 cursor-pointer flex items-center gap-1 lg:gap-2 select-none shadow-[0_2px_8px_rgba(0,0,0,0.5),0_0_8px_rgba(212,175,55,0.03)] hover:shadow-[0_2px_12px_rgba(0,0,0,0.6),0_0_12px_rgba(212,175,55,0.08)] hover:scale-[1.02] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60"
        title={isAr ? 'تغيير اللغة' : 'Change language'}
        aria-label={isAr ? 'تغيير اللغة' : 'Change language'}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <span className="text-[#D4AF37]" aria-hidden="true">
          {isAr ? 'العربية' : 'English'}
        </span>
        <ChevronDown
          className={`w-3 h-3 text-[#D4AF37] transition-transform duration-300 ease-out ${
            isOpen ? 'rotate-180' : 'rotate-0'
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label={isAr ? 'اختر اللغة' : 'Choose language'}
          className="absolute end-0 top-full mt-2 w-40 bg-zinc-950/95 backdrop-blur-xl border border-[#D4AF37]/30 shadow-[0_10px_30px_rgba(0,0,0,0.9),0_0_20px_rgba(212,175,55,0.08)] rounded-xs p-1 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!isAr}
            onClick={() => selectLanguage('en')}
            className={`w-full min-h-9 text-start px-2.5 py-2 rounded-xs text-xs font-mono tracking-wider flex items-center justify-between transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 ${
              !isAr
                ? 'bg-gradient-to-r rtl:bg-gradient-to-l from-[#D4AF37]/18 to-transparent border border-[#D4AF37]/40 shadow-[0_0_12px_rgba(212,175,55,0.15)] text-[#D4AF37] font-semibold'
                : 'text-zinc-300 hover:bg-zinc-900 border border-transparent hover:border-white/10'
            }`}
          >
            <span>English</span>
            {!isAr && <Check className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />}
          </button>

          <button
            type="button"
            role="menuitemradio"
            aria-checked={isAr}
            onClick={() => selectLanguage('ar')}
            className={`w-full min-h-9 text-start px-2.5 py-2 rounded-xs text-xs font-mono tracking-wider flex items-center justify-between transition-all cursor-pointer mt-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/60 ${
              isAr
                ? 'bg-gradient-to-r rtl:bg-gradient-to-l from-[#D4AF37]/18 to-transparent border border-[#D4AF37]/40 shadow-[0_0_12px_rgba(212,175,55,0.15)] text-[#D4AF37] font-semibold'
                : 'text-zinc-300 hover:bg-zinc-900 border border-transparent hover:border-white/10'
            }`}
          >
            <span>العربية</span>
            {isAr && <Check className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}
