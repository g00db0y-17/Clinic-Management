import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';

interface PrintModalProps {
  title: string;
  onClose: () => void;
  defaultThermal?: boolean;
  children: (format: 'a4' | 'thermal') => React.ReactNode;
}

export default function PrintModal({ title, onClose, defaultThermal = false, children }: PrintModalProps) {
  const [format, setFormat] = useState<'a4' | 'thermal'>(defaultThermal ? 'thermal' : 'a4');
  const { t, lang, toggleLang } = useI18n();

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="no-print px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h3 className="font-semibold text-slate-900 dark:text-white truncate">{title}</h3>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  format === 'a4'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                A4 Paper
              </button>
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  format === 'thermal'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                80mm Thermal
              </button>
            </div>
            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('print')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close print preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 dark:bg-slate-950">
          <div
            className={`mx-auto bg-white text-slate-900 border border-slate-200 p-6 ${
              format === 'thermal' ? 'thermal-receipt' : 'max-w-[210mm]'
            }`}
          >
            {children(format)}
          </div>
        </div>
      </div>
    </div>
  );
}
