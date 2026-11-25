import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';

interface TemplateItemDraft {
  medicineId: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  defaultQuantity: number;
}

interface TemplateRow {
  id: number;
  diseaseId: number;
  diseaseName: string;
  diseaseNameBn: string;
  name: string;
  nameBn?: string | null;
  clinicalNotes?: string | null;
  isActive: boolean;
  items: Array<{
    id: number;
    medicineName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string | null;
    defaultQuantity: number;
  }>;
}

export default function TemplatesPage() {
  const { toast } = useApp();
  const { t } = useI18n();
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [diseases, setDiseases] = useState<Array<{ id: number; name: string; nameBn: string }>>([]);
  const [medicines, setMedicines] = useState<Array<{ id: number; name: string; dosageForm: string }>>([]);

  const [diseaseId, setDiseaseId] = useState('');
  const [name, setName] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [items, setItems] = useState<TemplateItemDraft[]>([
    {
      medicineId: '',
      medicineName: '',
      dosage: '1 Tablet',
      frequency: '1 + 0 + 1',
      duration: '14 Days',
      instructions: 'After meal',
      defaultQuantity: 28,
    },
  ]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tRes, dRes, mRes] = await Promise.all([
        apiRequest<{ templates: TemplateRow[] }>('/api/medicine-templates'),
        apiRequest<{ diseases: Array<{ id: number; name: string; nameBn: string }> }>('/api/diseases'),
        apiRequest<{ medicines: Array<{ id: number; name: string; dosageForm: string }> }>('/api/medicines'),
      ]);
      setTemplates(tRes.templates.filter((x) => x.isActive));
      setDiseases(dRes.diseases);
      setMedicines(mRes.medicines);
      if (!diseaseId && dRes.diseases.length > 0) setDiseaseId(String(dRes.diseases[0].id));
    } catch {
      // handled
    }
  }, [diseaseId]);

  useEffect(() => {
    load();
  }, [load]);

  const addRow = () =>
    setItems((prev) => [
      ...prev,
      {
        medicineId: '',
        medicineName: '',
        dosage: '1 Tablet',
        frequency: '1 + 0 + 1',
        duration: '10 Days',
        instructions: 'After meal',
        defaultQuantity: 20,
      },
    ]);

  const updateRow = (idx: number, patch: Partial<TemplateItemDraft>) => {
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((i) => i.medicineName.trim());
    if (!diseaseId || !name.trim() || validItems.length === 0) {
      toast('Select disease, template name, and at least one medicine.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/medicine-templates', {
        method: 'POST',
        body: {
          diseaseId: Number(diseaseId),
          name,
          clinicalNotes: clinicalNotes || null,
          items: validItems.map((i) => ({
            medicineId: i.medicineId ? Number(i.medicineId) : null,
            medicineName: i.medicineName,
            dosage: i.dosage,
            frequency: i.frequency,
            duration: i.duration,
            instructions: i.instructions || null,
            defaultQuantity: Number(i.defaultQuantity) || 10,
          })),
        },
      });
      toast('Medicine template saved.');
      setName('');
      setClinicalNotes('');
      setItems([
        {
          medicineId: '',
          medicineName: '',
          dosage: '1 Tablet',
          frequency: '1 + 0 + 1',
          duration: '14 Days',
          instructions: 'After meal',
          defaultQuantity: 28,
        },
      ]);
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to save template', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/medicine-templates/${id}`, { method: 'DELETE' });
      toast('Template deactivated.');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('medicineTemplates')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Preconfigure clinician-approved medicine suggestion lists for each disease. Templates remain strictly separate
          from physical pharmacy stock.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t('clinicianApprovalNotice')}</span>
      </div>

      {/* Create Template Form */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">Create Disease Medicine Template</h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Disease Category *</label>
            <select
              required
              value={diseaseId}
              onChange={(e) => setDiseaseId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {diseases.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name} ({d.nameBn})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Template Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Piles Conservative Regimen"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Clinical Advice Notes</label>
            <input
              type="text"
              placeholder="Sitz bath, dietary fiber..."
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Template Medicines</span>
            <button
              type="button"
              onClick={addRow}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
          </div>

          {items.map((row, idx) => (
            <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center">
              <select
                value={row.medicineId}
                onChange={(e) => {
                  const m = medicines.find((x) => String(x.id) === e.target.value);
                  updateRow(idx, {
                    medicineId: e.target.value,
                    medicineName: m ? m.name : row.medicineName,
                  });
                }}
                className="sm:col-span-3 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">Catalog link (Optional)</option>
                {medicines.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Medicine Name *"
                value={row.medicineName}
                onChange={(e) => updateRow(idx, { medicineName: e.target.value })}
                className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                placeholder="Dosage"
                value={row.dosage}
                onChange={(e) => updateRow(idx, { dosage: e.target.value })}
                className="sm:col-span-1 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                placeholder="1+0+1"
                value={row.frequency}
                onChange={(e) => updateRow(idx, { frequency: e.target.value })}
                className="sm:col-span-1 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="14 Days"
                value={row.duration}
                onChange={(e) => updateRow(idx, { duration: e.target.value })}
                className="sm:col-span-1 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                placeholder="Instructions"
                value={row.instructions}
                onChange={(e) => updateRow(idx, { instructions: e.target.value })}
                className="sm:col-span-2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <div className="sm:col-span-1 flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  value={row.defaultQuantity}
                  onChange={(e) => updateRow(idx, { defaultQuantity: Number(e.target.value) || 1 })}
                  className="w-14 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    aria-label="Remove row"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            {saving ? 'Saving...' : 'Save Medicine Template'}
          </button>
        </div>
      </form>

      {/* Existing Templates */}
      <div className="grid lg:grid-cols-2 gap-5">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {tpl.diseaseName} · {tpl.diseaseNameBn}
                </div>
                <h3 className="font-semibold text-base text-slate-900 dark:text-white mt-0.5">{tpl.name}</h3>
                {tpl.clinicalNotes && <p className="text-xs text-slate-500 mt-0.5">{tpl.clinicalNotes}</p>}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(tpl.id)}
                className="text-xs text-red-600 hover:underline shrink-0"
              >
                Deactivate
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
              {tpl.items.map((item) => (
                <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{item.medicineName}</div>
                    <div className="text-slate-500">
                      {item.dosage} · <span className="font-mono">{item.frequency}</span> · {item.duration}
                      {item.instructions ? ` · ${item.instructions}` : ''}
                    </div>
                  </div>
                  <span className="font-mono text-slate-600 dark:text-slate-400 shrink-0">Qty {item.defaultQuantity}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
