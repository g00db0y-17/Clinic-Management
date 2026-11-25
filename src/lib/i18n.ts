import React, { createContext, useContext, useState } from 'react';

export type Lang = 'en' | 'bn';

const DICT: Record<string, { en: string; bn: string }> = {
  appName: { en: 'ClinicOS ERP', bn: 'ক্লিনিকওএস ইআরপি' },
  home: { en: 'Home', bn: 'হোম' },
  bookOnline: { en: 'Book Appointment', bn: 'অ্যাপয়েন্টমেন্ট বুকিং' },
  patientPortal: { en: 'Patient Portal', bn: 'রোগী পোর্টাল' },
  staffLogin: { en: 'Staff Login', bn: 'স্টাফ লগইন' },
  erpWorkspace: { en: 'Open ERP', bn: 'ইআরপি ড্যাশবোর্ড' },
  dashboard: { en: 'Dashboard', bn: 'ড্যাশবোর্ড' },
  patients: { en: 'Patients', bn: 'রোগী তালিকা' },
  addPatient: { en: 'Add Patient', bn: 'নতুন রোগী নিবন্ধন' },
  diseases: { en: 'Diseases', bn: 'রোগের তালিকা' },
  medicineTemplates: { en: 'Medicine Templates', bn: 'ওষুধ টেমপ্লেট' },
  prescriptions: { en: 'Prescriptions', bn: 'প্রেসক্রিপশন' },
  appointments: { en: 'Appointments', bn: 'অ্যাপয়েন্টমেন্ট' },
  liveQueue: { en: 'Live Queue', bn: 'লাইভ সিরিয়াল কিউ' },
  doctors: { en: 'Doctors', bn: 'ডাক্তার তালিকা' },
  doctorVisits: { en: 'Doctor Visits', bn: 'ডাক্তার ভিজিট ফি' },
  billing: { en: 'Billing & Dues', bn: 'বিলিং ও বকেয়া' },
  payments: { en: 'Payments Ledger', bn: 'পেমেন্ট লেজার' },
  inventory: { en: 'Inventory', bn: 'ওষুধ ইনভেন্টরি' },
  purchases: { en: 'Purchases & Suppliers', bn: 'ক্রয় ও সরবরাহকারী' },
  finance: { en: 'Income & Expenses', bn: 'আয় ও ব্যয়' },
  reports: { en: 'Reports & Export', bn: 'রিপোর্ট ও এক্সপোর্ট' },
  branches: { en: 'Branches', bn: 'শাখা ব্যবস্থাপনা' },
  staffRoles: { en: 'Staff & Roles', bn: 'স্টাফ ও রোল' },
  notifications: { en: 'Notifications', bn: 'নোটিফিকেশন' },
  auditLogs: { en: 'Audit Logs', bn: 'অডিট লগ' },
  settings: { en: 'Settings', bn: 'সিস্টেম সেটিংস' },
  allBranches: { en: 'All Branches', bn: 'সকল শাখা' },
  today: { en: 'Today', bn: 'আজ' },
  yesterday: { en: 'Yesterday', bn: 'গতকাল' },
  thisWeek: { en: 'This Week', bn: 'এই সপ্তাহ' },
  thisMonth: { en: 'This Month', bn: 'এই মাস' },
  customRange: { en: 'Custom', bn: 'কাস্টম তারিখ' },
  todayPatients: { en: "Today's Patients", bn: 'আজকের রোগী' },
  totalPatients: { en: 'Total Registered', bn: 'মোট নিবন্ধিত রোগী' },
  todayAppointments: { en: "Today's Appointments", bn: 'আজকের অ্যাপয়েন্টমেন্ট' },
  todayCollections: { en: 'Collections (Period)', bn: 'মোট আদায়' },
  outstandingDue: { en: 'Outstanding Due', bn: 'মোট বকেয়া' },
  doctorVisitCollections: { en: 'Doctor Visit Fees', bn: 'ডাক্তার ভিজিট আদায়' },
  todayExpenses: { en: 'Expenses (Period)', bn: 'মোট ব্যয়' },
  monthRevenue: { en: 'Month Revenue', bn: 'চলতি মাসের আয়' },
  monthNetIncome: { en: 'Month Net Income', bn: 'চলতি মাসের নিট আয়' },
  pendingAppointments: { en: 'Pending Bookings', bn: 'অপেক্ষমান বুকিং' },
  save: { en: 'Save', bn: 'সংরক্ষণ করুন' },
  cancel: { en: 'Cancel', bn: 'বাতিল' },
  search: { en: 'Search', bn: 'অনুসন্ধান' },
  print: { en: 'Print', bn: 'প্রিন্ট' },
  exportPdf: { en: 'Export PDF', bn: 'পিডিএফ ডাউনলোড' },
  exportExcel: { en: 'Export Excel', bn: 'এক্সেল ডাউনলোড' },
  exportCsv: { en: 'Export CSV', bn: 'সিএসভি ডাউনলোড' },
  signOut: { en: 'Sign Out', bn: 'লগআউট' },
  signInGoogle: { en: 'Sign in with Google', bn: 'গুগল দিয়ে লগইন করুন' },
  waitingRoomDisplay: { en: 'Waiting Room TV', bn: 'ওয়েটিং রুম ডিসপ্লে' },
  callNext: { en: 'Call Next', bn: 'পরবর্তী রোগী ডাকুন' },
  clinicianApprovalNotice: {
    en: 'Clinical Safety Notice: Disease templates display preconfigured clinician lists only. Every final prescription requires qualified clinician approval.',
    bn: 'চিকিৎসা নিরাপত্তা নির্দেশিকা: রোগ-ভিত্তিক টেমপ্লেট শুধুমাত্র পূর্বে নির্ধারিত তালিকা প্রদর্শন করে। প্রতিটি চূড়ান্ত প্রেসক্রিপশনের জন্য নিবন্ধিত চিকিৎসকের অনুমোদন বাধ্যতামূলক।',
  },
  fullName: { en: 'Full Name', bn: 'পূর্ণ নাম' },
  mobileNumber: { en: 'Mobile Number', bn: 'মোবাইল নম্বর' },
  address: { en: 'Full Address', bn: 'সম্পূর্ণ ঠিকানা' },
  branch: { en: 'Clinic Branch', bn: 'ক্লিনিক শাখা' },
  appointmentDate: { en: 'Appointment Date', bn: 'অ্যাপয়েন্টমেন্টের তারিখ' },
  doctor: { en: 'Preferred Doctor', bn: 'ডাক্তার নির্বাচন' },
  disease: { en: 'Condition / Disease', bn: 'রোগের ধরন' },
  confirmBooking: { en: 'Confirm Appointment & Get Serial', bn: 'বুকিং নিশ্চিত করুন ও সিরিয়াল নিন' },
  serialToken: { en: 'Serial Token', bn: 'সিরিয়াল টোকেন' },
  status: { en: 'Status', bn: 'অবস্থা' },
  actions: { en: 'Actions', bn: 'অ্যাকশন' },
  date: { en: 'Date', bn: 'তারিখ' },
  amount: { en: 'Amount', bn: 'পরিমাণ' },
  discount: { en: 'Discount', bn: 'ছাড়' },
  paid: { en: 'Paid', bn: 'পরিশোধিত' },
  due: { en: 'Remaining Due', bn: 'বকেয়া' },
  paymentMethod: { en: 'Payment Method', bn: 'পেমেন্ট মাধ্যম' },
  notes: { en: 'Notes', bn: 'নোট' },
};

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (k, fb) => fb ?? k,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>('en');

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'bn' : 'en'));
  const t = (key: string, fallback?: string) => {
    const entry = DICT[key];
    if (!entry) return fallback ?? key;
    return entry[lang] ?? entry.en;
  };

  return React.createElement(
    I18nContext.Provider,
    { value: { lang, setLang, toggleLang, t } },
    children
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
