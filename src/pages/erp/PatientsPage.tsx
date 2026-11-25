import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserPlus, Eye } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';

interface PatientRow {
  id: number;
  patientCode: string;
  fullName: string;
  mobile: string;
  address: string;
  upazila?: string | null;
  district?: string | null;
  age?: number | null;
  gender: string;
  branchName: string;
  registrationDate: string;
}

export default function PatientsPage() {
  const { selectedBranchId, hasPermission } = useApp();
  const { t, lang } = useI18n();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [diseases, setDiseases] = useState<Array<{ id: number; name: string; nameBn: string }>>([]);
  const [search, setSearch] = useState('');
  const [diseaseId, setDiseaseId] = useState('');
  const [registrationDate, setRegistrationDate] = useState('');
  const [crossBranch, setCrossBranch] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ diseases: Array<{ id: number; name: string; nameBn: string }> }>('/api/diseases')
      .then((d) => setDiseases(d.diseases))
      .catch(() => {});
  }, []);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId !== 'all') qs.set('branchId', selectedBranchId);
      if (search.trim()) qs.set('search', search.trim());
      if (diseaseId) qs.set('diseaseId', diseaseId);
      if (registrationDate) qs.set('registrationDate', registrationDate);
      if (crossBranch) qs.set('crossBranch', 'true');
      const res = await apiRequest<{ patients: PatientRow[] }>(`/api/patients?${qs.toString()}`);
      setPatients(res.patients);
    } catch {
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, search, diseaseId, registrationDate, crossBranch]);

  useEffect(() => {
    const timer = setTimeout(loadPatients, 200);
    return () => clearTimeout(timer);
  }, [loadPatients]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('patients')}</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'আইডি, নাম, মোবাইল, ঠিকানা, রোগ বা নিবন্ধনের তারিখ দিয়ে খুঁজুন'
              : 'Search by Global Patient ID, Name, Mobile, Address, Disease, or Registration Date'}
          </p>
        </div>
        {hasPermission('patients:create') && (
          <Link
            to="/erp/patients/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('addPatient')}</span>
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div className="relative">
          <label className="block text-xs font-medium text-slate-500 mb-1">{t('search')}</label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 bottom-3" />
          <input
            type="text"
            placeholder="ID, name, mobile, village, district..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">{t('disease')}</label>
          <select
            value={diseaseId}
            onChange={(e) => setDiseaseId(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="">All Diseases</option>
            {diseases.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {lang === 'bn' ? d.nameBn : d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Registration Date</label>
          <input
            type="date"
            value={registrationDate}
            onChange={(e) => setRegistrationDate(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
          />
        </div>

        {hasPermission('patients:cross_branch') && (
          <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={crossBranch}
              onChange={(e) => setCrossBranch(e.target.checked)}
              className="rounded border-slate-300 text-sky-700"
            />
            <span>Search across all branches</span>
          </label>
        )}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs font-semibold text-slate-500 text-left">
                <th className="py-3 px-4">Patient ID</th>
                <th className="py-3 px-4">{t('fullName')}</th>
                <th className="py-3 px-4">{t('mobileNumber')}</th>
                <th className="py-3 px-4">{t('address')}</th>
                <th className="py-3 px-4">{t('branch')}</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Loading patient registry...
                  </td>
                </tr>
              ) : patients.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center space-y-2">
                    <div className="text-sm text-slate-500">No patients match your filters.</div>
                    <Link
                      to="/erp/patients/new"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      Register first patient
                    </Link>
                  </td>
                </tr>
              ) : (
                patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 whitespace-nowrap">
                      {p.patientCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-white">{p.fullName}</div>
                      <div className="text-xs text-slate-500">
                        {p.gender} {p.age ? `· ${p.age} yrs` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">{p.mobile}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                      {p.address}
                      {p.district ? `, ${p.district}` : ''}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">{p.branchName}</td>
                    <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">{p.registrationDate}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <Link
                        to={`/erp/patients/${p.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Open Profile</span>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
