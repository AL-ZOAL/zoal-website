import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext'
import TrackOrder from '../../TrackOrder';

export default function TrackSection() {
  const ctx = useDashboard();
  const {
  customerOrders,
  customerSubTab,
  orders,
  setCurrentPage,
} = ctx;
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
