// @ts-nocheck
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  User, Shield, Landmark, Bookmark, BarChart3, Package, Truck, Compass,
  MapPin, CheckCircle, Users, RefreshCw, Star, ArrowUpRight, TrendingUp, Sparkles, Bell,
  Clock, CreditCard, X, Gift, ClipboardList, Check, Mail, PackageCheck, LogOut,
  Lock, Menu, ChevronRight, ArrowLeft, Search, Filter, Trash2, Edit3, Download, FileText, Printer, CheckCircle2, AlertCircle, Loader2,
  Database, Copy, Server, Camera, Settings, Heart, Pencil, ShoppingBag, MessageCircle
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar,
  PieChart, Pie, Cell
} from 'recharts';
import { Product, Order, CartItem, Branch } from '../types';
import { BRANCHES } from '../data';
import { useGlobalProducts, updateProductInventory, SafeImage, resolveProductImage, normalizeCategory } from '../imageRegistry';
import { SimulatedLogisticsMap } from './SimulatedLogisticsMap';
import { useTranslation } from 'react-i18next';
import { useBranding } from './BrandingContext';
import DashboardLanguageSwitcher from './dashboard/DashboardLanguageSwitcher';
import { formatCurrency } from '../utils';
import { customerStatusLabel, formatAccountDate, formatPhone } from '../lib/accountFormat';
import { downloadHtmlAsPdf } from '../lib/pdf';
import { generatePrintableInvoiceHtml } from './EnterpriseOrderManagement';
import { getShippingConfig, saveShippingConfig, ShippingConfig } from '../data/shippingData';
import { getReturnsConfig, saveReturnsConfig, ReturnsConfig } from '../data/returnsData';
import TrackOrder from './TrackOrder';
import { AddressSection } from './AddressSection';
import { AccountSettingsSection } from './AccountSettingsSection';
import SupabaseStoragePanel from './SupabaseStoragePanel';
import StaffDashboard from './StaffDashboard';
import CustomerSupport from './CustomerSupport';
import CustomerInvoices from './CustomerInvoices';
import EnterpriseOrderManagement from './EnterpriseOrderManagement';

import { useNotificationEngine } from '../lib/notificationStore';

import { dispatchNotification } from '../lib/notificationDispatcher';

interface DashboardsProps {
  currentUser: { name: string; email: string; phone: string; address: string; role?: string; addresses?: any[] } | null;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  onUpdateOrderStatus: (orderId: string, status: Order['status']) => void;
  wishlist: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, option?: string) => void;
  setCurrentPage: (page: string) => void;
  deliveryZones?: any[];
  onUpdateDeliveryZones?: (zones: any[]) => void;
  currentPage?: string;
  onUpdateCurrentUser?: (user: any) => void;
  onLogout?: () => void;
  initialSubTab?: string;
  setAuthModalOpen?: (open: boolean) => void;
  notificationEngine?: any;
  onOpenNotifications?: () => void;
  supabaseStatus?: any;
  fetchSupabaseStatus?: () => void;
  fetchingStatus?: boolean;
  handleCopySchema?: () => void;
  copiedSchema?: boolean;
  handleSyncData?: () => void;
  syncingData?: boolean;
  syncResult?: any;
  syncError?: string | null;
  SupabaseStoragePanel?: React.ComponentType<any>;
}

