import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, MapPin, Phone, ArrowRight, Globe, ShieldCheck, Tv } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useI18n } from '../lib/i18n';
import { formatBDT } from '../lib/utils';

interface PublicClinicInfo {
  profile: { clinicName: string; clinicNameBn: string; tagline?: string; defaultDoctorVisitFee?: number };
  branches: Array<{
    id: number;
    code: string;
    slug: string;
    name: string;
    nameBn: string;
    address: string;
    phone: string;
    defaultVisitFee: string;
    dailyAppointmentLimit: number;
  }>;
  doctors: Array<{
    id: number;
    branchId: number;
    name: string;
    nameBn?: string | null;
    specialization: string;
    qualification: string;
    defaultVisitFee: string;
  }>;
  diseases: Array<{ id: number; name: string; nameBn: string }>;
}

export default function PublicHome() {
  const { lang, toggleLang, t } = useI18n();
  const [info, setInfo] = useState<PublicClinicInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/public/clinic-info')
      .then((r) => r.json())
      .then((data) => setInfo(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const clinicTitle =
    lang === 'bn'
      ? info?.profile?.clinicNameBn || 'ক্লিনিকওএস স্পেশালাইজড হেলথকেয়ার'
      : info?.profile?.clinicName || 'ClinicOS Specialized Healthcare';

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Split */}
        <section className="border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-20">
            <div className="grid lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
                      {lang === 'bn'
                        ? 'যশোর ও ঢাকা শাখা · অনলাইন সিরিয়াল ও ইআরপি'
                        : 'Jessore & Dhaka Branches · Multi-Branch Clinical Care'}
                    </p>
                    <button
                      type="button"
                      onClick={toggleLang}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1 whitespace-nowrap shrink-0"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'বাংলা সংস্করণ' : 'English'}</span>
                    </button>
                  </div>

                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] [text-wrap:balance]">
                    {clinicTitle}
                  </h1>

                  <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
                    {lang === 'bn'
                      ? 'লগইন ছাড়াই অনলাইনে অ্যাপয়েন্টমেন্ট বুক করুন এবং তাৎক্ষণিক ইউনিক সিরিয়াল টোকেন সংগ্রহ করুন। একক গ্লোবাল পেশেন্ট আইডির মাধ্যমে সকল শাখায় নিরবচ্ছিন্ন চিকিৎসা সেবা।'
                      : 'Book your outpatient appointment online in seconds and receive an instant unique daily serial token. Unified medical records, transparent billing, and clinician-approved prescriptions across every branch.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      to="/book"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      <CalendarClock className="w-4 h-4" />
                      <span>{t('bookOnline')}</span>
                    </Link>
                    <Link
                      to="/portal"
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap"
                    >
                      <span>{t('patientPortal')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {info?.branches.length ?? 2}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'bn' ? 'সক্রিয় শাখা' : 'Active Branches'}
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {info?.doctors.length ?? 3}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'bn' ? 'বিশেষজ্ঞ চিকিৎসক' : 'Specialist Doctors'}
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatBDT(info?.profile?.defaultDoctorVisitFee ?? 600)}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'bn' ? 'নির্ধারিত ভিজিট ফি' : 'Standard Visit Fee'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                  <img
                    src="/src/assets/images/clinic_hero_atrium_1795572495428.jpg"
                    alt="ClinicOS Outpatient Reception Atrium"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Active Branches Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {lang === 'bn' ? 'আমাদের ক্লিনিক শাখাসমূহ' : 'Clinic Branches & Direct Booking'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {lang === 'bn'
                  ? 'প্রতিটি শাখার নিজস্ব অনলাইন বুকিং লিংক এবং লাইভ ওয়েটিং রুম ডিসপ্লে রয়েছে।'
                  : 'Select your nearest branch to book an appointment directly or check the live waiting room display.'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="grid md:grid-cols-2 gap-6">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(info?.branches ?? []).map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {lang === 'bn' ? b.nameBn : b.name}
                      </h3>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{b.code}</span>
                    </div>
                    <div className="space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
                        <span>{b.address}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <Phone className="w-4 h-4 shrink-0 text-slate-400" />
                        <span>{b.phone}</span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                      {lang === 'bn' ? 'ভিজিট ফি:' : 'Visit Fee:'}{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {formatBDT(b.defaultVisitFee)}
                      </span>{' '}
                      · {lang === 'bn' ? 'দৈনিক সীমা:' : 'Daily Cap:'}{' '}
                      <span className="font-mono tabular-nums">{b.dailyAppointmentLimit}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <Link
                      to={`/book/${b.slug}`}
                      className="flex-1 text-center px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      {t('bookOnline')}
                    </Link>
                    <Link
                      to={`/display/${b.slug}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Tv className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'লাইভ কিউ' : 'Live TV'}</span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Specialists & Privacy Notice */}
        <section className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'বিশেষজ্ঞ চিকিৎসকবৃন্দ' : 'Consulting Specialists'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {lang === 'bn'
                    ? 'সকল প্রেসক্রিপশন শুধুমাত্র নিবন্ধিত চিকিৎসক দ্বারা যাচাই ও অনুমোদিত হয়।'
                    : 'All medical records and prescriptions are reviewed and approved directly by registered clinicians.'}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <span>{lang === 'bn' ? 'সুরক্ষিত রোগী তথ্য ও অডিট লগ' : 'Verified patient privacy & audit protection'}</span>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {(info?.doctors ?? []).map((doc) => {
                const branch = info?.branches.find((b) => b.id === doc.branchId);
                return (
                  <div
                    key={doc.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2"
                  >
                    <h3 className="font-semibold text-base text-slate-900 dark:text-white">
                      {lang === 'bn' && doc.nameBn ? doc.nameBn : doc.name}
                    </h3>
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{doc.specialization}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{doc.qualification}</p>
                    <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                      <span>{branch ? (lang === 'bn' ? branch.nameBn : branch.name) : ''}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-200">
                        {formatBDT(doc.defaultVisitFee)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-6 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>© 2026 {clinicTitle}. All rights reserved.</span>
          <div className="flex items-center gap-5">
            <Link to="/book" className="hover:text-slate-900 dark:hover:text-white">
              {t('bookOnline')}
            </Link>
            <Link to="/portal" className="hover:text-slate-900 dark:hover:text-white">
              {t('patientPortal')}
            </Link>
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white">
              {t('staffLogin')}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
