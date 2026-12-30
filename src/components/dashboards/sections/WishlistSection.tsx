import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  User, Shield, Landmark, Bookmark, BarChart3, Package, Truck, Compass,
  MapPin, CheckCircle, Users, RefreshCw, Star, ArrowUpRight, TrendingUp, Sparkles, Bell,
  Clock, CreditCard, X, Gift, ClipboardList, Check, Mail, PackageCheck, LogOut,
  Lock, Menu, ChevronRight, ArrowLeft, Search, Filter, Trash2, Edit3, Download, FileText, Printer, CheckCircle2, AlertCircle, Loader2,
  Database, Copy, Server, Camera, Settings, Heart, Pencil, ShoppingBag, MessageCircle
} from 'lucide-react';
import { useDashboard } from '../DashboardContext'
import { SafeImage } from '../../../imageRegistry';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone } from '../../../lib/accountFormat';

export default function WishlistSection() {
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
  if (customerSubTab !== 'wishlist') return null;
  return (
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
  );
}
