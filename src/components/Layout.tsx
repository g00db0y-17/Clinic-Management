import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  UserPlus,
  Stethoscope,
  ClipboardList,
  FileText,
  CalendarClock,
  Tv,
  UserCog,
  Banknote,
  Receipt,
  CreditCard,
  Package,
  Truck,
  Wallet,
  BarChart3,
  Building2,
  ShieldCheck,
  Bell,
  History,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useI18n } from '../lib/i18n';

interface NavGroup {
  titleEn: string;
  titleBn: string;
  items: Array<{
    to: string;
    labelKey: string;
    icon: React.ComponentType<{ className?: string }>;
    perm?: string;
    end?: boolean;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    titleEn: 'Overview',
    titleBn: 'সারসংক্ষেপ',
    items: [{ to: '/erp', labelKey: 'dashboard', icon: LayoutDashboard, perm: 'dashboard:view', end: true }],
  },
  {
    titleEn: 'Patients & Clinical',
    titleBn: 'রোগী ও চিকিৎসা',
    items: [
      { to: '/erp/patients', labelKey: 'patients', icon: Users, perm: 'patients:view' },
      { to: '/erp/patients/new', labelKey: 'addPatient', icon: UserPlus, perm: 'patients:create' },
      { to: '/erp/diseases', labelKey: 'diseases', icon: Stethoscope, perm: 'diseases:manage' },
      { to: '/erp/templates', labelKey: 'medicineTemplates', icon: ClipboardList, perm: 'diseases:manage' },
      { to: '/erp/prescriptions', labelKey: 'prescriptions', icon: FileText, perm: 'prescriptions:prepare' },
    ],
  },
  {
    titleEn: 'Appointments & Queue',
    titleBn: 'অ্যাপয়েন্টমেন্ট ও কিউ',
    items: [
      { to: '/erp/appointments', labelKey: 'appointments', icon: CalendarClock, perm: 'appointments:manage' },
      { to: '/erp/queue', labelKey: 'liveQueue', icon: Tv, perm: 'appointments:manage' },
    ],
  },
  {
    titleEn: 'Doctors & Billing',
    titleBn: 'ডাক্তার ও বিলিং',
    items: [
      { to: '/erp/doctors', labelKey: 'doctors', icon: UserCog, perm: 'doctors:manage' },
      { to: '/erp/doctor-visits', labelKey: 'doctorVisits', icon: Banknote, perm: 'doctor_visits:manage' },
      { to: '/erp/billing', labelKey: 'billing', icon: Receipt, perm: 'billing:manage' },
      { to: '/erp/payments', labelKey: 'payments', icon: CreditCard, perm: 'billing:manage' },
    ],
  },
  {
    titleEn: 'Inventory & Finance',
    titleBn: 'ইনভেন্টরি ও হিসাব',
    items: [
      { to: '/erp/inventory', labelKey: 'inventory', icon: Package, perm: 'inventory:manage' },
      { to: '/erp/purchases', labelKey: 'purchases', icon: Truck, perm: 'inventory:manage' },
      { to: '/erp/finance', labelKey: 'finance', icon: Wallet, perm: 'finance:manage' },
      { to: '/erp/reports', labelKey: 'reports', icon: BarChart3, perm: 'reports:view' },
    ],
  },
  {
    titleEn: 'Administration',
    titleBn: 'প্রশাসন',
    items: [
      { to: '/erp/branches', labelKey: 'branches', icon: Building2, perm: 'branches:manage' },
      { to: '/erp/staff', labelKey: 'staffRoles', icon: ShieldCheck, perm: 'staff:manage' },
      { to: '/erp/notifications', labelKey: 'notifications', icon: Bell },
      { to: '/erp/audit-logs', labelKey: 'auditLogs', icon: History, perm: 'audit:view' },
      { to: '/erp/settings', labelKey: 'settings', icon: Settings, perm: 'settings:manage' },
    ],
  },
];

export default function ErpLayout() {
  const { user, branches, selectedBranchId, setSelectedBranchId, hasPermission, darkMode, toggleDarkMode, logout } =
    useApp();
  const { lang, toggleLang, t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const currentSection = (() => {
    const path = location.pathname;
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        if (item.end ? path === item.to : path.startsWith(item.to) && item.to !== '/erp') {
          return t(item.labelKey);
        }
      }
    }
    return t('dashboard');
  })();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter((i) => !i.perm || hasPermission(i.perm));
        if (visibleItems.length === 0) return null;
        return (
          <div key={group.titleEn}>
            <div className="px-3 mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? group.titleBn : group.titleEn}
            </div>
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-sky-700 text-white dark:bg-sky-600'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <Link to="/erp" className="flex items-center gap-2.5 whitespace-nowrap">
            <img
              src="/src/assets/images/clinicos_emblem_1795572504656.jpg"
              alt="ClinicOS ERP"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-cover border border-slate-200 dark:border-slate-700"
            />
            <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white">
              {t('appName')}
            </span>
          </Link>
        </div>

        {renderNav()}

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <Link
            to="/book"
            className="flex items-center justify-between px-3 py-2 text-xs font-medium text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition-colors"
          >
            <span>{t('bookOnline')}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <div className="px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400">
            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{user?.fullName}</div>
            <div className="truncate">
              {user?.roleName} · {user?.branchName || t('allBranches')}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-72 max-w-[82vw] flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-bold text-base text-slate-900 dark:text-white">{t('appName')}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden sm:inline">{t('appName')}</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">{currentSection}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Branch Switcher */}
            <select
              aria-label="Select clinic branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              disabled={user?.roleCode !== 'SUPER_ADMIN'}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-600 disabled:opacity-75"
            >
              {user?.roleCode === 'SUPER_ADMIN' && <option value="all">{t('allBranches')}</option>}
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {lang === 'bn' ? b.nameBn : b.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleLang}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shrink-0"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('signOut')}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
