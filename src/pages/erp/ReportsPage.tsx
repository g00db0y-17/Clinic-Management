import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { exportToCSV, exportToExcel, exportToPDF } from '../../lib/export';
import { dhakaTodayClient, formatBDT } from '../../lib/utils';
import PrintModal from '../../components/PrintModal';

const REPORT_TYPES = [
  { id: 'profit_loss', label: 'Profit & Loss Statement' },
  { id: 'branch_performance', label: 'Branch Performance Comparison' },
  { id: 'collections', label: 'Payment Collections Report' },
  { id: 'dues', label: 'Outstanding Due Report' },
  { id: 'doctor_visits', label: 'Doctor Visits & Revenue Split' },
  { id: 'patients', label: 'Patient Registration Report' },
  { id: 'diseases', label: 'Disease Category Distribution' },
  { id: 'appointments', label: 'Appointments & Serials Report' },
  { id: 'inventory', label: 'Inventory & Stock Valuation' },
] as const;

interface ReportResponse {
  type: string;
  fromDate: string;
  toDate: string;
  rows: Record<string, unknown>[];
  summary: Record<string, number>;
}

const MONEY_KEYS = new Set([
  'totalIncome',
  'totalExpense',
  'netIncome',
  'netProfit',
  'outstandingDue',
  'outstandingDoctorPayable',
  'totalOutstandingDue',
  'totalCollected',
  'totalDiscounts',
  'totalDoctorPayable',
  'totalClinicRetained',
  'stockValuation',
  'amount',
  'finalAmount',
  'paidAmount',
  'dueAmount',
  'defaultFee',
  'actualReceived',
  'discountAmount',
  'doctorPayable',
  'clinicRetained',
  'purchasePrice',
  'sellingPrice',
]);

function formatHeader(key: string): string {
  return key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
}

function formatCell(key: string, val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (MONEY_KEYS.has(key)) return formatBDT(val as number | string);
  return String(val);
}

export default function ReportsPage() {
  const { selectedBranchId, branches, toast } = useApp();
  const { t } = useI18n();
  const today = dhakaTodayClient();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [reportType, setReportType] = useState<string>('profit_loss');
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [showPrint, setShowPrint] = useState(false);

  const params = new URLSearchParams({
    type: reportType,
    fromDate,
    toDate,
  });
  if (selectedBranchId !== 'all') params.set('branchId', selectedBranchId);

  const { data, isLoading } = useQuery({
    queryKey: ['report', reportType, fromDate, toDate, selectedBranchId],
    queryFn: () => apiRequest<ReportResponse>(`/api/reports?${params.toString()}`),
  });

  const rows = data?.rows ?? [];
  const summaryEntries = Object.entries(data?.summary ?? {});
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const activeReportMeta = REPORT_TYPES.find((r) => r.id === reportType);
  const branchLabel =
    selectedBranchId === 'all'
      ? 'All Branches'
      : branches.find((b) => String(b.id) === selectedBranchId)?.name ?? 'Selected Branch';
  const subtitle = `${branchLabel} | Period: ${fromDate} to ${toDate}`;

  const handleExportPDF = () => {
    if (!rows.length) return toast('No data available to export.', 'info');
    const summaryLines = summaryEntries.map(([k, v]) => `${formatHeader(k)}: ${formatCell(k, v)}`);
    exportToPDF(
      `clinicos-${reportType}-${fromDate}-to-${toDate}`,
      activeReportMeta?.label ?? 'Clinic Report',
      subtitle,
      rows,
      summaryLines
    );
    toast('PDF report generated.', 'success');
  };

  const handleExportExcel = () => {
    if (!rows.length) return toast('No data available to export.', 'info');
    exportToExcel(
      `clinicos-${reportType}-${fromDate}-to-${toDate}`,
      activeReportMeta?.label ?? 'Report',
      rows
    );
    toast('Excel workbook downloaded.', 'success');
  };

  const handleExportCSV = () => {
    if (!rows.length) return toast('No data available to export.', 'info');
    exportToCSV(`clinicos-${reportType}-${fromDate}-to-${toDate}`, rows);
    toast('CSV file downloaded.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('reports')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time financial, clinical, doctor settlement, due, and branch performance reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="h-9 px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t('exportPdf')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('exportExcel')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('exportCsv')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPrint(true)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('print')}</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Report Type
          </label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
          />
        </div>
      </div>

      {/* Summary Strip */}
      {summaryEntries.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {summaryEntries.map(([key, val]) => (
            <div
              key={key}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatHeader(key)}
              </div>
              <div className="mt-1.5 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatCell(key, val)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Report Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeReportMeta?.label}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {rows.length} rows
          </span>
        </div>

        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Generating report...</div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No records matched this date range and branch filter.
            </div>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50">
                  {columns.map((col) => (
                    <th
                      key={col}
                      className={`py-3 px-4 whitespace-nowrap ${MONEY_KEYS.has(col) ? 'text-right' : ''}`}
                    >
                      {formatHeader(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {columns.map((col) => (
                      <td
                        key={col}
                        className={`py-3 px-4 whitespace-nowrap ${
                          MONEY_KEYS.has(col)
                            ? 'text-right font-medium tabular-nums text-slate-900 dark:text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {formatCell(col, row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Print Modal */}
      {showPrint && (
        <PrintModal title={activeReportMeta?.label ?? 'Clinic Report'} onClose={() => setShowPrint(false)}>
          {() => (
            <div className="space-y-4">
              <div className="border-b border-slate-300 pb-3 flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold">ClinicOS ERP</h2>
                  <div className="text-sm font-semibold">{activeReportMeta?.label}</div>
                  <div className="text-xs text-slate-600">{subtitle}</div>
                </div>
                <div className="text-right text-xs text-slate-600 tabular-nums">
                  Printed: {today}
                </div>
              </div>

              {summaryEntries.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-200 pb-3">
                  {summaryEntries.map(([k, v]) => (
                    <div key={k}>
                      <div className="text-[11px] text-slate-500">{formatHeader(k)}</div>
                      <div className="text-sm font-bold tabular-nums">{formatCell(k, v)}</div>
                    </div>
                  ))}
                </div>
              )}

              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    {columns.map((c) => (
                      <th key={c} className={`py-1.5 pr-2 ${MONEY_KEYS.has(c) ? 'text-right' : ''}`}>
                        {formatHeader(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((row, idx) => (
                    <tr key={idx}>
                      {columns.map((c) => (
                        <td
                          key={c}
                          className={`py-1.5 pr-2 tabular-nums ${MONEY_KEYS.has(c) ? 'text-right' : ''}`}
                        >
                          {formatCell(c, row[c])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PrintModal>
      )}
    </div>
  );
}
