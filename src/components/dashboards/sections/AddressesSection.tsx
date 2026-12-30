import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import { AddressSection } from '../../AddressSection';
import { formatCurrency } from '../../../utils';
import { formatPhone } from '../../../lib/accountFormat';

export default function AddressesSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  isAr,
  formatPhone,
  onUpdateCurrentUser,
  setCurrentPage,
  setBrandedAddressKey,
  setBrandedAddressLabel,
  setBrandedAddressTabLabel,
  setBrandedAddressToastTitle,
  setAddressValidationError,
  setAddressValidationKey,
  addressValidationError,
  addressValidationKey,
  validateBrandedAddress,
  validateBrandedAddressError,
  setAddressValidating,
  addressValidating,
  savingAddress,
  setSavingAddress,
  attemptSaveAddress,
  brandedAddressKey,
  brandedAddressLabel,
  brandedAddressTabLabel,
  brandedAddressToastTitle,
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
