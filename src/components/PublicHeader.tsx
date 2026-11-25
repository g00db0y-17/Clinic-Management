import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useI18n } from '../lib/i18n';

export default function PublicHeader() {
  const { user } = useApp();
  const { t } = useI18n();

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {t('appName')}
        </Link>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <Link to="/" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
            {t('home')}
          </Link>
          <Link
            to="/book"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {t('bookOnline')}
          </Link>
          <Link
            to="/portal"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {t('patientPortal')}
          </Link>
          <Link
            to="/display/jessore"
            className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {t('waitingRoomDisplay')}
          </Link>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <Link
            to={user ? '/erp' : '/login'}
            className="px-4 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {user ? t('erpWorkspace') : t('staffLogin')}
          </Link>
        </div>
      </div>
    </header>
  );
}
