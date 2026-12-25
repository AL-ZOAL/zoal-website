import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useDashboard } from '../DashboardContext'
import { AccountSettingsSection } from '../../AccountSettingsSection';

export default function SettingsSection() {
  const ctx = useDashboard();
  const {
  currentUser,
  customerSubTab,
  isAr,
  onUpdateCurrentUser,
  settings,
} = ctx;
  return (
                    <motion.div
                      key="settings-tab"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4"
                    >
                      <div className="bg-[#0b0a09]/60 border border-white/[0.06] rounded-sm p-5 sm:p-6 space-y-6 text-start">
                        <div className="space-y-1">
                          <h3 className="text-white text-base sm:text-lg font-display font-semibold tracking-wide">{isAr ? 'إعدادات الحساب' : 'Account settings'}</h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            {isAr ? 'حدّث بياناتك الشخصية أو غيّر كلمة المرور بأمان.' : 'Update your personal details or change your password securely.'}
                          </p>
                        </div>
                        <AccountSettingsSection 
                          currentUser={currentUser} 
                          onUpdateCurrentUser={onUpdateCurrentUser} 
                        />

                      </div>
                    </motion.div>
  );
}
