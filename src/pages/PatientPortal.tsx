import React, { useState } from 'react';
import { ShieldCheck, Search, XCircle } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useI18n } from '../lib/i18n';
import { formatBDT } from '../lib/utils';

interface PortalResponse {
  appointments: Array<{
    id: number;
    appointmentCode: string;
    patientName: string;
    appointmentDate: string;
    timeSlot: string;
    serialNumber: string;
    status: string;
    branchName: string;
    branchNameBn: string;
    branchPhone: string;
    branchAddress: string;
    doctorName?: string | null;
  }>;
  dueSummary: {
    patientCode: string;
    fullName: string;
    totalFinalBilled: number;
    totalPaid: number;
    totalDue: number;
    invoices: Array<{
      invoiceNumber: string;
      invoiceDate: string;
      finalAmount: string;
      paidAmount: string;
      dueAmount: string;
      status: string;
    }>;
  } | null;
}

export default function PatientPortal() {
  const { lang, toggleLang, t } = useI18n();
  const [mobile, setMobile] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PortalResponse | null>(null);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCancelMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/public/portal/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, verificationCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Verification failed.');
        setData(null);
      } else {
        setData(json);
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = async (appointmentCode: string) => {
    setError(null);
    try {
      const res = await fetch('/api/public/portal/cancel-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, appointmentCode, reason: 'Patient requested cancellation online' }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Cancellation failed.');
      } else {
        setCancelMsg(`Appointment ${appointmentCode} has been cancelled.`);
        // Refresh portal view
        const refreshed = await fetch('/api/public/portal/lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobile, verificationCode }),
        });
        if (refreshed.ok) setData(await refreshed.json());
      }
    } catch {
      setError('Failed to submit cancellation.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('patientPortal')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {lang === 'bn'
                ? 'আপনার মোবাইল নম্বর এবং সিরিয়াল টোকেন অথবা পেশেন্ট আইডি দিয়ে তথ্য যাচাই করুন।'
                : 'Verify your identity using your mobile number together with your serial token, booking code, or Patient ID.'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLang}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>
        </div>

        <form
          onSubmit={handleLookup}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-xs text-teal-700 dark:text-teal-400 font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'গোপনীয়তা সুরক্ষিত: দুটি তথ্য মিললে কেবল আপনার ব্যক্তিগত রেকর্ড প্রদর্শিত হবে।'
                : 'Privacy protected: Two-factor record match required; other patients are never exposed.'}
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {t('mobileNumber')} *
              </label>
              <input
                type="tel"
                required
                placeholder="017XXXXXXXX"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'bn' ? 'সিরিয়াল / বুকিং / পেশেন্ট আইডি *' : 'Serial Token / Booking or Patient ID *'}
              </label>
              <input
                type="text"
                required
                placeholder="#4821 or PAT-..."
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-10 px-5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              <span>{loading ? 'Verifying...' : lang === 'bn' ? 'তথ্য দেখুন' : 'Verify & View'}</span>
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {cancelMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200">
              {cancelMsg}
            </div>
          )}
        </form>

        {data && (
          <div className="space-y-6">
            {/* Appointments */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-semibold text-base text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'আপনার অ্যাপয়েন্টমেন্ট ও সিরিয়াল টোকেন' : 'Your Appointments & Serial Tokens'}
                </h2>
              </div>
              {data.appointments.length === 0 ? (
                <div className="p-6 text-sm text-slate-500">No appointments found.</div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.appointments.map((apt) => (
                    <div key={apt.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="text-xl font-bold font-mono text-sky-700 dark:text-sky-400">
                            {apt.serialNumber}
                          </span>
                          <span className="text-xs font-mono text-slate-500">{apt.appointmentCode}</span>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            · {apt.status}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-900 dark:text-white">
                          {apt.patientName} — {lang === 'bn' ? apt.branchNameBn : apt.branchName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{apt.appointmentDate}</span> · {apt.timeSlot} ·{' '}
                          {apt.doctorName || 'Assigned Doctor'} · {apt.branchPhone}
                        </div>
                      </div>
                      {apt.status !== 'CANCELLED' && apt.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => handleCancel(apt.appointmentCode)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap self-start sm:self-center"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'বাতিল অনুরোধ' : 'Cancel Booking'}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Payment Due Summary */}
            {data.dueSummary && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-base text-slate-900 dark:text-white">
                      {lang === 'bn' ? 'বিল ও বকেয়া সারসংক্ষেপ' : 'Verified Billing & Due Summary'}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono">
                      {data.dueSummary.patientCode} · {data.dueSummary.fullName}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">{t('due')}</div>
                    <div className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {formatBDT(data.dueSummary.totalDue)}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                        <th className="py-2 pr-4">Invoice</th>
                        <th className="py-2 pr-4">{t('date')}</th>
                        <th className="py-2 pr-4 text-right">Final Bill</th>
                        <th className="py-2 pr-4 text-right">{t('paid')}</th>
                        <th className="py-2 pr-4 text-right">{t('due')}</th>
                        <th className="py-2">{t('status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.dueSummary.invoices.map((inv) => (
                        <tr key={inv.invoiceNumber}>
                          <td className="py-2.5 pr-4 font-mono text-xs">{inv.invoiceNumber}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs">{inv.invoiceDate}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-right">
                            {formatBDT(inv.finalAmount)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-right text-emerald-700 dark:text-emerald-400">
                            {formatBDT(inv.paidAmount)}
                          </td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-right font-semibold">
                            {formatBDT(inv.dueAmount)}
                          </td>
                          <td className="py-2.5 text-xs font-medium">{inv.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
