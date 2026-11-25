import React, { useEffect, useState, useCallback } from 'react';
import { Printer, Plus } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT, PAYMENT_METHODS, dhakaTodayClient } from '../../lib/utils';
import PrintModal from '../../components/PrintModal';

interface VisitRow {
  id: number;
  visitCode: string;
  branchName: string;
  branchPhone: string;
  patientCode: string;
  patientName: string;
  doctorName: string;
  visitDate: string;
  defaultFee: string;
  actualReceived: string;
  discountAmount: string;
  doctorPayable: string;
  clinicRetained: string;
  paymentMethod: string;
  notes?: string | null;
}

export default function DoctorVisitsPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [summary, setSummary] = useState({
    totalPatientsSeen: 0,
    totalDefaultFees: 0,
    actualVisitCollection: 0,
    totalDiscounts: 0,
    totalDoctorPayable: 0,
    totalClinicRetained: 0,
  });
  const [patients, setPatients] = useState<Array<{ id: number; patientCode: string; fullName: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string; defaultVisitFee: string; branchId: number }>>([]);

  // Visit entry form (Default ৳600, editable actual received)
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitDate, setVisitDate] = useState(dhakaTodayClient());
  const [defaultFee, setDefaultFee] = useState('600');
  const [actualReceived, setActualReceived] = useState('600');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [printVisit, setPrintVisit] = useState<VisitRow | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const [vRes, pRes, dRes] = await Promise.all([
        apiRequest<{ visits: VisitRow[]; summary: typeof summary }>(`/api/doctor-visits${qs}`),
        apiRequest<{ patients: Array<{ id: number; patientCode: string; fullName: string }> }>('/api/patients?crossBranch=true'),
        apiRequest<{ doctors: Array<{ id: number; name: string; defaultVisitFee: string; branchId: number }> }>(`/api/doctors${qs}`),
      ]);
      setVisits(vRes.visits);
      setSummary(vRes.summary);
      setPatients(pRes.patients);
      setDoctors(dRes.doctors);
      if (!doctorId && dRes.doctors.length > 0) {
        setDoctorId(String(dRes.doctors[0].id));
        const fee = String(Number(dRes.doctors[0].defaultVisitFee) || 600);
        setDefaultFee(fee);
        setActualReceived(fee);
      }
    } catch {
      // handled
    }
  }, [selectedBranchId, doctorId]);

  useEffect(() => {
    load();
  }, [load]);

  const discountPreview = Math.max(0, (Number(defaultFee) || 0) - (Number(actualReceived) || 0));

  const handleDoctorChange = (idStr: string) => {
    setDoctorId(idStr);
    const doc = doctors.find((d) => String(d.id) === idStr);
    if (doc) {
      const fee = String(Number(doc.defaultVisitFee) || 600);
      setDefaultFee(fee);
      setActualReceived(fee);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !doctorId) return;
    setSaving(true);
    try {
      const branchId = selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;
      await apiRequest('/api/doctor-visits', {
        method: 'POST',
        body: {
          patientId: Number(patientId),
          doctorId: Number(doctorId),
          branchId,
          visitDate,
          defaultFee: Number(defaultFee) || 600,
          actualReceived: Number(actualReceived) || 0,
          paymentMethod,
          notes: notes || null,
        },
      });
      toast('Doctor visit fee recorded and revenue split updated.');
      setPatientId('');
      setActualReceived(defaultFee);
      setNotes('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to record visit', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('doctorVisits')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Default doctor visit fee is ৳600, editable per patient. Automatically separates Doctor Payable vs Clinic
          Retained share without double counting revenue.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          ['Patients Seen', String(summary.totalPatientsSeen)],
          ['Default Fees', formatBDT(summary.totalDefaultFees)],
          ['Actual Collected', formatBDT(summary.actualVisitCollection)],
          ['Total Discounts', formatBDT(summary.totalDiscounts)],
          ['Doctor Payable', formatBDT(summary.totalDoctorPayable)],
          ['Clinic Retained', formatBDT(summary.totalClinicRetained)],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="text-[11px] text-slate-500">{label}</div>
            <div className="text-base font-bold font-mono tabular-nums mt-0.5">{val}</div>
          </div>
        ))}
      </div>

      {/* Record Doctor Visit Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Record Doctor Consultation Fee</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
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
                  {p.patientCode} — {p.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Doctor *</label>
            <select
              required
              value={doctorId}
              onChange={(e) => handleDoctorChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {doctors.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name} (Default {formatBDT(d.defaultVisitFee)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Default Fee (৳)</label>
            <input
              type="number"
              min={0}
              value={defaultFee}
              onChange={(e) => setDefaultFee(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-sky-700 dark:text-sky-400 mb-1">
              Actual Received (৳) * — Editable
            </label>
            <input
              type="number"
              required
              min={0}
              value={actualReceived}
              onChange={(e) => setActualReceived(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-sky-400 dark:border-sky-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Visit Date</label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t('paymentMethod')}</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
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
            <label className="block text-xs font-medium text-slate-500 mb-1">Notes</label>
            <input
              type="text"
              placeholder="Discount approval / follow-up note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="text-xs font-mono">
              <div className="text-slate-500">Discount</div>
              <div className="font-bold text-amber-700 dark:text-amber-400">{formatBDT(discountPreview)}</div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Record Visit'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Visits Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Visit Code & Date</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Doctor & Branch</th>
                <th className="py-3 px-4 text-right">Default</th>
                <th className="py-3 px-4 text-right">Received</th>
                <th className="py-3 px-4 text-right">Discount</th>
                <th className="py-3 px-4 text-right">Doc / Clinic</th>
                <th className="py-3 px-4 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visits.map((v) => (
                <tr key={v.id}>
                  <td className="py-3 px-4 font-mono text-xs">
                    <div className="font-bold text-sky-700 dark:text-sky-400">{v.visitCode}</div>
                    <div className="text-slate-500">{v.visitDate}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium">{v.patientName}</div>
                    <div className="text-xs font-mono text-slate-500">{v.patientCode}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium">{v.doctorName}</div>
                    <div className="text-slate-500">{v.branchName} · {v.paymentMethod}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs">{formatBDT(v.defaultFee)}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                    {formatBDT(v.actualReceived)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-amber-700 dark:text-amber-400">
                    {formatBDT(v.discountAmount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs">
                    <div>{formatBDT(v.doctorPayable)}</div>
                    <div className="text-slate-500">{formatBDT(v.clinicRetained)}</div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setPrintVisit(v)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Slip</span>
                    </button>
                  </td>
                </tr>
              ))}
              {visits.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                    No doctor visit fees recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printVisit && (
        <PrintModal title={`Visit Receipt ${printVisit.visitCode}`} defaultThermal onClose={() => setPrintVisit(null)}>
          {() => (
            <div className="space-y-2 text-xs">
              <div className="text-center border-b border-dashed border-slate-400 pb-2">
                <div className="font-bold text-sm">ClinicOS Specialized Healthcare</div>
                <div>{printVisit.branchName}</div>
                <div>DOCTOR VISIT RECEIPT</div>
              </div>
              <div className="space-y-1">
                <div>Code: <strong>{printVisit.visitCode}</strong></div>
                <div>Date: {printVisit.visitDate}</div>
                <div>Patient: {printVisit.patientName} ({printVisit.patientCode})</div>
                <div>Doctor: {printVisit.doctorName}</div>
                <div>Standard Fee: {formatBDT(printVisit.defaultFee)}</div>
                <div>Discount: {formatBDT(printVisit.discountAmount)}</div>
                <div className="text-base font-bold pt-1">Received: {formatBDT(printVisit.actualReceived)}</div>
                <div>Method: {printVisit.paymentMethod}</div>
              </div>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
