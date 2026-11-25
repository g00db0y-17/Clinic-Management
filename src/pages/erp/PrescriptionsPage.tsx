import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Printer, Plus, Trash2, ShieldAlert, PackageCheck, Download } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { exportToPDF } from '../../lib/export';
import PrintModal from '../../components/PrintModal';

interface RxItemDraft {
  checked: boolean;
  medicineId: number | null;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  quantity: number;
}

interface PrescriptionRow {
  id: number;
  prescriptionCode: string;
  patientCode: string;
  patientName: string;
  patientMobile: string;
  patientAge?: number | null;
  patientGender: string;
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  doctorName: string;
  doctorQualification: string;
  doctorBmdc?: string | null;
  diseaseName?: string | null;
  status: string;
  clinicianNotes?: string | null;
  followUpDate?: string | null;
  createdAt: string;
  items: Array<{
    id: number;
    medicineName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string | null;
    quantity: number;
  }>;
}

export default function PrescriptionsPage() {
  const [searchParams] = useSearchParams();
  const { selectedBranchId, branches, hasPermission, toast } = useApp();
  const { t, lang } = useI18n();

  const [patients, setPatients] = useState<Array<{ id: number; patientCode: string; fullName: string; mobile: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string; branchId: number }>>([]);
  const [diseases, setDiseases] = useState<Array<{ id: number; name: string; nameBn: string }>>([]);
  const [templates, setTemplates] = useState<
    Array<{
      id: number;
      diseaseId: number;
      name: string;
      clinicalNotes?: string | null;
      items: Array<{
        medicineId: number | null;
        medicineName: string;
        dosage: string;
        frequency: string;
        duration: string;
        instructions?: string | null;
        defaultQuantity: number;
      }>;
    }>
  >([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRow[]>([]);

  const [patientId, setPatientId] = useState(searchParams.get('patientId') || '');
  const [doctorId, setDoctorId] = useState('');
  const [diseaseId, setDiseaseId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [clinicianNotes, setClinicianNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [approveNow, setApproveNow] = useState(false);
  const [draftItems, setDraftItems] = useState<RxItemDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [printRx, setPrintRx] = useState<PrescriptionRow | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const [pRes, docRes, disRes, tplRes, rxRes] = await Promise.all([
        apiRequest<{ patients: Array<{ id: number; patientCode: string; fullName: string; mobile: string }> }>('/api/patients?crossBranch=true'),
        apiRequest<{ doctors: Array<{ id: number; name: string; branchId: number }> }>(`/api/doctors${qs}`),
        apiRequest<{ diseases: Array<{ id: number; name: string; nameBn: string }> }>('/api/diseases'),
        apiRequest<{ templates: typeof templates }>('/api/medicine-templates'),
        apiRequest<{ prescriptions: PrescriptionRow[] }>(`/api/prescriptions${qs}`),
      ]);
      setPatients(pRes.patients);
      setDoctors(docRes.doctors);
      setDiseases(disRes.diseases);
      setTemplates(tplRes.templates);
      setPrescriptions(rxRes.prescriptions);
      if (!doctorId && docRes.doctors.length > 0) setDoctorId(String(docRes.doctors[0].id));
    } catch {
      // handled
    }
  }, [selectedBranchId, doctorId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const matchingTemplates = templates.filter((tpl) => String(tpl.diseaseId) === diseaseId);

  const applyTemplate = (tplIdStr: string) => {
    setTemplateId(tplIdStr);
    const found = templates.find((tpl) => String(tpl.id) === tplIdStr);
    if (!found) return;
    setDraftItems(
      found.items.map((it) => ({
        checked: true,
        medicineId: it.medicineId,
        medicineName: it.medicineName,
        dosage: it.dosage,
        frequency: it.frequency,
        duration: it.duration,
        instructions: it.instructions || '',
        quantity: it.defaultQuantity,
      }))
    );
    if (found.clinicalNotes && !clinicianNotes) {
      setClinicianNotes(found.clinicalNotes);
    }
  };

  const handleDiseaseChange = (newDisId: string) => {
    setDiseaseId(newDisId);
    const firstTpl = templates.find((tpl) => String(tpl.diseaseId) === newDisId);
    if (firstTpl) {
      applyTemplate(String(firstTpl.id));
    } else {
      setTemplateId('');
      setDraftItems([]);
    }
  };

  const addCustomMedicine = () => {
    setDraftItems((prev) => [
      ...prev,
      {
        checked: true,
        medicineId: null,
        medicineName: '',
        dosage: '1 Tablet',
        frequency: '1 + 0 + 1',
        duration: '7 Days',
        instructions: 'After meal',
        quantity: 14,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selected = draftItems.filter((i) => i.checked && i.medicineName.trim());
    if (!patientId || !doctorId || selected.length === 0) {
      toast('Select patient, doctor, and check at least one medicine.', 'error');
      return;
    }
    setSaving(true);
    try {
      const targetBranchId =
        selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;
      await apiRequest('/api/prescriptions', {
        method: 'POST',
        body: {
          patientId: Number(patientId),
          branchId: targetBranchId,
          doctorId: Number(doctorId),
          diseaseId: diseaseId ? Number(diseaseId) : null,
          templateId: templateId ? Number(templateId) : null,
          clinicianNotes: clinicianNotes || null,
          followUpDate: followUpDate || null,
          approveNow: approveNow && hasPermission('prescriptions:approve'),
          items: selected.map((s) => ({
            medicineId: s.medicineId,
            medicineName: s.medicineName,
            dosage: s.dosage,
            frequency: s.frequency,
            duration: s.duration,
            instructions: s.instructions || null,
            quantity: Number(s.quantity) || 1,
          })),
        },
      });
      toast(
        approveNow && hasPermission('prescriptions:approve')
          ? 'Prescription created and approved by clinician.'
          : 'Draft prescription submitted for clinician review & approval.'
      );
      setDraftItems([]);
      setClinicianNotes('');
      setDiseaseId('');
      setTemplateId('');
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create prescription', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (rxId: number) => {
    try {
      await apiRequest(`/api/prescriptions/${rxId}/approve`, { method: 'POST', body: {} });
      toast('Prescription approved by clinician.');
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleDispense = async (rxId: number) => {
    try {
      await apiRequest(`/api/prescriptions/${rxId}/dispense`, { method: 'POST', body: {} });
      toast('Prescription dispensed and branch stock updated.');
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Dispense failed', 'error');
    }
  };

  const downloadRxPdf = (rx: PrescriptionRow) => {
    exportToPDF(
      rx.prescriptionCode,
      `Prescription ${rx.prescriptionCode} (${rx.status})`,
      `Patient: ${rx.patientName} (${rx.patientCode}) | Doctor: ${rx.doctorName} | Branch: ${rx.branchName}`,
      rx.items.map((i) => ({
        Medicine: i.medicineName,
        Dosage: i.dosage,
        Frequency: i.frequency,
        Duration: i.duration,
        Quantity: i.quantity,
        Instructions: i.instructions || '',
      })),
      [
        `Clinician Notes: ${rx.clinicianNotes || 'None'}`,
        `Follow-up Date: ${rx.followUpDate || 'As advised'}`,
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('prescriptions')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Select a disease to load clinician-configured medicine templates, check required medicines, edit dosage, and
          route for clinician approval.
        </p>
      </div>

      {/* Clinical Safety Banner */}
      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t('clinicianApprovalNotice')}</span>
      </div>

      {/* Prescription Builder */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
      >
        <h2 className="text-sm font-semibold">Prepare Prescription from Smart Medicine Template</h2>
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
                  {p.patientCode} — {p.fullName} ({p.mobile})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Consulting Doctor *</label>
            <select
              required
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {doctors.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Select Disease (Loads Template)</label>
            <select
              value={diseaseId}
              onChange={(e) => handleDiseaseChange(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="">Choose disease...</option>
              {diseases.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {lang === 'bn' ? d.nameBn : d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Medicine Template</label>
            <select
              value={templateId}
              onChange={(e) => applyTemplate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="">Select template...</option>
              {matchingTemplates.map((tpl) => (
                <option key={tpl.id} value={String(tpl.id)}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Checkbox Medicine List */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Select Required Medicines (Checkboxes)
            </span>
            <button
              type="button"
              onClick={addCustomMedicine}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add Custom Medicine
            </button>
          </div>

          {draftItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
              Select a disease above to load its preconfigured medicine template, or click Add Custom Medicine.
            </div>
          ) : (
            <div className="space-y-2">
              {draftItems.map((item, idx) => (
                <div
                  key={idx}
                  className={`grid sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg border ${
                    item.checked
                      ? 'border-sky-200 dark:border-sky-900 bg-sky-50/40 dark:bg-sky-950/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-60'
                  }`}
                >
                  <div className="sm:col-span-4 flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, checked: e.target.checked } : x))
                        )
                      }
                      className="w-4 h-4 rounded border-slate-300 text-sky-700 shrink-0"
                    />
                    <input
                      type="text"
                      placeholder="Medicine name"
                      value={item.medicineName}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, medicineName: e.target.value } : x))
                        )
                      }
                      className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Dosage"
                    value={item.dosage}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))
                    }
                    className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="1+0+1"
                    value={item.frequency}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, frequency: e.target.value } : x))
                      )
                    }
                    className="sm:col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Duration"
                    value={item.duration}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, duration: e.target.value } : x)))
                    }
                    className="sm:col-span-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Instructions"
                    value={item.instructions}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, instructions: e.target.value } : x))
                      )
                    }
                    className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                        )
                      }
                      className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      aria-label="Remove medicine"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Clinician Notes & Advice</label>
            <input
              type="text"
              value={clinicianNotes}
              onChange={(e) => setClinicianNotes(e.target.value)}
              placeholder="Diet, hygiene, warning signs..."
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Next Follow-Up Date</label>
            <input
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          {hasPermission('prescriptions:approve') ? (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer">
              <input
                type="checkbox"
                checked={approveNow}
                onChange={(e) => setApproveNow(e.target.checked)}
                className="rounded text-emerald-700"
              />
              <span>Clinician Attestation: I have reviewed this patient and approve this final prescription.</span>
            </label>
          ) : (
            <span className="text-xs text-slate-500">
              Saved as Pending Approval until signed off by an authorized clinician.
            </span>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            {saving ? 'Saving...' : approveNow ? 'Approve & Issue Prescription' : 'Save Draft for Clinician Approval'}
          </button>
        </div>
      </form>

      {/* Prescription History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Prescription Registry ({prescriptions.length})
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {prescriptions.map((rx) => (
            <div key={rx.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono font-bold text-sky-700 dark:text-sky-400">{rx.prescriptionCode}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{rx.patientName}</span>
                  <span className="text-xs font-mono text-slate-500">({rx.patientCode})</span>
                  <span
                    className={`text-xs font-semibold ${
                      rx.status === 'APPROVED' || rx.status === 'DISPENSED'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    · {rx.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {rx.doctorName} · {rx.branchName} · {rx.diseaseName || 'General'} · {rx.items.length} medicines
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {rx.status === 'PENDING_APPROVAL' && hasPermission('prescriptions:approve') && (
                  <button
                    type="button"
                    onClick={() => handleApprove(rx.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                )}
                {rx.status === 'APPROVED' && hasPermission('inventory:manage') && (
                  <button
                    type="button"
                    onClick={() => handleDispense(rx.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40"
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Dispense Stock</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintRx(rx)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadRxPdf(rx)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          ))}
          {prescriptions.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500">No prescriptions issued yet.</div>
          )}
        </div>
      </div>

      {printRx && (
        <PrintModal title={`Prescription ${printRx.prescriptionCode}`} onClose={() => setPrintRx(null)}>
          {() => (
            <div className="space-y-4">
              <div className="border-b-2 border-slate-900 pb-3 flex justify-between items-start">
                <div>
                  <div className="font-bold text-lg">ClinicOS Specialized Healthcare</div>
                  <div className="text-xs text-slate-600">{printRx.branchName} — {printRx.branchAddress}</div>
                  <div className="text-xs font-mono text-slate-600">{printRx.branchPhone}</div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-bold text-sm">{printRx.doctorName}</div>
                  <div>{printRx.doctorQualification}</div>
                  {printRx.doctorBmdc && <div className="font-mono">BMDC: {printRx.doctorBmdc}</div>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs border-b border-slate-200 pb-3">
                <div><strong>Patient:</strong> {printRx.patientName} ({printRx.patientCode})</div>
                <div className="text-right font-mono"><strong>Rx:</strong> {printRx.prescriptionCode}</div>
                <div><strong>Age/Gender:</strong> {printRx.patientAge ?? '—'} / {printRx.patientGender}</div>
                <div className="text-right"><strong>Status:</strong> {printRx.status}</div>
              </div>

              <div>
                <div className="font-serif italic font-bold text-xl mb-2">Rx</div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-left">
                      <th className="py-1.5">Medicine</th>
                      <th className="py-1.5">Dosage</th>
                      <th className="py-1.5">Schedule</th>
                      <th className="py-1.5">Duration</th>
                      <th className="py-1.5">Instructions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {printRx.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2 font-semibold">{it.medicineName}</td>
                        <td className="py-2">{it.dosage}</td>
                        <td className="py-2 font-mono">{it.frequency}</td>
                        <td className="py-2">{it.duration}</td>
                        <td className="py-2">{it.instructions || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {printRx.clinicianNotes && (
                <div className="text-xs pt-2">
                  <strong>Advice:</strong> {printRx.clinicianNotes}
                </div>
              )}
              {printRx.followUpDate && (
                <div className="text-xs font-mono">
                  <strong>Next Follow-Up:</strong> {printRx.followUpDate}
                </div>
              )}

              <div className="pt-8 mt-6 border-t border-slate-200 flex justify-between text-xs text-slate-500">
                <span>Status: {printRx.status}</span>
                <span className="border-t border-slate-400 pt-1 text-slate-800">Clinician Signature</span>
              </div>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
