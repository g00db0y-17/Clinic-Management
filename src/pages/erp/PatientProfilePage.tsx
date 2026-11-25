import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, Plus, FileText, CheckCircle2, Upload } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT } from '../../lib/utils';
import PrintModal from '../../components/PrintModal';

interface PatientProfileData {
  patient: {
    id: number;
    patientCode: string;
    fullName: string;
    mobile: string;
    altMobile?: string | null;
    address: string;
    village?: string | null;
    unionWard?: string | null;
    upazila?: string | null;
    district?: string | null;
    age?: number | null;
    dateOfBirth?: string | null;
    gender: string;
    bloodGroup?: string | null;
    emergencyContact?: string | null;
    branchName: string;
    registrationDate: string;
    medicalNotes?: string | null;
  };
  diseases: Array<{
    id: number;
    diseaseId: number;
    diseaseName: string;
    diseaseNameBn: string;
    status: string;
    notes?: string | null;
    diagnosedDate: string;
    nextFollowUpDate?: string | null;
  }>;
  prescriptions: Array<{
    id: number;
    prescriptionCode: string;
    branchName: string;
    doctorName: string;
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
  }>;
  invoices: Array<{
    id: number;
    invoiceNumber: string;
    invoiceDate: string;
    finalAmount: string;
    paidAmount: string;
    dueAmount: string;
    status: string;
  }>;
  payments: Array<{
    id: number;
    receiptNumber: string;
    paymentDate: string;
    paymentMethod: string;
    amount: string;
    status: string;
  }>;
  doctorVisits: Array<{
    id: number;
    visitCode: string;
    visitDate: string;
    doctorName: string;
    defaultFee: string;
    actualReceived: string;
    discountAmount: string;
  }>;
  appointments: Array<{
    id: number;
    appointmentCode: string;
    appointmentDate: string;
    serialNumber: string;
    status: string;
    branchName: string;
  }>;
  documents: Array<{
    id: number;
    title: string;
    documentType: string;
    fileUrl: string;
    createdAt: string;
  }>;
  financialSummary: { totalBilled: number; totalPaid: number; totalDue: number };
}

