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

export default function NotificationsSection() {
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
  if (customerSubTab !== 'notifications') return null;
  return (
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
  );
}
