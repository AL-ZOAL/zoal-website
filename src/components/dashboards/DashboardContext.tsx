import React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Order, Product } from '../../types';
import type { ShippingConfig } from '../../data/shippingData';
import type { ReturnsConfig } from '../../data/returnsData';

export interface DashboardContextValue {
  // Props
  currentUser: { name: string; email: string; phone: string; address: string; role?: string; addresses?: any[] } | null;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  onUpdateOrderStatus: (orderId: string, status: Order['status']) => void;
  wishlist: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number, option?: string) => void;
  setCurrentPage: (page: string) => void;
  deliveryZones: any[];
  onUpdateDeliveryZones?: (zones: any[]) => void;
  currentPage: string;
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

  // Branding / i18n
  isAr: boolean;
  t: (key: string, options?: any) => string;
  i18n: any;
  settings: any;
  brandName: string;

  // Computed
  allProducts: Product[];
  userRole: string | null;
  activeDashboardTab: 'customer' | 'admin' | 'owner';
  activeNotificationEngine: any;
  prefersReducedMotion: boolean | null;
  sidebarGroups: any[];
  sidebarOpen: boolean;
  customerSubTab: string;
  selectedOrder: Order | null;
  selectedDetailedOrder: Order | null;
  selectedBranchFilter: 'all' | 'dammam' | 'hofuf';
  orderSearch: string;
  orderStatusFilter: 'all' | 'Pending' | 'Preparing' | 'Shipped' | 'Completed' | 'Cancelled';
  wishlistSearch: string;
  wishlistAddingId: string | null;
  wishlistActionError: string | null;
  authoritativeCustomerOrders: Order[];
  customerOrders: Order[];
  customerOrdersLoading: boolean;
  customerOrdersError: string | null;
  customerOrdersRetryKey: number;
  customerReviews: any[];
  editingReviewId: string | null;
  selectedInvoice: any;
  shippingConfig: ShippingConfig;
  returnsConfig: ReturnsConfig;
  staffSubTab: string;
  staffSidebarOpen: boolean;
  selectedStaffOrder: Order | null;
  staffDutyStatus: 'active' | 'break' | 'offline';
  staffOrderSearch: string;
  staffOrderStatusFilter: string;
  staffProductSearch: string;
  staffProductCategoryFilter: string;
  staffCustomerSearch: string;
  staffNotificationSearch: string;
  staffNotificationFilter: string;
  staffInventoryFilter: 'all' | 'low' | 'out';
  staffLogs: any[];
  groupMetrics: any;
  inventoryStatusList: any[];
  uniqueCustomers: any[];
  userWishlistProducts: Product[];
  fallbackNotificationEngine: any;
  memberSinceFormatter: Intl.DateTimeFormat;
  formatMemberSince: (dateVal: any) => string;

  // Helpers
  formatCurrency: (...args: any[]) => any;
  formatPhone: (...args: any[]) => string;
  formatAccountDate: (...args: any[]) => string;
  customerStatusLabel: (...args: any[]) => string;

  // Setters
  setActiveDashboardTab: React.Dispatch<React.SetStateAction<'customer' | 'admin' | 'owner'>>;
  setCustomerSubTab: React.Dispatch<React.SetStateAction<string>>;
  setSelectedOrder: React.Dispatch<React.SetStateAction<Order | null>>;
  setSelectedDetailedOrder: React.Dispatch<React.SetStateAction<Order | null>>;
  setSelectedBranchFilter: React.Dispatch<React.SetStateAction<'all' | 'dammam' | 'hofuf'>>;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setOrderSearch: React.Dispatch<React.SetStateAction<string>>;
  setOrderStatusFilter: React.Dispatch<React.SetStateAction<'all' | 'Pending' | 'Preparing' | 'Shipped' | 'Completed' | 'Cancelled'>>;
  setWishlistSearch: React.Dispatch<React.SetStateAction<string>>;
  setWishlistAddingId: React.Dispatch<React.SetStateAction<string | null>>;
  setWishlistActionError: React.Dispatch<React.SetStateAction<string | null>>;
  setAuthoritativeCustomerOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  setCustomerOrdersLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setCustomerOrdersError: React.Dispatch<React.SetStateAction<string | null>>;
  setCustomerOrdersRetryKey: React.Dispatch<React.SetStateAction<number>>;
  setCustomerReviews: React.Dispatch<React.SetStateAction<any[]>>;
  setEditingReviewId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedInvoice: React.Dispatch<React.SetStateAction<any>>;
  setLocalShippingConfig: React.Dispatch<React.SetStateAction<ShippingConfig>>;
  setLocalReturnsConfig: React.Dispatch<React.SetStateAction<ReturnsConfig>>;
  setStaffSubTab: React.Dispatch<React.SetStateAction<string>>;
  setStaffSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedStaffOrder: React.Dispatch<React.SetStateAction<Order | null>>;
  setStaffDutyStatus: React.Dispatch<React.SetStateAction<'active' | 'break' | 'offline'>>;
  setStaffOrderSearch: React.Dispatch<React.SetStateAction<string>>;
  setStaffOrderStatusFilter: React.Dispatch<React.SetStateAction<string>>;
  setStaffProductSearch: React.Dispatch<React.SetStateAction<string>>;
  setStaffProductCategoryFilter: React.Dispatch<React.SetStateAction<string>>;
  setStaffCustomerSearch: React.Dispatch<React.SetStateAction<string>>;
  setStaffNotificationSearch: React.Dispatch<React.SetStateAction<string>>;
  setStaffNotificationFilter: React.Dispatch<React.SetStateAction<string>>;
  setStaffInventoryFilter: React.Dispatch<React.SetStateAction<'all' | 'low' | 'out'>>;
  setStaffLogs: React.Dispatch<React.SetStateAction<any[]>>;
  // Icons (LucideIcon)
  User: LucideIcon;
  Shield: LucideIcon;
  Landmark: LucideIcon;
  Bookmark: LucideIcon;
  BarChart3: LucideIcon;
  Package: LucideIcon;
  Truck: LucideIcon;
  Compass: LucideIcon;
  MapPin: LucideIcon;
  CheckCircle: LucideIcon;
  Users: LucideIcon;
  RefreshCw: LucideIcon;
  Star: LucideIcon;
  ArrowUpRight: LucideIcon;
  TrendingUp: LucideIcon;
  Sparkles: LucideIcon;
  Bell: LucideIcon;
  Clock: LucideIcon;
  CreditCard: LucideIcon;
  X: LucideIcon;
  Gift: LucideIcon;
  ClipboardList: LucideIcon;
  Check: LucideIcon;
  Mail: LucideIcon;
  PackageCheck: LucideIcon;
  LogOut: LucideIcon;
  Lock: LucideIcon;
  Menu: LucideIcon;
  ChevronRight: LucideIcon;
  ArrowLeft: LucideIcon;
  Search: LucideIcon;
  Filter: LucideIcon;
  Trash2: LucideIcon;
  Edit3: LucideIcon;
  Download: LucideIcon;
  FileText: LucideIcon;
  Printer: LucideIcon;
  CheckCircle2: LucideIcon;
  AlertCircle: LucideIcon;
  Loader2: LucideIcon;
  Database: LucideIcon;
  Copy: LucideIcon;
  Server: LucideIcon;
  Camera: LucideIcon;
  Settings: LucideIcon;
  Heart: LucideIcon;
  Pencil: LucideIcon;
  ShoppingBag: LucideIcon;
  MessageCircle: LucideIcon;
}

export const DashboardContext = React.createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ value, children }: { value: DashboardContextValue; children: React.ReactNode }) {
  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard() {
  const ctx = React.useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used within DashboardProvider');
  return ctx;
}