import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import CustomerSupport from '../../CustomerSupport';

export default function SupportSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  customerSubTab,
  isAr,
} = ctx;
  return (
                    <motion.div key="support-tab" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6 text-start">
                      <CustomerSupport currentUser={currentUser} isAr={isAr} />
                    </motion.div>
  );
}
