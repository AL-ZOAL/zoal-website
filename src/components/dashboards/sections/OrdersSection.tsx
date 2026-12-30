import { motion, AnimatePresence } from 'motion/react';
import { useDashboard } from '../DashboardContext';
import EnterpriseOrderManagement from '../../EnterpriseOrderManagement';

export default function OrdersSection() {
  const ctx = useDashboard();
  const { currentUser, isAr, orders, setOrders, customerSubTab } = ctx;
  if (customerSubTab !== 'orders') return null;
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
