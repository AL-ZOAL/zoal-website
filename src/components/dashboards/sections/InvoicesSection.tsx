import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import CustomerInvoices from '../../CustomerInvoices';

export default function InvoicesSection() {
  const ctx = useDashboard();
  const {
  brandName,
  customerSubTab,
  isAr,
} = ctx;
  return (
                    <motion.div
                      key="invoices-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-6 text-start"
                    >
                      <CustomerInvoices isAr={isAr} brandName={brandName} />
                    </motion.div>
  );
}
