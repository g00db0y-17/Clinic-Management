import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, KeyRound, UserCheck } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useApp } from '../context/AppContext';
import { useI18n } from '../lib/i18n';
import { apiRequest } from '../lib/api';

export default function LoginPage() {
  const {
    user,
    authLoading,
    authError,
    clearAuthError,
    loginWithGoogle,
    loginWithEmailPassword,
    setupFirstAdmin,
  } = useApp();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (!authLoading && user) {
      navigate('/erp', { replace: true });
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    let active = true;
    apiRequest<{ needsSetup: boolean }>('/api/auth/bootstrap-status', { requireAuth: false })
      .then((res) => {
        if (active) setNeedsSetup(res.needsSetup);
      })
      .catch(() => {
        if (active) setNeedsSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (needsSetup) {
      if (password.length < 8) {
        setLocalError(
          lang === 'bn'
            ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
            : 'Password must be at least 8 characters long.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setLocalError(
          lang === 'bn' ? 'পাসওয়ার্ড দুটি মিলছে না।' : 'Passwords do not match.'
        );
        return;
      }
      setSubmitting(true);
      const ok = await setupFirstAdmin(fullName, email, password);
      setSubmitting(false);
      if (ok) navigate('/erp', { replace: true });
      return;
    }

    setSubmitting(true);
    const ok = await loginWithEmailPassword(email, password);
    setSubmitting(false);
    if (ok) navigate('/erp', { replace: true });
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="space-y-2">
            <img
              src="/src/assets/images/clinicos_emblem_1795572504656.jpg"
              alt="ClinicOS ERP"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 object-cover"
            />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white pt-1">
              {needsSetup
                ? lang === 'bn'
                  ? 'সুপার অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'
                  : 'Create Super Admin Account'
                : t('staffLogin')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {needsSetup
                ? lang === 'bn'
                  ? 'প্রথমবার সেটআপ: আপনার ক্লিনিকের সুপার অ্যাডমিন ইমেইল ও পাসওয়ার্ড সেট করুন।'
                  : 'First-time setup: set your Super Admin email and password to manage all clinic branches.'
                : lang === 'bn'
                ? 'আপনার ইমেইল ও পাসওয়ার্ড অথবা গুগল অ্যাকাউন্ট দিয়ে ক্লিনিকওএস ইআরপি-তে লগইন করুন।'
                : 'Sign in with your clinic email & password or Google account to access ClinicOS ERP.'}
            </p>
          </div>

          {displayError && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {displayError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. / Admin Full Name"
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@clinic.com"
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={needsSetup ? 8 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || authLoading || needsSetup === null}
              className="w-full h-11 rounded-lg bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>
                {submitting
                  ? lang === 'bn'
                    ? 'অপেক্ষা করুন...'
                    : 'Please wait...'
                  : needsSetup
                  ? lang === 'bn'
                    ? 'সুপার অ্যাডমিন তৈরি ও লগইন করুন'
                    : 'Create Super Admin & Sign In'
                  : lang === 'bn'
                  ? 'ইমেইল দিয়ে লগইন করুন'
                  : 'Sign In with Email'}
              </span>
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            <span className="shrink-0 mx-3 text-xs text-slate-400">
              {lang === 'bn' ? 'অথবা' : 'OR'}
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          </div>

          <button
            type="button"
            onClick={loginWithGoogle}
            disabled={authLoading || submitting}
            className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <span>{t('signInGoogle')}</span>
          </button>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                {needsSetup
                  ? 'Once claimed, first-time setup locks automatically. Additional Branch Admins, Doctors, Receptionists, and Accountants can be created inside Staff & Roles.'
                  : 'Passwords are encrypted with salted scrypt hashing and verified server-side with branch-level RBAC.'}
              </span>
            </div>
            <div className="pt-2 flex items-center justify-between">
              <Link to="/book" className="text-sky-700 dark:text-sky-400 font-medium hover:underline">
                {t('bookOnline')}
              </Link>
              <Link to="/portal" className="text-sky-700 dark:text-sky-400 font-medium hover:underline">
                {t('patientPortal')}
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
