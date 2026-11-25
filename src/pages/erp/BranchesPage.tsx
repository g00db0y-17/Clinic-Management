import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Edit2, ExternalLink, Plus, Power, Tv } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { type BranchInfo, useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT } from '../../lib/utils';

const EMPTY_BRANCH = {
  code: '',
  slug: '',
  name: '',
  nameBn: '',
  address: '',
  phone: '',
  email: '',
  defaultVisitFee: '600',
  serialPrefix: '#',
  serialMin: '1000',
  serialMax: '9999',
  dailyAppointmentLimit: '120',
};

export default function BranchesPage() {
  const { toast, refreshProfile } = useApp();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BranchInfo | null>(null);
  const [form, setForm] = useState(EMPTY_BRANCH);

  const { data, isLoading } = useQuery({
    queryKey: ['branches-admin'],
    queryFn: () => apiRequest<{ branches: BranchInfo[] }>('/api/branches'),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        defaultVisitFee: Number(form.defaultVisitFee),
        serialMin: Number(form.serialMin),
        serialMax: Number(form.serialMax),
        dailyAppointmentLimit: Number(form.dailyAppointmentLimit),
      };
      if (editing) {
        return apiRequest(`/api/branches/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest('/api/branches', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      toast(editing ? 'Branch updated.' : 'New branch created.', 'success');
      setModalOpen(false);
      setEditing(null);
      setForm(EMPTY_BRANCH);
      queryClient.invalidateQueries({ queryKey: ['branches-admin'] });
      await refreshProfile();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (branch: BranchInfo) =>
      apiRequest(`/api/branches/${branch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !branch.isActive }),
      }),
    onSuccess: async () => {
      toast('Branch status updated.', 'info');
      queryClient.invalidateQueries({ queryKey: ['branches-admin'] });
      await refreshProfile();
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_BRANCH);
    setModalOpen(true);
  };

  const openEdit = (b: BranchInfo) => {
    setEditing(b);
    setForm({
      code: b.code,
      slug: b.slug,
      name: b.name,
      nameBn: b.nameBn,
      address: b.address,
      phone: b.phone,
      email: b.email ?? '',
      defaultVisitFee: String(b.defaultVisitFee),
      serialPrefix: b.serialPrefix,
      serialMin: String(b.serialMin),
      serialMax: String(b.serialMax),
      dailyAppointmentLimit: String(b.dailyAppointmentLimit),
    });
    setModalOpen(true);
  };

  const branchList = data?.branches ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('branches')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Configure Jessore, Dhaka, and future clinic branches, serial ranges, visit fees, and public booking URLs.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Branch</span>
        </button>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading branches...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {branchList.map((b) => (
            <div
              key={b.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-100 dark:border-sky-900 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-semibold text-base text-slate-900 dark:text-white">
                          {b.name}
                        </h2>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {b.code}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600 dark:text-slate-400">{b.nameBn}</div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      b.isActive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {b.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>

                <div className="text-sm text-slate-600 dark:text-slate-300 space-y-1">
                  <div>{b.address}</div>
                  <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                    Phone: {b.phone} {b.email ? `· ${b.email}` : ''}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Default Visit Fee</div>
                    <div className="font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {formatBDT(b.defaultVisitFee)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Random Serial Range</div>
                    <div className="font-semibold text-slate-900 dark:text-white font-mono mt-0.5">
                      {b.serialPrefix}
                      {b.serialMin}–{b.serialMax}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Daily Limit</div>
                    <div className="font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {b.dailyAppointmentLimit} / day
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs font-medium">
                  <Link
                    to={`/book/${b.slug}`}
                    className="text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    /book/{b.slug}
                  </Link>
                  <Link
                    to={`/display/${b.slug}`}
                    className="text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1"
                  >
                    <Tv className="w-3.5 h-3.5" />
                    /display/{b.slug}
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActiveMutation.mutate(b)}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                  >
                    <Power className="w-3.5 h-3.5" />
                    {b.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Branch Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {editing ? `Edit ${editing.name}` : 'Create Clinic Branch'}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch Code
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editing}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g., KHL"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    URL Slug
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editing}
                    value={form.slug}
                    onChange={(e) =>
                      setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })
                    }
                    placeholder="e.g., khulna"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch Name (English)
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Khulna Branch"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch Name (Bangla)
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nameBn}
                    onChange={(e) => setForm({ ...form, nameBn: e.target.value })}
                    placeholder="খুলনা শাখা"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Address
                </label>
                <input
                  type="text"
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Visit Fee (৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.defaultVisitFee}
                    onChange={(e) => setForm({ ...form, defaultVisitFee: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Serial Min
                  </label>
                  <input
                    type="number"
                    min="100"
                    required
                    value={form.serialMin}
                    onChange={(e) => setForm({ ...form, serialMin: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Serial Max
                  </label>
                  <input
                    type="number"
                    max="999999"
                    required
                    value={form.serialMax}
                    onChange={(e) => setForm({ ...form, serialMax: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Daily Cap
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={form.dailyAppointmentLimit}
                    onChange={(e) => setForm({ ...form, dailyAppointmentLimit: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saveMutation.isPending ? 'Saving...' : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
