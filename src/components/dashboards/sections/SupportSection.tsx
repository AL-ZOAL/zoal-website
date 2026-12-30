import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import { Bell, X, Check } from 'lucide-react';
import { formatCurrency } from '../../../utils';
import { customerStatusLabel, formatAccountDate, formatPhone } from '../../../lib/accountFormat';
import CustomerSupport from '../../CustomerSupport';

export default function SupportSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  isAr,
  t,
  setCustomerSubTab,
  customerSubTab,
  formatCurrency,
  formatAccountDate,
} = ctx;
  if (customerSubTab !== 'support') return null;
  return (
                    <motion.div key="support-tab" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6 text-start">
                      <CustomerSupport currentUser={currentUser} isAr={isAr} />
                    </motion.div>
  );
}
