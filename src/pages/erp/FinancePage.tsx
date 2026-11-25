import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Plus, Ban, Wallet } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import {
  dhakaTodayClient,
  EXPENSE_CATEGORIES,
  formatBDT,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../../lib/utils';

interface IncomeRow {
  id: number;
  transactionCode: string;
  branchId: number;
  branchName: string;
  incomeDate: string;
  category: string;
  amount: string;
  paymentMethod: string;
  sourceType: string;
  description: string;
  status: string;
}

interface ExpenseRow {
  id: number;
  transactionCode: string;
  branchId: number;
  branchName: string;
  expenseDate: string;
  category: string;
  amount: string;
  paymentMethod: string;
  description: string;
  status: string;
}

export default function FinancePage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'income' | 'expenses'>('income');
  const [showModal, setShowModal] = useState<'income' | 'expense' | null>(null);

  const defaultBranchId =
    selectedBranchId !== 'all' ? Number(selectedBranchId) : branches[0]?.id ?? 1;

  const [incomeForm, setIncomeForm] = useState({
    branchId: defaultBranchId,
    incomeDate: dhakaTodayClient(),
    category: INCOME_CATEGORIES[3] as string,
    amount: '',
    paymentMethod: 'Cash',
    description: '',
  });

  const [expenseForm, setExpenseForm] = useState({
    branchId: defaultBranchId,
    expenseDate: dhakaTodayClient(),
    category: EXPENSE_CATEGORIES[0] as string,
    amount: '',
    paymentMethod: 'Cash',
    description: '',
  });

  const branchQuery = selectedBranchId !== 'all' ? `?branchId=${selectedBranchId}` : '';

  const { data: incomeData, isLoading: loadingIncome } = useQuery({
    queryKey: ['finance-income', selectedBranchId],
    queryFn: () => apiRequest<{ income: IncomeRow[] }>(`/api/income${branchQuery}`),
  });

  const { data: expenseData, isLoading: loadingExpenses } = useQuery({
    queryKey: ['finance-expenses', selectedBranchId],
    queryFn: () => apiRequest<{ expenses: ExpenseRow[] }>(`/api/expenses${branchQuery}`),
  });

  const createIncomeMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/income', {
        method: 'POST',
        body: JSON.stringify({
          ...incomeForm,
          branchId: selectedBranchId !== 'all' ? Number(selectedBranchId) : Number(incomeForm.branchId),
          amount: Number(incomeForm.amount),
        }),
      }),
    onSuccess: () => {
      toast('Income entry recorded.', 'success');
      setShowModal(null);
      setIncomeForm({
        branchId: defaultBranchId,
        incomeDate: dhakaTodayClient(),
        category: INCOME_CATEGORIES[3],
        amount: '',
        paymentMethod: 'Cash',
        description: '',
      });
      queryClient.invalidateQueries({ queryKey: ['finance-income'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const createExpenseMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          ...expenseForm,
          branchId: selectedBranchId !== 'all' ? Number(selectedBranchId) : Number(expenseForm.branchId),
          amount: Number(expenseForm.amount),
        }),
      }),
    onSuccess: () => {
      toast('Expense entry recorded.', 'success');
      setShowModal(null);
      setExpenseForm({
        branchId: defaultBranchId,
        expenseDate: dhakaTodayClient(),
        category: EXPENSE_CATEGORIES[0],
        amount: '',
        paymentMethod: 'Cash',
        description: '',
      });
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const cancelExpenseMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/expenses/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast('Expense marked as cancelled (preserved in audit history).', 'info');
      queryClient.invalidateQueries({ queryKey: ['finance-expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });

  const incomeRows = incomeData?.income ?? [];
  const expenseRows = expenseData?.expenses ?? [];

  const totalValidIncome = incomeRows
    .filter((r) => r.status === 'VALID')
    .reduce((acc, r) => acc + Number(r.amount), 0);
  const totalValidExpenses = expenseRows
    .filter((r) => r.status === 'VALID')
    .reduce((acc, r) => acc + Number(r.amount), 0);
  const netCashFlow = totalValidIncome - totalValidExpenses;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('finance')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Branch-scoped cash ledger. All collections, doctor visits, settlements, and expenses are audited.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowModal('income')}
            className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Record Income</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal('expense')}
            className="h-9 px-3.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Valid Total Income</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatBDT(totalValidIncome)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {incomeRows.filter((r) => r.status === 'VALID').length} valid entries
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Valid Total Expenses</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatBDT(totalValidExpenses)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {expenseRows.filter((r) => r.status === 'VALID').length} valid entries
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Net Ledger Position</span>
            <Wallet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div
            className={`mt-2 text-2xl font-bold tabular-nums ${
              netCashFlow >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatBDT(netCashFlow)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Excludes cancelled entries
          </div>
        </div>
      </div>

      {/* Tabs + Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('income')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'income'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Income Ledger ({incomeRows.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('expenses')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'expenses'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Expenses Ledger ({expenseRows.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === 'income' ? (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loadingIncome ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      Loading income transactions...
                    </td>
                  </tr>
                ) : incomeRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      No income transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  incomeRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {row.transactionCode}
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">{row.incomeDate}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{row.branchName}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {row.category}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {row.description}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {row.paymentMethod}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatBDT(row.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            row.status === 'VALID'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400 line-through'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loadingExpenses ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      Loading expenses...
                    </td>
                  </tr>
                ) : expenseRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      No expense entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  expenseRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400">
                        {row.transactionCode}
                      </td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">{row.expenseDate}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{row.branchName}</td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {row.category}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {row.description}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {row.paymentMethod}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-rose-700 dark:text-rose-400">
                        {formatBDT(row.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            row.status === 'VALID'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400 line-through'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.status === 'VALID' && (
                          <button
                            type="button"
                            onClick={() => cancelExpenseMutation.mutate(row.id)}
                            disabled={cancelExpenseMutation.isPending}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Record Income Modal */}
      {showModal === 'income' && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Record Manual Income
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createIncomeMutation.mutate();
              }}
              className="space-y-3.5"
            >
              {selectedBranchId === 'all' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch
                  </label>
                  <select
                    value={incomeForm.branchId}
                    onChange={(e) => setIncomeForm({ ...incomeForm, branchId: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={incomeForm.incomeDate}
                    onChange={(e) => setIncomeForm({ ...incomeForm, incomeDate: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Amount (BDT)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={incomeForm.amount}
                    onChange={(e) => setIncomeForm({ ...incomeForm, amount: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={incomeForm.category}
                    onChange={(e) => setIncomeForm({ ...incomeForm, category: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {INCOME_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Method
                  </label>
                  <select
                    value={incomeForm.paymentMethod}
                    onChange={(e) => setIncomeForm({ ...incomeForm, paymentMethod: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={incomeForm.description}
                  onChange={(e) => setIncomeForm({ ...incomeForm, description: e.target.value })}
                  placeholder="e.g., Diagnostic test fee or lab receipt"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(null)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={createIncomeMutation.isPending}
                  className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {createIncomeMutation.isPending ? 'Saving...' : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Expense Modal */}
      {showModal === 'expense' && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Record Clinic Expense
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createExpenseMutation.mutate();
              }}
              className="space-y-3.5"
            >
              {selectedBranchId === 'all' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch
                  </label>
                  <select
                    value={expenseForm.branchId}
                    onChange={(e) => setExpenseForm({ ...expenseForm, branchId: Number(e.target.value) })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseForm.expenseDate}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Amount (BDT)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Method
                  </label>
                  <select
                    value={expenseForm.paymentMethod}
                    onChange={(e) => setExpenseForm({ ...expenseForm, paymentMethod: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  placeholder="e.g., Monthly clinic rent or electricity bill"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(null)}
                  className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={createExpenseMutation.isPending}
                  className="h-9 px-4 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold disabled:opacity-60"
                >
                  {createExpenseMutation.isPending ? 'Saving...' : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
