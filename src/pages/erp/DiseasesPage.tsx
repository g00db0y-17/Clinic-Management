import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Power } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';

interface DiseaseRow {
  id: number;
  code: string;
  name: string;
  nameBn: string;
  description?: string | null;
  defaultNotes?: string | null;
  followUpIntervalDays: number;
  isActive: boolean;
}

export default function DiseasesPage() {
  const { toast } = useApp();
  const { t } = useI18n();
  const [rows, setRows] = useState<DiseaseRow[]>([]);
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [description, setDescription] = useState('');
  const [defaultNotes, setDefaultNotes] = useState('');
  const [followUpIntervalDays, setFollowUpIntervalDays] = useState('14');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ diseases: DiseaseRow[] }>('/api/diseases');
      setRows(res.diseases);
    } catch {
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/diseases', {
        method: 'POST',
        body: {
          name,
          nameBn: nameBn || name,
          description: description || null,
          defaultNotes: defaultNotes || null,
          followUpIntervalDays: Number(followUpIntervalDays) || 14,
        },
      });
      toast('Disease category added.');
      setName('');
      setNameBn('');
      setDescription('');
      setDefaultNotes('');
      setFollowUpIntervalDays('14');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to create disease', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (d: DiseaseRow) => {
    try {
      await apiRequest(`/api/diseases/${d.id}`, {
        method: 'PATCH',
        body: { isActive: !d.isActive },
      });
      toast(`${d.name} ${!d.isActive ? 'activated' : 'deactivated'}.`);
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('diseases')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure disease categories, default clinical care notes, and recommended follow-up intervals.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Add New Disease Category</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            placeholder="Disease Name (English) *"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Disease Name (বাংলা) *"
            value={nameBn}
            onChange={(e) => setNameBn(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="number"
            min={1}
            max={365}
            placeholder="Follow-up (Days)"
            value={followUpIntervalDays}
            onChange={(e) => setFollowUpIntervalDays(e.target.value)}
            className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
          <input
            type="text"
            placeholder="Description (Optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="sm:col-span-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="text"
            placeholder="Default Clinical Advice / Notes"
            value={defaultNotes}
            onChange={(e) => setDefaultNotes(e.target.value)}
            className="sm:col-span-2 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Disease (EN / বাংলা)</th>
              <th className="py-3 px-4">Default Clinical Notes</th>
              <th className="py-3 px-4">Follow-Up</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((d) => (
              <tr key={d.id}>
                <td className="py-3 px-4 font-mono text-xs text-slate-500">{d.code}</td>
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900 dark:text-white">{d.name}</div>
                  <div className="text-xs text-slate-500">{d.nameBn}</div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-md">
                  {d.defaultNotes || d.description || '—'}
                </td>
                <td className="py-3 px-4 font-mono text-xs">{d.followUpIntervalDays} days</td>
                <td className="py-3 px-4 text-xs font-semibold">
                  <span className={d.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}>
                    {d.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(d)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-700"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{d.isActive ? 'Deactivate' : 'Activate'}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
