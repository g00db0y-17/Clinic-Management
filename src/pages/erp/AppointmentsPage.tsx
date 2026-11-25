import React, { useEffect, useState, useCallback } from 'react';
import { CalendarPlus, Printer, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { APPOINTMENT_STATUSES, dhakaTodayClient } from '../../lib/utils';
import PrintModal from '../../components/PrintModal';

interface AppointmentRow {
  id: number;
  appointmentCode: string;
  branchId: number;
  branchName: string;
  doctorId?: number | null;
  doctorName?: string | null;
  diseaseName?: string | null;
  patientName: string;
  mobile: string;
  address: string;
  appointmentDate: string;
  timeSlot?: string | null;
  serialNumber: string;
  status: string;
  source: string;
  notes?: string | null;
}

export default function AppointmentsPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [rows, setRows] = useState<AppointmentRow[]>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string }>>([]);
  const [dateFilter, setDateFilter] = useState(dhakaTodayClient());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [printApt, setPrintApt] = useState<AppointmentRow | null>(null);

  // Quick Walk-in / Phone Booking form
  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(dhakaTodayClient());
  const [source, setSource] = useState<'WALK_IN' | 'PHONE'>('WALK_IN');
  const [addToQueueNow, setAddToQueueNow] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId !== 'all') qs.set('branchId', selectedBranchId);
      if (dateFilter) qs.set('date', dateFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [aptRes, docRes] = await Promise.all([
        apiRequest<{ appointments: AppointmentRow[] }>(`/api/appointments?${qs.toString()}`),
        apiRequest<{ doctors: Array<{ id: number; name: string }> }>(
          `/api/doctors${selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : ''}`
        ),
      ]);
      setRows(aptRes.appointments);
      setDoctors(docRes.doctors);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, dateFilter, statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const branchId = selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;
      const res = await apiRequest<{ appointment: AppointmentRow }>('/api/appointments', {
        method: 'POST',
        body: {
          branchId,
          patientName,
          mobile,
          address,
          doctorId: doctorId ? Number(doctorId) : null,
          appointmentDate,
          source,
          addToQueueNow,
        },
      });
      toast(`Booked! Random Serial Token: ${res.appointment.serialNumber}`);
      setPatientName('');
      setMobile('');
      setAddress('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Booking failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/appointments/${id}`, { method: 'PATCH', body: { status } });
      toast(`Appointment marked as ${status}.`);
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('appointments')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Manage online & walk-in appointments, unique daily random serial tokens, and send arrived patients to the Live
          Queue.
        </p>
      </div>

      {/* Fast Reception Booking */}
      <form
        onSubmit={handleBook}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold">Walk-In / Phone Booking (Generates Unique Random Serial)</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            placeholder="Patient Name *"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <input
            type="tel"
            required
            placeholder="Mobile *"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <input
            type="text"
            required
            placeholder="Address *"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <select
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            <option value="">Any Doctor</option>
            {doctors.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={appointmentDate}
            onChange={(e) => setAppointmentDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>{saving ? 'Booking...' : 'Book & Issue Token'}</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={addToQueueNow}
              onChange={(e) => setAddToQueueNow(e.target.checked)}
              className="rounded"
            />
            <span>Add directly to Live Queue (Patient Arrived)</span>
          </label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as 'WALK_IN' | 'PHONE')}
            className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
          >
            <option value="WALK_IN">Source: Walk-In</option>
            <option value="PHONE">Source: Phone Call</option>
          </select>
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search serial #4821, name, mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
        />
        <button
          type="button"
          onClick={() => setDateFilter('')}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
        >
          All Dates
        </button>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        >
          <option value="ALL">All Statuses</option>
          {APPOINTMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Appointments Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Serial Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Date & Branch</th>
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    Loading appointments...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    No appointments found for selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-mono text-base font-bold text-sky-700 dark:text-sky-400">
                        {a.serialNumber}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {a.appointmentCode} · {a.source}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{a.patientName}</div>
                      <div className="text-xs font-mono text-slate-500">{a.mobile}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-mono font-medium">{a.appointmentDate}</div>
                      <div className="text-slate-500">{a.branchName}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">{a.doctorName || 'Unassigned'}</td>
                    <td className="py-3 px-4">
                      <select
                        value={a.status}
                        onChange={(e) => updateStatus(a.id, e.target.value)}
                        className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                      >
                        {APPOINTMENT_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {(a.status === 'PENDING' || a.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          onClick={() => updateStatus(a.id, 'ARRIVED')}
                          className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                        >
                          Check In to Queue
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintApt(a)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Slip</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printApt && (
        <PrintModal title={`Token ${printApt.serialNumber}`} defaultThermal onClose={() => setPrintApt(null)}>
          {() => (
            <div className="text-center space-y-2">
              <div className="font-bold text-sm">ClinicOS Specialized Healthcare</div>
              <div className="text-xs">{printApt.branchName}</div>
              <div className="py-2 border-y border-dashed border-slate-400">
                <div className="text-[11px]">SERIAL TOKEN</div>
                <div className="text-4xl font-bold font-mono">{printApt.serialNumber}</div>
                <div className="text-xs font-mono">{printApt.appointmentCode}</div>
              </div>
              <div className="text-left text-xs space-y-0.5">
                <div>Patient: {printApt.patientName}</div>
                <div>Mobile: {printApt.mobile}</div>
                <div>Date: {printApt.appointmentDate}</div>
                <div>Doctor: {printApt.doctorName || 'Assigned'}</div>
                <div>Status: {printApt.status}</div>
              </div>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
