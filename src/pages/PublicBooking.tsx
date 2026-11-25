import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, Printer, CalendarClock } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import PrintModal from '../components/PrintModal';
import { useI18n } from '../lib/i18n';
import { dhakaTodayClient } from '../lib/utils';

interface ClinicInfo {
  branches: Array<{ id: number; slug: string; name: string; nameBn: string; address: string; phone: string }>;
  doctors: Array<{ id: number; branchId: number; name: string; specialization: string }>;
  diseases: Array<{ id: number; name: string; nameBn: string }>;
  today: string;
}

interface BookingResult {
  appointmentCode: string;
  serialNumber: string;
  patientName: string;
  mobile: string;
  address: string;
  appointmentDate: string;
  timeSlot: string;
  status: string;
  branchName: string;
  branchNameBn: string;
  branchAddress: string;
  branchPhone: string;
  doctorName?: string | null;
}

export default function PublicBooking() {
  const { branchSlug } = useParams();
  const { lang, toggleLang, t } = useI18n();
  const [info, setInfo] = useState<ClinicInfo | null>(null);
  const [branchId, setBranchId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [diseaseId, setDiseaseId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(dhakaTodayClient());
  const [timeSlot, setTimeSlot] = useState('Morning (09:00 AM - 01:30 PM)');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingResult | null>(null);
  const [showPrint, setShowPrint] = useState(false);

  useEffect(() => {
    fetch('/api/public/clinic-info')
      .then((r) => r.json())
      .then((data: ClinicInfo) => {
        setInfo(data);
        if (data.today) setAppointmentDate(data.today);
        if (branchSlug) {
          const matched = data.branches.find((b) => b.slug === branchSlug);
          if (matched) setBranchId(String(matched.id));
        } else if (data.branches.length > 0) {
          setBranchId(String(data.branches[0].id));
        }
      })
      .catch(() => setError('Unable to load clinic branches.'));
  }, [branchSlug]);

  const branchDoctors = (info?.doctors ?? []).filter((d) => String(d.branchId) === branchId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName,
          mobile,
          address,
          branchId: Number(branchId),
          appointmentDate,
          doctorId: doctorId ? Number(doctorId) : null,
          diseaseId: diseaseId ? Number(diseaseId) : null,
          timeSlot,
          notes: notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Booking failed. Please verify your details.');
      } else {
        setConfirmation(json.appointment);
      }
    } catch {
      setError('Network error while submitting appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t('bookOnline')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {lang === 'bn'
                ? 'কোনো লগইন ছাড়াই সিরিয়াল বুক করুন এবং তাৎক্ষণিক র‍্যান্ডম সিরিয়াল টোকেন পান।'
                : 'No login required. Submit your details to receive an instant unique daily serial token.'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLang}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>
        </div>

        {confirmation ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'অ্যাপয়েন্টমেন্ট নিশ্চিত হয়েছে' : 'Appointment Booking Confirmed'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {lang === 'bn'
                    ? 'আপনার ইউনিক র‍্যান্ডম সিরিয়াল টোকেন সংরক্ষণ করুন। রিসেপশনিস্ট উপস্থিতির ভিত্তিতে লাইভ কিউ পরিচালনা করবেন।'
                    : 'Save your unique booking token below. Note that your token identifies your booking; reception manages the live consultation queue upon arrival.'}
                </p>
              </div>
            </div>

            <div className="py-6 px-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('serialToken')} · {confirmation.appointmentCode}
              </div>
              <div className="text-5xl font-bold font-mono tabular-nums tracking-tight text-sky-700 dark:text-sky-400">
                {confirmation.serialNumber}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                {lang === 'bn' ? confirmation.branchNameBn : confirmation.branchName} ·{' '}
                <span className="font-mono tabular-nums">{confirmation.appointmentDate}</span> · {confirmation.status}
              </div>
            </div>

            <dl className="grid sm:grid-cols-2 gap-4 text-sm border-t border-slate-200 dark:border-slate-800 pt-5">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('fullName')}</dt>
                <dd className="font-semibold mt-0.5">{confirmation.patientName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('mobileNumber')}</dt>
                <dd className="font-mono tabular-nums font-semibold mt-0.5">{confirmation.mobile}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('branch')}</dt>
                <dd className="font-medium mt-0.5">
                  {lang === 'bn' ? confirmation.branchNameBn : confirmation.branchName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('doctor')}</dt>
                <dd className="font-medium mt-0.5">{confirmation.doctorName || 'Assigned at Reception'}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">{t('address')}</dt>
                <dd className="mt-0.5">{confirmation.address}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowPrint(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'bn' ? 'সিরিয়াল টোকেন প্রিন্ট করুন' : 'Print Serial Slip'}</span>
              </button>
              <Link
                to="/portal"
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {t('patientPortal')}
              </Link>
              <button
                type="button"
                onClick={() => {
                  setConfirmation(null);
                  setPatientName('');
                  setMobile('');
                  setAddress('');
                  setNotes('');
                }}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline"
              >
                {lang === 'bn' ? 'আরেকটি বুকিং করুন' : 'Book Another Appointment'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5"
          >
            {error && (
              <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('branch')} *
                </label>
                <select
                  required
                  value={branchId}
                  onChange={(e) => {
                    setBranchId(e.target.value);
                    setDoctorId('');
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">Select branch</option>
                  {(info?.branches ?? []).map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {lang === 'bn' ? b.nameBn : b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('appointmentDate')} *
                </label>
                <input
                  type="date"
                  required
                  value={appointmentDate}
                  min={info?.today || dhakaTodayClient()}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('fullName')} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={lang === 'bn' ? 'রোগীর পূর্ণ নাম' : 'e.g. Md. Abdul Karim'}
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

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

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('address')} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={lang === 'bn' ? 'গ্রাম/এলাকা, উপজেলা, জেলা' : 'Village/Area, Upazila, District'}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('doctor')}
                </label>
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">{lang === 'bn' ? 'যেকোনো উপলব্ধ ডাক্তার' : 'Any Available Doctor'}</option>
                  {branchDoctors.map((doc) => (
                    <option key={doc.id} value={String(doc.id)}>
                      {doc.name} ({doc.specialization})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t('disease')} ({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})
                </label>
                <select
                  value={diseaseId}
                  onChange={(e) => setDiseaseId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="">{lang === 'bn' ? 'নির্বাচন করুন' : 'Select condition'}</option>
                  {(info?.diseases ?? []).map((dis) => (
                    <option key={dis.id} value={String(dis.id)}>
                      {lang === 'bn' ? dis.nameBn : dis.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {lang === 'bn' ? 'সময় স্লট' : 'Preferred Session'}
                </label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="Morning (09:00 AM - 01:30 PM)">Morning (09:00 AM - 01:30 PM)</option>
                  <option value="Evening (04:00 PM - 09:00 PM)">Evening (04:00 PM - 09:00 PM)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <CalendarClock className="w-4 h-4" />
              <span>{submitting ? 'Generating unique serial...' : t('confirmBooking')}</span>
            </button>
          </form>
        )}
      </main>

      {showPrint && confirmation && (
        <PrintModal
          title="Appointment Serial Token"
          defaultThermal
          onClose={() => setShowPrint(false)}
        >
          {() => (
            <div className="space-y-3 text-center">
              <div className="border-b border-dashed border-slate-400 pb-2">
                <div className="font-bold text-base">ClinicOS Specialized Healthcare</div>
                <div className="text-xs">{lang === 'bn' ? confirmation.branchNameBn : confirmation.branchName}</div>
                <div className="text-xs text-slate-600">{confirmation.branchPhone}</div>
              </div>
              <div className="py-2">
                <div className="text-xs uppercase">Random Booking Token</div>
                <div className="text-4xl font-bold font-mono">{confirmation.serialNumber}</div>
                <div className="text-xs font-mono">{confirmation.appointmentCode}</div>
              </div>
              <div className="text-left text-xs space-y-1 border-t border-dashed border-slate-400 pt-2">
                <div>Patient: {confirmation.patientName}</div>
                <div>Mobile: {confirmation.mobile}</div>
                <div>Date: {confirmation.appointmentDate}</div>
                <div>Slot: {confirmation.timeSlot}</div>
                <div>Status: {confirmation.status}</div>
              </div>
              <div className="text-[11px] text-slate-500 border-t border-dashed border-slate-400 pt-2">
                Present this token at clinic reception to join the live consultation queue.
              </div>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
