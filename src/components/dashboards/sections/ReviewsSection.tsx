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
import { dispatchNotification } from '../../../lib/notificationDispatcher';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone } from '../../../lib/accountFormat';

export default function ReviewsSection() {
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
  if (customerSubTab !== 'reviews') return null;
  return (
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
  );
}
