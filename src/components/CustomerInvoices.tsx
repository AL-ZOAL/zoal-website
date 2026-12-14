import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Loader2, Printer, RefreshCw, AlertCircle, ShieldCheck } from 'lucide-react';
import { supabaseClient } from '../lib/supabaseClient';
import { downloadHtmlAsPdf } from '../lib/pdf';
import { customerStatusLabel, formatAccountDate, paymentStatusLabel } from '../lib/accountFormat';
import { formatCurrency } from '../utils';

interface InvoiceItem {
  id?: string;
  productId?: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface CustomerInvoice {
  invoiceReference: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  orderId: string;
  currency: string;
  status: string | null;
  paymentStatus: string | null;
  paymentMethod: string | null;
  gatewayPaymentId: string | null;
  transactionId: string | null;
  merchantVat: string | null;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
}

interface CustomerInvoicesProps {
  isAr?: boolean;
  brandName?: string;
}

async function getAuthToken(): Promise<string> {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session?.access_token) return session.access_token;
  } catch {
    // Fall back to the application's existing auth token storage.
  }
  return localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function buildInvoiceHtml(inv: CustomerInvoice, brandName: string): string {
  const currency = inv.currency || 'SAR';
  const reference = inv.invoiceNumber || inv.invoiceReference || inv.orderId;
  const shownPayment = paymentStatusLabel(inv.paymentStatus, false);
  const shownStatus = customerStatusLabel(inv.status, false);
  const items = inv.items.map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td>${Number(item.unitPrice || 0).toFixed(2)}</td>
      <td>${Number(item.quantity || 0)}</td>
      <td>${Number(item.total || 0).toFixed(2)}</td>
    </tr>
  `).join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(reference)}</title>
<style>
body{font-family:Arial,sans-serif;padding:32px;color:#111;background:#fff}h1{font-size:20px;margin:0 0 8px}.muted{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left;font-size:12px}th{color:#666}.summary{margin-top:24px;margin-left:auto;width:280px}.row{display:flex;justify-content:space-between;padding:4px 0}.total{font-weight:700;border-top:1px solid #111;margin-top:6px;padding-top:8px}.meta{margin-top:18px;font-size:12px;line-height:1.7}.notice{margin-top:20px;padding:10px;background:#f6f6f6;font-size:11px;color:#555}
</style></head><body>
<h1>${escapeHtml(brandName)} — Invoice</h1>
<div class="muted">Invoice number: ${escapeHtml(reference)}</div>
<div class="muted">Order number: ${escapeHtml(inv.orderId)}</div>
<div class="muted">Date: ${escapeHtml(inv.invoiceDate || 'Not available')}</div>
<table><thead><tr><th>Item</th><th>Unit Price</th><th>Qty</th><th>Total</th></tr></thead><tbody>${items}</tbody></table>
<div class="summary">
<div class="row"><span>Subtotal</span><span>${Number(inv.subtotal || 0).toFixed(2)} ${escapeHtml(currency)}</span></div>
<div class="row"><span>Discount</span><span>${Number(inv.discount || 0).toFixed(2)} ${escapeHtml(currency)}</span></div>
<div class="row"><span>Shipping</span><span>${Number(inv.shipping || 0).toFixed(2)} ${escapeHtml(currency)}</span></div>
<div class="row"><span>Tax</span><span>${Number(inv.tax || 0).toFixed(2)} ${escapeHtml(currency)}</span></div>
<div class="row total"><span>Total</span><span>${Number(inv.total || 0).toFixed(2)} ${escapeHtml(currency)}</span></div>
</div>
<div class="meta">
<div>Order status: ${escapeHtml(shownStatus)}</div>
<div>Payment status: ${escapeHtml(shownPayment)}</div>
<div>Payment method: ${escapeHtml(inv.paymentMethod || 'Not available')}</div>
<div>Payment reference: ${escapeHtml(inv.gatewayPaymentId || inv.transactionId || 'Not available')}</div>
<div>VAT registration: ${escapeHtml(inv.merchantVat || 'Not available')}</div>
</div>
<div class="notice">This invoice is issued from your order record. If any value is missing, please contact our team so we can help.</div>
</body></html>`;
}

