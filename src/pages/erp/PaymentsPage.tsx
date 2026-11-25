import React, { useEffect, useState, useCallback } from 'react';
import { Printer, Ban, Download } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT } from '../../lib/utils';
import { exportToPDF } from '../../lib/export';
import PrintModal from '../../components/PrintModal';

interface PaymentRow {
  id: number;
  receiptNumber: string;
  invoiceNumber: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  patientCode: string;
  patientName: string;
  patientMobile: string;
  amount: string;
  paymentMethod: string;
  paymentDate: string;
  reference?: string | null;
  status: string;
  cancelledReason?: string | null;
}

export default function PaymentsPage() {
  const { selectedBranchId, hasPermission, toast } = useApp();
  const { t } = useI18n();
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [cancelTarget, setCancelTarget] = useState<PaymentRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [printPay, setPrintPay] = useState<PaymentRow | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const res = await apiRequest<{ payments: PaymentRow[] }>(`/api/payments${qs}`);
      setRows(res.payments);
    } catch {
      setRows([]);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    try {
      await apiRequest(`/api/payments/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: { reason: cancelReason },
      });
      toast('Payment cancelled with full audit trail; invoice due recalculated.');
      setCancelTarget(null);
      setCancelReason('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Cancellation failed', 'error');
    }
  };

  const validTotal = rows.filter((r) => r.status === 'VALID').reduce((s, r) => s + Number(r.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('payments')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable payment ledger. Valid collections total:{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {formatBDT(validTotal)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportToPDF(
              'payment-ledger',
              'ClinicOS ERP — Payment Collection Ledger',
              `Valid Total: ${formatBDT(validTotal)}`,
              rows.map((r) => ({
                Receipt: r.receiptNumber,
                Date: r.paymentDate,
                Invoice: r.invoiceNumber,
                Patient: r.patientName,
                Branch: r.branchName,
                Method: r.paymentMethod,
                Amount: r.amount,
                Status: r.status,
              }))
            )
          }
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t('exportPdf')}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Receipt</th>
                <th className="py-3 px-4">Patient & Invoice</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id} className={r.status === 'CANCELLED' ? 'opacity-60' : ''}>
                  <td className="py-3 px-4 font-mono text-xs">
                    <div className="font-bold text-sky-700 dark:text-sky-400">{r.receiptNumber}</div>
                    <div className="text-slate-500">{r.paymentDate}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium">{r.patientName}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {r.patientCode} · {r.invoiceNumber}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">{r.branchName}</td>
                  <td className="py-3 px-4 text-xs">
                    <div>{r.paymentMethod}</div>
                    {r.reference && <div className="font-mono text-[11px] text-slate-500">{r.reference}</div>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold">{formatBDT(r.amount)}</td>
                  <td className="py-3 px-4 text-xs">
                    <span
                      className={`font-semibold ${
                        r.status === 'VALID' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                      }`}
                    >
                      {r.status}
                    </span>
                    {r.cancelledReason && <div className="text-[11px] text-slate-500">{r.cancelledReason}</div>}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => setPrintPay(r)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Receipt</span>
                    </button>
                    {r.status === 'VALID' && hasPermission('payments:cancel') && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(r)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-slate-500">
                    No payment receipts recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCancel}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4"
          >
            <h3 className="font-bold text-base text-red-700 dark:text-red-400">
              Cancel Payment {cancelTarget.receiptNumber}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              This preserves the original transaction in the immutable audit ledger, excludes{' '}
              <span className="font-mono font-semibold">{formatBDT(cancelTarget.amount)}</span> from valid collections,
              and restores the remaining due on invoice {cancelTarget.invoiceNumber}.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Audit Cancellation Reason *</label>
              <input
                type="text"
                required
                minLength={3}
                placeholder="e.g. Duplicate bKash entry / patient refund"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold"
              >
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}

      {printPay && (
        <PrintModal title={`Receipt ${printPay.receiptNumber}`} defaultThermal onClose={() => setPrintPay(null)}>
          {() => (
            <div className="space-y-2 text-xs">
              <div className="text-center border-b border-dashed border-slate-400 pb-2">
                <div className="font-bold text-sm">ClinicOS Specialized Healthcare</div>
                <div>{printPay.branchName}</div>
                <div>{printPay.branchPhone}</div>
              </div>
              <div className="space-y-1 py-1">
                <div>Receipt: <strong>{printPay.receiptNumber}</strong></div>
                <div>Invoice: {printPay.invoiceNumber}</div>
                <div>Date: {printPay.paymentDate}</div>
                <div>Patient: {printPay.patientName} ({printPay.patientCode})</div>
                <div>Method: {printPay.paymentMethod}</div>
                <div className="text-base font-bold pt-1">Paid: {formatBDT(printPay.amount)}</div>
                <div>Status: {printPay.status}</div>
              </div>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
