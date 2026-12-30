import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import { Bell, X, Check, ClipboardList, Heart, Camera, CheckCircle, AlertCircle, Loader2, Search, Bookmark } from 'lucide-react';
import EnterpriseOrderManagement from '../../EnterpriseOrderManagement';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone, formatMemberSince, formatWishlistPhrase } from '../../../lib/accountFormat';
import { dispatchNotification } from '../../lib/notificationDispatcher';
import { SafeImage } from '../../imageRegistry';
import { MobileWishlistDrawer } from '../../MobileWishlistDrawer';
import WishlistPage from '../../WishlistPage';
import CustomerInvoices from '../../CustomerInvoices';
import { AddressSection } from '../../AddressSection';
import SavedAddresses from '../../SavedAddresses';
import TrackOrder from '../../TrackOrder';
import CustomerSupport from '../../CustomerSupport';
import ReviewsSection from '../sections/ReviewsSection';
import SettingsSection from '../sections/SettingsSection';
import NotificationsSection from '../sections/NotificationsSection';
import OverviewSection from '../sections/OverviewSection';
import TrackSection from '../sections/TrackSection';
import WishlistSection from '../sections/WishlistSection';
import AddressesSection from '../sections/AddressesSection';
import ProfileSection from '../sections/ProfileSection';
import { Bell, X, Check, ClipboardList, Heart, Camera, CheckCircle, AlertCircle, Loader2, Search, Bookmark } from 'lucide-react';
import { dispatchNotification } from '../../lib/notificationDispatcher';
import { SafeImage } from '../../imageRegistry';
import { MobileWishlistDrawer } from '../../MobileWishlistDrawer';
import WishlistPage from '../../WishlistPage';
import CustomerInvoices from '../../CustomerInvoices';
import { AddressSection } from '../../AddressSection';
import SavedAddresses from '../../SavedAddresses';
import TrackOrder from '../../TrackOrder';
import CustomerSupport from '../../CustomerSupport';
import ReviewsSection from '../sections/ReviewsSection';
import SettingsSection from '../sections/SettingsSection';
import NotificationsSection from '../sections/NotificationsSection';
import OverviewSection from '../sections/OverviewSection';
import TrackSection from '../sections/TrackSection';
import WishlistSection from '../sections/WishlistSection';
import AddressesSection from '../sections/AddressesSection';
import ProfileSection from '../sections/ProfileSection';
import { Bell, X, Check, ClipboardList, Heart, Camera, CheckCircle, AlertCircle, Loader2, Search, Bookmark } from 'lucide-react';

export default function OrdersSection() {
  const ctx = useDashboard();
  const {
SupabaseStoragePanel,
activeDashboardTab,
activeNotificationEngine,
allProducts,
authoritativeCustomerOrders,
brandName,
copiedSchema,
currentPage,
currentUser,
customerOrders,
customerOrdersError,
customerOrdersLoading,
customerOrdersRetryKey,
customerReviews,
customerStatusLabel,
customerSubTab,
deliveryZones,
editingReviewId,
fallbackNotificationEngine,
fetchSupabaseStatus,
fetchingStatus,
formatAccountDate,
formatCurrency,
formatMemberSince,
formatPhone,
groupMetrics,
handleCopySchema,
handleSyncData,
i18n,
initialSubTab,
inventoryStatusList,
isAr,
memberSinceFormatter,
notificationEngine,
onAddToCart,
onLogout,
onOpenNotifications,
onSelectProduct,
onToggleWishlist,
onUpdateCurrentUser,
onUpdateDeliveryZones,
onUpdateOrderStatus,
orderSearch,
orderStatusFilter,
orders,
prefersReducedMotion,
returnsConfig,
selectedBranchFilter,
selectedDetailedOrder,
selectedInvoice,
selectedOrder,
selectedStaffOrder,
setActiveDashboardTab,
setAuthModalOpen,
setAuthoritativeCustomerOrders,
setCurrentPage,
setCustomerOrdersError,
setCustomerOrdersLoading,
setCustomerOrdersRetryKey,
setCustomerReviews,
setCustomerSubTab,
setEditingReviewId,
setLocalReturnsConfig,
setLocalShippingConfig,
setOrderSearch,
setOrderStatusFilter,
setOrders,
setSelectedBranchFilter,
setSelectedDetailedOrder,
setSelectedInvoice,
setSelectedOrder,
setSelectedStaffOrder,
setSidebarOpen,
setStaffCustomerSearch,
setStaffDutyStatus,
setStaffInventoryFilter,
setStaffLogs,
setStaffNotificationFilter,
setStaffNotificationSearch,
setStaffOrderSearch,
setStaffOrderStatusFilter,
setStaffProductCategoryFilter,
setStaffProductSearch,
setStaffSidebarOpen,
setStaffSubTab,
setWishlistActionError,
setWishlistAddingId,
setWishlistSearch,
settings,
shippingConfig,
sidebarGroups,
sidebarOpen,
staffCustomerSearch,
staffDutyStatus,
staffInventoryFilter,
staffLogs,
staffNotificationFilter,
staffNotificationSearch,
staffOrderSearch,
staffOrderStatusFilter,
staffProductCategoryFilter,
staffProductSearch,
staffSidebarOpen,
staffSubTab,
supabaseStatus,
syncError,
syncResult,
syncingData,
t,
uniqueCustomers,
userRole,
userWishlistProducts,
wishlist,
wishlistActionError,
wishlistAddingId,
wishlistSearch
  } = ctx;
  if (customerSubTab !== 'orders') return null;
  return (
                    <div dir={isAr ? 'rtl' : 'ltr'} aria-label={isAr ? 'طلباتي' : 'My Orders'} className="text-start">
                      <EnterpriseOrderManagement
                        currentUser={currentUser}
                        orders={orders}
                        setOrders={setOrders}
                      />
                    </div>
  );
}