export default function Dashboards({
  currentUser,
  orders,
  setOrders,
  onUpdateOrderStatus,
  wishlist,
  onToggleWishlist,
  onSelectProduct,
  onAddToCart,
  setCurrentPage,
  deliveryZones = [],
  onUpdateDeliveryZones,
  currentPage = 'dashboard',
  onUpdateCurrentUser,
  onLogout,
  initialSubTab,
  setAuthModalOpen,
  supabaseStatus,
  fetchSupabaseStatus,
  fetchingStatus,
  handleCopySchema,
  copiedSchema,
  handleSyncData,
  syncingData,
  syncResult,
  syncError,
  SupabaseStoragePanel,
  notificationEngine,
  onOpenNotifications,
}: DashboardsProps) {
  const fallbackNotificationEngine = useNotificationEngine(currentUser);
  const activeNotificationEngine = notificationEngine || fallbackNotificationEngine;
  const { settings } = useBranding();
  const brandName = 'ZOAL';
  const { t, i18n } = useTranslation();
  const isAr = i18n.language === 'ar';
  const prefersReducedMotion = useReducedMotion();
  const allProducts = useGlobalProducts();
  // Assume currentUser has a 'role' property: 'customer' | 'admin'
  const userRole = currentUser ? (currentUser as any).role || 'customer' : null;

  // Select active role view
  const [activeDashboardTab, setActiveDashboardTab] = useState<'customer' | 'admin' | 'owner'>(() => {
    const role = currentUser ? (currentUser as any).role || 'customer' : 'customer';
    if (role === 'staff' || role === 'admin') return 'admin';
    return 'customer';
  });

  const memberSinceFormatter = React.useMemo(
    () =>
      new Intl.DateTimeFormat(
        isAr ? "ar-SA" : "en-US",
        {
          month: "long",
          year: "numeric",
          timeZone: "Asia/Riyadh",
        }
      ),
    [isAr]
  );

  const formatMemberSince = (dateVal: any) => {
    if (!dateVal) return isAr ? 'عضو جديد' : 'Recently joined';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return isAr ? 'عضو جديد' : 'Recently joined';
      return memberSinceFormatter.format(d);
    } catch {
      return isAr ? 'عضو جديد' : 'Recently joined';
    }
  };

  // Customer sub-tab states
  const [customerSubTab, setCustomerSubTab] = useState<string>(() => {
    if (currentPage === 'track') return 'track';
    return initialSubTab || 'overview';
  });

  const sidebarGroups = useMemo(() => [
    {
      title: isAr ? 'الملف الشخصي والإعدادات' : 'Profile & Settings',
      icon: User,
      items: [
        { id: 'overview', name: isAr ? 'ملخص الملف الشخصي' : 'Profile Summary', icon: BarChart3 },
        { id: 'profile', name: isAr ? 'ملفي الشخصي' : 'My Profile', icon: User },
        { id: 'notifications', name: isAr ? 'الإشعارات' : 'Notifications', icon: Bell },
        { id: 'settings', name: isAr ? 'إعدادات الحساب' : 'Account Settings', icon: Shield },
      ]
    },
    {
      title: isAr ? 'الطلبات والعمليات' : 'Orders',
      icon: ClipboardList,
      items: [
        { id: 'orders', name: isAr ? 'طلباتي' : 'My Orders', icon: ClipboardList },
        { id: 'track', name: isAr ? 'تتبع الطلبات' : 'Track Orders', icon: Truck },
        { id: 'invoices', name: isAr ? 'الفواتير والإيصالات' : 'Invoices & Receipts', icon: FileText },
      ]
    },
    {
      title: isAr ? 'التسوق والتوصيل' : 'Shopping & Delivery',
      icon: Bookmark,
      items: [
        { id: 'wishlist', name: isAr ? 'كتالوج المفضلة' : 'Wishlist Catalog', icon: Bookmark },
        { id: 'reviews', name: isAr ? 'تقييمات المنتجات' : 'Product Reviews', icon: Star },
        { id: 'addresses', name: isAr ? 'العناوين المحفوظة' : 'Saved Addresses', icon: MapPin },
        { id: 'support', name: isAr ? 'الدعم' : 'Customer Support', icon: MessageCircle },
      ]
    }
  ], [isAr]);

  React.useEffect(() => {
    if (currentPage === 'track') {
      setCustomerSubTab('track');
    } else if (initialSubTab) {
      setCustomerSubTab(initialSubTab);
    }
  }, [currentPage, initialSubTab]);

  // Dynamic Shipping Configurations
  const [shippingConfig, setLocalShippingConfig] = useState<ShippingConfig>(() => getShippingConfig());

  // Dynamic Return & Refund Configurations
  const [returnsConfig, setLocalReturnsConfig] = useState<ReturnsConfig>(() => getReturnsConfig());

  // Granular Order Tracking Modal State
  const [selectedDetailedOrder, setSelectedDetailedOrder] = useState<Order | null>(null);

  // Multi-branch selected analytics index
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<'all' | 'dammam' | 'hofuf'>('all');

  // --- CUSTOMER DASHBOARD INTEGRATIONS ---
  const [sidebarOpen, setSidebarOpen] = useState(false);

  React.useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | 'Pending' | 'Preparing' | 'Shipped' | 'Completed' | 'Cancelled'>('all');
  const [wishlistSearch, setWishlistSearch] = useState('');
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('zoal_recently_viewed');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const trackRecentlyViewed = React.useCallback((productId: string) => {
    if (!productId) return;
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      try {
        localStorage.setItem('zoal_recently_viewed', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleSelectProductWrapped = React.useCallback((product: Product) => {
    if (product?.id) trackRecentlyViewed(product.id);
    if (onSelectProduct) onSelectProduct(product);
  }, [onSelectProduct, trackRecentlyViewed]);
  const [wishlistAddingId, setWishlistAddingId] = useState<string | null>(null);
  const [wishlistActionError, setWishlistActionError] = useState<string | null>(null);
  const [stockNotifyIds, setStockNotifyIds] = useState<string[]>([]);

  React.useEffect(() => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/stock-notifications', { headers: { Authorization: `Bearer ${token}` } });
        const payload = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(payload?.productIds)) {
          setStockNotifyIds(payload.productIds);
        }
      } catch {
        // keep empty on failure
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const toggleStockNotify = async (productId: string) => {
    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
    const isSubscribed = stockNotifyIds.includes(productId);
    // optimistic update
    setStockNotifyIds((prev) => isSubscribed ? prev.filter((id) => id !== productId) : [...prev, productId]);
    try {
      if (isSubscribed) {
        await fetch(`/api/stock-notifications/${encodeURIComponent(productId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      } else {
        await fetch('/api/stock-notifications', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ productId }) });
      }
    } catch {
      // revert on failure
      setStockNotifyIds((prev) => isSubscribed ? [...prev, productId] : prev.filter((id) => id !== productId));
    }
  };

  const [authoritativeCustomerOrders, setAuthoritativeCustomerOrders] = useState<Order[]>([]);
  const [customerOrdersLoading, setCustomerOrdersLoading] = useState(false);
  const [customerOrdersError, setCustomerOrdersError] = useState<string | null>(null);
  const [customerOrdersRetryKey, setCustomerOrdersRetryKey] = useState(0);

  // These refs keep the latest data without making the orders request re-run on every render.
  const allProductsRef = useRef<any[]>(allProducts || []);
  allProductsRef.current = allProducts || [];
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  useEffect(() => {
    const user = currentUserRef.current;
    if (!user?.id || userRole !== 'customer') {
      setAuthoritativeCustomerOrders([]);
      return;
    }

    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
    if (!token) {
      setAuthoritativeCustomerOrders([]);
      return;
    }

    let cancelled = false;
    setCustomerOrdersLoading(true);
    setCustomerOrdersError(null);

    const loadCustomerOrders = async () => {
      try {
        const response = await fetch('/api/orders/my-orders?limit=100&page=1', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const payload = await response.json().catch(() => null);
        const rawOrders = Array.isArray(payload?.data?.orders)
          ? payload.data.orders
          : Array.isArray(payload?.orders)
            ? payload.orders
            : null;
        if (!response.ok || !rawOrders) {
          throw new Error(payload?.error || 'Failed to load customer orders');
        }

        const productMap = new Map((allProductsRef.current || []).map((product: any) => [String(product.id), product]));
        const normalized = rawOrders.map((row: any) => {
          const rawStatus = String(row.status || 'pending').toLowerCase();
          const statusMap: Record<string, Order['status']> = {
            pending: 'Pending', confirmed: 'Confirmed', processing: 'Processing', preparing: 'Preparing',
            packed: 'Packed', ready_for_shipping: 'Ready for Shipping', shipped: 'Shipped',
            out_for_delivery: 'Out for Delivery', delivered: 'Delivered', completed: 'Completed',
            cancelled: 'Cancelled', returned: 'Returned', refund_requested: 'Refund Requested',
            refund_approved: 'Refund Approved', refund_completed: 'Refund Completed'
          };
          const shippingAddress = row.order_data?.shipping_address;
          const items = Array.isArray(row.items) ? row.items.map((item: any) => {
            const product = productMap.get(String(item.product_id));
            return {
              productId: item.product_id,
              name: product?.name || item.product_id || 'Product',
              price: Number(item.unit_price || 0),
              quantity: Number(item.quantity || 0),
              image: product?.images?.[0] || product?.image || product?.image_url
            };
          }) : [];

          return {
            id: row.id,
            date: row.created_at ? new Date(row.created_at).toLocaleDateString() : '—',
            items,
            subtotal: Number(row.subtotal || 0),
            shipping: Number(row.shipping_cost || 0),
            discount: Number(row.discount_amount || 0),
            total: Number(row.total_amount || 0),
            status: (statusMap[rawStatus] || (rawStatus ? rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).replace(/_/g, ' ') : 'Unknown')) as Order['status'],
            customerName: user.name || 'Customer',
            email: user.email || '',
            phone: user.phone || '',
            address: typeof shippingAddress === 'string' ? shippingAddress : JSON.stringify(shippingAddress || ''),
            paymentMethod: row.payment_method || 'Not provided',
            trackingNumber: row.order_data?.tracking_number || '',
            paymentStatus: String(row.payment_status || 'unpaid').replace(/^./, (c: string) => c.toUpperCase())
          } as Order;
        });

        if (!cancelled) setAuthoritativeCustomerOrders(normalized);
      } catch (error) {
        if (!cancelled) {
          setAuthoritativeCustomerOrders([]);
          setCustomerOrdersError(error instanceof Error ? error.message : 'Failed to load orders');
        }
        console.error('Failed to load authoritative customer orders:', error);
      } finally {
        if (!cancelled) setCustomerOrdersLoading(false);
      }
    };

    void loadCustomerOrders();
    return () => { cancelled = true; };
  }, [currentUser?.id, userRole, customerOrdersRetryKey]);

  const customerOrders = useMemo(() => authoritativeCustomerOrders, [authoritativeCustomerOrders]);
  const customerOrdersStatus = customerOrdersLoading ? 'loading' : customerOrdersError ? 'error' : customerOrders.length === 0 ? 'empty' : 'success';
  

  // --- STAFF DASHBOARD INTEGRATIONS ---
  const [staffSubTab, setStaffSubTab] = useState<string>('overview');
  const [staffSidebarOpen, setStaffSidebarOpen] = useState(false);
  const [selectedStaffOrder, setSelectedStaffOrder] = useState<Order | null>(null);
  const [staffDutyStatus, setStaffDutyStatus] = useState<'active' | 'break' | 'offline'>(() => {
    return (localStorage.getItem('zoal_staff_duty_status') as any) || 'active';
  });

  const uniqueCustomers = useMemo(() => {
    const map = new Map();
    orders.forEach(o => {
      if (!map.has(o.phone)) {
        map.set(o.phone, {
          name: o.customerName,
          phone: o.phone,
          email: `${(o.customerName || 'customer').toLowerCase().replace(/\s+/g, '')}@zoal-patron.sa`,
          address: o.address,
          totalOrders: orders.filter(x => x.phone === o.phone).length,
          totalSpent: orders.filter(x => x.phone === o.phone).reduce((sum, ord) => sum + ord.total, 0),
          status: 'Verified Account'
        });
      }
    });
    return Array.from(map.values());
  }, [orders]);
  
  // Search/Filters in Staff Modules
  const [staffOrderSearch, setStaffOrderSearch] = useState('');
  const [staffOrderStatusFilter, setStaffOrderStatusFilter] = useState<string>('all');
  const [staffProductSearch, setStaffProductSearch] = useState('');
  const [staffProductCategoryFilter, setStaffProductCategoryFilter] = useState<string>('all');
  const [staffCustomerSearch, setStaffCustomerSearch] = useState('');
  const [staffNotificationSearch, setStaffNotificationSearch] = useState('');
  const [staffNotificationFilter, setStaffNotificationFilter] = useState<string>('all');
  const [staffInventoryFilter, setStaffInventoryFilter] = useState<'all' | 'low' | 'out'>('all');

  // Staff activity logs (simulated, stored in localStorage per staff)
  const [staffLogs, setStaffLogs] = useState<any[]>(() => {
    try {
      const raw = localStorage.getItem('zoal_staff_logs');
      return raw ? JSON.parse(raw) : [
        { id: 'log-1', action: 'Order Status Update', target: 'Order #ORD-9481', timestamp: new Date(Date.now() - 3600000).toLocaleString(), staff: currentUser?.name || 'Staff Member', ip: '192.168.1.105' },
        { id: 'log-2', action: 'Stock Level Changed', target: 'Premium Blue Thobe (+50)', timestamp: new Date(Date.now() - 7200000).toLocaleString(), staff: currentUser?.name || 'Staff Member', ip: '192.168.1.105' },
        { id: 'log-3', action: 'System Login', target: 'Authorized Portal Session', timestamp: new Date(Date.now() - 14400000).toLocaleString(), staff: currentUser?.name || 'Staff Member', ip: '192.168.1.105' }
      ];
    } catch (e) {
      return [];
    }
  });

  const addStaffLog = (action: string, target: string) => {
    const newLog = {
      id: `log-${Date.now()}`,
      action,
      target,
      timestamp: new Date().toLocaleString(),
      staff: currentUser?.name || 'Staff Member',
      ip: '192.168.1.105'
    };
    setStaffLogs((prev) => {
      const nextLogs = [newLog, ...prev];
      localStorage.setItem('zoal_staff_logs', JSON.stringify(nextLogs));
      return nextLogs;
    });
  };

  const [customerReviews, setCustomerReviews] = useState<any[]>([]);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);

  // Load the authenticated customer's reviews from the server of record.
  useEffect(() => {
    if (!currentUser?.id) return;

    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
    if (!token) return;

    let cancelled = false;

    const loadCustomerReviews = async () => {
      try {
        const res = await fetch('/api/reviews?mine=true&limit=100', {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        const result = await res.json().catch(() => null);

        if (!res.ok || !result?.success || !Array.isArray(result.data?.reviews)) {
          throw new Error(result?.error || 'Failed to load reviews');
        }

        if (cancelled) return;

        const normalized = result.data.reviews.map((review: any) => {
          const product = allProducts.find((item: any) => item.id === review.product_id);
          return {
            ...review,
            productName: product?.name || review.product_id,
            date: review.created_at ? new Date(review.created_at).toISOString().split('T')[0] : '—'
          };
        });

        setCustomerReviews(normalized);
      } catch (error: any) {
        console.error('Failed to load customer reviews:', error);
      }
    };

    loadCustomerReviews();

    return () => {
      cancelled = true;
    };
  }, [currentUser, allProducts]);

  // Seeding simulated employees
  const simulatedEmployees = [
    { name: 'Raed Al-Fahad', role: 'Chief Roasting Master', branch: 'Dammam', status: 'Active' },
    { name: 'Sarah Al-Ghamdi', role: 'Head Boutique Curator', branch: 'Dammam', status: 'Active' },
    { name: 'Jean-Luc Vagner', role: 'Artisanal Chocolatier', branch: 'Dammam', status: 'Active' },
    { name: 'Manal Al-Yousef', role: 'Lounge Supervisor', branch: 'Al Hofuf', status: 'Rest' }
  ];

  // Grouped products list to check low inventories
  const inventoryStatusList = useMemo(() => {
    return allProducts.map((p) => ({
      name: p.name,
      category: p.category,
      price: p.price,
      qty: p.inventory,
      state: p.inventory < 15 ? 'Critical (Restock immediately)' : 'Sufficient'
    }));
  }, [allProducts]);

  // Compute metrics for Owner Dashboard
  const groupMetrics = useMemo(() => {
    const totalSales = orders.reduce((sum, o) => sum + (o.status !== 'Cancelled' ? o.total : 0), 0);
    const orderCount = orders.length;
    const clientCount = Array.from(new Set(orders.map((o) => o.email))).length;
    const averageOrderValue = orderCount > 0 ? totalSales / orderCount : 0;

    return {
      totalSales,
      orderCount,
      clientCount,
      averageOrderValue
    };
  }, [orders]);

  // Chart data for revenues: Monthly trends
  const revenueChartData = [
    { month: 'Jan', revenue: 120000, items: 340 },
    { month: 'Feb', revenue: 154000, items: 410 },
    { month: 'Mar', revenue: 189000, items: 490 },
    { month: 'Apr', revenue: 245000, items: 610 },
    { month: 'May', revenue: 310000, items: 780 },
    { month: 'Jun', revenue: groupMetrics.totalSales + 350000, items: 840 } // real order additions
  ];

  // Chart data: Business Category allocations
  const pillarAllocationData = [
    { name: 'COFFEE HOUSE', value: 34 },
    { name: 'BAKERY & SNACKS', value: 26 },
    { name: 'MARKET & GROCERY', value: 18 },
    { name: 'PREMIUM COLLECTIONS', value: 14 },
    { name: "THOBES & MEN'S WEAR", value: 8 }
  ];

  const PIE_COLORS = ['#AA7C11', '#D4AF37', '#F3E5AB', '#92400e', '#78350f'];

  // Map products of wishlist
  const userWishlistProducts = useMemo(() => {
    return (allProducts || []).filter((p) => Array.isArray(wishlist) && p?.id && wishlist.includes(p.id));
  }, [allProducts, wishlist]);

  if (!userRole) {
    return (
      <div className="bg-black text-white min-h-screen pt-[80px] sm:pt-[84px] md:pt-[88px] lg:pt-[92px] pb-20 flex items-center justify-center">
        <div className="text-center p-8 border border-white/5 rounded-sm max-w-md w-full mx-4 bg-zinc-950/40 backdrop-blur-md relative">
          <div className="absolute top-0 left-0 w-full h-[1.5px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent"></div>
          <Shield className="w-12 h-12 text-gold-pure mx-auto mb-4 animate-pulse" />
          <h2 className="text-xl font-display uppercase tracking-widest text-white">{t('dashboard.access_denied', { defaultValue: 'Access Denied' })}</h2>
          <p className="text-zinc-400 text-xs mt-3 mb-6 leading-relaxed">
            {t('dashboard.login_required', { defaultValue: 'Authentication is required to access your premium Al Zoal account.' })}
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => {
                if (setAuthModalOpen) {
                  setAuthModalOpen(true);
                } else {
                  window.dispatchEvent(new CustomEvent('zoal-open-auth'));
                }
              }}
              className="w-full py-3 bg-gradient-to-r from-gold-dark to-[#D4AF37] hover:from-white hover:to-white hover:text-black text-black text-xs font-bold font-display uppercase tracking-widest rounded-xs transition-all duration-300 cursor-pointer flex items-center justify-center gap-2"
            >
              Authenticate Access
            </button>
            <button
              onClick={() => setCurrentPage('home')}
              className="w-full py-2.5 bg-transparent border border-white/5 hover:border-white/10 text-zinc-400 hover:text-white text-[10px] font-display uppercase tracking-widest rounded-xs transition-all cursor-pointer"
            >
              Return to Homepage
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-black text-white min-h-screen mt-[10px] md:mt-0 pb-10 md:pb-20 ${activeDashboardTab === 'admin' ? 'pt-1.5 lg:pt-10' : 'pt-4 md:pt-10'}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-hidden">
        
        {/* Dynamic Multi-Dashboard Tab Switcher (Apple/Rolex inspired) */}
        <div className={`hidden md:flex flex-col md:flex-row items-center justify-between border-b border-white/5 gap-1.5 md:gap-6 ${activeDashboardTab === 'customer' && customerSubTab === 'overview' && userRole !== 'admin' && userRole !== 'staff' ? 'hidden' : ''} ${
          activeDashboardTab === 'admin' 
            ? 'hidden lg:flex pb-1 lg:pb-6 mb-1 lg:mb-[37px]' 
            : 'pb-1 md:pb-6 mb-1.5 md:mb-10 lg:mb-[37px]'
        }`}>
          <div className="w-full md:w-auto">
            {activeDashboardTab === 'customer' ? (
              <div className="hidden">
                {/* Hero section removed as per simplification pass */}
              </div>
            ) : (
              <div className="text-center md:text-left">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-wider font-display uppercase text-white">
                  Staff Dashboard
                </h1>
              </div>
            )}
          </div>

          {(userRole === 'admin' || userRole === 'staff' || userRole === 'owner') && (
            <div className={`flex bg-zinc-950 border border-white/5 rounded-sm w-full md:w-auto rtl:flex-row-reverse ${activeDashboardTab === 'admin' ? 'p-0.5 lg:p-1' : 'p-1'}`}>
              {activeDashboardTab !== 'customer' && (
                <button
                  onClick={() => setActiveDashboardTab('customer')}
                  className={`py-1 px-2 md:py-2.5 md:px-5 rounded-xs font-display uppercase cursor-pointer transition-all flex items-center justify-center gap-1 lg:gap-1.5 text-zinc-500 hover:text-white ${
                    activeDashboardTab === 'admin'
                      ? 'flex-1 min-w-0 lg:flex-initial lg:w-auto py-0.5 px-1 lg:py-2.5 lg:px-5 text-[9.5px] lg:text-xs tracking-wide lg:tracking-widest leading-tight lg:leading-normal'
                      : 'flex-grow md:flex-initial text-[10px] sm:text-xs tracking-widest'
                  }`}
                >
                  <User className="w-3 h-3 lg:w-3.5 lg:h-3.5" /> MY DASHBOARD
                </button>
              )}
              {(userRole === 'admin' || userRole === 'staff') && (
                <button
                  onClick={() => setActiveDashboardTab('admin')}
                  className={`rounded-xs font-display uppercase cursor-pointer transition-all flex items-center justify-center gap-1 lg:gap-1.5 ${
                    activeDashboardTab === 'admin' 
                      ? 'bg-gold-pure text-black font-semibold flex-1 min-w-0 lg:flex-initial lg:w-auto py-0.5 px-1 lg:py-2.5 lg:px-5 text-[9.5px] lg:text-xs tracking-wide lg:tracking-widest leading-tight lg:leading-normal' 
                      : 'text-zinc-500 hover:text-white flex-grow md:flex-initial py-1 px-2 md:py-2.5 md:px-5 text-[10px] sm:text-xs tracking-widest'
                  }`}
                >
                  <Shield className="w-3 h-3 lg:w-3.5 lg:h-3.5" /> {t('dashboard.staff_dashboard', { defaultValue: 'Staff Dashboard' })}
                </button>
              )}
              {(userRole === 'admin' || userRole === 'owner') && (
                <button
                  onClick={() => setCurrentPage('admin')}
                  className={`rounded-xs font-display uppercase cursor-pointer transition-all flex items-center justify-center gap-1 lg:gap-1.5 text-gold-pure hover:bg-gold-pure/10 border border-gold-pure/30 ${
                    activeDashboardTab === 'admin'
                      ? 'flex-1 min-w-0 lg:flex-initial lg:w-auto py-0.5 px-1 lg:py-2.5 lg:px-5 text-[9.5px] lg:text-xs tracking-wide lg:tracking-widest leading-tight lg:leading-normal'
                      : 'flex-grow md:flex-initial py-1 px-2 md:py-2.5 md:px-5 text-[10px] sm:text-xs tracking-widest'
                  }`}
                >
                  <Shield className="w-3 h-3 lg:w-3.5 lg:h-3.5 text-gold-pure" /> OWNER / ADMIN DASHBOARD
                </button>
              )}
            </div>
          )}
        </div>

        {/* I. CUSTOMER DASHBOARD */}
        {activeDashboardTab === 'customer' && (
          <div className="flex flex-col">
            
            {/* Mobile Navigation Wrapper (Mobile Only, < 768px) */}
            <div className="md:hidden md:mt-0 flex flex-col mt-[-18px] mb-4">
              {/* Compact Single-Row Navigation Bar */}
              <div className="bg-zinc-950 border border-white/5 rounded-sm py-1.5 px-2.5 flex items-center justify-between gap-1.5 white-space:nowrap w-full">
                {/* ☰ Menu & Dashboard Title */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <button 
                    onClick={() => { setSidebarOpen(true); }}
                    className="p-1 -ml-1 text-zinc-400 hover:text-[#D4AF37] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] shrink-0"
                    aria-label="Open Sidebar Menu"
                    aria-expanded={sidebarOpen}
                    aria-controls="customer-mobile-drawer"
                  >
                    <Menu className="w-4 h-4" />
                  </button>
                  <div className="flex items-center text-[12px] text-zinc-300 truncate">
                    <span className="text-[#D4AF37] font-medium truncate max-w-[150px] sm:max-w-[180px] block">
                      {customerSubTab === 'overview' ? (isAr ? 'الملخص' : 'Dashboard') :
                       customerSubTab === 'orders' ? (selectedOrder ? (isAr ? 'تفاصيل الطلب' : 'Order Details') : (isAr ? 'طلباتي' : 'My Orders')) :
                       customerSubTab === 'track' ? (isAr ? 'تتبع الطلبات' : 'Track Orders') :
                       customerSubTab === 'wishlist' ? (isAr ? 'المفضلة' : 'Wishlist') :
                       customerSubTab === 'addresses' ? (isAr ? 'العناوين المحفوظة' : 'Saved Addresses') :
                       customerSubTab === 'profile' ? (isAr ? 'الملف الشخصي' : 'Profile') :
                       customerSubTab === 'reviews' ? (isAr ? 'تقييمات المنتجات' : 'Product Reviews') :
                       customerSubTab === 'invoices' ? (isAr ? 'الفواتير والإيصالات' : 'Invoices & Receipts') :
                       customerSubTab === 'support' ? (isAr ? 'الدعم' : 'Customer Support') :
                       customerSubTab === 'settings' ? (isAr ? 'إعدادات الحساب' : 'Account Settings') : (isAr ? 'الملخص' : 'Overview')}
                    </span>
                  </div>
                </div>

                {/* Notifications, Language, Profile */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Notification Bell */}
                  <button
                    onClick={() => {
                      setCustomerSubTab('notifications');
                      setSelectedOrder(null);
                    }}
                    className="relative p-1 bg-black hover:bg-zinc-900 border border-white/5 hover:border-[#D4AF37]/30 text-zinc-400 hover:text-white rounded-xs transition-all cursor-pointer group shrink-0"
                    title={isAr ? 'الإشعارات' : 'Notifications'}
                  >
                    <Bell className="w-3 h-3 group-hover:animate-swing" />
                    {activeNotificationEngine.unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[12px] h-3 px-0.5 bg-[#D4AF37] text-black font-mono font-bold text-[7px] flex items-center justify-center rounded-full">
                        {activeNotificationEngine.unreadCount}
                      </span>
                    )}
                  </button>

                  <DashboardLanguageSwitcher />

                  {/* Profile Avatar */}
                  <div className="relative group/profile select-none shrink-0">
                    <div className="flex items-center p-0.5 bg-black hover:bg-zinc-900 border border-white/5 rounded-xs cursor-pointer duration-300">
                      <div className="w-5 h-5 rounded-full border border-[#D4AF37] overflow-hidden bg-zinc-900 flex items-center justify-center text-[8.5px] font-bold text-[#D4AF37] font-mono shrink-0">
                        {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Mobile Multi-Dashboard Tab Switcher (Mobile Only) */}
            {(userRole === 'admin' || userRole === 'staff' || userRole === 'owner') && !(activeDashboardTab === 'customer' && customerSubTab === 'overview' && userRole !== 'admin' && userRole !== 'staff') && (
              <div className="md:hidden flex bg-zinc-950 border border-white/5 rounded-sm p-1 mb-4 w-full gap-1.5">
                {(userRole === 'admin' || userRole === 'staff') && (
                  <button
                    onClick={() => setActiveDashboardTab('admin')}
                    className="flex-1 py-1.5 px-2 rounded-xs font-display uppercase cursor-pointer transition-all flex items-center justify-center gap-1 text-[10px] tracking-widest text-zinc-500 hover:text-white"
                  >
                    <Shield className="w-3 h-3" /> {t('dashboard.staff_dashboard', { defaultValue: 'Staff Dashboard' })}
                  </button>
                )}
                {(userRole === 'admin' || userRole === 'owner') && (
                  <button
                    onClick={() => setCurrentPage('admin')}
                    className="flex-1 py-1.5 px-2 rounded-xs font-display uppercase cursor-pointer transition-all flex items-center justify-center gap-1 text-[10px] tracking-widest text-gold-pure hover:bg-gold-pure/10 border border-gold-pure/30"
                  >
                    <Shield className="w-3 h-3 text-gold-pure" /> OWNER / ADMIN DASHBOARD
                  </button>
                )}
              </div>
            )}

            {/* Desktop/Tablet Navigation & Breadcrumb Bar (>= 768px) */}
            <div className="hidden md:flex bg-zinc-950 border border-white/5 rounded-sm p-4 flex-col md:flex-row md:items-center justify-between gap-4 md:-mt-[41px] md:mb-6">
              {/* Breadcrumbs */}
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => { setSidebarOpen(true); }}
                  className="lg:hidden p-2 -ml-2 text-zinc-400 hover:text-[#D4AF37] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                  aria-label="Open Sidebar Menu"
                  aria-expanded={sidebarOpen}
                  aria-controls="customer-mobile-drawer"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (selectedOrder) {
                        setSelectedOrder(null);
                      } else if (customerSubTab !== 'overview') {
                        setCustomerSubTab('overview');
                      } else {
                        setCurrentPage('home');
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-gold-pure/20 border border-white/10 hover:border-gold-pure/30 text-zinc-400 hover:text-white rounded-xs transition-all duration-300 group cursor-pointer"
                    aria-label="Go Back"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                    <span className="text-[9px] uppercase tracking-widest font-bold">{isAr ? 'رجوع' : 'Back'}</span>
                  </button>

                  <div className="flex items-center gap-1.5 text-[12px] text-zinc-300">
                    <span className="text-white font-medium">
                      {customerSubTab === 'overview' ? (isAr ? 'الملخص' : 'Dashboard') :
                     customerSubTab === 'orders' ? (selectedOrder ? (isAr ? 'تفاصيل الطلب' : 'Order Details') : (isAr ? 'طلباتي' : 'My Orders')) :
                     customerSubTab === 'track' ? (isAr ? 'تتبع الطلبات' : 'Track Orders') :
                     customerSubTab === 'wishlist' ? (isAr ? 'المفضلة' : 'Wishlist') :
                     customerSubTab === 'addresses' ? (isAr ? 'العناوين المحفوظة' : 'Saved Addresses') :
                     customerSubTab === 'profile' ? (isAr ? 'الملف الشخصي' : 'Profile') :
                     customerSubTab === 'reviews' ? (isAr ? 'تقييمات المنتجات' : 'Product Reviews') :
                     customerSubTab === 'invoices' ? (isAr ? 'الفواتير والإيصالات' : 'Invoices & Receipts') :
                     customerSubTab === 'settings' ? (isAr ? 'إعدادات الحساب' : 'Account Settings') : (isAr ? 'الملخص' : 'Overview')}
                  </span>
                </div>
              </div>
            </div>

              {/* Top Bar Quick Action Controls */}
              <div className="flex items-center justify-end gap-2.5 sm:gap-3.5">
                {/* Notification Badge Bell */}
                <button
                  onClick={() => {
                    setCustomerSubTab('notifications');
                    setSelectedOrder(null);
                  }}
                  className="relative p-2 bg-black hover:bg-zinc-900 border border-white/5 hover:border-[#D4AF37]/30 text-zinc-400 hover:text-white rounded-xs transition-all cursor-pointer group"
                  title={isAr ? 'الإشعارات' : 'Notifications'}
                >
                  <Bell className="w-3.5 h-3.5 group-hover:animate-swing" />
                  {activeNotificationEngine.unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 px-0.5 bg-[#D4AF37] text-black font-mono font-bold text-[8px] flex items-center justify-center rounded-full">
                      {activeNotificationEngine.unreadCount}
                    </span>
                  )}
                </button>

                <DashboardLanguageSwitcher />

                {/* Profile Quick Dropdown */}
                <div className="relative group/profile select-none">
                  <div className="flex items-center gap-2.5 p-1.5 px-3 bg-black hover:bg-zinc-900 border border-white/5 rounded-xs cursor-pointer duration-300">
                    <div className="w-6 h-6 rounded-full border border-[#D4AF37] overflow-hidden bg-zinc-900 flex items-center justify-center text-[10px] font-bold text-[#D4AF37] font-mono">
                      {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <span className="text-[10px] font-semibold text-zinc-300 uppercase tracking-wider truncate max-w-[100px] hidden sm:block">
                      {currentUser ? (currentUser as any).firstName || (currentUser.name || (isAr ? 'عميل زول' : 'Customer')).split(' ')[0] : (isAr ? 'ضيف زول' : 'Guest')}
                    </span>
                  </div>

                  {/* Dropdown Menu Popup (Empty) */}
                  <div className="absolute right-0 top-full mt-1.5 w-64 bg-zinc-950 border border-white/10 rounded-xs shadow-[0_12px_40px_rgba(0,0,0,0.95)] opacity-0 pointer-events-none group-hover/profile:opacity-100 group-hover/profile:pointer-events-auto transition-all duration-300 z-50 p-3 text-left">
                    <div className="p-2 border-b border-white/5 text-left mb-2 space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full border border-[#D4AF37] bg-zinc-900 flex items-center justify-center text-[11px] font-bold text-[#D4AF37] font-mono shrink-0">
                          {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-white font-semibold font-display tracking-wide uppercase truncate leading-tight">
                            {currentUser?.name || (isAr ? 'عميل كريم' : 'Customer')}
                          </p>
                          <span className="text-[8.5px] font-mono text-zinc-500 tracking-wider truncate block">
                            {currentUser?.email}
                          </span>
                        </div>
                      </div>

                    </div>

                    <div className="border-t border-white/5 mt-2 pt-2">
                      <button
                        onClick={() => {
                          if (onLogout) {
                            onLogout();
                          }
                        }}
                        className="w-full text-left py-2 px-2.5 rounded-xs hover:bg-rose-950/20 transition-all cursor-pointer group flex items-center gap-2.5 text-rose-500"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider font-bold text-rose-500">
                            {isAr ? 'تسجيل الخروج' : 'Log Out'}
                          </span>
                          <span className="block text-[8px] text-zinc-500 font-sans tracking-normal leading-tight">
                            {isAr ? 'الخروج بأمان من الحساب' : 'Sign out from your account'}
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dashboard Container: Sidebar + Content */}
            <div className="flex flex-col lg:flex-row gap-8 items-start relative">
              
              {/* 1. DESKTOP SIDEBAR */}
              <nav aria-label={isAr ? 'التنقل في لوحة التحكم' : 'Dashboard navigation'} className="hidden lg:block w-64 shrink-0 bg-zinc-950 border border-white/5 rounded-sm p-4 space-y-4">
                <div>
                  <div className="space-y-4">
                    {sidebarGroups.map((group, groupIdx) => (
                      <div key={groupIdx} className="space-y-1">
                        <div className="flex items-center gap-2 px-3 pt-1 pb-2 text-[10px] font-sans uppercase tracking-[0.16em] text-[#D4AF37]/80 font-semibold">
                          <group.icon className="w-3.5 h-3.5 text-[#D4AF37]/60" />
                          <span>{group.title}</span>
                        </div>
                        <div className="space-y-0.5">
                          {group.items.map((item) => (
                            <button
                              key={item.id}
                              onClick={() => {
                                setCustomerSubTab(item.id);
                                setSelectedOrder(null);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className={`w-full text-start py-2.5 px-3 flex items-center gap-3 text-[12px] font-sans tracking-normal transition-all rounded-sm cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                                customerSubTab === item.id 
                                  ? 'bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border border-[#D4AF37]/25' 
                                  : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
                              }`}
                            >
                              <item.icon className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{item.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {onLogout && (
                  <button
                    onClick={() => {
                      onLogout();
                    }}
                    className="w-full text-left py-2.5 px-3 flex items-center gap-3 text-[9px] font-display uppercase tracking-[0.15em] transition-all rounded-xs text-rose-500/80 hover:text-rose-400 hover:bg-rose-950/20 border-t border-white/5 pt-4 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>{isAr ? 'إنهاء الجلسة والخروج' : 'Log Out Session'}</span>
                  </button>
                )}
              </nav>

              {/* 2. MOBILE DRAWER SIDEBAR */}
              <AnimatePresence>
                {sidebarOpen && (
                  <>
                    {/* Backdrop Overlay */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.6 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setSidebarOpen(false)}
                      className="fixed inset-0 bg-black z-50 lg:hidden"
                      aria-hidden="true"
                    />
                    
                    {/* Drawer Content */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { x: isAr ? '100%' : '-100%' }}
                      animate={{ x: 0 }}
                      exit={prefersReducedMotion ? false : { x: isAr ? '100%' : '-100%' }}
                      transition={prefersReducedMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 220 }}
                      id="customer-mobile-drawer"
                      role="dialog"
                      aria-modal="true"
                      aria-label={isAr ? 'قائمة التنقل' : 'Navigation menu'}
                      className={`fixed top-0 bottom-0 ${isAr ? 'right-0 border-l' : 'left-0 border-r'} w-72 bg-zinc-950 border-white/5 z-50 p-5 flex flex-col justify-between lg:hidden ${isAr ? 'text-right' : 'text-left'} overflow-y-auto`}
                    >
                      <div className="space-y-6">
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between border-b border-white/5 pb-4">
                          <div>
                            <span className="text-white font-display uppercase font-bold text-xs tracking-wider">{isAr ? 'زول' : 'AL ZOAL'}</span>
                          </div>
                          <button
                            onClick={() => setSidebarOpen(false)}
                            className="p-2 border border-white/5 hover:border-[#D4AF37]/30 text-zinc-500 hover:text-white rounded-sm duration-200"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Navigation Menu Links */}
                        <div className="space-y-5">
                          {sidebarGroups.map((group, groupIdx) => (
                            <div key={groupIdx} className="space-y-1">
                              <div className="flex items-center gap-2 px-3 pt-1 pb-2 text-[10px] font-sans uppercase tracking-[0.16em] text-[#D4AF37]/80 font-semibold">
                                <group.icon className="w-3.5 h-3.5 text-[#D4AF37]/60" />
                                <span>{group.title}</span>
                              </div>
                              <div className="space-y-0.5">
                                {group.items.map((item) => (
                                  <button
                                    key={item.id}
                                    onClick={() => {
                                      setCustomerSubTab(item.id);
                                      setSelectedOrder(null);
                                      setSidebarOpen(false);
                                      window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className={`w-full text-start py-2.5 px-3 flex items-center gap-3 text-[12px] font-sans tracking-normal transition-all rounded-sm cursor-pointer ${
                                      customerSubTab === item.id 
                                        ? 'bg-[#D4AF37]/10 text-[#D4AF37] font-semibold border border-[#D4AF37]/25' 
                                        : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
                                    }`}
                                  >
                                    <item.icon className="w-3.5 h-3.5 shrink-0" />
                                    <span>{item.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Drawer Footer Logout */}
                      {onLogout && (
                        <button
                          onClick={() => {
                            onLogout();
                          }}
                          className={`w-full ${isAr ? 'text-right' : 'text-left'} py-3 px-3 flex items-center gap-3 text-[9px] font-display uppercase tracking-[0.15em] transition-all rounded-xs text-rose-500/80 hover:text-rose-400 hover:bg-rose-950/20 border-t border-white/5 cursor-pointer mt-6`}
                        >
                          <LogOut className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>{isAr ? 'إنهاء الجلسة والخروج' : 'Log Out Session'}</span>
                        </button>
                      )}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>

              {/* 3. MAIN DASHBOARD CONTENT PANEL */}
              <div className="flex-1 w-full min-w-0 bg-zinc-950/40 border border-white/[0.06] rounded-sm p-4 sm:p-7 lg:p-8 min-h-[500px]">
                
                <AnimatePresence mode="wait">
                  
                  {/* TAB 1: OVERVIEW / DASHBOARD HOME */}
                  {customerSubTab === 'overview' && (
                    <motion.div
                      key="overview-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4 sm:space-y-3.5 text-left"
                    >
                      {/* Welcome Banner Card */}
                      <div className="relative overflow-hidden bg-gradient-to-br from-zinc-950 via-zinc-900 to-black border border-[#D4AF37]/20 rounded-xs p-1.5 xs:p-2 sm:p-6 md:py-3 md:px-4 shadow-2xl md:-mt-5 lg:-mt-5">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-[#D4AF37] opacity-5 blur-2xl rounded-full pointer-events-none"></div>
                        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-5 relative z-10 text-center sm:text-left">
                          
                          {/* Avatar Display */}
                          <div className="hidden md:flex w-10 h-10 sm:w-16 sm:h-16 rounded-full border-2 border-[#D4AF37] overflow-hidden bg-zinc-950 items-center justify-center text-base sm:text-xl font-bold text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.15)] shrink-0 relative group">
                            {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                            <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer" title={isAr ? 'تغيير الصورة' : 'Change Photo'}>
                              <Camera className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-[#D4AF37]" />
                            </div>
                          </div>

                          <div className="space-y-0.5 sm:space-y-1 w-full">
                            <h2 className="text-white font-display uppercase font-bold text-[11px] sm:text-lg tracking-tight sm:tracking-wider leading-tight mb-0.5 sm:mb-1">
                              <span className="md:hidden">
                                {isAr ? (
                                  <>أهلاً بك مجدداً، <span className="text-[#D4AF37]">{currentUser?.name || 'عميلنا العزيز'}</span></>
                                ) : (
                                  <>Welcome back, <span className="text-[#D4AF37]">{currentUser?.name || 'Customer'}</span></>
                                )}
                              </span>
                              <span className="hidden md:inline">
                                {isAr ? <>أهلاً بك مجدداً،<br /></> : 'Welcome back,' + '\n'}
                                <span className="text-[#D4AF37]">{currentUser?.name || (isAr ? 'عميلنا العزيز' : 'Customer')}</span>
                              </span>
                            </h2>
                            <p className="text-zinc-400 text-[8.5px] sm:text-xs leading-tight sm:leading-normal max-w-xl">
                              {isAr 
                                ? 'أدر طلباتك، وعناوين التوصيل، وقائمة المفضلة، وإعدادات الحساب من مكان واحد وبكل سهولة.' 
                                : 'Manage your orders, addresses, wishlist and account from one place.'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Privilege Stats Widgets Grid */}
                                              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                        {[
                          { id: 'orders', label: isAr ? 'طلباتي' : 'Orders', value: customerOrders.length, desc: isAr ? 'عرض سجل الطلبات بالكامل' : 'View order history', icon: ClipboardList, color: 'text-[#D4AF37]' },
                          { id: 'wishlist', label: isAr ? 'المفضلة' : t('nav.wishlist', { defaultValue: 'My Wishlist' }), value: wishlist.length, desc: isAr ? 'القطع المحفوظة لشرائها لاحقاً' : 'Your saved items', icon: Heart, color: 'text-rose-500' },
                          { id: 'reviews', label: isAr ? 'التقييمات' : 'Reviews', value: customerReviews.length, desc: isAr ? 'آرائي حول المنتجات' : 'My product feedback', icon: Star, color: 'text-orange-400' },
                          { id: 'notifications', label: isAr ? 'الإشعارات' : 'Notifications', value: activeNotificationEngine.unreadCount, desc: isAr ? 'تنبيهات وتحديثات الحساب' : 'Account alerts', icon: Bell, color: 'text-blue-500' },
                        ].map((stat) => {
                          const Icon = stat.icon;
                          return (
                            <button
                              key={stat.id}
                              onClick={() => {
                                setCustomerSubTab(stat.id);
                                setSelectedOrder(null);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="bg-[#0b0a09] border border-white/[0.06] hover:border-[#D4AF37]/30 hover:bg-zinc-950 duration-300 p-3 sm:p-4 rounded-sm text-center relative group cursor-pointer flex flex-col justify-between gap-2 min-h-[96px] sm:min-h-[132px] focus:outline-none"
                            >
                              <div>
                                <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 mx-auto mb-0.5 sm:mb-1 ${stat.color} group-hover:scale-115 duration-300`} />
                                <span className="text-[11px] sm:text-xs font-semibold text-white block leading-snug">{stat.label}</span>
                                <span className="text-[10px] text-zinc-500 block leading-snug mt-1 max-w-[130px] mx-auto font-sans font-normal hidden sm:block">{stat.desc}</span>
                              </div>
                              <span className="text-lg sm:text-2xl text-[#D4AF37] font-bold tracking-tight tabular-nums block">{stat.value}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Main Overview Split Layout */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        
                        {/* Left Side: Recent Orders Summary */}
                        <div className="lg:col-span-8 bg-[#0b0a09]/50 border border-white/5 rounded-xs p-5 space-y-4">
                          <div className="flex justify-between items-center border-b border-white/5 pb-2">
                            <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-wider flex items-center gap-2">
                              <ClipboardList className="w-4 h-4 text-[#D4AF37]" /> {isAr ? 'الطلبات الأخيرة' : 'Recent Orders'}
                            </h3>
                            <button
                              onClick={() => setCustomerSubTab('orders')}
                              className="text-[#D4AF37] hover:text-white text-[9px] uppercase tracking-widest font-mono duration-200"
                            >
                              {isAr ? 'عرض الكل' : 'See All'}
                            </button>
                          </div>

                          <div className="space-y-3">
                            {customerOrdersLoading ? (
                              <div className="space-y-3 animate-pulse">
                                {[0, 1].map((i) => (
                                  <div key={i} className="p-3 bg-black border border-white/5 rounded-xs flex items-center gap-3">
                                    <div className="w-10 h-10 bg-zinc-800 rounded-xs shrink-0" />
                                    <div className="flex-1 space-y-2">
                                      <div className="h-2.5 bg-zinc-800 rounded w-1/3" />
                                      <div className="h-2 bg-zinc-800 rounded w-1/2" />
                                    </div>
                                    <div className="h-3 bg-zinc-800 rounded w-16" />
                                  </div>
                                ))}
                              </div>
                            ) : customerOrdersError ? (
                              <div className="p-8 text-center border border-rose-500/10 rounded-xs bg-rose-500/[0.02]">
                                <AlertCircle className="w-5 h-5 text-rose-400 mx-auto mb-2" />
                                <p className="text-[10px] text-zinc-400">{isAr ? 'تعذر تحميل الطلبات.' : 'Unable to load your orders.'}</p>
                                <button
                                  onClick={() => setCustomerOrdersRetryKey((k) => k + 1)}
                                  className="mt-3 px-4 py-1.5 border border-white/10 hover:border-[#D4AF37]/30 text-zinc-300 hover:text-white text-[8px] font-bold uppercase tracking-widest rounded-xs"
                                >
                                  {isAr ? 'إعادة المحاولة' : 'Retry'}
                                </button>
                              </div>
                            ) : customerOrders.length === 0 ? (
                              <div className="p-8 text-center border border-dashed border-white/5 rounded-xs">
                                <p className="text-[10px] text-zinc-500">{isAr ? 'لا توجد طلبات حديثة بعد.' : 'No recent orders yet.'}</p>
                                <p className="text-[9px] text-zinc-600 mt-1">{isAr ? 'ابدأ التسوق لتسجيل طلبك الأول معنا.' : 'Start shopping to place your first order.'}</p>
                                <button
                                  onClick={() => setCurrentPage('store')}
                                  className="mt-3 px-4 py-1.5 bg-[#D4AF37] hover:bg-white text-black text-[8px] font-bold uppercase tracking-widest rounded-xs"
                                >
                                  {isAr ? 'تسوق الآن' : 'Shop Now'}
                                </button>
                              </div>
                            ) : (
                              customerOrders.slice(0, 2).map((order) => (
                                <div key={order.id} className="p-3 bg-black border border-white/5 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#D4AF37]/20 duration-300" dir={isAr ? 'rtl' : 'ltr'}>
                                  <div className="min-w-0">
                                    <span className="text-white text-[11px] font-semibold block break-all">{isAr ? `طلب ${order.id}` : `Order ${order.id}`}</span>
                                    <span className="text-[10px] text-zinc-500 block mt-0.5">
                                      {formatAccountDate(order.date, isAr)} · {order.items.reduce((acc, item) => acc + item.quantity, 0)} {isAr ? 'قطعة' : 'items'}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 justify-between sm:justify-end">
                                    <span className="text-white text-xs font-semibold tabular-nums whitespace-nowrap">{formatCurrency(order.total)} {isAr ? 'ر.س' : 'SAR'}</span>
                                    <span className={`px-2.5 py-1 border text-[10px] rounded-sm font-medium whitespace-nowrap ${
                                      order.status === 'Completed' ? 'border-emerald-500/35 text-emerald-400 bg-emerald-500/5' :
                                      order.status === 'Cancelled' ? 'border-rose-500/35 text-rose-400 bg-rose-500/5' :
                                      'border-amber-500/35 text-amber-400 bg-amber-500/5'
                                    }`}>
                                      {customerStatusLabel(order.status, isAr)}
                                    </span>
                                    <button
                                      onClick={() => { setSelectedOrder(order); setCustomerSubTab('orders'); }}
                                      className="p-1 border border-white/10 hover:border-[#D4AF37]/30 text-zinc-400 hover:text-white rounded-xs duration-200"
                                      title={isAr ? 'تفاصيل الطلب' : 'Review details'}
                                    >
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Right Side: Quick Action Suite */}
                        <div className="lg:col-span-4 bg-[#0b0a09]/50 border border-white/5 rounded-xs p-5 space-y-4">
                          <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-wider border-b border-white/5 pb-2 flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#D4AF37]" /> {isAr ? 'إجراءات سريعة' : 'Quick Actions'}
                          </h3>
                          <div className="grid grid-cols-1 gap-2.5">
                            {[
                              { label: isAr ? 'تسوق الآن' : 'Shop Now', action: () => setCurrentPage('store'), desc: isAr ? 'تصفح أحدث القطع والروائع الفاخرة' : 'Browse latest premium creations' },
                              { label: isAr ? 'تتبع الطلبات' : 'Track an order', action: () => { setCustomerSubTab('track'); setSelectedOrder(null); }, desc: isAr ? 'تابع حالة الشحن والتوصيل' : 'Follow delivery and shipping status' },
                              { label: isAr ? 'المفضلة' : 'My wishlist', action: () => { setCustomerSubTab('wishlist'); setSelectedOrder(null); }, desc: isAr ? 'راجع القطع التي حفظتها' : 'See the items you saved' },
                              { label: isAr ? 'إضافة عنوان' : 'Add an address', action: () => { setCustomerSubTab('addresses'); setSelectedOrder(null); }, desc: isAr ? 'أضف عنوان توصيل أو عدّله' : 'Add or edit a delivery address' },
                              { label: isAr ? 'كتابة تقييم' : 'Write a review', action: () => { setCustomerSubTab('reviews'); setSelectedOrder(null); }, desc: isAr ? 'أخبرنا برأيك في منتج اشتريته' : 'Tell us about a product you bought' }
                            ].map((act, i) => (
                              <button
                                key={i}
                                onClick={act.action}
                                className="w-full text-left p-2.5 bg-black hover:bg-[#D4AF37]/5 border border-white/5 hover:border-[#D4AF37]/25 rounded-xs duration-200 flex justify-between items-center group cursor-pointer"
                                dir={isAr ? 'rtl' : 'ltr'}
                              >
                                <div>
                                  <span className="text-white font-display uppercase tracking-wider text-[9px] font-bold group-hover:text-[#D4AF37] transition-colors">{act.label}</span>
                                  <span className="text-[10px] text-zinc-500 block leading-snug mt-0.5">{act.desc}</span>
                                </div>
                                <ChevronRight className={`w-3.5 h-3.5 text-zinc-600 group-hover:text-[#D4AF37] transition-all ${isAr ? 'group-hover:-translate-x-0.5 rotate-180' : 'group-hover:translate-x-0.5'}`} />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Recently viewed rail */}
                      {(() => {
                        const recentProducts = recentlyViewedIds
                          .map((id) => allProducts.find((p: any) => p?.id === id))
                          .filter((p: any) => p && p.status !== 'Draft' && p.is_active !== false && p.isActive !== false);
                        if (recentProducts.length === 0) return null;
                        return (
                          <div className="mt-6 bg-[#0b0a09]/50 border border-white/5 rounded-xs p-5 space-y-3">
                            <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-wider flex items-center gap-2 border-b border-white/5 pb-2">
                              <Clock3 className="w-4 h-4 text-[#D4AF37]" /> {isAr ? 'شوهد مؤخراً' : 'Recently viewed'}
                            </h3>
                            <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                              {recentProducts.map((product: any) => (
                                <button
                                  key={product.id}
                                  onClick={() => handleSelectProductWrapped(product)}
                                  className="shrink-0 w-32 snap-start text-start bg-black border border-white/5 rounded-xs p-2 hover:border-[#D4AF37]/30 transition-colors"
                                >
                                  <SafeImage
                                    product={product}
                                    alt={product.name}
                                    className="w-full h-24 object-cover rounded-xs bg-zinc-900"
                                    containerClassName="w-full h-24 relative rounded-xs overflow-hidden"
                                  />
                                  <p className="text-[10px] text-white font-medium truncate mt-2">{product.name}</p>
                                  <p className="text-[9px] text-[#D4AF37] font-semibold tabular-nums mt-0.5">{formatCurrency(product.price)} {isAr ? 'ر.س' : 'SAR'}</p>
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}

                  {/* TAB 2: MY ORDERS & ORDER DETAILS */}
                  {customerSubTab === 'orders' && (
                    <div dir={isAr ? 'rtl' : 'ltr'} aria-label={isAr ? 'طلباتي' : 'My Orders'} className="text-start">
                      <EnterpriseOrderManagement
                        currentUser={currentUser}
                        orders={orders}
                        setOrders={setOrders}
                      />
                    </div>
                  )}

                  {/* DEPRECATED OLD ORDER VIEW */}
                  {false && customerSubTab === 'orders' && (
                    <motion.div
                      key="orders-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6"
                    >
                      {/* VIEW 2A: ORDER DETAILS SUBVIEW */}
                      {selectedOrder ? (
                        <div className="space-y-6 text-left">
                          {/* Subview Header */}
                          <div className="flex items-center justify-between border-b border-white/5 pb-4">
                            <button
                              onClick={() => setSelectedOrder(null)}
                              className="px-3 py-1.5 border border-white/5 hover:border-white/20 text-zinc-400 hover:text-white text-[9px] uppercase tracking-widest rounded-xs transition-colors flex items-center gap-1.5 cursor-pointer font-sans"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" /> Back to List
                            </button>
                            <span className="text-zinc-500 font-mono text-[10px]">SPL Ref: {selectedOrder.trackingNumber || 'TRK-SPL-PENDING'}</span>
                          </div>

                          {/* Order Receipt Grid */}
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            
                            {/* Detailed List of Ordered Items */}
                            <div className="lg:col-span-2 bg-[#0b0a09]/60 border border-white/5 rounded-xs p-5 space-y-4">
                              <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-widest flex items-center gap-2 border-b border-white/5 pb-2.5">
                                <FileText className="w-4 h-4 text-[#D4AF37]" /> Invoice Receipt details
                              </h3>
                              
                              <div className="space-y-3">
                                {selectedOrder.items.map((it, idx) => {
                                  const matchingProd = allProducts.find(p => p.id === it.productId);
                                  return (
                                    <div key={idx} className="flex gap-4 items-center p-3 bg-black border border-white/5 rounded-xs">
                                      <SafeImage
                                        product={matchingProd}
                                        alt={it.name}
                                        className="w-12 h-12 object-cover bg-zinc-900 border border-white/5 rounded-xs shrink-0"
                                        containerClassName="w-12 h-12 relative rounded-xs overflow-hidden shrink-0"
                                      />
                                      <div className="flex-1 min-w-0 text-start">
                                        <h4 className="text-white text-xs font-semibold truncate">{it.name}</h4>
                                        <p className="text-[9px] text-zinc-500 font-mono mt-0.5">
                                          Quantity: {it.quantity} • Option: {it.selectedOption || 'Standard'}
                                        </p>
                                      </div>
                                      <div className="text-right">
                                        <span className="text-white font-mono text-xs font-bold block">{formatCurrency(it.price * it.quantity)} SAR</span>
                                        <span className="text-[9.5px] text-zinc-500 font-mono">{formatCurrency(it.price)} SAR / unit</span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Interactive Visual Shipping Timeline */}
                              <div className="pt-4 border-t border-white/5 space-y-4">
                                <h4 className="text-white text-[9px] uppercase font-display font-bold tracking-widest">Dispatch Status Timeline</h4>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                  {[
                                    { label: '1. Pending', active: true, desc: 'Boutique confirmation' },
                                    { label: '2. Confirmed', active: selectedOrder.status !== 'Cancelled', desc: 'Preparation queued' },
                                    { label: '3. Packed', active: selectedOrder.status === 'Preparing' || selectedOrder.status === 'Shipped' || selectedOrder.status === 'Completed', desc: 'Signature sealed' },
                                    { label: '4. Shipped', active: selectedOrder.status === 'Shipped' || selectedOrder.status === 'Completed', desc: 'En route with SPL' },
                                    { label: '5. Delivered', active: selectedOrder.status === 'Completed', desc: 'Priority handover' }
                                  ].map((step, sIdx) => (
                                    <div key={sIdx} className={`p-2.5 border rounded-xs text-center duration-300 ${
                                      step.active 
                                        ? 'border-[#D4AF37]/30 bg-[#D4AF37]/5 text-white' 
                                        : 'border-white/5 bg-black/40 text-zinc-500'
                                    }`}>
                                      <span className="text-[8px] uppercase tracking-wider font-bold block mb-1 font-sans">{step.label}</span>
                                      <span className="text-[7.5px] font-mono leading-tight block text-zinc-500">{step.desc}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {/* Cost Breakdown & Shipping Details Summary */}
                            <div className="space-y-4 text-left">
                              
                              {/* Order Information Card */}
                              <div className="bg-[#0b0a09]/60 border border-white/5 rounded-xs p-5 space-y-4">
                                <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-widest border-b border-white/5 pb-2.5">
                                  Order Summary
                                </h3>
                                <div className="space-y-3 font-mono text-[10.5px]">
                                  <div className="flex justify-between">
                                    <span className="text-zinc-500">Subtotal:</span>
                                    <span className="text-white">{formatCurrency(selectedOrder.subtotal)} SAR</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-zinc-500">Shipping:</span>
                                    <span className="text-white">{formatCurrency(selectedOrder.shipping)} SAR</span>
                                  </div>
                                  {selectedOrder.discount > 0 && (
                                    <div className="flex justify-between text-emerald-400">
                                      <span>Discount:</span>
                                      <span>-{formatCurrency(selectedOrder.discount)} SAR</span>
                                    </div>
                                  )}
                                  <div className="flex justify-between border-t border-white/5 pt-2 text-xs font-bold font-sans">
                                    <span className="text-white">Total Amount:</span>
                                    <span className="text-[#D4AF37] font-mono">{formatCurrency(selectedOrder.total)} SAR</span>
                                  </div>
                                  <div className="flex justify-between text-[8px] uppercase tracking-wider font-semibold border-t border-white/5 pt-2">
                                    <span className="text-zinc-500">Method:</span>
                                    <span className="text-white font-sans">{selectedOrder.paymentMethod}</span>
                                  </div>
                                </div>
                              </div>

                              {/* Destination Addresses Card */}
                              <div className="bg-[#0b0a09]/60 border border-white/5 rounded-xs p-5 space-y-3">
                                <h3 className="text-white text-[10px] uppercase font-display font-bold tracking-widest border-b border-white/5 pb-2.5">
                                  Delivery Coordinates
                                </h3>
                                <p className="text-xs text-white font-medium">{selectedOrder.customerName}</p>
                                <p className="text-[11px] text-zinc-400 leading-relaxed font-sans">{selectedOrder.address}</p>
                                <div className="text-[9.5px] text-zinc-500 font-mono border-t border-white/5 pt-2">
                                  Phone: <span className="text-zinc-300">{selectedOrder.phone}</span>
                                </div>
                              </div>

                              {/* Automated Invoice Download Mock */}
                              <button
                                onClick={() => {
                                  window.print();
                                }}
                                className="w-full py-3 bg-[#D4AF37] hover:bg-white text-black text-[9.5px] font-bold uppercase tracking-widest rounded-xs transition-colors flex items-center justify-center gap-2 cursor-pointer font-sans"
                              >
                                <Download className="w-4 h-4" /> Download Printable Invoice
                              </button>
                            </div>

                          </div>
                        </div>
                      ) : (
                        
                        /* VIEW 2B: ORDERS LIST */
                        <div className="space-y-4 text-left">
                          
                          {/* Filters Toolbar */}
                          <div className="bg-[#0b0a09]/40 border border-white/5 rounded-xs p-4 flex flex-col md:flex-row gap-4 items-center justify-between">
                            
                            {/* Search Field */}
                            <div className="relative w-full md:w-72">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                              <input
                                type="text"
                                placeholder="Search by Order ID..."
                                value={orderSearch}
                                onChange={(e) => setOrderSearch(e.target.value)}
                                className="w-full bg-black border border-white/10 rounded-xs py-2.5 pl-10 pr-4 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35 font-sans"
                              />
                            </div>

                            {/* Status Filter Tab Buttons */}
                            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 font-mono text-[8px] uppercase tracking-wider">
                              {['all', 'Pending', 'Preparing', 'Shipped', 'Completed', 'Cancelled'].map((status) => (
                                <button
                                  key={status}
                                  onClick={() => setOrderStatusFilter(status as any)}
                                  className={`px-3 py-1.5 border rounded-sm transition-all whitespace-nowrap cursor-pointer ${
                                    orderStatusFilter === status
                                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[#D4AF37] font-semibold'
                                      : 'border-white/5 bg-black hover:border-white/10 text-zinc-500 hover:text-white'
                                  }`}
                                >
                                  {status === 'all' ? 'All Orders' : status}
                                </button>
                              ))}
                            </div>

                          </div>

                          {/* Orders List Map */}
                          <div className="space-y-3">
                            {customerOrders.filter((o) => {
                              const matchesSearch = (o.id || '').toLowerCase().includes(orderSearch.toLowerCase());
                              const matchesFilter = orderStatusFilter === 'all' || o.status === orderStatusFilter;
                              return matchesSearch && matchesFilter;
                            }).length === 0 ? (
                              <div className="p-12 text-center border border-dashed border-white/5 bg-zinc-950/25 rounded-sm">
                                <ClipboardList className="w-8 h-8 text-zinc-500 mx-auto mb-3" />
                                <h4 className="text-white text-xs font-display uppercase tracking-wider">No Orders Match Query</h4>
                                <p className="text-[10px] text-zinc-500 mt-1">Refine your search or clear filters to view records.</p>
                              </div>
                            ) : (
                              customerOrders
                                .filter((o) => {
                                  const matchesSearch = (o.id || '').toLowerCase().includes(orderSearch.toLowerCase());
                                  const matchesFilter = orderStatusFilter === 'all' || o.status === orderStatusFilter;
                                  return matchesSearch && matchesFilter;
                                })
                                .map((order) => (
                                  <div 
                                    key={order.id} 
                                    className="p-4 border border-white/5 bg-[#0b0a09]/80 rounded-xs flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-[#D4AF37]/25 transition-all duration-300"
                                  >
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-2.5">
                                        <span className="text-white font-mono text-[11px] font-bold">{order.id}</span>
                                        <span className={`px-2 py-0.5 border text-[7.5px] uppercase tracking-wider rounded-xs font-bold font-mono ${
                                          order.status === 'Completed' ? 'border-emerald-500/35 text-emerald-400 bg-emerald-500/5' :
                                          order.status === 'Cancelled' ? 'border-rose-500/35 text-rose-400 bg-rose-500/5' :
                                          'border-amber-500/35 text-amber-400 bg-amber-500/5'
                                        }`}>
                                          {order.status}
                                        </span>
                                      </div>
                                      <span className="text-[9.5px] text-zinc-500 font-mono block">
                                        Date: {order.date} • Recipient: {order.customerName}
                                      </span>
                                    </div>
                                    
                                    {/* Products Compact Previews */}
                                    <div className="flex items-center gap-2 overflow-x-auto max-w-full md:max-w-xs pb-1 md:pb-0">
                                      {order.items.slice(0, 3).map((it, idx) => {
                                        const matchingP = allProducts.find(p => p.id === it.productId);
                                        return (
                                          <div key={idx} className="w-8 h-8 rounded-xs border border-white/5 bg-zinc-900 overflow-hidden relative group" title={it.name}>
                                            <img
                                              src={matchingP?.images[0] || 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&q=80&w=200'}
                                              alt={it.name}
                                              referrerPolicy="no-referrer"
                                              className="w-full h-full object-cover"
                                            />
                                            {it.quantity > 1 && (
                                              <span className="absolute bottom-0 right-0 bg-black/85 text-[7px] text-white px-0.5 font-mono font-bold border-t border-l border-white/5 leading-none">
                                                x{it.quantity}
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                      {order.items.length > 3 && (
                                        <div className="w-8 h-8 rounded-xs border border-white/5 bg-zinc-950 flex items-center justify-center text-[7.5px] font-mono text-zinc-500">
                                          +{order.items.length - 3}
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex items-center justify-between md:justify-end gap-4 border-t border-white/5 pt-3 md:border-t-0 md:pt-0">
                                      <div className="text-left md:text-right">
                                        <span className="text-[8px] uppercase font-mono tracking-widest text-zinc-500 block leading-none mb-1">Total Paid</span>
                                        <span className="text-white font-mono text-[12.5px] font-extrabold">{formatCurrency(order.total)} SAR</span>
                                      </div>
                                      <button
                                        onClick={() => setSelectedOrder(order)}
                                        className="px-4 py-2 bg-transparent hover:bg-[#D4AF37] border border-[#D4AF37]/35 text-[#D4AF37] hover:text-black text-[9px] font-bold uppercase tracking-widest rounded-xs duration-300 cursor-pointer font-sans"
                                      >
                                        Invoice details
                                      </button>
                                    </div>

                                  </div>
                                ))
                            )}
                          </div>

                        </div>
                      )}

                    </motion.div>
                  )}

                  {/* TAB 3: TRACK ACTIVE SHIPMENTS */}
                  {customerSubTab === 'track' && (
                    <motion.div
                      key="track-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4"
                    >
                      <div className="bg-[#0b0a09]/60 border border-white/[0.06] rounded-sm p-4 sm:p-6 text-start">
                        <TrackOrder 
                          orders={customerOrders} 
                          setCurrentPage={setCurrentPage} 
                          isEmbedded={true} 
                        />
                      </div>
                    </motion.div>
                  )}

                  {/* TAB 4: WISHLIST VIEW */}
                  {customerSubTab === 'wishlist' && (
                    <motion.div
                      key="wishlist-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4 text-start"
                    >
                      <div className="bg-[#0b0a09]/40 border border-white/5 rounded-xs p-4 flex gap-4 items-center justify-between mb-2">
                        <div className="relative w-full max-w-sm">
                          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                          <input
                            type="text"
                            placeholder={isAr ? 'البحث في العناصر المحفوظة...' : 'Search saved items...'}
                            value={wishlistSearch}
                            onChange={(e) => setWishlistSearch(e.target.value)}
                            className="w-full bg-black border border-white/10 rounded-xs py-2 ps-10 pe-4 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35 font-sans"
                          />
                        </div>
                        <span className="text-zinc-400 text-[11px] whitespace-nowrap">{wishlist.length} {isAr ? 'قطعة' : 'items'}</span>
                      </div>

                      {wishlist.length === 0 ? (
                        <div className="p-12 text-center border border-dashed border-white/5 bg-zinc-950/25 rounded-sm">
                          <Bookmark className="w-8 h-8 text-zinc-500 mx-auto mb-3 opacity-20" />
                          <h4 className="text-white text-xs font-display uppercase tracking-wider">{isAr ? 'قائمة المفضلة فارغة حالياً' : t('wishlist.empty', { defaultValue: 'Your Wishlist is Empty' })}</h4>
                          <p className="text-zinc-500 text-[10px] mt-2 mb-4 max-w-[220px] mx-auto">{isAr ? 'احفظ القطع والروائع الفاخرة التي تنال إعجابك هنا للوصول إليها وشرائها لاحقاً.' : t('wishlist.empty_desc', { defaultValue: 'Save items you love here to easily find or purchase them later.' })}</p>
                          <button
                            onClick={() => setCurrentPage('store')}
                            className="px-6 py-2.5 bg-[#D4AF37] hover:bg-white text-black text-[9px] font-bold uppercase tracking-widest rounded-xs transition-all duration-300 cursor-pointer"
                          >
                            {isAr ? 'تصفح واستكشف المنتجات' : t('wishlist.browse', { defaultValue: 'Explore Products' })}
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {allProducts
                            .filter((p) => wishlist.includes(p.id) && (p.name || '').toLowerCase().includes(wishlistSearch.toLowerCase()))
                            .map((product) => (
                              <div key={product.id} className="p-4 border border-white/5 bg-[#0b0a09] rounded-xs flex gap-4 hover:border-[#D4AF37]/20 duration-300 items-center">
                                <SafeImage
                                  product={product}
                                  alt={product.name}
                                  className="w-16 h-16 object-cover bg-zinc-900 border border-white/5 rounded-xs shrink-0"
                                  containerClassName="w-16 h-16 relative rounded-xs overflow-hidden shrink-0"
                                />
                                <div className="flex-1 min-w-0 text-start">
                                  <span className="text-[10px] tracking-wide text-[#D4AF37]/90">{product.category}</span>
                                  <h4 className="text-white text-[13px] font-medium truncate mt-0.5">{product.name}</h4>
                                  <span className="text-zinc-300 font-semibold text-[12px] mt-1 block tabular-nums">{formatCurrency(product.price)} {isAr ? 'ر.س' : 'SAR'}</span>
                                  
                                  <div className="flex gap-2 mt-3 flex-wrap">
                                    {(() => {
                                      const outOfStock = product.inventory != null && Number(product.inventory) <= 0;
                                      const notifying = stockNotifyIds.includes(product.id);
                                      if (outOfStock) {
                                        return (
                                          <button
                                            onClick={() => toggleStockNotify(product.id)}
                                            className={`px-3 py-1.5 border rounded-xs text-[8.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${notifying ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/[0.07]' : 'border-white/10 text-zinc-300 hover:border-[#D4AF37]/40 hover:text-[#D4AF37]'}`}
                                          >
                                            {notifying ? (isAr ? '✓ تم التسجيل' : '✓ Notified') : (isAr ? 'أعلمني عند التوفر' : 'Notify me')}
                                          </button>
                                        );
                                      }
                                      return (
                                        <button
                                          onClick={() => {
                                            setWishlistAddingId(product.id);
                                            try {
                                              onAddToCart(product, 1);
                                            } catch {
                                              setWishlistActionError(isAr ? 'فشل إضافة المنتج للسلة.' : 'Failed to add to cart.');
                                            } finally {
                                              window.setTimeout(() => setWishlistAddingId(null), 600);
                                            }
                                          }}
                                          disabled={wishlistAddingId === product.id}
                                          className="px-3 py-1.5 bg-[#D4AF37] hover:bg-white text-black text-[8.5px] font-bold uppercase tracking-wider rounded-xs cursor-pointer disabled:opacity-60 disabled:cursor-wait flex items-center gap-1.5"
                                        >
                                          {wishlistAddingId === product.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                          {isAr ? 'إضافة للسلة' : 'Add to Cart'}
                                        </button>
                                      );
                                    })()}
                                    <button
                                      onClick={() => {
                                        onToggleWishlist(product.id);
                                      }}
                                      className="px-3 py-1.5 border border-white/5 hover:border-rose-500/30 text-zinc-400 hover:text-rose-400 text-[8.5px] font-bold uppercase tracking-wider rounded-xs cursor-pointer"
                                    >
                                      {isAr ? 'إزالة' : 'Remove'}
                                    </button>
                                  </div>
                                  {wishlistActionError && (
                                    <p className="text-[9px] text-rose-400 mt-2">{wishlistActionError}</p>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB 5: SAVED ADDRESS COORD MANAGER */}
                  {customerSubTab === 'addresses' && (
                    <motion.div
                      key="addresses-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4"
                      dir={isAr ? 'rtl' : 'ltr'}
                    >
                      <AddressSection 
                        currentUser={currentUser} 
                        onUpdateCurrentUser={onUpdateCurrentUser} 
                      />
                    </motion.div>
                  )}

                  {/* TAB 6: PROFILE DETAILS */}
                  {customerSubTab === 'profile' && (
                    <motion.div
                      key="profile-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6 text-start"
                      dir={isAr ? 'rtl' : 'ltr'}
                    >
                      {/* Profile Information */}
                      <div className="space-y-1.5">
                        <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]/80 font-semibold">{isAr ? 'حسابي' : 'My Account'}</p>
                        <h2 className="text-xl sm:text-2xl font-display font-semibold text-white tracking-wide">{isAr ? 'ملفي الشخصي' : 'My Profile'}</h2>
                        <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed max-w-xl">
                          {isAr ? 'راجع بياناتك الشخصية وعنوان التوصيل الافتراضي وإعدادات حسابك.' : 'Review your personal details, default address and account preferences.'}
                        </p>
                      </div>

                      <div className="bg-[#0b0a09] border border-white/[0.06] rounded-sm p-5 sm:p-7 space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-white/[0.06]">
                          {/* Profile Photo */}
                          <div className="w-20 h-20 rounded-full border border-[#D4AF37]/60 ring-1 ring-white/5 overflow-hidden bg-zinc-950 flex items-center justify-center text-2xl shrink-0 relative select-none text-[#D4AF37] font-semibold">
                            {currentUser?.name?.[0]?.toUpperCase() || 'U'}
                          </div>

                          <div className="min-w-0 flex-1 text-center sm:text-start space-y-1.5">
                            <h3 className="text-white font-display font-semibold text-lg tracking-wide break-words">{currentUser?.name || (isAr ? 'عميل زول' : 'ZOAL Customer')}</h3>
                            <p className="text-[12px] text-zinc-400 break-all" dir="ltr">{currentUser?.email}</p>
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> {isAr ? 'حساب نشط' : 'Active account'}
                              </span>
                            </div>
                          </div>

                          <button
                            onClick={() => setCustomerSubTab('settings')}
                            className="shrink-0 self-center sm:self-start px-4 py-2 border border-[#D4AF37]/50 hover:bg-[#D4AF37] hover:text-black text-[#D4AF37] text-[10px] font-semibold uppercase tracking-widest rounded-sm transition-colors cursor-pointer"
                          >
                            {isAr ? 'تعديل البيانات' : 'Edit details'}
                          </button>
                        </div>

                        {/* Grid Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-white/[0.06] border border-white/[0.06] rounded-sm overflow-hidden text-xs font-sans">
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'الاسم بالكامل' : 'Full name'}</span>
                            <span className="text-white font-medium text-[13px] break-words">{currentUser?.name || (isAr ? 'غير متوفر' : 'Not provided')}</span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5 min-w-0">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'البريد الإلكتروني' : 'Email address'}</span>
                            <span className="text-zinc-200 text-[13px] break-all" dir="ltr">{currentUser?.email || '—'}</span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'رقم الجوال' : 'Phone number'}</span>
                            <span className="text-zinc-200 text-[13px] tabular-nums" dir="ltr">
                              {formatPhone(currentUser?.phone) || (isAr ? 'لم يتم إضافة رقم' : 'No phone added')}
                            </span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'تاريخ الانضمام' : 'Member since'}</span>
                            <span className="text-zinc-200 text-[13px]">{formatMemberSince((currentUser as any)?.created_at)}</span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'اللغة المفضلة' : 'Preferred language'}</span>
                            <span className="text-zinc-200 text-[13px]">{isAr ? 'العربية' : 'English'}</span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-1.5">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'طلباتي حتى الآن' : 'Orders placed'}</span>
                            <span className="text-zinc-200 text-[13px] tabular-nums">{customerOrdersLoading ? '—' : customerOrders.length}</span>
                          </div>
                          <div className="bg-[#0b0a09] p-4 sm:p-5 space-y-2 sm:col-span-2">
                            <span className="text-zinc-500 block text-[10px] uppercase tracking-[0.12em]">{isAr ? 'عنوان التوصيل الافتراضي' : 'Default delivery address'}</span>
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                              <span className="text-zinc-300 text-[13px] leading-relaxed">
                                {currentUser?.addresses?.find((a: any) => a.isDefault)?.addressLine || (isAr ? 'لم تحفظ عنواناً افتراضياً بعد.' : 'You have not saved a default address yet.')}
                              </span>
                              <button onClick={() => setCustomerSubTab('addresses')} className="self-start text-[11px] text-[#D4AF37] hover:underline font-medium whitespace-nowrap">{isAr ? 'إدارة العناوين' : 'Manage addresses'}</button>
                            </div>
                          </div>
                        </div>

                      </div>
                    </motion.div>
                  )}

                  {/* TAB 8: PREMIUM ACCOUNT SETTINGS */}
                  {customerSubTab === 'settings' && (
                    <motion.div
                      key="settings-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4"
                    >
                      <div className="bg-[#0b0a09]/60 border border-white/[0.06] rounded-sm p-5 sm:p-6 space-y-6 text-start">
                        <div className="space-y-1">
                          <h3 className="text-white text-base sm:text-lg font-display font-semibold tracking-wide">{isAr ? 'إعدادات الحساب' : 'Account settings'}</h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            {isAr ? 'حدّث بياناتك الشخصية أو غيّر كلمة المرور بأمان.' : 'Update your personal details or change your password securely.'}
                          </p>
                        </div>
                        {/* Notification preferences (channels not yet backed by API) */}
                        <div className="bg-black/40 border border-white/[0.06] rounded-sm p-5 space-y-3">
                          <h4 className="text-white text-sm font-display font-semibold tracking-wide">{isAr ? 'تفضيلات الإشعارات' : 'Notification preferences'}</h4>
                          <p className="text-[11px] text-zinc-500 leading-relaxed">{isAr ? 'قريباً: تخصيص قنوات الإشعارات. هذه القنوات غير متاحة حالياً.' : 'Coming soon: choose your notification channels. These channels are not available yet.'}</p>
                          <div className="space-y-2">
                            {[
                              { label: isAr ? 'البريد الإلكتروني' : 'Email', available: false },
                              { label: isAr ? 'واتساب' : 'WhatsApp', available: false }
                            ].map((ch) => (
                              <div key={ch.label} className="flex items-center justify-between gap-3 p-3 border border-white/5 rounded-xs bg-black/30">
                                <span className="text-[12px] text-zinc-300">{ch.label}</span>
                                <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 border border-white/10 px-2 py-0.5 rounded-xs">{isAr ? 'غير متاح' : 'Unavailable'}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <AccountSettingsSection 
                          currentUser={currentUser} 
                          onUpdateCurrentUser={onUpdateCurrentUser} 
                        />

                      </div>
                    </motion.div>
                  )}

                  {/* TAB 9: REMOVED DUPLICATE SECURITY (Preserved in Settings) */}

                  {/* TAB 14: NOTIFICATIONS */}
                  {customerSubTab === 'notifications' && (
                    <motion.div
                      key="notifications-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6 text-left"
                    >
                      <div className="space-y-1">
                        <h3 className="text-white text-base font-display font-bold uppercase tracking-wider flex items-center gap-2">
                          <Bell className="w-5 h-5 text-[#D4AF37]" /> {isAr ? 'الإشعارات' : 'Notifications'}
                        </h3>
                        <p className="text-zinc-400 text-xs font-sans leading-relaxed">
                          {isAr 
                            ? 'تحقق من أحدث تحديثات الطلبات والعروض والتنبيهات هنا.' 
                            : 'Check your latest order updates, offers, and alerts here.'}
                        </p>
                      </div>

                      {activeNotificationEngine.notifications.length === 0 ? (
                        <div className="bg-[#0b0a09]/80 border border-white/10 rounded-sm p-10 flex flex-col items-center justify-center text-center space-y-4 shadow-xl">
                          <div className="w-16 h-16 rounded-full bg-zinc-900 flex items-center justify-center border border-white/5 mb-2">
                            <Bell className="w-8 h-8 text-zinc-700" />
                          </div>
                          <div className="space-y-2">
                            <h4 className="text-white text-sm font-display uppercase font-bold tracking-wider">
                              {isAr ? 'لا توجد إشعارات حالياً' : 'No notifications yet.'}
                            </h4>
                            <p className="text-zinc-500 text-xs font-sans max-w-xs mx-auto">
                              {isAr 
                                ? 'سنقوم بإخطارك بأحدث المستجدات حول طلباتك وتحديثات حسابك فور حدوثها.' 
                                : "We'll notify you about your orders and account updates as they happen."}
                            </p>
                          </div>
                          <button
                            onClick={() => setCurrentPage('home')}
                            className="mt-4 px-8 py-3 bg-[#D4AF37] hover:bg-white text-black text-[10px] font-bold uppercase tracking-widest rounded-xs transition-all cursor-pointer font-sans shadow-lg shadow-gold-pure/5"
                          >
                            {isAr ? 'متابعة التسوق' : 'Continue Shopping'}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex justify-between items-center pb-2 border-b border-white/10">
                            <span className="text-[11px] text-zinc-400">
                              {isAr ? `${activeNotificationEngine.notifications.length} إشعار` : `${activeNotificationEngine.notifications.length} notifications`}
                            </span>
                            <button
                              onClick={() => activeNotificationEngine.markAllAsRead()}
                              className="text-[11px] text-[#D4AF37] hover:text-white cursor-pointer"
                            >
                              {isAr ? 'تحديد الكل كمعروء' : 'Mark all as read'}
                            </button>
                          </div>
                          <div className="divide-y divide-white/5 bg-[#0b0a09]/80 border border-white/10 rounded-sm">
                            {activeNotificationEngine.notifications.map((notif: any) => (
                              <div
                                key={notif.id}
                                onClick={() => activeNotificationEngine.markAsRead(notif.id)}
                                className={`p-4 flex items-start justify-between gap-4 cursor-pointer transition-colors ${
                                  !notif.read ? 'bg-[#D4AF37]/[0.03] border-l-2 border-[#D4AF37]' : 'opacity-60'
                                }`}
                              >
                                <div className="space-y-1 text-left">
                                  <div className="flex items-center gap-2">
                                    {!notif.read && <span className="w-2 h-2 rounded-full bg-[#D4AF37]" />}
                                    <h4 className="text-white font-semibold text-xs font-sans uppercase tracking-wide">{notif.title}</h4>
                                  </div>
                                  <p className="text-zinc-400 leading-relaxed font-sans text-xs">{notif.message}</p>
                                  <span className="text-zinc-500 text-[10px] block pt-1">
                                    {formatAccountDate(notif.timestamp, isAr)}
                                  </span>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    activeNotificationEngine.deleteNotification(notif.id);
                                  }}
                                  className="text-zinc-600 hover:text-rose-400 p-1 text-[10px] font-mono"
                                  title="Delete notification"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB 9: CUSTOMER SUPPORT */}
                  {customerSubTab === 'support' && (
                    <motion.div key="support-tab" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6 text-left">
                      <CustomerSupport currentUser={currentUser} isAr={isAr} />
                    </motion.div>
                  )}

                  {/* TAB 10: PRODUCT REVIEWS */}
                  {customerSubTab === 'reviews' && (
                    <motion.div
                      key="reviews-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6 text-left animate-fade-in"
                    >
                      {/* Page Header */}
                      <div className="space-y-1">
                        <h3 className="text-white text-base font-display font-bold uppercase tracking-wider flex items-center gap-2">
                          <Star className="w-5 h-5 text-[#D4AF37]" /> {isAr ? 'تقييماتك وآراؤك' : 'Your Reviews & Feedback'}
                        </h3>
                        <p className="text-zinc-400 text-xs font-sans leading-relaxed">
                          {isAr 
                            ? 'شاركنا تجربتك لمساعدة العملاء الآخرين في اتخاذ أفضل القرارات أثناء التسوق.' 
                            : 'Share your experience to help other customers make better shopping decisions.'}
                        </p>
                      </div>

                      {/* Eligible Products List */}
                      <div className="bg-[#0b0a09]/80 border border-white/10 rounded-sm p-5 space-y-4 shadow-xl">
                        <h4 className="text-white text-xs uppercase font-display font-bold tracking-wider">
                          {isAr ? 'المنتجات المؤهلة للتقييم' : 'Eligible Products'}
                        </h4>
                        {customerOrders.length === 0 ? (
                          <div className="text-center py-6 text-zinc-400 text-xs leading-relaxed">
                            {isAr ? 'لا توجد منتجات يمكنك تقييمها بعد. ستظهر هنا بعد إتمام أول طلب.' : 'You have no products to review yet. They appear here after you place an order.'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {customerOrders.flatMap(o => o.items).map((item, idx) => (
                              <div key={idx} className="bg-black border border-white/5 p-3 rounded-xs flex items-center gap-3">
                                <img src={item.image || 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=200&auto=format&fit=crop&q=80'} alt={item.name} className="w-12 h-12 object-cover rounded-xs border border-white/10" />
                                <div className="flex-1 min-w-0">
                                  <h5 className="text-white font-semibold text-[11px] truncate">{item.name}</h5>
                                  <span className="text-[9px] text-zinc-500 font-mono block">
                                    {isAr ? 'من طلبك' : 'From your order'}
                                  </span>
                                  <button
                                    onClick={() => {
                                      const selProdEl = document.getElementById('reviewProductSelect') as HTMLSelectElement;
                                      if (selProdEl) selProdEl.value = item.name;
                                      window.scrollTo({ top: 350, behavior: 'smooth' });
                                    }}
                                    className="mt-1 text-[9px] text-[#D4AF37] hover:underline font-mono uppercase font-semibold cursor-pointer"
                                  >
                                    {isAr ? 'تقييم المنتج' : 'Review Product'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Submit / Edit New Review Section */}
                      <div className="bg-[#0b0a09]/80 border border-white/10 rounded-sm p-6 space-y-5 shadow-xl">
                        <div className="border-b border-white/5 pb-3">
                          <h4 className="text-[#D4AF37] text-xs uppercase font-display font-bold tracking-wider">
                            {editingReviewId 
                              ? (isAr ? 'تعديل تقييمك' : 'Edit Your Review') 
                              : (isAr ? 'اترك تقييمك' : 'Leave a Review')}
                          </h4>
                        </div>

                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const pName = (e.currentTarget.elements.namedItem('reviewProduct') as HTMLSelectElement).value;
                            const ratingVal = parseInt((e.currentTarget.elements.namedItem('reviewRating') as HTMLSelectElement).value, 10);
                            const commentText = (e.currentTarget.elements.namedItem('reviewComment') as HTMLTextAreaElement).value;

                            if (!commentText.trim()) {
                              dispatchNotification({
                                type: 'system',
                                variant: 'toast',
                                title: isAr ? 'تنبيه' : 'Alert',
                                message: isAr ? '⚠️ يرجى مشاركتنا تجربتك قبل إرسال التقييم.' : '⚠️ Please share your experience before submitting.'
                              });
                              return;
                            }

                            const selectedProduct = allProducts.find((product: any) => product.name === pName || product.id === pName);
                            if (!selectedProduct) {
                              dispatchNotification({
                                type: 'system',
                                variant: 'toast',
                                title: isAr ? 'تنبيه' : 'Alert',
                                message: isAr ? 'المنتج المحدد غير متاح.' : 'The selected product is unavailable.'
                              });
                              return;
                            }

                            const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token') || '';
                            if (!token) {
                              dispatchNotification({
                                type: 'system',
                                variant: 'toast',
                                title: isAr ? 'تنبيه' : 'Alert',
                                message: isAr ? 'يرجى تسجيل الدخول مرة أخرى.' : 'Please sign in again.'
                              });
                              return;
                            }

                            try {
                              const endpoint = editingReviewId ? '/api/reviews' : '/api/reviews';
                              const method = editingReviewId ? 'PUT' : 'POST';
                              const body = editingReviewId
                                ? { review_id: editingReviewId, product_id: selectedProduct.id, rating: ratingVal, comment: commentText.trim() }
                                : { product_id: selectedProduct.id, rating: ratingVal, comment: commentText.trim() };

                              const res = await fetch(endpoint, {
                                method,
                                headers: {
                                  'Content-Type': 'application/json',
                                  'Authorization': 'Bearer ' + token
                                },
                                body: JSON.stringify(body)
                              });
                              const result = await res.json().catch(() => null);

                              if (!res.ok || !result?.success || !result?.data) {
                                throw new Error(result?.error || 'Failed to save review');
                              }

                              const savedReview = result.data;
                              const normalizedReview = {
                                ...savedReview,
                                productName: selectedProduct.name,
                                date: savedReview.created_at ? new Date(savedReview.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
                              };

                              setCustomerReviews(prev =>
                                editingReviewId
                                  ? prev.map(review => review.id === editingReviewId ? normalizedReview : review)
                                  : [normalizedReview, ...prev]
                              );
                              setEditingReviewId(null);
                              dispatchNotification({
                                type: 'system',
                                variant: 'toast',
                                title: isAr ? 'نجاح' : 'Success',
                                message: editingReviewId
                                  ? (isAr ? 'تم تعديل تقييمك وإرساله للمراجعة.' : 'Your review was updated and sent for moderation.')
                                  : (isAr ? 'شكراً لك! تم إرسال تقييمك للمراجعة.' : 'Thank you! Your review was submitted for moderation.')
                              });
                              (e.target as HTMLFormElement).reset();
                            } catch (error: any) {
                              console.error('Failed to save customer review:', error);
                              dispatchNotification({
                                type: 'system',
                                variant: 'toast',
                                title: isAr ? 'خطأ' : 'Error',
                                message: error?.message || (isAr ? 'تعذر حفظ التقييم.' : 'Unable to save the review.')
                              });
                            }
                          }}
                          className="space-y-4 font-sans text-xs"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label className="text-[10px] text-zinc-300 uppercase tracking-widest block font-semibold">
                                {isAr ? 'اختر المنتج' : 'Choose a Product'}
                              </label>
                              <select
                                id="reviewProductSelect"
                                name="reviewProduct"
                                className="w-full bg-black border border-white/10 rounded-xs p-2.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                              >
                                {allProducts.map((product: any) => (
                                  <option key={product.id} value={product.id}>
                                    {product.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[10px] text-zinc-300 uppercase tracking-widest block font-semibold">
                                {isAr ? 'اختر التقييم' : 'Select Rating'}
                              </label>
                              <select
                                name="reviewRating"
                                className="w-full bg-black border border-white/10 rounded-xs p-2.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]/50"
                              >
                                <option value="5">{isAr ? '★★★★★ (٥ - ممتاز)' : '★★★★★ (5 - Excellent)'}</option>
                                <option value="4">{isAr ? '★★★★☆ (٤ - جيد جداً)' : '★★★★☆ (4 - Good)'}</option>
                                <option value="3">{isAr ? '★★★☆☆ (٣ - مقبول)' : '★★★☆☆ (3 - Average)'}</option>
                                <option value="2">{isAr ? '★★☆☆☆ (٢ - ضعيف)' : '★★☆☆☆ (2 - Poor)'}</option>
                                <option value="1">{isAr ? '★☆☆☆☆ (١ - سيء جداً)' : '★☆☆☆☆ (1 - Terrible)'}</option>
                              </select>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[10px] text-zinc-300 uppercase tracking-widest block font-semibold">
                              {isAr ? 'أخبرنا بالمزيد' : 'Tell us more'}
                            </label>
                            <textarea
                              name="reviewComment"
                              rows={4}
                              placeholder={isAr 
                                ? 'شاركنا رأيك وتجربتك حول جودة المنتج، المقاس والملائمة، راحة الارتداء، التوصيل، أو أي تفاصيل أخرى ترغب في مشاركتها مع مجتمع زول.' 
                                : 'Share your experience with this product. Tell us about the quality, fit, comfort, delivery, or anything other customers should know.'}
                              className="w-full bg-black border border-white/10 rounded-xs p-3 text-xs text-white focus:outline-none focus:border-[#D4AF37]/50 resize-none"
                            />
                          </div>

                          {/* Photo & Video Upload */}
                          <div className="space-y-2 pt-2 border-t border-white/5">
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => dispatchNotification({
                                  type: 'system',
                                  variant: 'toast',
                                  title: 'System',
                                  message: isAr ? 'بوابة تحميل الصور جاهزة.' : 'Photo upload prompt ready.'
                                })}
                                className="px-3.5 py-2 bg-black border border-white/10 hover:border-[#D4AF37]/50 text-zinc-300 hover:text-white rounded-xs text-[10px] uppercase font-semibold transition-all cursor-pointer"
                              >
                                {isAr ? 'إضافة صور' : 'Add Photos'}
                              </button>
                              <button
                                type="button"
                                onClick={() => dispatchNotification({
                                  type: 'system',
                                  variant: 'toast',
                                  title: 'System',
                                  message: isAr ? 'بوابة تحميل الفيديو جاهزة.' : 'Video upload prompt ready.'
                                })}
                                className="px-3.5 py-2 bg-black border border-white/10 hover:border-[#D4AF37]/50 text-zinc-300 hover:text-white rounded-xs text-[10px] uppercase font-semibold transition-all cursor-pointer"
                              >
                                {isAr ? 'إضافة فيديو (اختياري)' : 'Add Video (Optional)'}
                              </button>
                            </div>
                            <p className="text-[10px] text-zinc-500 font-sans">
                              {isAr ? 'قم بتحميل صور حقيقية أو مقاطع فيديو للمنتج لمساعدة العملاء الآخرين.' : 'Upload real photos or videos of the product to help other customers.'}
                            </p>
                          </div>

                          {/* Review Tips */}
                          <div className="p-3.5 bg-black/60 border border-white/5 rounded-xs space-y-1.5">
                            <span className="text-[10px] uppercase tracking-wider text-[#D4AF37] font-semibold block">
                              {isAr ? 'نصائح لكتابة التقييم' : 'Review Tips'}
                            </span>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px] text-zinc-400 font-sans">
                              <span>{isAr ? '✔ جودة وصناعة المنتج' : '✔ Product quality'}</span>
                              <span>{isAr ? '✔ دقة المقاس والملاءمة' : '✔ Size & fitting'}</span>
                              <span>{isAr ? '✔ راحة الارتداء اليومي' : '✔ Comfort'}</span>
                              <span>{isAr ? '✔ سرعة واحترافية التوصيل' : '✔ Delivery experience'}</span>
                              <span>{isAr ? '✔ فخامة وجمال التغليف' : '✔ Packaging'}</span>
                              <span>{isAr ? '✔ القيمة الرائعة مقابل السعر' : '✔ Value for money'}</span>
                            </div>
                          </div>

                          <div className="pt-2 flex items-center gap-3">
                            <button
                              type="submit"
                              className="px-6 py-2.5 bg-[#D4AF37] hover:bg-white text-black text-[10px] font-bold uppercase tracking-wider rounded-xs transition-colors cursor-pointer"
                            >
                              {editingReviewId ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : (isAr ? 'إرسال التقييم' : 'Submit Review')}
                            </button>
                            {editingReviewId && (
                              <button
                                type="button"
                                onClick={() => setEditingReviewId(null)}
                                className="px-5 py-2.5 bg-black border border-white/10 text-white text-[10px] font-bold uppercase tracking-wider rounded-xs hover:bg-white/5 transition-colors cursor-pointer"
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                            )}
                          </div>
                        </form>
                      </div>

                      {/* Reviews History List (My Reviews) */}
                      <div className="bg-[#0b0a09]/80 border border-white/10 rounded-sm p-6 space-y-4 shadow-xl">
                        <div className="border-b border-white/5 pb-3">
                          <h4 className="text-white text-xs uppercase font-display font-bold tracking-wider">
                            {isAr ? 'تقييماتي السابقة' : 'My Reviews'}
                          </h4>
                        </div>

                        {customerReviews.length === 0 ? (
                          <div className="text-center py-10 space-y-3">
                            <p className="text-white text-sm font-semibold uppercase tracking-wider">
                              {isAr ? 'لم تقم بتقييم أي منتجات حتى الآن.' : "You haven't reviewed any products yet."}
                            </p>
                            <p className="text-zinc-500 text-xs font-sans">
                              {isAr 
                                ? 'شاركنا رأيك وتجربتك لمساعدة الآخرين في اختيار روائعهم المفضلة.' 
                                : 'Share your experience to help other customers make better shopping decisions.'}
                            </p>
                            <div className="pt-2">
                              <button
                                onClick={() => setCustomerSubTab('orders')}
                                className="px-5 py-2.5 bg-[#D4AF37] hover:bg-white text-black text-[10px] font-bold uppercase tracking-widest rounded-xs transition-colors cursor-pointer"
                              >
                                {isAr ? 'تقييم المنتجات المشتراة' : 'Review Purchased Products'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {customerReviews.map((rev) => (
                              <div key={rev.id} className="p-4 bg-black border border-white/10 rounded-xs space-y-3 relative text-left ltr:text-left rtl:text-right">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                  <div className="flex items-center gap-3">
                                    <img 
                                      src={
                                        rev.productName?.includes('Ghutra') ? 'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?w=100&auto=format&fit=crop&q=80' :
                                        rev.productName?.includes('Sandals') ? 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?w=100&auto=format&fit=crop&q=80' :
                                        rev.productName?.includes('Oud') ? 'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=100&auto=format&fit=crop&q=80' :
                                        'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=100&auto=format&fit=crop&q=80'
                                      } 
                                      alt={rev.productName} 
                                      className="w-10 h-10 object-cover rounded-xs border border-white/10 shrink-0" 
                                    />
                                    <div>
                                      <h5 className="text-white font-semibold uppercase text-xs tracking-wider">{rev.productName}</h5>
                                      <div className="flex items-center gap-2 mt-0.5">
                                        <span className="text-[#D4AF37] text-xs font-mono">{'★'.repeat(rev.rating)}{'☆'.repeat(5 - rev.rating)}</span>
                                        <span className="text-[9px] bg-emerald-950/80 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-xs font-mono font-bold">
                                          {isAr ? '✓ شراء مؤكد' : '✔ Verified Purchase'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                  <span className="text-zinc-500 font-mono text-[10px]">{rev.date}</span>
                                </div>

                                <p className="text-zinc-300 text-xs font-sans leading-relaxed rtl:pr-13 ltr:pl-13">{rev.comment}</p>

                                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/5">
                                  <button
                                    onClick={() => {
                                      setEditingReviewId(rev.id);
                                      const selProdEl = document.getElementById('reviewProductSelect') as HTMLSelectElement;
                                      if (selProdEl) selProdEl.value = rev.product_id || '';
                                      window.scrollTo({ top: 350, behavior: 'smooth' });
                                    }}
                                    className="px-3 py-1 bg-black border border-white/10 hover:border-[#D4AF37]/50 text-zinc-300 hover:text-white rounded-xs text-[10px] uppercase font-semibold transition-all cursor-pointer"
                                  >
                                    {isAr ? 'تعديل التقييم' : 'Edit Review'}
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (window.confirm(isAr ? 'حذف التقييم؟\n\nهل أنت متأكد من رغبتك في حذف هذا التقييم؟' : 'Delete Review?\n\nAre you sure you want to remove this review?')) {
                                        setCustomerReviews(prev => prev.filter(r => r.id !== rev.id));
                                        dispatchNotification({
                                          type: 'system',
                                          variant: 'toast',
                                          title: isAr ? 'تم الحذف' : 'Deleted',
                                          message: isAr ? 'تم حذف التقييم بنجاح.' : 'Review removed successfully.'
                                        });
                                      }
                                    }}
                                    className="px-3 py-1 bg-black border border-rose-500/30 hover:border-rose-500 text-zinc-400 hover:text-rose-400 rounded-xs text-[10px] uppercase font-semibold transition-all cursor-pointer"
                                  >
                                    {isAr ? 'حذف التقييم' : 'Delete Review'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* TAB 13: PREMIUM INVOICES TABLE RECORDS */}
                  {customerSubTab === 'invoices' && (
                    <motion.div
                      key="invoices-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6 text-left"
                    >
                      <CustomerInvoices isAr={isAr} brandName={brandName} />
                    </motion.div>
                  )}

                </AnimatePresence>
                
              </div>
            </div>
          </div>
        )}

        {/* II. STAFF PORTAL DASHBOARD */}
        {activeDashboardTab === 'admin' && (
          <StaffDashboard
            currentUser={currentUser}
            orders={orders}
            setOrders={setOrders}
            onUpdateOrderStatus={onUpdateOrderStatus}
            onLogout={onLogout}
            deliveryZones={deliveryZones}
            onUpdateDeliveryZones={onUpdateDeliveryZones}
            shippingConfig={shippingConfig}
            setLocalShippingConfig={setLocalShippingConfig}
            saveShippingConfig={saveShippingConfig}
            returnsConfig={returnsConfig}
            setLocalReturnsConfig={setLocalReturnsConfig}
            saveReturnsConfig={saveReturnsConfig}
            supabaseStatus={supabaseStatus}
            fetchSupabaseStatus={fetchSupabaseStatus}
            fetchingStatus={fetchingStatus}
            handleCopySchema={handleCopySchema}
            copiedSchema={copiedSchema}
            handleSyncData={handleSyncData}
            syncingData={syncingData}
            syncResult={syncResult}
            syncError={syncError}
            SupabaseStoragePanel={SupabaseStoragePanel}
            setCurrentPage={setCurrentPage}
            notificationEngine={activeNotificationEngine}
            onOpenNotifications={onOpenNotifications}
            activeDashboardTab={activeDashboardTab}
            setActiveDashboardTab={setActiveDashboardTab}
            userRole={userRole}
            t={t}
          />
        )}



      </div>

      {/* Order Tracking Timeline Modal */}
      <AnimatePresence>
        {selectedDetailedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.8 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedDetailedOrder(null)}
              className="absolute inset-0 bg-black/85 backdrop-blur-md"
            />

            {/* Modal Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 30 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-2xl bg-[#090909] border border-white/10 rounded-sm shadow-[0_24px_60px_rgba(0,0,0,0.9),0_0_20px_rgba(212,175,55,0.08)] z-10 overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="p-6 border-b border-white/5 bg-zinc-950 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] tracking-[0.4em] text-[#D4AF37] uppercase font-display font-bold">PRIORITY COURIER DISPATCH</span>
                    <span className="px-1.5 py-0.5 border border-[#D4AF37]/45 text-[#D4AF37] font-mono text-[7.5px] tracking-widest uppercase rounded-sm animate-pulse">Live Tracking</span>
                  </div>
                  <h3 className="text-lg font-bold font-sans tracking-wide text-white uppercase mt-1 flex items-center gap-1.5">
                    Order <span className="text-white hover:text-[#D4AF37] transition-all font-mono font-extrabold">{selectedDetailedOrder.id}</span>
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedDetailedOrder(null)}
                  className="p-1.5 px-3 border border-white/10 hover:border-[#D4AF37] text-zinc-400 hover:text-white rounded-sm duration-300 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <X className="w-4 h-4" />
                  <span className="text-[10px] font-mono tracking-widest uppercase">Dismiss</span>
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="p-6 space-y-6 overflow-y-auto max-h-[70vh]">
                
                {/* Visual Status Banner */}
                <div className="p-4 bg-zinc-950/40 border border-white/5 rounded-xs grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-zinc-500 block uppercase font-mono text-[9px] tracking-widest mb-1">Status Axis</span>
                    <span className={`inline-block px-2.5 py-0.5 rounded-sm text-[9px] uppercase tracking-widest font-bold ${
                      selectedDetailedOrder.status === 'Completed' ? 'bg-emerald-900/30 text-emerald-400' :
                      selectedDetailedOrder.status === 'Shipped' ? 'bg-blue-900/30 text-blue-400' :
                      selectedDetailedOrder.status === 'Cancelled' ? 'bg-rose-900/40 text-rose-400' :
                      'bg-amber-900/30 text-amber-400 animate-pulse'
                    }`}>
                      {selectedDetailedOrder.status}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block uppercase font-mono text-[9px] tracking-widest mb-1">Tracking Code</span>
                    <span className="text-zinc-300 font-mono font-semibold text-[11px] block">{selectedDetailedOrder.trackingNumber}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block uppercase font-mono text-[9px] tracking-widest mb-1">Payment Method</span>
                    <span className="text-zinc-300 font-sans block">{selectedDetailedOrder.paymentMethod}</span>
                  </div>
                </div>

                {/* Visual Step-by-Step Progress Bar */}
                <div className="p-5 bg-zinc-950/20 border border-white/5 rounded-xs space-y-4">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="uppercase tracking-[0.25em] text-zinc-400 font-display font-medium">Dispatch Stage</span>
                    <span className="font-mono text-[#D4AF37] tracking-wider uppercase font-bold">
                      {selectedDetailedOrder.status === 'Cancelled' ? 'Disrupted' : `${selectedDetailedOrder.status} Status`}
                    </span>
                  </div>

                  {selectedDetailedOrder.status === 'Cancelled' ? (
                    <div className="p-3.5 bg-rose-950/20 border border-rose-500/10 text-rose-400 rounded-sm text-[10px] tracking-wide flex items-center gap-2.5">
                      <span className="w-2 h-2 bg-rose-500 rounded-full animate-ping flex-shrink-0" />
                      <span className="leading-relaxed">This premium order was cancelled. Authorized billing amount of {formatCurrency(selectedDetailedOrder.total)} SAR has been reversed safely.</span>
                    </div>
                  ) : (
                    <div className="relative pt-4 pb-6 px-1">
                      {/* Background Line Track */}
                      <div className="absolute top-[28px] left-6 right-6 h-[2px] bg-zinc-950 z-0">
                        <div 
                          className="h-full bg-[#D4AF37] shadow-[0_0_10px_rgba(212,175,55,0.5)] transition-all duration-[1000ms] ease-out"
                          style={{
                            width: 
                              selectedDetailedOrder.status === 'Pending' ? '0%' :
                              selectedDetailedOrder.status === 'Preparing' ? '33.33%' :
                              selectedDetailedOrder.status === 'Shipped' ? '66.66%' :
                              selectedDetailedOrder.status === 'Completed' ? '100%' : '0%'
                          }}
                        />
                      </div>

                      {/* Steps Indicator circles */}
                      <div className="relative z-10 flex justify-between items-center text-center">
                        {[
                          { label: 'Confirmed', key: 'Pending', stepNum: 1 },
                          { label: 'Preparing', key: 'Preparing', stepNum: 2 },
                          { label: 'Out for Delivery', key: 'Shipped', stepNum: 3 },
                          { label: 'Delivered', key: 'Completed', stepNum: 4 }
                        ].map((step, idx) => {
                          const statusOrder = ['Pending', 'Preparing', 'Shipped', 'Completed'];
                          const currentIdx = statusOrder.indexOf(selectedDetailedOrder.status);
                          const stepIdx = statusOrder.indexOf(step.key);
                          
                          const isDone = stepIdx < currentIdx;
                          const isCurrent = stepIdx === currentIdx;
                          const isUpcoming = stepIdx > currentIdx;

                          return (
                            <div key={idx} className="flex flex-col items-center flex-1 text-center relative">
                              {/* Circle node */}
                              <div 
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-mono border transition-all duration-500 ${
                                  isCurrent 
                                    ? 'bg-black border-[#D4AF37] text-[#D4AF37] font-bold shadow-[0_0_12px_rgba(212,175,55,0.6)] scale-110 z-10' 
                                    : isDone 
                                    ? 'bg-[#D4AF37] border-[#D4AF37] text-black font-semibold' 
                                    : 'bg-[#0b0a09] border-zinc-900 text-zinc-500'
                                }`}
                              >
                                {isDone ? '✓' : step.stepNum}
                              </div>

                              {/* Label */}
                              <span 
                                className={`text-[9px] sm:text-[10px] tracking-wider uppercase font-display font-medium mt-3 block transition-colors duration-300 ${
                                  isCurrent ? 'text-[#D4AF37]' : isDone ? 'text-zinc-200' : 'text-zinc-500'
                                }`}
                              >
                                {step.label}
                              </span>

                              {isCurrent && (
                                <span className="text-[7px] font-mono tracking-[0.2em] text-[#D4AF37] uppercase absolute top-14 animate-pulse hidden sm:block whitespace-nowrap">
                                  In Progress
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* GPS Coordinates & Google Maps Link Section */}
                <div className="p-4 bg-zinc-950/50 border border-white/5 rounded-xs space-y-2.5 text-xs text-left">
                  <div className="flex items-center gap-1.5 text-[10px] uppercase font-mono tracking-wider font-bold text-[#D4AF37]">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Customer Pin Delivery Location</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-zinc-300 font-sans mt-1">
                    <div>
                      <span className="text-zinc-500 font-mono text-[9px] block uppercase tracking-widest leading-none mb-1">Selected Location Area</span>
                      <span className="text-white block font-medium">
                        {(selectedDetailedOrder as any).region || (selectedDetailedOrder.address ? selectedDetailedOrder.address.split(',')[selectedDetailedOrder.address.split(',').length - 2]?.trim() : 'Dammam')}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 font-mono text-[9px] block uppercase tracking-widest leading-none mb-1">Coordinates Index</span>
                      <span className="text-white block font-mono text-[11px]">
                        {(selectedDetailedOrder as any).latitude ? `${(selectedDetailedOrder as any).latitude.toFixed(5)}, ${(selectedDetailedOrder as any).longitude?.toFixed(5)}` : '26.43120, 50.11080 (Default)'}
                      </span>
                    </div>
                  </div>
                  
                  {/* Map Link Button */}
                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] gap-2">
                    <span className="text-zinc-500 font-sans">Google Maps Route:</span>
                    <a 
                      href={(selectedDetailedOrder as any).mapLocationLink || `https://www.google.com/maps/search/?api=1&query=${(selectedDetailedOrder as any).latitude || 26.4312},${(selectedDetailedOrder as any).longitude || 50.1108}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#D4AF37] hover:text-white transition-colors duration-205 font-bold underline flex items-center gap-1 font-mono shrink-0"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" /> View on Google Maps
                    </a>
                  </div>
                </div>

                {/* Simulated Real-Time Location Map */}
                <SimulatedLogisticsMap 
                  status={selectedDetailedOrder.status} 
                  trackingNumber={selectedDetailedOrder.trackingNumber} 
                />

                {/* Items Summary list */}
                <div className="space-y-2 pb-2">
                  <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] tracking-widest uppercase font-mono">
                    <ClipboardList className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Selected Creations ({selectedDetailedOrder.items.reduce((acc, it) => acc + it.quantity, 0)})</span>
                  </div>
                  <div className="bg-zinc-950/20 border border-white/5 p-3.5 rounded-xs space-y-2">
                    {selectedDetailedOrder.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs">
                        <div className="flex flex-col gap-0.5 text-left">
                          <span className="text-white font-medium">{it.name} <strong className="text-zinc-500 font-sans tabular-nums-fix">×{it.quantity}</strong></span>
                          {it.selectedOption && (
                            <span className="text-zinc-500 text-[9px] font-mono tracking-wide">{it.selectedOption}</span>
                          )}
                        </div>
                        <span className="text-zinc-400 font-sans tabular-nums-fix">{formatCurrency(it.price * it.quantity)} SAR</span>
                      </div>
                    ))}
                    <div className="pt-2 border-t border-white/5 flex justify-between items-center text-xs font-semibold">
                      <span className="text-zinc-400 font-sans">Net Value</span>
                      <span className="text-[#D4AF37] font-sans tabular-nums-fix">{formatCurrency(selectedDetailedOrder.total)} SAR</span>
                    </div>
                  </div>
                </div>

                {/* Granular Milestone Timeline */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] tracking-widest uppercase font-mono">
                      <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Granular Journey Log</span>
                    </div>
                    <span className="text-[9px] font-mono text-zinc-650">KSA Standard Time (GMT+3)</span>
                  </div>

                  {/* Vertical Timeline Track */}
                  <div className="relative pl-6 sm:pl-32 space-y-8 before:absolute before:inset-y-1.5 before:left-[11px] sm:before:left-[115px] before:w-[1.5px] before:bg-white/10 overflow-hidden">
                    {(() => {
                      const baseDate = selectedDetailedOrder.date;
                      const dateObj = new Date(baseDate);
                      const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
                      const formattedDate = dateObj.toLocaleDateString('en-US', options);

                      const milestones = selectedDetailedOrder.status === 'Cancelled' ? [
                        {
                          title: 'Order Confirmed',
                          desc: 'Customer request recorded by Zoal Lounge central processors.',
                          time: '10:15 AM',
                          date: formattedDate,
                          status: 'completed'
                        },
                        {
                          title: 'Secure Payment Cleared',
                          desc: `Requisite billing authorized instantly via ${selectedDetailedOrder.paymentMethod}.`,
                          time: '10:18 AM',
                          date: formattedDate,
                          status: 'completed'
                        },
                        {
                          title: 'Acquisition Revoked',
                          desc: 'Client-driven cancellation completed. Transactions reversed and boutique reservations safely updated.',
                          time: '11:10 AM',
                          date: formattedDate,
                          status: 'error'
                        }
                      ] : [
                        {
                          title: 'Order Confirmed',
                          desc: 'Customer account confirmed. Prepared list queued at the central botanical roasting center.',
                          time: '10:15 AM',
                          date: formattedDate,
                          status: 'completed'
                        },
                        {
                          title: 'Boutique Preparation',
                          desc: 'Creations meticulously inspected, sealed within climate insulation, and detailed with hand-written records plates.',
                          time: '11:45 AM',
                          date: formattedDate,
                          status: ['Preparing', 'Shipped', 'Completed'].includes(selectedDetailedOrder.status) ? 'completed' : 
                                  selectedDetailedOrder.status === 'Pending' ? 'active' : 'pending'
                        },
                        {
                          title: 'En Route for Delivery',
                          desc: `Secured inside premium chilled compartment, registered on route barcode ${selectedDetailedOrder.trackingNumber}.`,
                          time: '02:30 PM',
                          date: formattedDate,
                          status: ['Shipped', 'Completed'].includes(selectedDetailedOrder.status) ? 'completed' : 
                                  selectedDetailedOrder.status === 'Preparing' ? 'active' : 'pending'
                        },
                        {
                          title: 'Delivered',
                          desc: 'Secure handoff finalised successfully. Signature verified on private client log.',
                          time: '04:15 PM',
                          date: formattedDate,
                          status: selectedDetailedOrder.status === 'Completed' ? 'completed' : 
                                  selectedDetailedOrder.status === 'Shipped' ? 'active' : 'pending'
                        }
                      ];

                      return milestones.map((milestone, mIdx) => {
                        const isCompletedStage = milestone.status === 'completed';
                        const isActiveStage = milestone.status === 'active';
                        const isErrorStage = milestone.status === 'error';

                        return (
                          <div key={mIdx} className="relative group transition-all duration-300">
                            
                            {/* Left Panel: Desktop Timestamp */}
                            <div className="absolute left-[-115px] top-0.5 hidden sm:flex flex-col items-end text-right w-24">
                              <span className="text-[#D4AF37] font-mono text-[10px] font-bold tracking-wide">
                                {milestone.time}
                              </span>
                              <span className="text-zinc-500 font-mono text-[8px] tracking-widest uppercase mt-0.5">
                                {milestone.date}
                              </span>
                            </div>

                            {/* Bullet Dot indicator */}
                            <div className="absolute left-[-20px] sm:left-[-17px] top-1 z-10 flex items-center justify-center">
                              {isCompletedStage ? (
                                <div className="w-5 h-5 rounded-full bg-[#D4AF37] border border-[#D4AF37] flex items-center justify-center text-black shadow-[0_0_8px_rgba(212,175,55,0.4)]">
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </div>
                              ) : isActiveStage ? (
                                <div className="w-5 h-5 rounded-full bg-black border-2 border-[#D4AF37] flex items-center justify-center text-[#D4AF37] shadow-[0_0_12px_rgba(212,175,55,0.6)] animate-pulse">
                                  <div className="w-1.5 h-1.5 bg-[#D4AF37] rounded-full" />
                                </div>
                              ) : isErrorStage ? (
                                <div className="w-5 h-5 rounded-full bg-rose-650 border border-rose-600 flex items-center justify-center text-white">
                                  <span className="font-bold text-[10px]">!</span>
                                </div>
                              ) : (
                                <div className="w-5 h-5 rounded-full bg-neutral-950 border border-zinc-900 flex items-center justify-center text-zinc-500 font-mono text-[8.5px]">
                                  {mIdx + 1}
                                </div>
                              )}
                            </div>

                            {/* Milestone content */}
                            <div className="text-left bg-zinc-950/30 hover:bg-zinc-950/50 border border-white/[0.03] hover:border-white/10 p-4 rounded-xs transition-colors duration-300">
                              {/* Mobile ONLY visible Timestamp */}
                              <div className="flex sm:hidden items-center justify-between mb-1.5 font-mono text-[9px]">
                                <span className="text-[#D4AF37] font-bold">{milestone.time}</span>
                                <span className="text-zinc-500 uppercase">{milestone.date}</span>
                              </div>

                              <h4 className={`text-[10px] sm:text-xs uppercase tracking-wider font-semibold ${
                                isActiveStage ? 'text-[#D4AF37]' : isCompletedStage ? 'text-zinc-200' : 'text-zinc-500'
                              }`}>
                                {milestone.title}
                              </h4>
                              <p className="text-zinc-400 text-[10px] sm:text-[10.5px] font-sans mt-1 leading-relaxed text-justify">
                                {milestone.desc}
                              </p>
                            </div>

                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* Footnote addressing Regional climate standards */}
                <div className="p-4 border border-white/5 bg-black/60 text-[9px] text-zinc-500 font-sans text-justify space-y-1.5 rounded-xs">
                  <div className="text-zinc-400 flex items-center gap-1.5 uppercase tracking-widest font-bold">
                    <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Shipping Logistics Clause
                  </div>
                  <p className="leading-relaxed">
                    All delicate viennoiseries and specialty Geisha cold-brews are distributed under strict climate-controlled environments matching 18°C temperature baselines across {settings.address} and Prince Mohammad Bin Fahd Rd (Dammam). Real-time dispatch is backed by ZOAL Priority Services.
                  </p>
                </div>

              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}