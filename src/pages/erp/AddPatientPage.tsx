import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AlertTriangle, UserPlus, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../lib/i18n';
import { BD_DISTRICTS } from '../../lib/utils';

interface DuplicateMatch {
  id: number;
  patientCode: string;
  fullName: string;
  mobile: string;
  address: string;
  branchName: string;
  registrationDate: string;
}

export default function AddPatientPage() {
  const { branches, selectedBranchId, toast } = useApp();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [altMobile, setAltMobile] = useState('');
  const [address, setAddress] = useState('');
  const [village, setVillage] = useState('');
  const [unionWard, setUnionWard] = useState('');
  const [upazila, setUpazila] = useState('');
  const [district, setDistrict] = useState('Jessore');
  const [age, setAge] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [branchId, setBranchId] = useState(
    selectedBranchId !== 'all' ? selectedBranchId : branches[0] ? String(branches[0].id) : ''
  );
  const [diseases, setDiseases] = useState<Array<{ id: number; name: string; nameBn: string }>>([]);
  const [selectedDiseaseIds, setSelectedDiseaseIds] = useState<number[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && branches.length > 0) setBranchId(String(branches[0].id));
  }, [branches, branchId]);

  useEffect(() => {
    apiRequest<{ diseases: Array<{ id: number; name: string; nameBn: string }> }>('/api/diseases')
      .then((d) => setDiseases(d.diseases))
      .catch(() => {});
  }, []);

  // Real-time duplicate mobile check
  useEffect(() => {
    const clean = mobile.trim();
    if (clean.length < 7) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<{ duplicates: DuplicateMatch[] }>(`/api/patients/check-duplicate?mobile=${encodeURIComponent(clean)}`)
        .then((res) => setDuplicates(res.duplicates))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [mobile]);

  const toggleDisease = (id: number) => {
    setSelectedDiseaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fullAddress =
        address.trim() ||
        [village, unionWard, upazila, district].filter(Boolean).join(', ') ||
        'Bangladesh';
      const res = await apiRequest<{ patient: { id: number; patientCode: string } }>('/api/patients', {
        method: 'POST',
        body: {
          fullName,
          mobile,
          altMobile: altMobile || null,
          address: fullAddress,
          village: village || null,
          unionWard: unionWard || null,
          upazila: upazila || null,
          district: district || null,
          age: age ? Number(age) : null,
          dateOfBirth: dateOfBirth || null,
          gender,
          bloodGroup: bloodGroup || null,
          emergencyContact: emergencyContact || null,
          medicalNotes: medicalNotes || null,
          branchId: branchId ? Number(branchId) : undefined,
          diseaseIds: selectedDiseaseIds,
          allowDuplicate,
        },
      });
      toast(`Patient ${res.patient.patientCode} registered successfully.`);
      navigate(`/erp/patients/${res.patient.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to register patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/erp/patients"
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{t('addPatient')}</h1>
          <p className="text-xs text-slate-500">
            Global Patient ID is assigned automatically and remains permanent across all clinic branches.
          </p>
        </div>
      </div>

      {/* Duplicate Warning Banner */}
      {duplicates.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold">Possible Duplicate Patient Detected</h3>
              <p className="text-xs mt-0.5">
                A patient with mobile <span className="font-mono font-semibold">{mobile}</span> already exists in
                ClinicOS. Select the existing profile to avoid duplicate records.
              </p>
            </div>
          </div>
          <div className="divide-y divide-amber-200 dark:divide-amber-800 bg-white dark:bg-slate-900 rounded-lg border border-amber-200 dark:border-amber-800">
            {duplicates.map((dup) => (
              <div key={dup.id} className="p-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 mr-2">
                    {dup.patientCode}
                  </span>
                  <span className="font-medium">{dup.fullName}</span>
                  <div className="text-xs text-slate-500">
                    {dup.branchName} · {dup.address} · Registered {dup.registrationDate}
                  </div>
                </div>
                <Link
                  to={`/erp/patients/${dup.id}`}
                  className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Open Existing Profile
                </Link>
              </div>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={allowDuplicate}
              onChange={(e) => setAllowDuplicate(e.target.checked)}
              className="rounded"
            />
            <span>Register as a separate family member sharing this mobile number</span>
          </label>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6"
      >
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">{t('fullName')} *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">{t('branch')} *</label>
            <select
              required
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {lang === 'bn' ? b.nameBn : b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Primary Mobile *</label>
            <input
              type="tel"
              required
              placeholder="017XXXXXXXX"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Alternative Mobile</label>
            <input
              type="tel"
              value={altMobile}
              onChange={(e) => setAltMobile(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Gender *</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Age (Years)</label>
            <input
              type="number"
              min={0}
              max={130}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Date of Birth</label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Blood Group</label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="">Select</option>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bangladesh Address Section */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Bangladesh Location & Address</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Village / Area
              </label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Union / Ward
              </label>
              <input
                type="text"
                value={unionWard}
                onChange={(e) => setUnionWard(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Upazila</label>
              <input
                type="text"
                value={upazila}
                onChange={(e) => setUpazila(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">District</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {BD_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold mb-1">{t('address')} *</label>
              <input
                type="text"
                required
                placeholder="House, Road, Village/Area, Upazila, District"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Emergency Contact
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Conditions / Diseases */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Presenting Conditions (Multiple allowed)
          </h2>
          <div className="flex flex-wrap gap-3">
            {diseases.map((d) => (
              <label
                key={d.id}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <input
                  type="checkbox"
                  checked={selectedDiseaseIds.includes(d.id)}
                  onChange={() => toggleDisease(d.id)}
                  className="rounded border-slate-300 text-sky-700"
                />
                <span>{lang === 'bn' ? d.nameBn : d.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Initial Medical Notes</label>
          <textarea
            rows={2}
            value={medicalNotes}
            onChange={(e) => setMedicalNotes(e.target.value)}
            className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to="/erp/patients"
            className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
          >
            {t('cancel')}
          </Link>
          <button
            type="submit"
            disabled={submitting || (duplicates.length > 0 && !allowDuplicate)}
            className="px-5 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? 'Registering...' : 'Register Patient'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
