import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock3, PackageCheck, Search, Truck } from 'lucide-react';
import { Order } from '../types';
import { useTranslation } from 'react-i18next';
import { customerStatusLabel, formatAccountDate } from '../lib/accountFormat';
import { formatCurrency } from '../utils';

interface TrackOrderProps {
  orders: Order[];
  setCurrentPage: (page: string) => void;
  isEmbedded?: boolean;
}

const STATUS_MAP: Record<string, Order['status']> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  preparing: 'Preparing',
  packed: 'Packed',
  ready_for_shipping: 'Ready for Shipping',
  shipped: 'Shipped',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refund_requested: 'Refund Requested',
  refund_approved: 'Refund Approved',
  refund_completed: 'Refund Completed',
};

function mapApiOrder(row: any): Order {
  return {
    id: String(row.id),
    date: row.created_at || row.date || '',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal || 0),
    shipping: Number(row.shipping_cost || 0),
    discount: Number(row.discount_amount || 0),
    total: Number(row.total_amount || 0),
    status: STATUS_MAP[String(row.status || '').toLowerCase()] || 'Pending',
    customerName: row.customer_name || '',
    email: row.email || '',
    phone: row.phone || '',
    address: row.shipping_address || row.address || '',
    paymentMethod: row.payment_method || '—',
    trackingNumber: row.tracking_number || '',
  };
}

const statusIcon = (status: Order['status']) => {
  if (status === 'Delivered' || status === 'Completed') return <CheckCircle2 className="w-4 h-4" />;
  if (status === 'Shipped' || status === 'Out for Delivery') return <Truck className="w-4 h-4" />;
  if (status === 'Preparing' || status === 'Packed' || status === 'Processing') return <PackageCheck className="w-4 h-4" />;
  if (status === 'Cancelled' || status === 'Returned') return <AlertCircle className="w-4 h-4" />;
  return <Clock3 className="w-4 h-4" />;
};

const statusTone = (status: Order['status']) => {
  if (status === 'Delivered' || status === 'Completed') return 'text-emerald-400 border-emerald-500/25 bg-emerald-500/[0.07]';
  if (status === 'Cancelled' || status === 'Returned') return 'text-rose-400 border-rose-500/25 bg-rose-500/[0.07]';
  if (status === 'Shipped' || status === 'Out for Delivery') return 'text-sky-400 border-sky-500/25 bg-sky-500/[0.07]';
  return 'text-amber-300 border-amber-500/25 bg-amber-500/[0.07]';
};

