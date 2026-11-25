import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { UserPlus, CalendarPlus, Receipt, Stethoscope, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT, dhakaTodayClient } from '../../lib/utils';

interface DashboardData {
  period: { range: string; fromDate: string; toDate: string };
  kpis: {
    todayPatients: number;
    totalRegisteredPatients: number;
    todayAppointments: number;
    todayCollections: number;
    totalOutstandingDue: number;
    doctorVisitCollections: number;
    todayExpenses: number;
    currentMonthRevenue: number;
    currentMonthNetIncome: number;
    pendingAppointments: number;
  };
  charts: {
    dailySeries: Array<{ date: string; fullDate: string; income: number; expense: number }>;
    monthlySeries: Array<{ month: string; revenue: number; expense: number; net: number }>;
    branchPerformance: Array<{ branchId: number; branchName: string; revenue: number }>;
    doctorPerformance: Array<{ doctorId: number; doctorName: string; visits: number; collected: number }>;
  };
}

export default function DashboardPage() {
  const { selectedBranchId } = useApp();
  const { t, lang } = useI18n();
  const [range, setRange] = useState<'today' | 'yesterday' | 'week' | 'month' | 'custom'>('today');
  const [fromDate, setFromDate] = useState(dhakaTodayClient());
  const [toDate, setToDate] = useState(dhakaTodayClient());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range });
      if (selectedBranchId !== 'all') qs.set('branchId', selectedBranchId);
      if (range === 'custom') {
        qs.set('fromDate', fromDate);
        qs.set('toDate', toDate);
      }
      const res = await apiRequest<DashboardData>(`/api/dashboard?${qs.toString()}`);
      setData(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [range, selectedBranchId, fromDate, toDate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.kpis;

  const statItems = [
    { label: t('todayPatients'), value: String(kpis?.todayPatients ?? 0), accent: 'text-slate-900 dark:text-white' },
    {
      label: t('totalPatients'),
      value: String(kpis?.totalRegisteredPatients ?? 0),
      accent: 'text-slate-900 dark:text-white',
    },
    {
      label: t('todayAppointments'),
      value: String(kpis?.todayAppointments ?? 0),
      accent: 'text-sky-700 dark:text-sky-400',
    },
    {
      label: t('pendingAppointments'),
      value: String(kpis?.pendingAppointments ?? 0),
      accent: 'text-amber-700 dark:text-amber-400',
    },
    {
      label: t('todayCollections'),
      value: formatBDT(kpis?.todayCollections ?? 0),
      accent: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      label: t('outstandingDue'),
      value: formatBDT(kpis?.totalOutstandingDue ?? 0),
      accent: 'text-red-700 dark:text-red-400',
    },
    {
      label: t('doctorVisitCollections'),
      value: formatBDT(kpis?.doctorVisitCollections ?? 0),
      accent: 'text-teal-700 dark:text-teal-400',
    },
    {
      label: t('todayExpenses'),
      value: formatBDT(kpis?.todayExpenses ?? 0),
      accent: 'text-slate-900 dark:text-white',
    },
    {
      label: t('monthRevenue'),
      value: formatBDT(kpis?.currentMonthRevenue ?? 0),
      accent: 'text-sky-700 dark:text-sky-400',
    },
    {
      label: t('monthNetIncome'),
      value: formatBDT(kpis?.currentMonthNetIncome ?? 0),
      accent:
        (kpis?.currentMonthNetIncome ?? 0) >= 0
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Range Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('dashboard')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
            {data ? `${data.period.fromDate} → ${data.period.toDate}` : dhakaTodayClient()} · Asia/Dhaka (BDT ৳)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            {(
              [
                ['today', t('today')],
                ['yesterday', t('yesterday')],
                ['week', t('thisWeek')],
                ['month', t('thisMonth')],
                ['custom', t('customRange')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRange(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  range === val
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
              />
            </div>
          )}

          <button
            type="button"
            onClick={loadDashboard}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Fast Reception Action Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          to="/erp/patients/new"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition-colors"
        >
          <UserPlus className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
          <span className="text-sm font-medium truncate">{t('addPatient')}</span>
        </Link>
        <Link
          to="/erp/appointments"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition-colors"
        >
          <CalendarPlus className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <span className="text-sm font-medium truncate">{t('appointments')}</span>
        </Link>
        <Link
          to="/erp/billing"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition-colors"
        >
          <Receipt className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="text-sm font-medium truncate">{t('billing')}</span>
        </Link>
        <Link
          to="/erp/doctor-visits"
          className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition-colors"
        >
          <Stethoscope className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
          <span className="text-sm font-medium truncate">{t('doctorVisits')}</span>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* 10 Real-DB KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {statItems.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5"
          >
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{item.label}</div>
            {loading && !data ? (
              <div className="h-7 w-24 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            ) : (
              <div className={`text-xl font-bold font-mono tabular-nums ${item.accent}`}>{item.value}</div>
            )}
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Daily Collection & Income vs Expense */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'দৈনিক আদায় বনাম ব্যয় (গত ১৪ দিন)' : 'Daily Collections vs Expenses (14 Days)'}
            </h2>
            <p className="text-xs text-slate-500">Live accounting ledger in BDT (৳)</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.charts.dailySeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="income" name="Income (৳)" stroke="#0369a1" fill="#0369a1" fillOpacity={0.14} />
                <Area type="monotone" dataKey="expense" name="Expense (৳)" stroke="#dc2626" fill="#dc2626" fillOpacity={0.1} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Monthly Revenue Trend */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'মাসিক আয় ও নিট মুনাফা' : 'Monthly Revenue & Net Income'}
            </h2>
            <p className="text-xs text-slate-500">Consolidated monthly performance</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts.monthlySeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="revenue" name="Revenue (৳)" fill="#0284c7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expense (৳)" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="net" name="Net Income (৳)" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Branch Performance */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'শাখা-ভিত্তিক আয়' : 'Branch-wise Revenue Performance'}
            </h2>
            <p className="text-xs text-slate-500">Total valid collections per branch</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts.branchPerformance ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="branchName" width={120} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Revenue (৳)" fill="#0369a1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Doctor-wise Collection */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'ডাক্তার-ভিত্তিক ভিজিট আদায়' : 'Doctor-wise Visit Collections'}
            </h2>
            <p className="text-xs text-slate-500">Actual received doctor visit fees</p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts.doctorPerformance ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="doctorName" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="collected" name="Collected (৳)" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
