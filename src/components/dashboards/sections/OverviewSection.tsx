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

export default function OverviewSection() {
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
  if (customerSubTab !== 'overview') return null;
  return (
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

                    </motion.div>
  );
}