export default function TrackOrder({ orders: _orders, setCurrentPage, isEmbedded = false }: TrackOrderProps) {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const [authoritativeOrders, setAuthoritativeOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadOrders = async () => {
      const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
      if (!token) {
        if (!cancelled) {
          setAuthoritativeOrders([]);
          setLoading(false);
          setError(isAr ? 'سجّل الدخول لعرض تتبع طلباتك.' : 'Sign in to see your order tracking.');
        }
        return;
      }

      try {
        const response = await fetch('/api/orders/my-orders?limit=100&page=1', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(payload?.error || `Orders request failed (${response.status})`);

        const rows = Array.isArray(payload?.data?.orders)
          ? payload.data.orders
          : Array.isArray(payload?.orders)
            ? payload.orders
            : [];

        if (!cancelled) {
          setAuthoritativeOrders(rows.map(mapApiOrder));
          setError('');
        }
      } catch (err: any) {
        console.error('Failed to load authoritative customer orders:', err);
        if (!cancelled) {
          setAuthoritativeOrders([]);
          setError(isAr ? 'تعذر تحميل طلباتك. يرجى المحاولة مرة أخرى.' : 'We could not load your orders. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadOrders();
    return () => { cancelled = true; };
  }, []);

  const orders = useMemo(() => authoritativeOrders, [authoritativeOrders]);

  const handleSearch = (event?: React.FormEvent) => {
    event?.preventDefault();
    const normalized = orderId.trim().toLowerCase();
    if (!normalized) {
      setError(isAr ? 'أدخل رقم الطلب لتتمكن من تتبعه.' : 'Enter an order number to track it.');
      setSelectedOrder(null);
      return;
    }

    setSearching(true);
    setError('');
    const found = orders.find((order) => order.id.toLowerCase() === normalized);
    setSelectedOrder(found || null);
    if (!found) setError(isAr ? 'لا يوجد طلب بهذا الرقم في حسابك.' : 'No order with that number is in your account.');
    setSearching(false);
  };

  const reset = () => {
    setOrderId('');
    setSelectedOrder(null);
    setError('');
  };

  return (
    <section className={`space-y-5 ${isEmbedded ? '' : 'max-w-4xl mx-auto px-4 pt-[58px] pb-14 sm:px-6 sm:pt-[76px] lg:pt-[88px]'} text-start`} aria-label={isAr ? 'تتبع طلبات العميل' : 'Customer order tracking'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]/80 font-semibold">{isAr ? 'حسابي' : 'My account'}</p>
          <h2 className="text-lg sm:text-xl font-display font-semibold text-white tracking-wide">{isAr ? 'تتبع الطلبات' : 'Track your orders'}</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">{isAr ? 'اختر طلباً من قائمتك أو أدخل رقمه لعرض حالته.' : 'Choose an order below, or enter its number to see the status.'}</p>
        </div>
        <button type="button" onClick={() => setCurrentPage('dashboard')} className="inline-flex min-h-[40px] items-center gap-2 px-3.5 py-2 bg-white/5 border border-white/10 text-zinc-300 rounded-sm text-[11px] hover:text-white hover:border-white/20 transition-colors cursor-pointer">
          <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" /> {isAr ? 'رجوع' : 'Back'}
        </button>
      </div>

      <form onSubmit={handleSearch} className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-4 flex flex-col sm:flex-row gap-2.5">
        <input
          value={orderId}
          onChange={(event) => setOrderId(event.target.value)}
          placeholder={isAr ? 'أدخل رقم الطلب' : 'Enter your order number'}
          aria-label={isAr ? 'رقم الطلب' : 'Order number'}
          className="flex-1 bg-black/40 border border-white/10 rounded-sm px-3 py-2.5 text-sm text-white outline-none focus:border-[#D4AF37]/50"
        />
        <button type="submit" disabled={loading || searching} className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#D4AF37] hover:bg-white text-black rounded-sm text-[11px] font-semibold uppercase tracking-wider disabled:opacity-50 transition-colors cursor-pointer">
          <Search className="w-3.5 h-3.5" /> {searching ? (isAr ? 'جارٍ البحث…' : 'Searching…') : (isAr ? 'تتبع' : 'Track')}
        </button>
      </form>

      {loading && <div className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-8 text-center text-sm text-zinc-500">{isAr ? 'جارٍ تحميل طلباتك…' : 'Loading your orders…'}</div>}
      {!loading && error && <div className="bg-rose-500/[0.04] border border-rose-500/20 rounded-sm p-4 text-[13px] text-rose-300">{error}</div>}

      {!loading && !selectedOrder && !error && (
        <div className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-5 space-y-1">
          <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-semibold pb-1">{isAr ? 'طلباتك' : 'Your orders'}</p>
          {orders.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <Truck className="w-7 h-7 text-zinc-600 mx-auto" />
              <p className="text-sm text-zinc-300">{isAr ? 'لا توجد طلبات بعد.' : 'You have no orders yet.'}</p>
              <p className="text-xs text-zinc-500">{isAr ? 'ابدأ التسوق وستظهر طلباتك هنا.' : 'Start shopping and your orders will appear here.'}</p>
              <button type="button" onClick={() => setCurrentPage('store')} className="mt-2 px-5 py-2 bg-[#D4AF37] hover:bg-white text-black rounded-sm text-[10px] font-semibold uppercase tracking-widest transition-colors cursor-pointer">
                {isAr ? 'تسوق الآن' : 'Shop now'}
              </button>
            </div>
          ) : orders.map((order) => (
            <button key={order.id} type="button" onClick={() => { setOrderId(order.id); setSelectedOrder(order); }} className="w-full text-start flex flex-wrap items-center justify-between gap-2 py-3.5 border-t border-white/[0.06] hover:bg-white/[0.02] px-1 transition-colors cursor-pointer">
              <span className="min-w-0">
                <span className="block text-[13px] text-white font-medium break-all">{isAr ? `طلب ${order.id}` : `Order ${order.id}`}</span>
                <span className="block text-[11px] text-zinc-500 mt-0.5">{formatAccountDate(order.date, isAr)}</span>
              </span>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 border rounded-full text-[11px] font-medium whitespace-nowrap ${statusTone(order.status)}`}>
                {statusIcon(order.status)} {customerStatusLabel(order.status, isAr)}
              </span>
            </button>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{isAr ? 'الطلب' : 'Order'}</p>
              <h3 className="text-base sm:text-lg font-semibold text-white mt-1 break-all">{isAr ? `طلب ${selectedOrder.id}` : `Order ${selectedOrder.id}`}</h3>
            </div>
            <button type="button" onClick={reset} className="px-3.5 py-2 bg-white/5 border border-white/10 text-zinc-300 hover:text-white rounded-sm text-[11px] transition-colors cursor-pointer">{isAr ? 'تتبع طلب آخر' : 'Track another order'}</button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="border border-white/[0.07] bg-black/30 p-4 rounded-sm">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">{isAr ? 'الحالة' : 'Status'}</span>
              <div className={`inline-flex items-center gap-2 mt-2 px-2.5 py-1 border rounded-full text-[11px] font-medium ${statusTone(selectedOrder.status)}`}>
                {statusIcon(selectedOrder.status)}{customerStatusLabel(selectedOrder.status, isAr)}
              </div>
            </div>
            <div className="border border-white/[0.07] bg-black/30 p-4 rounded-sm">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">{isAr ? 'رقم التتبع' : 'Tracking number'}</span>
              <p className="text-[13px] text-white mt-2 break-all tabular-nums" dir="ltr">{selectedOrder.trackingNumber || (isAr ? 'سيظهر عند الشحن' : 'Shown once shipped')}</p>
            </div>
            <div className="border border-white/[0.07] bg-black/30 p-4 rounded-sm">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">{isAr ? 'تاريخ الطلب' : 'Order date'}</span>
              <p className="text-[13px] text-zinc-200 mt-2">{formatAccountDate(selectedOrder.date, isAr)}</p>
            </div>
            <div className="border border-white/[0.07] bg-black/30 p-4 rounded-sm">
              <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 block">{isAr ? 'الإجمالي' : 'Total'}</span>
              <p className="text-[13px] text-[#D4AF37] font-semibold mt-2 tabular-nums">{formatCurrency(selectedOrder.total)} {isAr ? 'ر.س' : 'SAR'}</p>
            </div>
          </div>

          <div className="border-t border-white/[0.06] pt-4">
            <p className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 mb-2">{isAr ? 'عنوان التوصيل' : 'Delivery address'}</p>
            <p className="text-[13px] text-zinc-300 leading-relaxed">{selectedOrder.address || (isAr ? 'لم يتم إضافة عنوان لهذا الطلب.' : 'No delivery address was added to this order.')}</p>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed border-t border-white/[0.06] pt-4">
            {isAr ? 'نعرض حالة الطلب كما تصلنا من فريق الشحن. قد يستغرق التحديث بعض الوقت.' : 'We show the status as our delivery team reports it. Updates can take a little time.'}
          </p>
        </div>
      )}
    </section>
  );
}
