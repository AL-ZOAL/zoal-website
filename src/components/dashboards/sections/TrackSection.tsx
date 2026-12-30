import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import TrackOrder from '../../TrackOrder';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone, formatMemberSince, formatWishlistPhrase } from '../../../lib/accountFormat';
import { Bell, X, Check, ClipboardList, Heart, Camera, CheckCircle, AlertCircle, Loader2, Search, Bookmark } from 'lucide-react';

export default function TrackSection() {
  const ctx = useDashboard();
  const {
  customerOrders,
  setCurrentPage,
  customerSubTab,
  isAr,
  formatCurrency,
  formatAccountDate,
  formatPhone,
  customerStatusLabel,
  formatMemberSince,
  formatWishlistPhrase,
  currentUser,
  t,
  onAddToCart,
  onToggleWishlist,
  allProducts,
  setWishlistSearch,
  setWishlistAddingId,
  setWishlistActionError,
  wishlistSearch,
  wishlistAddingId,
  wishlistActionError,
  wishlist,
  EnterpriseOrderManagement,
  CustomerSupport,
  ReviewsSection,
  NotificationsSection,
  OverviewSection,
  Loader2,
  AlertCircle,
  Search,
  Bookmark,
} = ctx;
  if (customerSubTab !== 'track') return null;
  return (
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
  );
}
