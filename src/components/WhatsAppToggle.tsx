import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

interface WhatsAppToggleProps {
  isAr?: boolean;
  phone?: string;
  productName?: string;
  isStorePage?: boolean;
  currentPage?: string;
}

const DEFAULT_WHATSAPP_PHONE = '966567699315';
const DEFAULT_WHATSAPP_BASE_URL = 'https://wa.me/966567699315';

function getWhatsAppBaseUrl(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits || digits === DEFAULT_WHATSAPP_PHONE) return DEFAULT_WHATSAPP_BASE_URL;
  return `https://wa.me/${digits}`;
}

export default function WhatsAppToggle({
  isAr = false,
  phone,
  productName,
  isStorePage = false,
  currentPage
}: WhatsAppToggleProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const supportLabel = isAr ? 'دعم الهفوف / الدمام' : 'Al-Hofuf / Dammam support';
  const contextLabel = productName
    ? isAr
      ? `المنتج: ${productName}`
      : `Product: ${productName}`
    : isStorePage
      ? isAr
        ? 'صفحة المتجر'
        : 'Store page'
      : supportLabel;

  const message = productName
    ? isAr
      ? `مرحباً زول، أود الاستفسار عن: ${productName}`
      : `Hello ZOAL, I have a question about: ${productName}`
    : isStorePage
      ? isAr
        ? 'مرحباً زول، أتصفح المتجر وأحتاج إلى مساعدة.'
        : 'Hello ZOAL, I am browsing the Store and need help.'
      : isAr
        ? 'مرحباً زول، أحتاج إلى دعم من فرع الهفوف / الدمام.'
        : 'Hello ZOAL, I need support for Al-Hofuf / Dammam.';

  const whatsappUrl = `${getWhatsAppBaseUrl(phone)}?text=${encodeURIComponent(message)}`;
  const displayPhone = phone || '+966 56 769 9315';

  useEffect(() => {
    setOpen(false);
  }, [currentPage, productName]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open]);

  const positionClass =
    currentPage === 'checkout'
      ? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6'
      : 'bottom-4 sm:bottom-6';

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className={`zoal-whatsapp-toggle fixed right-4 sm:right-6 ${positionClass} z-[45] flex flex-col items-end print:hidden`}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            id="zoal-whatsapp-popover"
            role="dialog"
            aria-modal="false"
            aria-labelledby="zoal-whatsapp-title"
            dir={isAr ? 'rtl' : 'ltr'}
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 w-[min(19rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#D4AF37]/35 bg-[#080808]/98 text-white shadow-[0_18px_50px_rgba(0,0,0,0.85)] backdrop-blur-md"
          >
            <div className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
            <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <h3 id="zoal-whatsapp-title" className="font-display text-xs font-bold uppercase tracking-[0.18em] text-white">
                  {isAr ? 'واتساب زول' : 'ZOAL WhatsApp'}
                </h3>
                <p className="mt-1 truncate font-sans text-[10.5px] leading-relaxed text-zinc-400">
                  {contextLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                aria-label={isAr ? 'إغلاق نافذة واتساب' : 'Close WhatsApp popover'}
                className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]/60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 px-4 py-3.5">
              <p className="font-sans text-[11px] leading-relaxed text-zinc-300">
                {productName
                  ? isAr
                    ? 'أرسل رسالة سريعة عن هذا المنتج وسنرد عليك عبر واتساب.'
                    : 'Send a quick message about this product and we will reply on WhatsApp.'
                  : isAr
                    ? 'راسلنا بخصوص الطلبات أو التوصيل أو أي استفسار من فرع الهفوف / الدمام.'
                    : 'Message us about orders, delivery, or any question from Al-Hofuf / Dammam support.'}
              </p>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37] px-4 py-2.5 font-display text-[10.5px] font-bold uppercase tracking-[0.12em] text-black transition-colors hover:bg-[#e2bd44] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4DF9E]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080808]"
              >
                <span>{isAr ? 'تواصل عبر واتساب' : 'Chat on WhatsApp'}</span>
              </a>

              <p className="flex items-center justify-between gap-2 border-t border-white/5 pt-2.5 font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                <span>{supportLabel}</span>
                <span dir="ltr" className="text-zinc-400">{displayPhone}</span>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={isAr ? 'فتح دعم واتساب' : 'Open WhatsApp support'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="zoal-whatsapp-popover"
        className="zoal-whatsapp-toggle group relative flex h-12 w-12 items-center justify-center rounded-full border border-[#D4AF37]/55 bg-[#080808]/95 text-[#D4AF37] shadow-[0_8px_26px_rgba(0,0,0,0.55)] transition-colors duration-300 hover:border-[#D4AF37] hover:bg-[#0d0c08] hover:text-[#F4DF9E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/80 focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:h-[52px] sm:w-[52px]"
      >
        <span aria-hidden="true" className="zoal-whatsapp-ring pointer-events-none absolute inset-0 rounded-full border border-[#D4AF37]/65" />
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className="relative h-[22px] w-[22px] sm:h-6 sm:w-6"
        >
          <path d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.004c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.904-7.02Zm-7.01 15.24h-.004a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.7-.8-.23-.09-.4-.13-.57.12-.17.25-.66.8-.81.96-.15.17-.3.19-.55.06-.25-.12-1.06-.39-2.02-1.25-.75-.67-1.25-1.5-1.4-1.75-.15-.25-.02-.39.11-.51.11-.11.25-.3.37-.45.12-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.12-.57-1.37-.78-1.88-.2-.49-.41-.42-.57-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.44 1.03 2.61c.12.17 1.75 2.67 4.24 3.75.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.11-.23-.17-.48-.29Z" />
        </svg>
        <span className="sr-only">{isAr ? 'واتساب زول' : 'ZOAL WhatsApp'}</span>
      </button>
    </div>
  );
}
