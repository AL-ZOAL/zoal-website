// @ts-nocheck
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  User, Shield, Landmark, Bookmark, BarChart3, Package, Truck, Compass,
  MapPin, CheckCircle, Users, RefreshCw, Star, ArrowUpRight, TrendingUp, Sparkles, Bell,
  Clock, CreditCard, X, Gift, ClipboardList, Check, Mail, PackageCheck, LogOut,
  Lock, Menu, ChevronRight, ArrowLeft, Search, Filter, Trash2, Edit3, Download, FileText, Printer, CheckCircle2, AlertCircle, Loader2,
  Database, Copy, Server, Camera, Settings, Heart, Pencil, ShoppingBag, MessageCircle
} from 'lucide-react';
import { useDashboard } from '../DashboardContext';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone } from '../../../lib/accountFormat';

export default function ProfileSection() {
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
  if (customerSubTab !== 'profile') return null;
  return (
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
  );
}
