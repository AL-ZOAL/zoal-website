import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Store,
  Truck
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ZOAL_BRANCH } from '../constants';
import { useBranding } from './BrandingContext';
import { localizedPath } from '../lib/languageUrls';
import { CATEGORY_CONTENT, STORE_CATEGORY_IDS } from '../lib/categoryContent';
import {
  DELIVERY_STATUS_LABELS,
  REGIONAL_PAGES,
  type RegionDeliveryStatus,
  type RegionId
} from '../lib/regionalAvailability';

interface RegionalCoverageProps {
  regionId: RegionId;
}

const STATUS_STYLES: Record<RegionDeliveryStatus, string> = {
  confirmed: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  checkout: 'border-gold-pure/30 bg-gold-pure/10 text-gold-pure',
  pending: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  not_eligible: 'border-rose-500/30 bg-rose-500/10 text-rose-300'
};

export default function RegionalCoverage({ regionId }: RegionalCoverageProps) {
  const { i18n } = useTranslation();
  const { settings } = useBranding();
  const isAr = i18n.language === 'ar';
  const lang: 'en' | 'ar' = isAr ? 'ar' : 'en';
  const page = REGIONAL_PAGES[regionId];
  const t = (copy: { en: string; ar: string }) => copy[lang];
  const phone = settings.phone || '+966 56 769 9315';
  const email = settings.email || 'alzoal3003@gmail.com';
  const whatsapp = `https://wa.me/${phone.replace(/[^0-9]/g, '')}`;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${ZOAL_BRANCH.lat},${ZOAL_BRANCH.lng}`;
  const storeHref = (categoryId?: string) =>
    localizedPath(categoryId ? `/store?category=${categoryId}` : '/store', lang);
  const otherRegions = (['al-hofuf', 'al-ahsa', 'dammam'] as RegionId[]).filter((id) => id !== regionId);

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="bg-black text-white min-h-screen pt-[84px] sm:pt-[108px] pb-20 font-sans">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <nav aria-label={isAr ? 'مسار التنقل' : 'Breadcrumb'}>
          <ol className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-zinc-500">
            <li>
              <a href={localizedPath('/', lang)} className="hover:text-gold-pure transition-colors">
                {isAr ? 'الرئيسية' : 'Home'}
              </a>
            </li>
            <li aria-hidden="true" className="text-zinc-700">/</li>
            <li aria-current="page" className="text-gold-pure">{t(page.breadcrumb)}</li>
          </ol>
        </nav>

        <header className="space-y-5">
          <span className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-gold-pure font-display">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            {isAr ? 'منطقة الخدمة' : 'Service Area'}
          </span>
          <h1 className="text-3xl sm:text-5xl font-display font-bold tracking-[0.08em] leading-tight max-w-4xl">
            {t(page.h1)}
          </h1>
          <p className="text-zinc-300 text-sm sm:text-base leading-relaxed max-w-3xl">
            {t(page.lede)}
          </p>
        </header>

        <section
          aria-label={t(page.statusTitle)}
          className={`border rounded-sm p-5 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-start ${
            page.hasPhysicalStore
              ? 'border-gold-pure/25 bg-gold-pure/[0.04]'
              : 'border-amber-500/25 bg-amber-500/[0.05]'
          }`}
        >
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
            page.hasPhysicalStore ? 'bg-gold-pure/10 text-gold-pure' : 'bg-amber-500/10 text-amber-300'
          }`}>
            {page.hasPhysicalStore
              ? <Store className="w-5 h-5" aria-hidden="true" />
              : <AlertTriangle className="w-5 h-5" aria-hidden="true" />}
          </div>
          <div className="space-y-1.5">
            <h2 className="text-white text-base sm:text-lg font-display font-semibold tracking-wide">
              {t(page.statusTitle)}
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm leading-relaxed">{t(page.statusBody)}</p>
          </div>
        </section>

        <section aria-labelledby="availability-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-[0.25em] text-gold-pure font-display">
                {isAr ? 'المصفوفة الموثّقة' : 'Verified Matrix'}
              </span>
              <h2 id="availability-heading" className="text-xl sm:text-2xl font-display font-semibold mt-1">
                {isAr ? 'توفر الأقسام في' : 'Category availability in'} {t(page.cityName)}
              </h2>
            </div>
            <p className="text-[10px] text-zinc-500 max-w-md leading-relaxed">
              {isAr
                ? 'الحالات أدناه مبنية على أعلام التوصيل في الكتالوج وقواعد إتمام الطلب الحالية.'
                : 'The statuses below are based on catalog delivery flags and the current checkout rules.'}
            </p>
          </div>

          <div className="md:hidden space-y-3">
            {STORE_CATEGORY_IDS.map((categoryId) => {
              const row = page.availability[categoryId];
              const category = CATEGORY_CONTENT[categoryId];
              return (
                <article key={categoryId} className="border border-white/10 bg-zinc-950/40 rounded-sm p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <a
                      href={storeHref(categoryId)}
                      className="text-white hover:text-gold-pure transition-colors inline-flex items-center gap-1.5 text-sm"
                    >
                      {category.label[lang]}
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </a>
                    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[9px] uppercase tracking-wider ${STATUS_STYLES[row.status]}`}>
                      {DELIVERY_STATUS_LABELS[row.status][lang]}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {isAr ? 'الاستلام:' : 'Pickup:'}{' '}
                    {page.hasPhysicalStore
                      ? (isAr ? 'متاح في الصالة الرئيسية' : 'At the flagship lounge')
                      : (isAr ? 'غير متاح في هذه المدينة' : 'Not available in this city')}
                  </p>
                  <p className="text-zinc-300 text-xs leading-relaxed">{t(row.note)}</p>
                </article>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto border border-white/10 rounded-sm">
            <table className="w-full min-w-[760px] border-collapse text-left rtl:text-right">
              <caption className="sr-only">
                {isAr
                  ? `توفر أقسام زول للتوصيل والاستلام في ${page.cityName.ar}`
                  : `ZOAL category pickup and delivery availability in ${page.cityName.en}`}
              </caption>
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                <tr>
                  <th scope="col" className="px-4 py-3 font-display">{isAr ? 'القسم' : 'Category'}</th>
                  <th scope="col" className="px-4 py-3 font-display">{isAr ? 'الاستلام' : 'Pickup'}</th>
                  <th scope="col" className="px-4 py-3 font-display">{isAr ? 'حالة التوصيل' : 'Delivery status'}</th>
                  <th scope="col" className="px-4 py-3 font-display">{isAr ? 'التفاصيل' : 'What this means'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs sm:text-sm">
                {STORE_CATEGORY_IDS.map((categoryId) => {
                  const row = page.availability[categoryId];
                  const category = CATEGORY_CONTENT[categoryId];
                  return (
                    <tr key={categoryId} className="align-top">
                      <th scope="row" className="px-4 py-4 font-normal">
                        <a
                          href={storeHref(categoryId)}
                          className="text-white hover:text-gold-pure transition-colors inline-flex items-center gap-1.5"
                        >
                          {category.label[lang]}
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </th>
                      <td className="px-4 py-4 text-zinc-300">
                        <span className="inline-flex items-start gap-2">
                          {page.hasPhysicalStore
                            ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                            : <AlertTriangle className="w-4 h-4 text-zinc-600 mt-0.5 shrink-0" aria-hidden="true" />}
                          <span>
                            {page.hasPhysicalStore
                              ? (isAr ? 'متاح في الصالة الرئيسية' : 'At the flagship lounge')
                              : t(page.pickupSummary)}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-wider ${STATUS_STYLES[row.status]}`}>
                          {DELIVERY_STATUS_LABELS[row.status][lang]}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-zinc-400 leading-relaxed">{t(row.note)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 border border-white/10 bg-zinc-950/40 rounded-sm p-5 sm:p-6 space-y-4">
            <h2 className="text-lg sm:text-xl font-display font-semibold flex items-center gap-2">
              <Truck className="w-4.5 h-4.5 text-gold-pure" aria-hidden="true" />
              {isAr ? 'ما تحقّقنا منه' : 'What we verified'}
            </h2>
            <div className="space-y-3">
              {page.paragraphs.map((paragraph, index) => (
                <p key={index} className="text-zinc-400 text-xs sm:text-sm leading-relaxed">
                  {t(paragraph)}
                </p>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 border border-white/10 bg-zinc-950/40 rounded-sm p-5 sm:p-6 space-y-4">
            <h2 className="text-lg sm:text-xl font-display font-semibold flex items-center gap-2">
              <Clock className="w-4.5 h-4.5 text-gold-pure" aria-hidden="true" />
              {isAr ? 'قبل أن تطلب' : 'Before you order'}
            </h2>
            <ol className="space-y-3">
              {page.orderingSteps.map((step, index) => (
                <li key={index} className="flex gap-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  <span className="w-5 h-5 rounded-full border border-gold-pure/30 text-gold-pure text-[10px] flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <span>{t(step)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        {page.hasPhysicalStore && (
          <section className="border border-gold-pure/20 bg-gradient-to-br from-gold-pure/[0.06] to-transparent rounded-sm p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-2 space-y-2">
              <h2 className="text-lg font-display font-semibold flex items-center gap-2">
                <MapPin className="w-4.5 h-4.5 text-gold-pure" aria-hidden="true" />
                {isAr ? 'صالة زول الرئيسية في الهفوف' : 'ZOAL Al Hofuf Flagship Lounge'}
              </h2>
              <p className="text-zinc-300 text-xs sm:text-sm leading-relaxed">{ZOAL_BRANCH.address}</p>
              <p className="text-zinc-500 text-[11px] font-mono">
                {isAr ? 'يومياً 08:00 صباحاً – 12:00 منتصف الليل' : 'Open daily 08:00 – 00:00'}
              </p>
            </div>
            <div className="flex md:justify-end items-start">
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-gold-pure/35 hover:border-gold-pure text-gold-pure px-4 py-2.5 rounded-xs text-[10px] uppercase tracking-widest transition-colors"
              >
                {isAr ? 'الاتجاهات على الخريطة' : 'Open directions'}
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 border border-white/10 rounded-sm p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-display font-semibold">
              {isAr ? 'تصفّح الأقسام المرتبطة' : 'Browse related categories'}
            </h2>
            <div className="flex flex-wrap gap-2">
              {STORE_CATEGORY_IDS.map((categoryId) => (
                <a
                  key={categoryId}
                  href={storeHref(categoryId)}
                  className="inline-flex items-center gap-1.5 border border-white/10 hover:border-gold-pure/40 hover:text-gold-pure px-3 py-2 rounded-xs text-[11px] text-zinc-300 transition-colors"
                >
                  {CATEGORY_CONTENT[categoryId].label[lang]}
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              ))}
            </div>
            <div className="border-t border-white/5 pt-4 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-zinc-400">
              <a href={localizedPath('/shipping-policy', lang)} className="hover:text-gold-pure transition-colors">
                {isAr ? 'سياسة الشحن' : 'Shipping policy'}
              </a>
              <a href={localizedPath('/branches', lang)} className="hover:text-gold-pure transition-colors">
                {isAr ? 'الفروع والموقع' : 'Branches and location'}
              </a>
              <a href={localizedPath('/contact', lang)} className="hover:text-gold-pure transition-colors">
                {isAr ? 'تواصل معنا' : 'Contact us'}
              </a>
              <a href={localizedPath('/faq', lang)} className="hover:text-gold-pure transition-colors">
                {isAr ? 'الأسئلة الشائعة' : 'FAQ'}
              </a>
            </div>
          </section>

          <section className="lg:col-span-5 border border-white/10 rounded-sm p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-display font-semibold">
              {isAr ? 'أكّد التوصيل مع الدعم' : 'Confirm delivery with support'}
            </h2>
            <p className="text-zinc-400 text-xs sm:text-sm leading-relaxed">
              {isAr
                ? 'قبل إرسال طلب توصيل، تواصل مع فريق زول لتأكيد الناقل والتكلفة والموعد.'
                : 'Before you place a delivery order, contact the ZOAL team to confirm the carrier, cost and delivery window.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2 text-xs">
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-emerald-300 hover:text-emerald-200 border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 rounded-xs transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                WhatsApp
              </a>
              <a
                href={`tel:${phone.replace(/[^0-9+]/g, '')}`}
                className="inline-flex items-center gap-2 text-zinc-300 hover:text-gold-pure border border-white/10 px-3 py-2.5 rounded-xs transition-colors"
              >
                <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span dir="ltr">{phone}</span>
              </a>
              <a
                href={`mailto:${email}`}
                className="inline-flex items-center gap-2 text-zinc-300 hover:text-gold-pure border border-white/10 px-3 py-2.5 rounded-xs transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span dir="ltr">{email}</span>
              </a>
            </div>
          </section>
        </div>

        <section className="border-t border-white/5 pt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-zinc-500">
          <span className="uppercase tracking-[0.2em] text-[9px] text-zinc-600">
            {isAr ? 'مناطق الخدمة الأخرى' : 'Other service areas'}
          </span>
          {otherRegions.map((id) => (
            <a
              key={id}
              href={localizedPath(REGIONAL_PAGES[id].path, lang)}
              className="hover:text-gold-pure transition-colors"
            >
              {t(REGIONAL_PAGES[id].label)}
            </a>
          ))}
        </section>
      </div>
    </div>
  );
}
