import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import { AddressSection } from '../../AddressSection';
import { formatCurrency } from '../../../utils';
import { formatPhone } from '../../../lib/accountFormat';
import { Bell, X, Check, ClipboardList, Heart, Camera, CheckCircle, AlertCircle, Loader2, Search, Bookmark } from 'lucide-react';

export default function AddressesSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  isAr,
  formatPhone,
  onUpdateCurrentUser,
  setCurrentPage,
  customerSubTab,
  formatCurrency,
  formatAccountDate,
  customerStatusLabel,
  t,
} = ctx;
  if (customerSubTab !== 'addresses') return null;
  return (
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
  );
}
