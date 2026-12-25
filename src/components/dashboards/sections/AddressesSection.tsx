import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext'
import { AddressSection } from '../../AddressSection';

export default function AddressesSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  customerSubTab,
  isAr,
  onUpdateCurrentUser,
} = ctx;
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
