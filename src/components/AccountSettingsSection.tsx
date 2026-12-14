import React, { useState } from 'react';
import { User, Phone, Lock, Loader2, CheckCircle2, AlertCircle, RefreshCw, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PasswordStrengthIndicator } from './PasswordStrengthIndicator';
import { useTranslation } from 'react-i18next';

interface AccountSettingsSectionProps {
  currentUser: { name: string; email: string; phone: string; address: string; role?: string; addresses?: any[] } | null;
  onUpdateCurrentUser?: (user: any) => void;
}

export function AccountSettingsSection({ currentUser, onUpdateCurrentUser }: AccountSettingsSectionProps) {
  const { i18n } = useTranslation();
  const isAr = i18n.language === 'ar';

  // Profile form states
  const [firstName, setFirstName] = useState(currentUser?.name ? currentUser.name.split(' ')[0] : '');
  const [lastName, setLastName] = useState(currentUser?.name ? currentUser.name.split(' ').slice(1).join(' ') : '');
  const [phone, setPhone] = useState(currentUser?.phone || '');

  // Password change states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password visibility states
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status indicators
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName || !phone) {
      setProfileError(isAr ? 'يرجى إدخال الاسم الأول واسم العائلة ورقم الجوال.' : 'Please enter your first name, last name and phone number.');
      return;
    }

    setProfileLoading(true);
    setProfileError(null);
    setProfileSuccess(null);

    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
    if (!token) {
      setProfileError(isAr ? 'انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.' : 'Your session has ended. Please sign in again.');
      setProfileLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/update-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ firstName, lastName, phone })
      });

      const data = await response.json();

      if (!response.ok) {
        setProfileError(data.error || (isAr ? 'تعذر حفظ التغييرات. يرجى المحاولة مرة أخرى.' : 'We could not save your changes. Please try again.'));
        return;
      }

      setProfileSuccess(isAr ? 'تم حفظ بياناتك بنجاح.' : 'Your details are saved.');
      if (onUpdateCurrentUser) {
        onUpdateCurrentUser(data.user);
      }

    } catch (err) {
      setProfileError(isAr ? 'تعذر الاتصال. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.' : 'We could not connect. Check your internet connection and try again.');
    } finally {
      setProfileLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError(isAr ? 'يرجى تعبئة جميع حقول كلمة المرور.' : 'Please fill in all password fields.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(isAr ? 'كلمتا المرور الجديدتان غير متطابقتين.' : 'The two new passwords do not match.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError(isAr ? 'يجب أن تكون كلمة المرور ٨ أحرف أو أكثر.' : 'Use at least 8 characters for your password.');
      return;
    }

    setPasswordLoading(true);
    setPasswordError(null);
    setPasswordSuccess(null);

    const token = localStorage.getItem('zoal_auth_token') || sessionStorage.getItem('zoal_auth_token');
    if (!token) {
      setPasswordError(isAr ? 'انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.' : 'Your session has ended. Please sign in again.');
      setPasswordLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      const data = await response.json();

      if (!response.ok) {
        setPasswordError(data.error || (isAr ? 'تعذر تغيير كلمة المرور. يرجى المحاولة مرة أخرى.' : 'We could not change your password. Please try again.'));
        return;
      }

      setPasswordSuccess(isAr ? 'تم تغيير كلمة المرور بنجاح.' : 'Your password is changed.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

    } catch (err) {
      setPasswordError(isAr ? 'تعذر الاتصال. لم تتغير كلمة المرور. حاول مرة أخرى.' : 'We could not connect, so your password did not change. Try again.');
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 animate-fade-in text-start">
      
      {/* Profile Details Panel */}
      <form onSubmit={handleUpdateProfile} className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-5 sm:p-6 space-y-5">
        <div className="space-y-1 border-b border-white/[0.06] pb-3">
          <h4 className="text-[13px] text-white font-semibold flex items-center gap-2">
            <User className="w-4 h-4 text-[#D4AF37]" /> {isAr ? 'البيانات الشخصية' : 'Personal details'}
          </h4>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            {isAr ? 'هذه البيانات تظهر في طلباتك وفواتيرك.' : 'These details appear on your orders and invoices.'}
          </p>
        </div>

        <AnimatePresence mode="wait">
          {profileError && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="p-3 bg-rose-950/30 border border-rose-500/15 text-rose-400 text-[11px] rounded-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{profileError}</span>
            </motion.div>
          )}

          {profileSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="p-3 bg-emerald-950/30 border border-emerald-500/15 text-emerald-400 text-[11px] rounded-xs flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{profileSuccess}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[10px] text-zinc-400 block font-medium">
              {isAr ? 'الاسم الأول' : 'First name'}
            </label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs p-2.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] text-zinc-400 block font-medium">
              {isAr ? 'اسم العائلة' : 'Last name'}
            </label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs p-2.5 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] text-zinc-400 block font-medium">
            {isAr ? 'البريد الإلكتروني' : 'Email address'}
          </label>
          <input
            type="email"
            disabled
            value={currentUser?.email || ''}
            className="w-full bg-zinc-900 border border-white/[0.06] rounded-sm p-2.5 text-xs text-zinc-500 cursor-not-allowed"
          />
          <p className="text-[10px] text-zinc-600">{isAr ? 'لا يمكن تغيير البريد الإلكتروني. تواصل معنا إذا احتجت إلى المساعدة.' : 'Your email cannot be changed here. Contact us if you need help.'}</p>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] text-zinc-400 block font-medium">
            {isAr ? 'رقم الجوال' : 'Phone number'}
          </label>
          <div className="relative">
            <Phone className="absolute start-3 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-zinc-500" />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs py-2.5 ps-10 pe-4 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={profileLoading}
          className="px-6 py-2.5 bg-transparent border border-[#D4AF37]/60 hover:bg-[#D4AF37] text-[#D4AF37] hover:text-black text-[10px] font-semibold uppercase tracking-widest rounded-sm transition-all duration-300 cursor-pointer flex items-center justify-center gap-1.5"
        >
          {profileLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {isAr ? 'جاري الحفظ...' : 'Saving...'}
            </>
          ) : (
            isAr ? 'حفظ التغييرات' : 'Save changes'
          )}
        </button>
      </form>

      {/* Password Rotation keys panel */}
      <form onSubmit={handleUpdatePassword} className="bg-[#0b0a09] border border-white/[0.07] rounded-sm p-5 sm:p-6 space-y-5">
        <div className="space-y-1 border-b border-white/[0.06] pb-3">
          <h4 className="text-[13px] text-white font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#D4AF37]" /> {isAr ? 'كلمة المرور والأمان' : 'Password & security'}
          </h4>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            {isAr ? 'اختر كلمة مرور قوية ولا تشاركها مع أحد.' : 'Choose a strong password and keep it private.'}
          </p>
        </div>

        <AnimatePresence mode="wait">
          {passwordError && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="p-3 bg-rose-950/30 border border-rose-500/15 text-rose-400 text-[11px] rounded-xs flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{passwordError}</span>
            </motion.div>
          )}

          {passwordSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="p-3 bg-emerald-950/30 border border-emerald-500/15 text-emerald-400 text-[11px] rounded-xs flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{passwordSuccess}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="space-y-1.5">
          <label className="text-[10px] text-zinc-400 block font-medium">
            {isAr ? 'كلمة المرور الحالية' : 'Current password'}
          </label>
          <div className="relative">
            <input
              type={showCurrentPassword ? 'text' : 'password'}
              required
              value={currentPassword}
              placeholder="••••••••"
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs p-2.5 pe-11 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
            <button
              type="button"
              onClick={() => setShowCurrentPassword(!showCurrentPassword)}
              className="absolute end-0 top-0 h-full w-11 flex items-center justify-center text-[#D4AF37]/80 hover:text-[#D4AF37] focus:text-[#D4AF37] transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#D4AF37]/40 rounded-xs"
              aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
            >
              {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] text-zinc-400 block font-medium">
            {isAr ? 'كلمة المرور الجديدة' : 'New password'}
          </label>
          <div className="relative">
            <input
              type={showNewPassword ? 'text' : 'password'}
              required
              value={newPassword}
              placeholder="••••••••"
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs p-2.5 pe-11 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword(!showNewPassword)}
              className="absolute end-0 top-0 h-full w-11 flex items-center justify-center text-[#D4AF37]/80 hover:text-[#D4AF37] focus:text-[#D4AF37] transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#D4AF37]/40 rounded-xs"
              aria-label={showNewPassword ? 'Hide password' : 'Show password'}
            >
              {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <PasswordStrengthIndicator password={newPassword} />
        </div>

        <div className="space-y-1.5">
          <label className="text-[10px] text-zinc-400 block font-medium">
            {isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}
          </label>
          <div className="relative">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              placeholder="••••••••"
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-black border border-white/10 rounded-xs p-2.5 pe-11 text-xs text-white focus:outline-none focus:border-[#D4AF37]/35"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute end-0 top-0 h-full w-11 flex items-center justify-center text-[#D4AF37]/80 hover:text-[#D4AF37] focus:text-[#D4AF37] transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#D4AF37]/40 rounded-xs"
              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
            >
              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={passwordLoading}
          className="px-6 py-2.5 bg-[#D4AF37] hover:bg-white text-black text-[10px] font-semibold uppercase tracking-widest rounded-sm transition-all duration-300 cursor-pointer flex items-center justify-center gap-1.5"
        >
          {passwordLoading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {isAr ? 'جاري التغيير...' : 'Changing...'}
            </>
          ) : (
            isAr ? 'تغيير كلمة المرور' : 'Change password'
          )}
        </button>
      </form>
    </div>
  );
}
