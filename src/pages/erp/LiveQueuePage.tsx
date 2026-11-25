import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Play, RotateCcw, SkipForward, CheckCircle, ArrowUp, ArrowDown, Tv, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { dhakaTodayClient } from '../../lib/utils';

interface QueueEntry {
  id: number;
  branchId: number;
  branchName: string;
  branchSlug: string;
  appointmentId: number;
  serialNumber: string;
  patientName: string;
  doctorName?: string | null;
  queuePosition: number;
  status: string;
}

interface QueueState {
  date: string;
  current: QueueEntry | null;
  next: QueueEntry | null;
  waiting: QueueEntry[];
  skipped: QueueEntry[];
  completed: QueueEntry[];
  cancelled: QueueEntry[];
}

export default function LiveQueuePage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [date, setDate] = useState(dhakaTodayClient());
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [loading, setLoading] = useState(true);

  const activeBranch =
    selectedBranchId !== 'all'
      ? branches.find((b) => String(b.id) === selectedBranchId)
      : branches[0];

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ date });
      if (selectedBranchId !== 'all') qs.set('branchId', selectedBranchId);
      const res = await apiRequest<QueueState>(`/api/queue?${qs.toString()}`);
      setQueue(res);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  }, [date, selectedBranchId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);

  const callNext = async () => {
    try {
      const branchId = activeBranch?.id ?? 1;
      const res = await apiRequest<{ called: QueueEntry | null }>('/api/queue/call-next', {
        method: 'POST',
        body: { branchId, date },
      });
      if (res.called) toast(`Calling ${res.called.serialNumber} — ${res.called.patientName}`);
      else toast('No waiting patients left in queue.', 'info');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Call next failed', 'error');
    }
  };

  const runAction = async (id: number, action: string) => {
    try {
      await apiRequest(`/api/queue/${id}/action`, { method: 'POST', body: { action } });
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Queue action failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('liveQueue')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Reorder queue priority freely without altering any patient's random booking token.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
          />
          <button
            type="button"
            onClick={load}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
          <Link
            to={`/display/${activeBranch?.slug || 'jessore'}`}
            target="_blank"
            className="h-9 px-3.5 rounded-lg border border-sky-300 dark:border-sky-800 text-sky-700 dark:text-sky-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-50 dark:hover:bg-sky-950/40"
          >
            <Tv className="w-3.5 h-3.5" />
            <span>{t('waitingRoomDisplay')}</span>
          </Link>
        </div>
      </div>

      {/* Current & Next Hero Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">CURRENT PATIENT</div>
              {queue?.current ? (
                <div className="mt-2 space-y-1">
                  <div className="text-5xl font-bold font-mono tabular-nums text-sky-700 dark:text-sky-400">
                    {queue.current.serialNumber}
                  </div>
                  <div className="text-xl font-semibold text-slate-900 dark:text-white">
                    {queue.current.patientName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {queue.current.branchName} · {queue.current.doctorName || 'Assigned Doctor'}
                  </div>
                </div>
              ) : (
                <div className="mt-4 text-sm text-slate-500">No patient currently called into consultation room.</div>
              )}
            </div>

            <button
              type="button"
              onClick={callNext}
              className="px-5 py-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center gap-2 shrink-0"
            >
              <Play className="w-4 h-4" />
              <span>{t('callNext')}</span>
            </button>
          </div>

          {queue?.current && (
            <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => runAction(queue.current!.id, 'RECALL')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Recall
              </button>
              <button
                type="button"
                onClick={() => runAction(queue.current!.id, 'SKIP')}
                className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center gap-1.5"
              >
                <SkipForward className="w-3.5 h-3.5" /> Skip
              </button>
              <button
                type="button"
                onClick={() => runAction(queue.current!.id, 'COMPLETE')}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <CheckCircle className="w-3.5 h-3.5" /> Mark Completed
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="text-xs font-semibold text-slate-500">NEXT UP</div>
          {queue?.next ? (
            <div>
              <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {queue.next.serialNumber}
              </div>
              <div className="text-base font-medium mt-1">{queue.next.patientName}</div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">Queue is clear.</div>
          )}
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
            <div>
              <div className="text-xl font-bold font-mono">{queue?.waiting.length ?? 0}</div>
              <div className="text-xs text-slate-500">Waiting</div>
            </div>
            <div>
              <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                {queue?.completed.length ?? 0}
              </div>
              <div className="text-xs text-slate-500">Completed</div>
            </div>
            <div>
              <div className="text-xl font-bold font-mono text-slate-500">{queue?.cancelled.length ?? 0}</div>
              <div className="text-xs text-slate-500">Cancelled</div>
            </div>
          </div>
        </div>
      </div>

      {/* Waiting Queue List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Waiting Queue ({queue?.waiting.length ?? 0})
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading live queue...</div>
          ) : (queue?.waiting.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No waiting patients. Check in arrived patients from the Appointments page.
            </div>
          ) : (
            queue!.waiting.map((item, idx) => (
              <div key={item.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-slate-400 w-6">#{idx + 1}</span>
                  <span className="font-mono text-lg font-bold text-sky-700 dark:text-sky-400">
                    {item.serialNumber}
                  </span>
                  <div>
                    <div className="font-medium text-sm">{item.patientName}</div>
                    <div className="text-xs text-slate-500">
                      {item.branchName} · {item.doctorName || 'Any Doctor'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => runAction(item.id, 'MOVE_UP')}
                    disabled={idx === 0}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                    title="Move up in queue"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(item.id, 'MOVE_DOWN')}
                    disabled={idx === queue!.waiting.length - 1}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30"
                    title="Move down in queue"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(item.id, 'CALL')}
                    className="px-2.5 py-1.5 rounded bg-sky-700 text-white text-xs font-semibold"
                  >
                    Call Now
                  </button>
                  <button
                    type="button"
                    onClick={() => runAction(item.id, 'CANCEL')}
                    className="px-2.5 py-1.5 rounded border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Skipped Patients */}
      {(queue?.skipped.length ?? 0) > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
          <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
            Skipped Patients ({queue!.skipped.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {queue!.skipped.map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between">
                <span>
                  <strong className="font-mono mr-2">{s.serialNumber}</strong>
                  {s.patientName}
                </span>
                <button
                  type="button"
                  onClick={() => runAction(s.id, 'REQUEUE')}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                >
                  Return to Waiting Queue
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
