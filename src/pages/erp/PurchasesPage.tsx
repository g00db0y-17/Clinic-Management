import React, { useEffect, useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT } from '../../lib/utils';

export default function PurchasesPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string; phone: string; address?: string | null }>>([]);
  const [medicines, setMedicines] = useState<Array<{ id: number; medicineCode: string; name: string; genericName: string; purchasePrice: string; sellingPrice: string }>>([]);
  const [purchases, setPurchases] = useState<Array<{ id: number; purchaseCode: string; branchName: string; supplierName: string; medicineName: string; batchNumber: string; expiryDate: string; quantity: number; totalCost: string; purchaseDate: string }>>([]);

  // Purchase form
  const [supplierId, setSupplierId] = useState('');
  const [medicineId, setMedicineId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('2028-06-30');
  const [quantity, setQuantity] = useState('50');
  const [unitCost, setUnitCost] = useState('10');
  const [recordAsExpense, setRecordAsExpense] = useState(true);

  // New Medicine form
  const [medName, setMedName] = useState('');
  const [medGeneric, setMedGeneric] = useState('');
  const [medCategory, setMedCategory] = useState('General');
  const [medForm, setMedForm] = useState('Tablet');
  const [medSellPrice, setMedSellPrice] = useState('15');

  // New Supplier form
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const [sRes, mRes, pRes] = await Promise.all([
        apiRequest<{ suppliers: typeof suppliers }>('/api/suppliers'),
        apiRequest<{ medicines: typeof medicines }>('/api/medicines'),
        apiRequest<{ purchases: typeof purchases }>(`/api/purchases${qs}`),
      ]);
      setSuppliers(sRes.suppliers);
      setMedicines(mRes.medicines);
      setPurchases(pRes.purchases);
      if (!supplierId && sRes.suppliers.length > 0) setSupplierId(String(sRes.suppliers[0].id));
      if (!medicineId && mRes.medicines.length > 0) setMedicineId(String(mRes.medicines[0].id));
    } catch {
      // handled
    }
  }, [selectedBranchId, supplierId, medicineId]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const branchId = selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;
      await apiRequest('/api/purchases', {
        method: 'POST',
        body: {
          branchId,
          supplierId: Number(supplierId),
          medicineId: Number(medicineId),
          batchNumber,
          expiryDate,
          quantity: Number(quantity),
          unitCost: Number(unitCost),
          recordAsExpense,
        },
      });
      toast('Medicine purchase recorded and branch stock incremented.');
      setBatchNumber('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Purchase failed', 'error');
    }
  };

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/medicines', {
        method: 'POST',
        body: {
          name: medName,
          genericName: medGeneric,
          category: medCategory,
          dosageForm: medForm,
          sellingPrice: Number(medSellPrice) || 0,
        },
      });
      toast('Medicine added to master catalog.');
      setMedName('');
      setMedGeneric('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to add medicine', 'error');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/suppliers', {
        method: 'POST',
        body: { name: supName, phone: supPhone },
      });
      toast('Supplier added.');
      setSupName('');
      setSupPhone('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Failed to add supplier', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('purchases')}</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Record supplier purchases (automatically increments batch stock & logs expense) and manage master medicines &
          suppliers.
        </p>
      </div>

      {/* Purchase Entry */}
      <form
        onSubmit={handlePurchase}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <h2 className="text-sm font-semibold">Record Medicine Purchase (Stock In)</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            required
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            {suppliers.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            required
            value={medicineId}
            onChange={(e) => setMedicineId(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          >
            {medicines.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Batch # *"
            value={batchNumber}
            onChange={(e) => setBatchNumber(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <input
            type="date"
            required
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
          />
          <div className="flex gap-1.5">
            <input
              type="number"
              required
              min={1}
              placeholder="Qty"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-1/2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
            />
            <input
              type="number"
              required
              min={0}
              step="0.01"
              placeholder="Unit ৳"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              className="w-1/2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Record Stock In
          </button>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={recordAsExpense}
              onChange={(e) => setRecordAsExpense(e.target.checked)}
              className="rounded"
            />
            <span>Automatically record Medicine Purchase in Expenses ledger</span>
          </label>
          <span className="font-mono font-semibold">
            Total Cost: {formatBDT((Number(quantity) || 0) * (Number(unitCost) || 0))}
          </span>
        </div>
      </form>

      {/* Catalog & Supplier quick add */}
      <div className="grid lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleAddMedicine}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold">Add Medicine to Master Catalog</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="Medicine Name *"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Generic Name *"
              value={medGeneric}
              onChange={(e) => setMedGeneric(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              placeholder="Category"
              value={medCategory}
              onChange={(e) => setMedCategory(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Form"
                value={medForm}
                onChange={(e) => setMedForm(e.target.value)}
                className="w-1/2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="number"
                placeholder="Sell ৳"
                value={medSellPrice}
                onChange={(e) => setMedSellPrice(e.target.value)}
                className="w-1/2 h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold">
            Save Medicine
          </button>
        </form>

        <form
          onSubmit={handleAddSupplier}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold">Add Pharmaceutical Supplier</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="Supplier Company Name *"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="tel"
              required
              placeholder="Phone *"
              value={supPhone}
              onChange={(e) => setSupPhone(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
            />
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-700 text-white text-xs font-semibold">
            Save Supplier
          </button>
          <div className="text-xs text-slate-500 pt-1">
            Active suppliers: {suppliers.map((s) => s.name).join(' · ') || 'None'}
          </div>
        </form>
      </div>

      {/* Purchase History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
          Recent Purchases ({purchases.length})
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-left">
              <th className="py-2.5 px-4">Code & Date</th>
              <th className="py-2.5 px-4">Medicine & Batch</th>
              <th className="py-2.5 px-4">Supplier & Branch</th>
              <th className="py-2.5 px-4 text-right">Qty</th>
              <th className="py-2.5 px-4 text-right">Total Cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {purchases.map((p) => (
              <tr key={p.id}>
                <td className="py-2.5 px-4 font-mono">
                  <div className="font-bold">{p.purchaseCode}</div>
                  <div className="text-slate-500">{p.purchaseDate}</div>
                </td>
                <td className="py-2.5 px-4">
                  <div className="font-medium">{p.medicineName}</div>
                  <div className="font-mono text-slate-500">Batch {p.batchNumber} · Exp {p.expiryDate}</div>
                </td>
                <td className="py-2.5 px-4">
                  <div>{p.supplierName}</div>
                  <div className="text-slate-500">{p.branchName}</div>
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-semibold">{p.quantity}</td>
                <td className="py-2.5 px-4 text-right font-mono font-semibold">{formatBDT(p.totalCost)}</td>
              </tr>
            ))}
            {purchases.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No purchases recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
