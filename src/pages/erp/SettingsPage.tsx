import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, Monitor, Save } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { downloadJSON } from '../../lib/export';
import { dhakaTodayClient } from '../../lib/utils';

interface ClinicProfileSetting {
  clinicName: string;
  clinicNameBn: string;
  tagline: string;
  defaultDoctorVisitFee: number;
  currency: string;
  currencySymbol: string;
  timezone: string;
  printHeaderNote: string;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
}

const DEFAULT_PROFILE: ClinicProfileSetting = {
  clinicName: 'ClinicOS Specialized Healthcare',
  clinicNameBn: 'ক্লিনিকওএস স্পেশালাইজড হেলথকেয়ার',
  tagline: 'Multi-Branch Colorectal & Outpatient Care',
  defaultDoctorVisitFee: 600,
  currency: 'BDT',
  currencySymbol: '৳',
  timezone: 'Asia/Dhaka',
  printHeaderNote: 'Clinician-approved outpatient records & transparent billing.',
  smsEnabled: false,
  whatsappEnabled: false,
};

export default function SettingsPage() {
  const { hasPermission, toast } = useApp();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<ClinicProfileSetting>(DEFAULT_PROFILE);
  const [exporting, setExporting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => apiRequest<{ settings: Record<string, unknown> }>('/api/settings'),
  });

  useEffect(() => {
    const profile = data?.settings?.clinic_profile as Partial<ClinicProfileSetting> | undefined;
    if (profile) {
      setForm({ ...DEFAULT_PROFILE, ...profile });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          settingKey: 'clinic_profile',
          valueJson: form,
        }),
      }),
    onSuccess: () => {
      toast('System settings saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['system-settings'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const handleBackupExport = async () => {
    try {
      setExporting(true);
      const snapshot = await apiRequest<Record<string, unknown>>('/api/admin/backup-export');
      downloadJSON(`clinicos-backup-${dhakaTodayClient()}`, snapshot);
      toast('Full clinic backup JSON exported.', 'success');
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Backup export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('settings')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Global clinic branding, billing defaults, print headers, logical backup export, and Windows desktop packaging details.
        </p>
      </div>

      {/* Clinic Configuration Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Clinic Profile & Operational Defaults
          </h2>
          <button
            type="submit"
            disabled={saveMutation.isPending || isLoading}
            className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saveMutation.isPending ? 'Saving...' : t('save')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Clinic Name (English)
            </label>
            <input
              type="text"
              required
              value={form.clinicName}
              onChange={(e) => setForm({ ...form, clinicName: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Clinic Name (Bangla)
            </label>
            <input
              type="text"
              required
              value={form.clinicNameBn}
              onChange={(e) => setForm({ ...form, clinicNameBn: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Clinic Tagline
          </label>
          <input
            type="text"
            value={form.tagline}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Default Doctor Visit Fee (BDT)
            </label>
            <input
              type="number"
              min="0"
              value={form.defaultDoctorVisitFee}
              onChange={(e) => setForm({ ...form, defaultDoctorVisitFee: Number(e.target.value) })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Currency
            </label>
            <input
              type="text"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Timezone
            </label>
            <input
              type="text"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Receipt & Prescription Print Header Note
          </label>
          <textarea
            rows={2}
            value={form.printHeaderNote}
            onChange={(e) => setForm({ ...form, printHeaderNote: e.target.value })}
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.smsEnabled}
              onChange={(e) => setForm({ ...form, smsEnabled: e.target.checked })}
              className="rounded border-slate-300 text-sky-700 focus:ring-sky-600"
            />
            <span>Enable SMS appointment & due notifications</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.whatsappEnabled}
              onChange={(e) => setForm({ ...form, whatsappEnabled: e.target.checked })}
              className="rounded border-slate-300 text-sky-700 focus:ring-sky-600"
            />
            <span>Enable WhatsApp reminders & confirmations</span>
          </label>
        </div>
      </form>

      {/* Backup & Desktop Packaging Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {hasPermission('branches:manage') && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <Database className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <span>Logical Data Snapshot Export</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Download an audited JSON export of branches, patients, appointments, invoices, payments, doctor visits, ledger entries, and inventory across the centralized PostgreSQL database.
              </p>
            </div>
            <button
              type="button"
              onClick={handleBackupExport}
              disabled={exporting}
              className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{exporting ? 'Exporting Snapshot...' : 'Download JSON Backup'}</span>
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Monitor className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <span>Windows Desktop (.exe) Client</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              ClinicOS ERP includes Electron packaging (`electron/main.cjs`, `electron-builder.yml`) for Windows NSIS `.exe` deployment. Both web and Windows desktop apps connect to this exact centralized API and database.
            </p>
          </div>
          <div className="text-xs font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-300">
            CLINICOS_BACKEND_URL=https://your-clinic-domain
          </div>
        </div>
      </div>
    </div>
  );
}
