import React, { useEffect, useState, useCallback } from 'react';
import { ArrowLeftRight, AlertTriangle, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { formatBDT } from '../../lib/utils';

interface InvRow {
  id: number;
  branchId: number;
  branchName: string;
  medicineCode: string;
  medicineName: string;
  genericName: string;
  dosageForm: string;
  batchNumber: string;
  expiryDate: string;
  currentStock: number;
  minStock: number;
  purchasePrice: string;
  sellingPrice: string;
  isLowStock: boolean;
  isExpired: boolean;
  isExpiringSoon: boolean;
}

export default function InventoryPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const [rows, setRows] = useState<InvRow[]>([]);
  const [alerts, setAlerts] = useState({ lowStockCount: 0, expiringSoonCount: 0 });
  const [transfers, setTransfers] = useState<
    Array<{ id: number; transferCode: string; fromBranchName: string; toBranchName: string; medicineName: string; batchNumber: string; quantity: number }>
  >([]);

  // Adjustment modal
  const [adjustRow, setAdjustRow] = useState<InvRow | null>(null);
  const [adjustType, setAdjustType] = useState<'STOCK_IN' | 'STOCK_OUT' | 'DISPENSE' | 'ADJUSTMENT'>('STOCK_OUT');
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustNotes, setAdjustNotes] = useState('');

  // Transfer modal
  const [transferRow, setTransferRow] = useState<InvRow | null>(null);
  const [toBranchId, setToBranchId] = useState('');
  const [transferQty, setTransferQty] = useState('10');
  const [transferNotes, setTransferNotes] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';
      const [invRes, trfRes] = await Promise.all([
        apiRequest<{ inventory: InvRow[]; alerts: typeof alerts }>(`/api/inventory${qs}`),
        apiRequest<{ transfers: typeof transfers }>('/api/inventory/transfers'),
      ]);
      setRows(invRes.inventory);
      setAlerts(invRes.alerts);
      setTransfers(trfRes.transfers);
    } catch {
      // handled
    }
  }, [selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRow) return;
    try {
      await apiRequest('/api/inventory/adjust', {
        method: 'POST',
        body: {
          inventoryId: adjustRow.id,
          transactionType: adjustType,
          quantity: Number(adjustQty),
          notes: adjustNotes || 'Manual stock adjustment',
        },
      });
      toast('Inventory stock updated.');
      setAdjustRow(null);
      setAdjustNotes('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Stock adjustment failed', 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferRow || !toBranchId) return;
    try {
      await apiRequest('/api/inventory/transfers', {
        method: 'POST',
        body: {
          inventoryId: transferRow.id,
          toBranchId: Number(toBranchId),
          quantity: Number(transferQty),
          notes: transferNotes || null,
        },
      });
      toast('Stock transferred between branches.');
      setTransferRow(null);
      setTransferNotes('');
      load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'Transfer failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('inventory')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Branch-level physical medicine stock, batch expiry alerts, stock adjustments, and inter-branch stock
            transfers.
          </p>
        </div>
        {(alerts.lowStockCount > 0 || alerts.expiringSoonCount > 0) && (
          <div className="flex items-center gap-3 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Low Stock: {alerts.lowStockCount} · Expiring/Expired: {alerts.expiringSoonCount}
            </span>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Medicine</th>
                <th className="py-3 px-4">Branch & Batch</th>
                <th className="py-3 px-4">Expiry</th>
                <th className="py-3 px-4 text-right">Stock / Min</th>
                <th className="py-3 px-4 text-right">Buy / Sell</th>
                <th className="py-3 px-4">Alerts</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 dark:text-white">{r.medicineName}</div>
                    <div className="text-xs text-slate-500">
                      {r.medicineCode} · {r.genericName} ({r.dosageForm})
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div>{r.branchName}</div>
                    <div className="font-mono text-slate-500">{r.batchNumber}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs">{r.expiryDate}</td>
                  <td className="py-3 px-4 text-right font-mono">
                    <span className={`font-bold ${r.isLowStock ? 'text-red-700 dark:text-red-400' : ''}`}>
                      {r.currentStock}
                    </span>
                    <span className="text-xs text-slate-500"> / {r.minStock}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs">
                    <div>{formatBDT(r.purchasePrice)}</div>
                    <div className="text-slate-500">{formatBDT(r.sellingPrice)}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    {r.isExpired && <div className="text-red-700 dark:text-red-400">Expired</div>}
                    {r.isExpiringSoon && !r.isExpired && (
                      <div className="text-amber-700 dark:text-amber-400">Expiring Soon</div>
                    )}
                    {r.isLowStock && <div className="text-red-700 dark:text-red-400">Low Stock</div>}
                    {!r.isExpired && !r.isExpiringSoon && !r.isLowStock && (
                      <span className="text-emerald-700 dark:text-emerald-400">Healthy</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => setAdjustRow(r)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>Adjust</span>
                    </button>
                    {branches.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTransferRow(r);
                          const other = branches.find((b) => b.id !== r.branchId);
                          if (other) setToBranchId(String(other.id));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-400 text-xs"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Transfer</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Transfers */}
      {transfers.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h3 className="font-semibold text-sm mb-3">Inter-Branch Stock Transfers</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {transfers.map((trf) => (
              <div key={trf.id} className="py-2 flex justify-between">
                <div>
                  <span className="font-mono font-bold mr-2">{trf.transferCode}</span>
                  <span>{trf.medicineName}</span> ({trf.batchNumber}) — {trf.fromBranchName} → {trf.toBranchName}
                </div>
                <span className="font-mono font-semibold">Qty {trf.quantity}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjust}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4"
          >
            <h3 className="font-bold text-base">Adjust Stock — {adjustRow.medicineName}</h3>
            <p className="text-xs text-slate-500">
              {adjustRow.branchName} · Batch {adjustRow.batchNumber} · Available: {adjustRow.currentStock}
            </p>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="STOCK_IN">Stock In (+)</option>
              <option value="STOCK_OUT">Stock Out (−)</option>
              <option value="DISPENSE">Dispense to Patient (−)</option>
              <option value="ADJUSTMENT">Damage / Audit Adjustment (−)</option>
            </select>
            <input
              type="number"
              required
              min={1}
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
            <input
              type="text"
              required
              placeholder="Reason / Note *"
              value={adjustNotes}
              onChange={(e) => setAdjustNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustRow(null)} className="px-4 py-2 text-xs rounded-lg border">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs rounded-lg bg-sky-700 text-white font-semibold">
                Save Adjustment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Stock Modal */}
      {transferRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransfer}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4"
          >
            <h3 className="font-bold text-base">Transfer Stock — {transferRow.medicineName}</h3>
            <p className="text-xs text-slate-500">
              From: {transferRow.branchName} · Available: {transferRow.currentStock}
            </p>
            <select
              required
              value={toBranchId}
              onChange={(e) => setToBranchId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {branches
                .filter((b) => b.id !== transferRow.branchId)
                .map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    To: {b.name}
                  </option>
                ))}
            </select>
            <input
              type="number"
              required
              min={1}
              max={transferRow.currentStock}
              value={transferQty}
              onChange={(e) => setTransferQty(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
            <input
              type="text"
              placeholder="Transfer note (Optional)"
              value={transferNotes}
              onChange={(e) => setTransferNotes(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTransferRow(null)} className="px-4 py-2 text-xs rounded-lg border">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs rounded-lg bg-sky-700 text-white font-semibold">
                Confirm Transfer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