export default function PatientProfilePage() {
  const { id } = useParams();
  const { toast, hasPermission } = useApp();
  const { t, lang } = useI18n();
  const [data, setData] = useState<PatientProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'overview' | 'prescriptions' | 'billing' | 'visits' | 'documents'>('overview');
  const [allDiseases, setAllDiseases] = useState<Array<{ id: number; name: string; nameBn: string }>>([]);
  const [newDiseaseId, setNewDiseaseId] = useState('');
  const [newDiseaseNotes, setNewDiseaseNotes] = useState('');
  const [newFollowUp, setNewFollowUp] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [printSlip, setPrintSlip] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, disRes] = await Promise.all([
        apiRequest<PatientProfileData>(`/api/patients/${id}`),
        apiRequest<{ diseases: Array<{ id: number; name: string; nameBn: string }> }>('/api/diseases'),
      ]);
      setData(profileRes);
      setAllDiseases(disRes.diseases);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddDisease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiseaseId) return;
    try {
      await apiRequest(`/api/patients/${id}/diseases`, {
        method: 'POST',
        body: { diseaseId: Number(newDiseaseId), notes: newDiseaseNotes || null, nextFollowUpDate: newFollowUp || null },
      });
      toast('Condition recorded on patient profile.');
      setNewDiseaseId('');
      setNewDiseaseNotes('');
      setNewFollowUp('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to record condition', 'error');
    }
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle || !docUrl) return;
    try {
      await apiRequest(`/api/patients/${id}/documents`, {
        method: 'POST',
        body: { title: docTitle, fileUrl: docUrl, documentType: 'MEDICAL_REPORT' },
      });
      toast('Medical document linked to profile.');
      setDocTitle('');
      setDocUrl('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to attach document', 'error');
    }
  };

  const handleApproveRx = async (rxId: number) => {
    try {
      await apiRequest(`/api/prescriptions/${rxId}/approve`, { method: 'POST', body: {} });
      toast('Prescription approved by clinician.');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading patient record...</div>;
  }
  if (!data) {
    return <div className="py-16 text-center text-sm text-red-600">Patient record not found.</div>;
  }

  const p = data.patient;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/erp/patients"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{p.fullName}</h1>
              <span className="font-mono text-sm font-semibold text-sky-700 dark:text-sky-400">{p.patientCode}</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {p.mobile} · {p.gender} {p.age ? `· ${p.age} yrs` : ''} · {p.branchName} · Reg: {p.registrationDate}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintSlip(true)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Registration Slip</span>
          </button>
          <Link
            to={`/erp/prescriptions?patientId=${p.id}`}
            className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>New Prescription</span>
          </Link>
        </div>
      </div>

      {/* Financial Snapshot Strip */}
      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total Billed</div>
          <div className="text-xl font-bold font-mono tabular-nums mt-1">
            {formatBDT(data.financialSummary.totalBilled)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">Total Paid</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatBDT(data.financialSummary.totalPaid)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500">{t('due')}</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400 mt-1">
            {formatBDT(data.financialSummary.totalDue)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg overflow-x-auto">
        {(
          [
            ['overview', 'Overview & Conditions'],
            ['prescriptions', `Prescriptions (${data.prescriptions.length})`],
            ['billing', `Billing & Payments (${data.invoices.length})`],
            ['visits', `Doctor Visits & Appointments (${data.doctorVisits.length + data.appointments.length})`],
            ['documents', `Documents (${data.documents.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              tab === key
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-sm">
            <h2 className="font-semibold text-base">Demographics & Address</h2>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500">Address</dt>
                <dd className="font-medium text-right">{p.address}</dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500">Village / Union</dt>
                <dd className="font-medium">
                  {[p.village, p.unionWard].filter(Boolean).join(', ') || '—'}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500">Upazila / District</dt>
                <dd className="font-medium">
                  {[p.upazila, p.district].filter(Boolean).join(', ') || '—'}
                </dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500">Blood Group</dt>
                <dd className="font-mono font-semibold">{p.bloodGroup || '—'}</dd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="text-slate-500">Emergency Contact</dt>
                <dd className="font-mono">{p.emergencyContact || '—'}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-slate-500 mb-1">Medical Notes</dt>
                <dd className="text-slate-700 dark:text-slate-300">{p.medicalNotes || 'No clinical notes recorded.'}</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-base">Diagnosed Conditions & Follow-Up History</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.diseases.map((d) => (
                <div key={d.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <div className="font-medium text-sm">{lang === 'bn' ? d.diseaseNameBn : d.diseaseName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Recorded {d.diagnosedDate} {d.nextFollowUpDate ? `· Follow-up: ${d.nextFollowUpDate}` : ''}
                    </div>
                    {d.notes && <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{d.notes}</div>}
                  </div>
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">{d.status}</span>
                </div>
              ))}
              {data.diseases.length === 0 && (
                <div className="py-4 text-xs text-slate-500">No conditions recorded yet.</div>
              )}
            </div>

            <form onSubmit={handleAddDisease} className="pt-4 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-3 gap-2">
              <select
                required
                value={newDiseaseId}
                onChange={(e) => setNewDiseaseId(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">Add condition...</option>
                {allDiseases.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {lang === 'bn' ? d.nameBn : d.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newFollowUp}
                onChange={(e) => setNewFollowUp(e.target.value)}
                placeholder="Follow-up date"
                className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              />
              <button
                type="submit"
                className="h-9 px-3 rounded-lg bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Condition</span>
              </button>
              <input
                type="text"
                placeholder="Clinical note..."
                value={newDiseaseNotes}
                onChange={(e) => setNewDiseaseNotes(e.target.value)}
                className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </form>
          </div>
        </div>
      )}

      {tab === 'prescriptions' && (
        <div className="space-y-4">
          {data.prescriptions.map((rx) => (
            <div
              key={rx.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-sm font-bold text-sky-700 dark:text-sky-400">
                    {rx.prescriptionCode}
                  </span>
                  <span className="text-xs text-slate-500 ml-2">
                    {rx.doctorName} · {rx.branchName} · {rx.diseaseName || 'General'} · {rx.status}
                  </span>
                </div>
                {rx.status === 'PENDING_APPROVAL' && hasPermission('prescriptions:approve') && (
                  <button
                    type="button"
                    onClick={() => handleApproveRx(rx.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve Prescription</span>
                  </button>
                )}
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                    <th className="py-1.5">Medicine</th>
                    <th className="py-1.5">Dosage</th>
                    <th className="py-1.5">Frequency</th>
                    <th className="py-1.5">Duration</th>
                    <th className="py-1.5">Qty</th>
                    <th className="py-1.5">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rx.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 font-medium">{item.medicineName}</td>
                      <td className="py-2">{item.dosage}</td>
                      <td className="py-2 font-mono">{item.frequency}</td>
                      <td className="py-2">{item.duration}</td>
                      <td className="py-2 font-mono">{item.quantity}</td>
                      <td className="py-2 text-slate-500">{item.instructions || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {data.prescriptions.length === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
              No prescriptions recorded for this patient.
            </div>
          )}
        </div>
      )}

      {tab === 'billing' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Final Bill</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="py-3 px-4 font-mono text-xs font-semibold">{inv.invoiceNumber}</td>
                  <td className="py-3 px-4 font-mono text-xs">{inv.invoiceDate}</td>
                  <td className="py-3 px-4 font-mono text-right">{formatBDT(inv.finalAmount)}</td>
                  <td className="py-3 px-4 font-mono text-right text-emerald-700 dark:text-emerald-400">
                    {formatBDT(inv.paidAmount)}
                  </td>
                  <td className="py-3 px-4 font-mono text-right font-semibold text-red-700 dark:text-red-400">
                    {formatBDT(inv.dueAmount)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">{inv.status}</td>
                </tr>
              ))}
              {data.invoices.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    No invoices for this patient yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'visits' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="font-semibold text-sm mb-3">Doctor Visits</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.doctorVisits.map((v) => (
                <div key={v.id} className="py-2.5 flex justify-between">
                  <div>
                    <div className="font-semibold">{v.doctorName}</div>
                    <div className="text-slate-500 font-mono">
                      {v.visitCode} · {v.visitDate}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatBDT(v.actualReceived)}
                    </div>
                    <div className="text-slate-500">Disc: {formatBDT(v.discountAmount)}</div>
                  </div>
                </div>
              ))}
              {data.doctorVisits.length === 0 && <div className="py-4 text-slate-500">No doctor visits recorded.</div>}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="font-semibold text-sm mb-3">Appointment History</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.appointments.map((a) => (
                <div key={a.id} className="py-2.5 flex justify-between">
                  <div>
                    <span className="font-mono font-bold text-sky-700 dark:text-sky-400 mr-2">{a.serialNumber}</span>
                    <span>{a.branchName}</span>
                    <div className="text-slate-500 font-mono">{a.appointmentDate}</div>
                  </div>
                  <span className="font-semibold">{a.status}</span>
                </div>
              ))}
              {data.appointments.length === 0 && <div className="py-4 text-slate-500">No appointments linked.</div>}
            </div>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <form onSubmit={handleUploadDoc} className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Document Title (e.g. Blood CBC Report)"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="url"
              required
              placeholder="HTTPS Document URL"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Attach Report</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {data.documents.map((doc) => (
              <div key={doc.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-medium">{doc.title}</div>
                  <div className="text-xs text-slate-500">{doc.documentType}</div>
                </div>
                <a
                  href={doc.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                >
                  View Document
                </a>
              </div>
            ))}
            {data.documents.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500">No medical documents uploaded yet.</div>
            )}
          </div>
        </div>
      )}

      {printSlip && (
        <PrintModal title="Patient Registration Slip" onClose={() => setPrintSlip(false)}>
          {() => (
            <div className="space-y-4">
              <div className="border-b border-slate-300 pb-3 flex justify-between items-start">
                <div>
                  <h2 className="font-bold text-lg">ClinicOS Specialized Healthcare</h2>
                  <p className="text-xs text-slate-600">{p.branchName}</p>
                </div>
                <div className="text-right font-mono text-xs">
                  <div className="font-bold text-base">{p.patientCode}</div>
                  <div>Registered: {p.registrationDate}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <strong>Patient Name:</strong> {p.fullName}
                </div>
                <div>
                  <strong>Mobile:</strong> {p.mobile}
                </div>
                <div>
                  <strong>Age / Gender:</strong> {p.age ?? '—'} / {p.gender}
                </div>
                <div>
                  <strong>Blood Group:</strong> {p.bloodGroup ?? '—'}
                </div>
                <div className="col-span-2">
                  <strong>Address:</strong> {p.address}
                </div>
              </div>
              <p className="text-xs text-slate-500 pt-4 border-t border-slate-200">
                Keep this Global Patient ID ({p.patientCode}) for visits at any ClinicOS branch.
              </p>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
