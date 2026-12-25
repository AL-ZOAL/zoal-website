import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext'
import EnterpriseOrderManagement from '../../EnterpriseOrderManagement';

export default function OrdersSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  customerSubTab,
  isAr,
  orders,
  setOrders,
} = ctx;
  return (
                    <div dir={isAr ? 'rtl' : 'ltr'} aria-label={isAr ? 'طلباتي' : 'My Orders'} className="text-start">
                      <EnterpriseOrderManagement
                        currentUser={currentUser}
                        orders={orders}
                        setOrders={setOrders}
                      />
                    </div>
  );
}
