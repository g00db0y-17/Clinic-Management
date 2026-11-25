import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Wallet, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT, PAYMENT_METHODS, dhakaTodayClient } from '../../lib/utils';
import PrintModal from '../../components/PrintModal';

interface InvoiceRow {
  id: number;
  invoiceNumber: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  patientCode: string;
  patientName: string;
  patientMobile: string;
  invoiceDate: string;
  totalAmount: string;
  discountAmount: string;
  finalAmount: string;
  paidAmount: string;
  dueAmount: string;
  status: string;
  items: Array<{ id: number; itemType: string; description: string; quantity: number; unitPrice: string; totalPrice: string }>;
  payments: Array<{ id: number; receiptNumber: string; amount: string; paymentMethod: string; paymentDate: string; status: string }>;
}

export default function BillingPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [patients, setPatients] = useState<Array<{ id: number; patientCode: string; fullName: string; mobile: string }>>([]);
  const [onlyDue, setOnlyDue] = useState(false);

  // Create invoice state
  const [patientId, setPatientId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(dhakaTodayClient());
  const [discountAmount, setDiscountAmount] = useState('0');
  const [initialPayment, setInitialPayment] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ itemType: 'TREATMENT', description: 'Clinical Procedure / Treatment', quantity: 1, unitPrice: 5000 }]);
  const [saving, setSaving] = useState(false);

  // Due collection modal state
  const [collectInv, setCollectInv] = useState<InvoiceRow | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState('Cash');
  const [collectRef, setCollectRef] = useState('');

  // Print receipt
  const [printInv, setPrintInv] = useState<InvoiceRow | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId !== 'all') qs.set('branchId', selectedBranchId);
      if (onlyDue) qs.set('onlyDue', 'true');
      const [invRes, pRes] = await Promise.all([
        apiRequest<{ invoices: InvoiceRow[] }>(`/api/invoices?${qs.toString()}`),
        apiRequest<{ patients: Array<{ id: number; patientCode: string; fullName: string; mobile: string }> }>('/api/patients?crossBranch=true'),
      ]);
      setInvoices(invRes.invoices);
      setPatients(pRes.patients);
    } catch {
      // handled
    }
  }, [selectedBranchId, onlyDue]);

  useEffect(() => {
    load();
  }, [load]);

  const totalBill = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
  const disc = Math.min(totalBill, Math.max(0, Number(discountAmount) || 0));
  const finalBill = Math.max(0, totalBill - disc);
  const paidNow = Math.min(finalBill, Math.max(0, Number(initialPayment) || 0));
  const remainingDue = Math.max(0, finalBill - paidNow);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) {
      toast('Select a patient.', 'error');
      return;
    }
    setSaving(true);
    try {
      const branchId = selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;
      await apiRequest('/api/invoices', {
        method: 'POST',
        body: {
          patientId: Number(patientId),
          branchId,
          invoiceDate,
          discountAmount: disc,
          initialPayment: paidNow,
          paymentMethod,
          notes: notes || null,
          items,
        },
      });
      toast('Invoice created and ledger updated.');
      setPatientId('');
      setDiscountAmount('0');
      setInitialPayment('0');
      setNotes('');
      setItems([{ itemType: 'TREATMENT', description: 'Clinical Procedure / Treatment', quantity: 1, unitPrice: 5000 }]);
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create invoice', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectInv) return;
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: {
          invoiceId: collectInv.id,
          amount: Number(collectAmount),
          paymentMethod: collectMethod,
          reference: collectRef || null,
        },
      });
      toast('Partial / due payment collected and receipt issued.');
      setCollectInv(null);
      setCollectAmount('');
      setCollectRef('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Payment collection failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('billing')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Final Bill = Total Bill − Discount · Remaining Due = Final Bill − Total Valid Payments. Supports multiple
            partial payments.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer">
          <input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} className="rounded" />
          <span>Show Outstanding Dues Only</span>
        </label>
      </div>

      {/* Create Invoice Form */}
      <form
        onSubmit={handleCreateInvoice}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Create New Patient Invoice</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Patient *</label>
            <select
              required
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.patientCode} — {p.fullName} ({p.mobile})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Invoice Date</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
        </div>

        {/* Line Items */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Billable Items</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [...prev, { itemType: 'MEDICINE', description: '', quantity: 1, unitPrice: 0 }])
              }
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Line Item
            </button>
          </div>
          {items.map((it, idx) => (
            <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
              <select
                value={it.itemType}
                onChange={(e) =>
                  setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, itemType: e.target.value } : r)))
                }
                className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="TREATMENT">Treatment</option>
                <option value="PROCEDURE">Procedure</option>
                <option value="MEDICINE">Medicine</option>
                <option value="OTHER">Other</option>
              </select>
              <input
                type="text"
                required
                placeholder="Description *"
                value={it.description}
                onChange={(e) =>
                  setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)))
                }
                className="sm:col-span-5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                min={1}
                value={it.quantity}
                onChange={(e) =>
                  setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: Number(e.target.value) || 1 } : r)))
                }
                className="sm:col-span-1 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={it.unitPrice}
                onChange={(e) =>
                  setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unitPrice: Number(e.target.value) || 0 } : r)))
                }
                className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              />
              <div className="sm:col-span-2 flex items-center justify-between pl-2">
                <span className="font-mono text-xs font-semibold">
                  {formatBDT((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0))}
                </span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-red-600"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Live Calculation Bar */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 items-end">
          <div>
            <label className="block text-xs text-slate-500 mb-1">Discount (৳)</label>
            <input
              type="number"
              min={0}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">First Payment (৳)</label>
            <input
              type="number"
              min={0}
              value={initialPayment}
              onChange={(e) => setInitialPayment(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">{t('paymentMethod')}</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs space-y-0.5 font-mono">
            <div>Total: {formatBDT(totalBill)} · Final: <strong>{formatBDT(finalBill)}</strong></div>
            <div className="text-red-700 dark:text-red-400 font-semibold">Remaining Due: {formatBDT(remainingDue)}</div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            {saving ? 'Issuing...' : 'Issue Invoice'}
          </button>
        </div>
      </form>

      {/* Invoices Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4 text-right">Total / Disc</th>
                <th className="py-3 px-4 text-right">Final Bill</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs font-bold text-sky-700 dark:text-sky-400">{inv.invoiceNumber}</div>
                    <div className="text-[11px] font-mono text-slate-500">{inv.invoiceDate} · {inv.branchName}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium">{inv.patientName}</div>
                    <div className="text-xs font-mono text-slate-500">{inv.patientCode} · {inv.patientMobile}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs">
                    <div>{formatBDT(inv.totalAmount)}</div>
                    <div className="text-slate-500">−{formatBDT(inv.discountAmount)}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold">{formatBDT(inv.finalAmount)}</td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {formatBDT(inv.paidAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-red-700 dark:text-red-400">
                    {formatBDT(inv.dueAmount)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">{inv.status}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    {Number(inv.dueAmount) > 0 && inv.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCollectInv(inv);
                          setCollectAmount(inv.dueAmount);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Collect Due</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPrintInv(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    No invoices recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collect Partial / Due Payment Modal */}
      {collectInv && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCollectDue}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4"
          >
            <h3 className="font-bold text-base">Collect Payment — {collectInv.invoiceNumber}</h3>
            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 font-mono">
              <div>Patient: {collectInv.patientName}</div>
              <div>Final Bill: {formatBDT(collectInv.finalAmount)} · Paid: {formatBDT(collectInv.paidAmount)}</div>
              <div className="text-red-700 dark:text-red-400 font-semibold">
                Remaining Due: {formatBDT(collectInv.dueAmount)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Amount to Collect (৳) *</label>
              <input
                type="number"
                required
                min={1}
                max={Number(collectInv.dueAmount)}
                step="0.01"
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('paymentMethod')}</label>
              <select
                value={collectMethod}
                onChange={(e) => setCollectMethod(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Transaction Reference (Optional)</label>
              <input
                type="text"
                placeholder="bKash TrxID / Bank Ref"
                value={collectRef}
                onChange={(e) => setCollectRef(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCollectInv(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                Confirm Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Money Receipt */}
      {printInv && (
        <PrintModal title={`Money Receipt — ${printInv.invoiceNumber}`} onClose={() => setPrintInv(null)}>
          {() => (
            <div className="space-y-4">
              <div className="border-b-2 border-slate-900 pb-3 flex justify-between">
                <div>
                  <div className="font-bold text-lg">ClinicOS Specialized Healthcare</div>
                  <div className="text-xs">{printInv.branchName} · {printInv.branchAddress}</div>
                  <div className="text-xs font-mono">{printInv.branchPhone}</div>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="font-bold text-sm">MONEY RECEIPT / LEDGER</div>
                  <div>{printInv.invoiceNumber}</div>
                  <div>Date: {printInv.invoiceDate}</div>
                </div>
              </div>
              <div className="text-xs grid grid-cols-2 gap-2">
                <div><strong>Patient:</strong> {printInv.patientName} ({printInv.patientCode})</div>
                <div className="text-right font-mono"><strong>Mobile:</strong> {printInv.patientMobile}</div>
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th className="py-1.5">Description</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {printInv.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-1.5">{it.description}</td>
                      <td className="py-1.5 text-right font-mono">{it.quantity}</td>
                      <td className="py-1.5 text-right font-mono">{formatBDT(it.totalPrice)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t border-slate-300 pt-2 text-xs font-mono space-y-1 text-right">
                <div>Total Bill: {formatBDT(printInv.totalAmount)}</div>
                <div>Discount: −{formatBDT(printInv.discountAmount)}</div>
                <div className="font-bold">Final Payable: {formatBDT(printInv.finalAmount)}</div>
                <div>Total Paid: {formatBDT(printInv.paidAmount)}</div>
                <div className="font-bold">Remaining Due: {formatBDT(printInv.dueAmount)}</div>
              </div>
              {printInv.payments.length > 0 && (
                <div className="border-t border-slate-200 pt-3">
                  <div className="text-xs font-semibold mb-1">Payment History</div>
                  {printInv.payments.map((pay) => (
                    <div key={pay.id} className="flex justify-between text-[11px] font-mono">
                      <span>{pay.receiptNumber} · {pay.paymentDate} ({pay.paymentMethod}) [{pay.status}]</span>
                      <span>{formatBDT(pay.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