export default function CustomerInvoices({ isAr = false, brandName = 'AL ZOAL' }: CustomerInvoicesProps) {
  const [invoices, setInvoices] = useState<CustomerInvoice[]>([]);
  const [selected, setSelected] = useState<CustomerInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) {
      setInvoices([]);
      setSelected(null);
      setError(isAr ? 'سجّل الدخول لعرض فواتيرك.' : 'Sign in to see your invoices.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/customer-invoices', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.success || !Array.isArray(payload.invoices)) {
        throw new Error(payload?.error || (isAr ? 'تعذر تحميل فواتيرك.' : 'We could not load your invoices.'));
      }

      const authoritative = payload.invoices as CustomerInvoice[];
      setInvoices(authoritative);
      setSelected((current) => {
        if (!current) return authoritative[0] || null;
        return authoritative.find((invoice) => invoice.orderId === current.orderId) || authoritative[0] || null;
      });
    } catch (err: any) {
      setInvoices([]);
      setSelected(null);
      setError(err?.message || (isAr ? 'تعذر تحميل فواتيرك. يرجى المحاولة مرة أخرى.' : 'We could not load your invoices. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [isAr]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const selectedReference = useMemo(() => selected?.invoiceNumber || selected?.invoiceReference || '', [selected]);

  const handlePrint = (inv: CustomerInvoice) => {
    const html = buildInvoiceHtml(inv, brandName);
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };

  const handleDownloadPdf = (inv: CustomerInvoice) => {
    const html = buildInvoiceHtml(inv, brandName);
    const safeReference = (inv.invoiceNumber || inv.invoiceReference || inv.orderId).replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadHtmlAsPdf(html, `ALZOAL-INVOICE-${safeReference}.pdf`);
  };

  if (loading) {
    return <div className="p-12 text-center bg-[#0b0a09] border border-white/[0.07] rounded-sm space-y-3"><Loader2 className="w-6 h-6 animate-spin text-[#D4AF37] mx-auto" /><p className="text-xs text-zinc-400">{isAr ? 'جارٍ تحميل فواتيرك…' : 'Loading your invoices…'}</p></div>;
  }

  if (error) {
    return <div className="p-6 bg-rose-500/[0.04] border border-rose-500/20 rounded-sm space-y-4 text-start"><div className="flex items-center gap-2 text-rose-300 text-sm font-medium"><AlertCircle className="w-4 h-4" /><span>{error}</span></div><button type="button" onClick={() => void loadInvoices()} className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 rounded-sm flex items-center gap-2 transition-all cursor-pointer"><RefreshCw className="w-3.5 h-3.5" />{isAr ? 'إعادة المحاولة' : 'Try again'}</button></div>;
  }

  if (!invoices.length) {
    return <div className="p-12 text-center bg-[#0b0a09] border border-dashed border-white/10 rounded-sm space-y-3"><FileText className="w-8 h-8 text-[#D4AF37] mx-auto opacity-70" /><h4 className="text-white text-sm font-semibold">{isAr ? 'لا توجد فواتير بعد' : 'No invoices yet'}</h4><p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">{isAr ? 'ستظهر فواتيرك هنا بعد إتمام أول طلب.' : 'Your invoices will appear here after your first order.'}</p></div>;
  }

  return (
    <div className="space-y-6 animate-fade-in text-start">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <h3 className="text-white text-lg sm:text-xl font-display font-semibold tracking-wide">{isAr ? 'الفواتير والإيصالات' : 'Invoices & receipts'}</h3>
          <p className="text-zinc-400 text-xs sm:text-[13px] leading-relaxed">{isAr ? 'اطبع أي فاتورة أو حمّلها بصيغة PDF للاحتفاظ بها.' : 'Print or download any invoice as a PDF for your records.'}</p>
        </div>
        {selected && <div className="flex items-center gap-2 shrink-0"><button type="button" onClick={() => handlePrint(selected)} className="px-3.5 py-2 bg-white text-black text-[10px] font-bold uppercase tracking-wider rounded-xs hover:bg-[#D4AF37] transition-all cursor-pointer flex items-center gap-1.5"><Printer className="w-3.5 h-3.5" />{isAr ? 'طباعة السجل' : 'Print Record'}</button><button type="button" onClick={() => handleDownloadPdf(selected)} className="px-3.5 py-2 bg-zinc-800 text-white text-[10px] font-bold uppercase tracking-wider rounded-xs hover:bg-[#D4AF37] hover:text-black transition-all cursor-pointer flex items-center gap-1.5"><Download className="w-3.5 h-3.5" />{isAr ? 'تحميل PDF' : 'Download PDF'}</button></div>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2 lg:col-span-1">
          <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-semibold mb-2">{isAr ? 'فواتيرك' : 'Your invoices'} ({invoices.length})</p>
          {invoices.map((inv) => {
            const isSelected = selected?.orderId === inv.orderId;
            return <button key={inv.orderId} type="button" onClick={() => setSelected(inv)} className={`w-full text-start p-4 rounded-sm border transition-all cursor-pointer ${isSelected ? 'border-[#D4AF37]/60 bg-[#D4AF37]/[0.08] text-white' : 'border-white/[0.07] bg-[#0b0a09] text-zinc-400 hover:text-white hover:border-white/20'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-medium text-[#D4AF37] break-all">{inv.invoiceNumber || inv.invoiceReference || inv.orderId}</span><span className="font-sans font-semibold text-xs text-white tabular-nums whitespace-nowrap">{formatCurrency(inv.total)} {isAr ? 'ر.س' : 'SAR'}</span></div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-500 mt-2"><span>{isAr ? `طلب ${inv.orderId}` : `Order ${inv.orderId}`}</span><span>{formatAccountDate(inv.invoiceDate, isAr)}</span></div>
            </button>;
          })}
        </div>

        {selected && <div className="lg:col-span-2 border border-white/[0.08] bg-[#0b0a09] rounded-sm p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap justify-between items-start gap-3 border-b border-white/[0.07] pb-4">
            <div className="min-w-0"><span className="text-[10px] uppercase tracking-[0.16em] text-[#D4AF37]/80">{brandName} · {isAr ? 'فاتورة' : 'Invoice'}</span><h4 className="text-base sm:text-lg font-semibold text-white mt-1 break-all">{selectedReference || selected.orderId}</h4><p className="text-xs text-zinc-400 mt-1">{isAr ? `طلب ${selected.orderId}` : `Order ${selected.orderId}`}</p></div>
            <div className="text-end text-xs text-zinc-400"><span className="inline-block px-2.5 py-1 bg-white/[0.04] border border-white/10 text-zinc-300 rounded-full text-[10px] font-medium mb-1">{paymentStatusLabel(selected.paymentStatus || selected.status, isAr)}</span><p className="text-[10px] text-zinc-500">{formatAccountDate(selected.invoiceDate, isAr)}</p></div>
          </div>

          <div className="overflow-x-auto"><table className="w-full text-start font-sans text-xs"><thead><tr className="border-b border-white/[0.07] text-[10px] text-zinc-500 uppercase tracking-[0.1em]"><th className="py-2.5 font-medium text-start">{isAr ? 'المنتج' : 'Item'}</th><th className="py-2.5 font-medium text-center">{isAr ? 'السعر' : 'Price'}</th><th className="py-2.5 font-medium text-center">{isAr ? 'الكمية' : 'Qty'}</th><th className="py-2.5 font-medium text-end">{isAr ? 'المجموع' : 'Total'}</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{selected.items.map((item, idx) => <tr key={item.id || idx} className="text-zinc-300"><td className="py-3 font-medium text-white text-xs">{item.name}</td><td className="py-3 text-center tabular-nums text-xs">{formatCurrency(item.unitPrice)}</td><td className="py-3 text-center tabular-nums text-xs">{Number(item.quantity || 0)}</td><td className="py-3 text-end tabular-nums font-semibold text-white text-xs">{formatCurrency(item.total)}</td></tr>)}</tbody></table></div>

          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-t border-white/10 pt-4">
            <div className="text-zinc-500 space-y-1.5 text-[11px] leading-relaxed"><p><strong className="text-zinc-400 font-medium">{isAr ? 'طريقة الدفع: ' : 'Payment method: '}</strong> {selected.paymentMethod || (isAr ? 'غير متوفر' : 'Not available')}</p><p><strong className="text-zinc-400 font-medium">{isAr ? 'مرجع الدفع: ' : 'Payment reference: '}</strong> {selected.transactionId || selected.gatewayPaymentId || (isAr ? 'غير متوفر' : 'Not available')}</p><p><strong className="text-zinc-400 font-medium">{isAr ? 'الرقم الضريبي: ' : 'VAT registration: '}</strong> {selected.merchantVat || (isAr ? 'غير متوفر' : 'Not available')}</p><div className="flex items-center gap-1.5 text-emerald-400 pt-1"><ShieldCheck className="w-3.5 h-3.5 shrink-0" /><span>{isAr ? 'فاتورة صادرة من سجل طلبك' : 'Issued from your own order record'}</span></div></div>
            <div className="w-full sm:w-60 space-y-1.5 text-xs text-zinc-400"><div className="flex justify-between"><span>{isAr ? 'المجموع الفرعي' : 'Subtotal'}</span><span className="text-white tabular-nums">{formatCurrency(selected.subtotal)} {isAr ? 'ر.س' : 'SAR'}</span></div>{Number(selected.discount || 0) > 0 && <div className="flex justify-between text-emerald-400"><span>{isAr ? 'الخصم' : 'Discount'}</span><span className="tabular-nums">-{formatCurrency(selected.discount)} {isAr ? 'ر.س' : 'SAR'}</span></div>}<div className="flex justify-between"><span>{isAr ? 'الشحن' : 'Shipping'}</span><span className="text-white tabular-nums">{formatCurrency(selected.shipping)} {isAr ? 'ر.س' : 'SAR'}</span></div><div className="flex justify-between"><span>{isAr ? 'الضريبة' : 'Tax'}</span><span className="text-white tabular-nums">{formatCurrency(selected.tax)} {isAr ? 'ر.س' : 'SAR'}</span></div><div className="flex justify-between border-t border-white/[0.07] pt-2 text-sm text-white font-semibold"><span className="text-[#D4AF37]">{isAr ? 'الإجمالي' : 'Total'}</span><span className="text-[#D4AF37] tabular-nums">{formatCurrency(selected.total)} {isAr ? 'ر.س' : 'SAR'}</span></div></div>
          </div>
        </div>}
      </div>
    </div>
  );
}
