import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { RefreshCw, ArrowLeft } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface DisplayData {
  branch: { id: number; name: string; nameBn: string; slug: string };
  date: string;
  current: { serialNumber: string; patientDisplay: string; doctorName?: string | null } | null;
  waiting: Array<{ id: number; serialNumber: string; patientDisplay: string; queuePosition: number }>;
  completedCount: number;
  cancelledCount: number;
}

export default function WaitingRoomDisplay() {
  const { branchSlug = 'jessore' } = useParams();
  const { lang, toggleLang } = useI18n();
  const [data, setData] = useState<DisplayData | null>(null);
  const [branches, setBranches] = useState<Array<{ slug: string; name: string; nameBn: string }>>([]);

  const fetchQueue = () => {
    fetch(`/api/public/queue-display/${branchSlug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => {});
  };

  useEffect(() => {
    fetch('/api/public/clinic-info')
      .then((r) => r.json())
      .then((d) => setBranches(d.branches ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchQueue();
    const timer = setInterval(fetchQueue, 6000);
    return () => clearInterval(timer);
  }, [branchSlug]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col p-6 lg:p-10">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="p-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-900"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight">
              {data ? (lang === 'bn' ? data.branch.nameBn : data.branch.name) : 'ClinicOS Waiting Display'}
            </h1>
            <p className="text-sm text-slate-400 font-mono">
              {data?.date} · {lang === 'bn' ? 'লাইভ কনসালটেশন সিরিয়াল ডিসপ্লে' : 'Live Consultation Queue Display'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {branches.map((b) => (
            <Link
              key={b.slug}
              to={`/display/${b.slug}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                b.slug === branchSlug
                  ? 'bg-sky-600 border-sky-500 text-white'
                  : 'border-slate-800 text-slate-300 hover:bg-slate-900'
              }`}
            >
              {lang === 'bn' ? b.nameBn : b.name}
            </Link>
          ))}
          <button
            type="button"
            onClick={toggleLang}
            className="px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-semibold text-slate-200 hover:bg-slate-900"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>
          <button
            type="button"
            onClick={fetchQueue}
            className="p-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-900"
            aria-label="Refresh queue"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 grid lg:grid-cols-12 gap-8 py-8">
        {/* Now Serving */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 p-8 lg:p-12 flex flex-col justify-center items-center text-center space-y-4">
          <div className="text-sm font-semibold tracking-wider text-teal-400">
            {lang === 'bn' ? 'বর্তমানে চলমান সিরিয়াল' : 'NOW SERVING'}
          </div>
          {data?.current ? (
            <>
              <div className="text-7xl sm:text-8xl lg:text-9xl font-bold font-mono tabular-nums text-white tracking-tight">
                {data.current.serialNumber}
              </div>
              <div className="text-2xl lg:text-3xl font-semibold text-slate-200">
                {data.current.patientDisplay}
              </div>
              {data.current.doctorName && (
                <div className="text-base text-slate-400">{data.current.doctorName}</div>
              )}
            </>
          ) : (
            <div className="text-2xl text-slate-400">
              {lang === 'bn' ? 'পরবর্তী রোগী ডাকার জন্য অপেক্ষমান' : 'Waiting for Reception to Call Next Patient'}
            </div>
          )}
        </div>

        {/* Up Next Queue */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <h2 className="text-lg font-semibold">
              {lang === 'bn' ? 'পরবর্তী অপেক্ষমান তালিকা' : 'Up Next in Queue'}
            </h2>
            <span className="text-xs font-mono text-slate-400">
              {data?.waiting.length ?? 0} waiting · {data?.completedCount ?? 0} completed
            </span>
          </div>

          <div className="flex-1 divide-y divide-slate-800 mt-2 overflow-y-auto">
            {(data?.waiting ?? []).slice(0, 8).map((item, idx) => (
              <div key={item.id} className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <span className="text-xs font-mono text-slate-500 w-6">0{idx + 1}</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-sky-400">
                    {item.serialNumber}
                  </span>
                </div>
                <span className="text-base font-medium text-slate-200">{item.patientDisplay}</span>
              </div>
            ))}
            {(!data || data.waiting.length === 0) && (
              <div className="py-12 text-center text-sm text-slate-500">
                {lang === 'bn' ? 'বর্তমানে কেউ অপেক্ষমান নেই' : 'No waiting patients currently in queue.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
