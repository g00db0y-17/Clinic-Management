import React, { useEffect, useState, useCallback } from 'react';
import { Plus, HandCoins } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT, dhakaTodayClient, PAYMENT_METHODS } from '../../lib/utils';

interface DoctorRow {
  id: number;
  branchId: number;
  branchName: string;
  name: string;
  nameBn?: string | null;
  specialization: string;
  qualification: string;
  bmdcNumber?: string | null;
  phone: string;
  defaultVisitFee: string;
  compensationModel: string;
  compensationValue: string;
  visitCount: number;
  totalCollected: number;
  totalPayable: number;
  totalClinicRetained: number;
  totalSettled: number;
  outstandingSettlement: number;
}

export default function DoctorsPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [settlements, setSettlements] = useState<
    Array<{
      id: number;
      settlementCode: string;
      doctorName: string;
      branchName: string;
      periodStart: string;
      periodEnd: string;
      amountPaid: string;
      paymentMethod: string;
      paymentDate: string;
    }>
  >([]);

  // New doctor form
  const [name, setName] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');
  const [bmdcNumber, setBmdcNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState('');
  const [defaultVisitFee, setDefaultVisitFee] = useState('600');
  const [compensationModel, setCompensationModel] = useState('FIXED_PER_VISIT');
  const [compensationValue, setCompensationValue] = useState('400');

  // Settlement modal
  const [settleDoc, setSettleDoc] = useState<DoctorRow | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [periodStart, setPeriodStart] = useState(dhakaTodayClient().slice(0, 8) + '01');
  const [periodEnd, setPeriodEnd] = useState(dhakaTodayClient());
  const [settleMethod, setSettleMethod] = useState('Bank Transfer');

  const load = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const [dRes, sRes] = await Promise.all([
        apiRequest<{ doctors: DoctorRow[] }>(`/api/doctors${qs}`),
        apiRequest<{ settlements: typeof settlements }>(`/api/doctor-settlements${qs}`),
      ]);
      setDoctors(dRes.doctors);
      setSettlements(sRes.settlements);
      if (!branchId && branches.length > 0) setBranchId(String(branches[0].id));
    } catch {
      // handled
    }
  }, [selectedBranchId, branches, branchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/doctors', {
        method: 'POST',
        body: {
          branchId: Number(branchId || branches[0]?.id || 1),
          name,
          specialization,
          qualification,
          bmdcNumber: bmdcNumber || null,
          phone,
          defaultVisitFee: Number(defaultVisitFee) || 600,
          compensationModel,
          compensationValue: Number(compensationValue) || 0,
        },
      });
      toast('Doctor added with compensation agreement.');
      setName('');
      setSpecialization('');
      setQualification('');
      setBmdcNumber('');
      setPhone('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to add doctor', 'error');
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleDoc) return;
    try {
      await apiRequest('/api/doctor-settlements', {
        method: 'POST',
        body: {
          doctorId: settleDoc.id,
          branchId: settleDoc.branchId,
          periodStart,
          periodEnd,
          amountPaid: Number(settleAmount),
          paymentMethod: settleMethod,
        },
      });
      toast('Doctor settlement paid and recorded in Expense ledger.');
      setSettleDoc(null);
      setSettleAmount('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Settlement failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('doctors')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage doctors, configurable compensation models (Fixed per visit / Percentage / Monthly Salary / Custom), and
          outstanding doctor settlements.
        </p>
      </div>

      {/* Add Doctor Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold">Add Consulting Doctor</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Doctor Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Specialization *"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Qualification (e.g. MBBS, FCPS) *"
            value={qualification}
            onChange={(e) => setQualification(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <input
            type="tel"
            required
            placeholder="Mobile *"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            {branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            placeholder="Default Fee (৳600)"
            value={defaultVisitFee}
            onChange={(e) => setDefaultVisitFee(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <select
            value={compensationModel}
            onChange={(e) => setCompensationModel(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="FIXED_PER_VISIT">Fixed Per Visit (৳)</option>
            <option value="PERCENTAGE">Percentage of Received (%)</option>
            <option value="MONTHLY_SALARY">Fixed Monthly Salary</option>
            <option value="CUSTOM">Custom Per Visit (৳)</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              placeholder="Value"
              value={compensationValue}
              onChange={(e) => setCompensationValue(e.target.value)}
              className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
            />
            <button
              type="submit"
              className="flex-1 h-9 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>
      </form>

      {/* Doctor Revenue & Settlement Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Branch & Model</th>
                <th className="py-3 px-4 text-right">Visits</th>
                <th className="py-3 px-4 text-right">Collected</th>
                <th className="py-3 px-4 text-right">Doctor Payable</th>
                <th className="py-3 px-4 text-right">Clinic Retained</th>
                <th className="py-3 px-4 text-right">Outstanding</th>
                <th className="py-3 px-4 text-right">Settlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {doctors.map((d) => (
                <tr key={d.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 dark:text-white">{d.name}</div>
                    <div className="text-xs text-slate-500">
                      {d.specialization} · {d.qualification}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div>{d.branchName} · Fee {formatBDT(d.defaultVisitFee)}</div>
                    <div className="text-slate-500 font-mono">
                      {d.compensationModel} ({d.compensationModel === 'PERCENTAGE' ? `${d.compensationValue}%` : formatBDT(d.compensationValue)})
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono">{d.visitCount}</td>
                  <td className="py-3 px-4 text-right font-mono">{formatBDT(d.totalCollected)}</td>
                  <td className="py-3 px-4 text-right font-mono text-sky-700 dark:text-sky-400">
                    {formatBDT(d.totalPayable)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-teal-700 dark:text-teal-400">
                    {formatBDT(d.totalClinicRetained)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                    {formatBDT(d.outstandingSettlement)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSettleDoc(d);
                        setSettleAmount(String(d.outstandingSettlement > 0 ? d.outstandingSettlement : 0));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                    >
                      <HandCoins className="w-3.5 h-3.5" />
                      <span>Settle</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settlement History */}
      {settlements.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="font-semibold text-sm mb-3">Recent Doctor Settlements</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {settlements.map((s) => (
              <div key={s.id} className="py-2.5 flex justify-between">
                <div>
                  <span className="font-mono font-bold mr-2">{s.settlementCode}</span>
                  <span className="font-medium">{s.doctorName}</span> ({s.branchName}) · {s.periodStart} to {s.periodEnd}
                </div>
                <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatBDT(s.amountPaid)} ({s.paymentMethod})
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {settleDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSettle}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4"
          >
            <h3 className="font-bold text-base">Record Settlement — {settleDoc.name}</h3>
            <p className="text-xs text-slate-500">
              Outstanding payable: <strong className="font-mono">{formatBDT(settleDoc.outstandingSettlement)}</strong>.
              Paying this settlement automatically logs a Doctor Payment expense entry.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Period Start</label>
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Period End</label>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Amount Paid (৳) *</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={settleAmount}
                onChange={(e) => setSettleAmount(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Payment Method</label>
              <select
                value={settleMethod}
                onChange={(e) => setSettleMethod(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettleDoc(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold"
              >
                Confirm Settlement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
