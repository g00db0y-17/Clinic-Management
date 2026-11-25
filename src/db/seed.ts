import { db } from './index.ts';
import {
  roles,
  permissions,
  branches,
  diseases,
  medicineTemplates,
  medicineTemplateItems,
  doctors,
  suppliers,
  medicines,
  inventory,
  systemSettings,
} from './schema.ts';
import { eq } from 'drizzle-orm';

export const ALL_PERMISSIONS = [
  { code: 'dashboard:view', name: 'View Dashboard', module: 'Dashboard' },
  { code: 'branches:manage', name: 'Manage Branches', module: 'Branches' },
  { code: 'patients:view', name: 'View Patients', module: 'Patients' },
  { code: 'patients:create', name: 'Register Patients', module: 'Patients' },
  { code: 'patients:edit', name: 'Edit Patients', module: 'Patients' },
  { code: 'patients:cross_branch', name: 'Search Patients Across Branches', module: 'Patients' },
  { code: 'diseases:manage', name: 'Manage Diseases & Templates', module: 'Clinical' },
  { code: 'prescriptions:prepare', name: 'Prepare Draft Prescriptions', module: 'Clinical' },
  { code: 'prescriptions:approve', name: 'Approve Final Prescriptions', module: 'Clinical' },
  { code: 'appointments:manage', name: 'Manage Appointments & Queue', module: 'Appointments' },
  { code: 'billing:manage', name: 'Manage Billing & Collect Payments', module: 'Billing' },
  { code: 'payments:cancel', name: 'Cancel Payments with Audit', module: 'Billing' },
  { code: 'doctor_visits:manage', name: 'Manage Doctor Visits', module: 'Doctors' },
  { code: 'doctors:manage', name: 'Manage Doctors & Settlements', module: 'Doctors' },
  { code: 'inventory:manage', name: 'Manage Inventory & Purchases', module: 'Inventory' },
  { code: 'finance:manage', name: 'Manage Income & Expenses', module: 'Finance' },
  { code: 'reports:view', name: 'View & Export Reports', module: 'Reports' },
  { code: 'staff:manage', name: 'Manage Staff & Roles', module: 'Admin' },
  { code: 'audit:view', name: 'View Audit Logs', module: 'Admin' },
  { code: 'settings:manage', name: 'Manage System Settings', module: 'Admin' },
];

export const DEFAULT_ROLES = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    nameBn: 'সুপার অ্যাডমিন',
    description: 'Full access to all branches, finances, clinical configurations, and user roles.',
    defaultPermissions: ALL_PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'BRANCH_ADMIN',
    name: 'Branch Admin',
    nameBn: 'ব্রাঞ্চ অ্যাডমিন',
    description: 'Full operational management of assigned branch.',
    defaultPermissions: [
      'dashboard:view',
      'patients:view',
      'patients:create',
      'patients:edit',
      'patients:cross_branch',
      'diseases:manage',
      'prescriptions:prepare',
      'appointments:manage',
      'billing:manage',
      'payments:cancel',
      'doctor_visits:manage',
      'doctors:manage',
      'inventory:manage',
      'finance:manage',
      'reports:view',
      'staff:manage',
      'audit:view',
      'settings:manage',
    ],
  },
  {
    code: 'RECEPTIONIST',
    name: 'Receptionist',
    nameBn: 'রিসেপশনিস্ট',
    description: 'Patient registration, appointments, live queue, and authorized billing.',
    defaultPermissions: [
      'dashboard:view',
      'patients:view',
      'patients:create',
      'patients:edit',
      'patients:cross_branch',
      'prescriptions:prepare',
      'appointments:manage',
      'billing:manage',
      'doctor_visits:manage',
    ],
  },
  {
    code: 'DOCTOR',
    name: 'Doctor',
    nameBn: 'ডাক্তার',
    description: 'Assigned patients, clinical records, medicine templates, and prescription approval.',
    defaultPermissions: [
      'dashboard:view',
      'patients:view',
      'patients:edit',
      'patients:cross_branch',
      'diseases:manage',
      'prescriptions:prepare',
      'prescriptions:approve',
      'appointments:manage',
      'doctor_visits:manage',
    ],
  },
  {
    code: 'ACCOUNTANT',
    name: 'Accountant',
    nameBn: 'অ্যাকাউন্ট্যান্ট',
    description: 'Financial records, billing verification, expenses, settlements, and reports.',
    defaultPermissions: [
      'dashboard:view',
      'patients:view',
      'billing:manage',
      'payments:cancel',
      'doctor_visits:manage',
      'finance:manage',
      'reports:view',
      'audit:view',
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    nameBn: 'ইনভেন্টরি ম্যানেজার',
    description: 'Medicine catalog, stock management, purchases, suppliers, and branch transfers.',
    defaultPermissions: ['dashboard:view', 'inventory:manage', 'reports:view'],
  },
  {
    code: 'ASSISTANT',
    name: 'Assistant',
    nameBn: 'অ্যাসিস্ট্যান্ট',
    description: 'Limited clinic support tasks authorized by administration.',
    defaultPermissions: ['dashboard:view', 'patients:view', 'appointments:manage'],
  },
];

let seededOnce = false;

export async function ensureMasterData(): Promise<void> {
  if (seededOnce) return;

  try {
    // 1. Seed Permissions
    for (const perm of ALL_PERMISSIONS) {
      await db.insert(permissions).values(perm).onConflictDoNothing({ target: permissions.code });
    }

    // 2. Seed Roles
    for (const role of DEFAULT_ROLES) {
      await db.insert(roles).values(role).onConflictDoNothing({ target: roles.code });
    }

    // 3. Seed Branches (Jessore & Dhaka)
    const existingBranches = await db.select().from(branches);
    let jessoreBranchId: number;
    let dhakaBranchId: number;

    if (existingBranches.length === 0) {
      const insertedBranches = await db
        .insert(branches)
        .values([
          {
            code: 'JSR',
            slug: 'jessore',
            name: 'Jessore Branch',
            nameBn: 'যশোর শাখা',
            address: 'MK Road, Chourasta Mor, Jessore Sadar, Jessore 7400',
            phone: '+880 1711-240810',
            email: 'jessore@clinicos-erp.com',
            defaultVisitFee: '600.00',
            serialPrefix: '#',
            serialMin: 1000,
            serialMax: 9999,
            dailyAppointmentLimit: 120,
            scheduleJson: {
              openDays: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
              morningSlot: '09:00 AM - 01:30 PM',
              eveningSlot: '04:00 PM - 09:00 PM',
              holidays: ['Fri'],
            },
            isActive: true,
          },
          {
            code: 'DHK',
            slug: 'dhaka',
            name: 'Dhaka Branch',
            nameBn: 'ঢাকা শাখা',
            address: 'House 24, Road 6, Dhanmondi, Dhaka 1205',
            phone: '+880 1711-240820',
            email: 'dhaka@clinicos-erp.com',
            defaultVisitFee: '600.00',
            serialPrefix: '#',
            serialMin: 1000,
            serialMax: 9999,
            dailyAppointmentLimit: 150,
            scheduleJson: {
              openDays: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
              morningSlot: '09:30 AM - 02:00 PM',
              eveningSlot: '04:30 PM - 09:30 PM',
              holidays: ['Fri'],
            },
            isActive: true,
          },
        ])
        .returning();
      jessoreBranchId = insertedBranches[0].id;
      dhakaBranchId = insertedBranches[1].id;
    } else {
      jessoreBranchId = existingBranches[0].id;
      dhakaBranchId = existingBranches[1]?.id ?? existingBranches[0].id;
    }

    // 4. Seed Initial Diseases
    const existingDiseases = await db.select().from(diseases);
    if (existingDiseases.length === 0) {
      const insertedDiseases = await db
        .insert(diseases)
        .values([
          {
            code: 'DIS-PILES',
            name: 'Piles (Hemorrhoids)',
            nameBn: 'পাইলস (অর্শ্বরোগ)',
            description: 'Internal or external hemorrhoidal venous plexus engorgement.',
            defaultNotes: 'High-fiber diet, sitz bath twice daily, adequate hydration (3L/day).',
            followUpIntervalDays: 14,
            isActive: true,
          },
          {
            code: 'DIS-FISTULA',
            name: 'Fistula',
            nameBn: 'ফিস্টুলা (ভগন্দর)',
            description: 'Perianal fistulous tract requiring clinical evaluation and dressing.',
            defaultNotes: 'Maintain perianal hygiene, warm sitz bath after defecation, review in 10 days.',
            followUpIntervalDays: 10,
            isActive: true,
          },
          {
            code: 'DIS-FISSURE',
            name: 'Anal Fissure',
            nameBn: 'এনাল ফিশার (মলদ্বারে ফাটল)',
            description: 'Acute or chronic tear in the anoderm causing pain during defecation.',
            defaultNotes: 'Avoid straining, stool softeners, warm sitz bath before topical application.',
            followUpIntervalDays: 14,
            isActive: true,
          },
          {
            code: 'DIS-POLYPS',
            name: 'Anal Polyps',
            nameBn: 'এনাল পলিপস',
            description: 'Benign mucosal or fibroepithelial projections in the anal canal.',
            defaultNotes: 'Clinical proctoscopy follow-up recommended; monitor for bleeding.',
            followUpIntervalDays: 21,
            isActive: true,
          },
          {
            code: 'DIS-OTHER',
            name: 'Other Conditions',
            nameBn: 'অন্যান্য রোগ',
            description: 'General colorectal, gastrointestinal, or outpatient clinical presentations.',
            defaultNotes: 'Follow clinician-specific assessment notes.',
            followUpIntervalDays: 14,
            isActive: true,
          },
        ])
        .returning();

      // 5. Seed Suppliers & Master Medicines
      const [sup1, sup2] = await db
        .insert(suppliers)
        .values([
          {
            name: 'Square Pharmaceuticals Distribution',
            contactPerson: 'Mahmudul Hasan',
            phone: '+880 1713-001122',
            email: 'orders@square-dist.bd',
            address: 'Tejgaon Industrial Area, Dhaka',
          },
          {
            name: 'Incepta Healthcare Supply',
            contactPerson: 'Farhana Akter',
            phone: '+880 1713-003344',
            email: 'supply@incepta-bd.com',
            address: 'Savar, Dhaka',
          },
        ])
        .returning();

      const insertedMeds = await db
        .insert(medicines)
        .values([
          {
            medicineCode: 'MED-001',
            name: 'Template Formula A (Flavonoid 500mg)',
            genericName: 'Diosmin + Hesperidin (Clinician Template Slot)',
            category: 'Venotonic',
            strength: '500mg',
            dosageForm: 'Tablet',
            defaultSupplierId: sup1.id,
            purchasePrice: '8.50',
            sellingPrice: '12.00',
            minStock: 50,
          },
          {
            medicineCode: 'MED-002',
            name: 'Template Formula B (Ispaghula Husk)',
            genericName: 'Psyllium Fiber Sachet (Clinician Template Slot)',
            category: 'Bulk Laxative',
            strength: '3.5g',
            dosageForm: 'Powder',
            defaultSupplierId: sup1.id,
            purchasePrice: '14.00',
            sellingPrice: '20.00',
            minStock: 40,
          },
          {
            medicineCode: 'MED-003',
            name: 'Template Formula C (Soothing Ointment)',
            genericName: 'Topical Anorectal Ointment (Clinician Template Slot)',
            category: 'Topical',
            strength: '30g Tube',
            dosageForm: 'Ointment',
            defaultSupplierId: sup2.id,
            purchasePrice: '85.00',
            sellingPrice: '120.00',
            minStock: 25,
          },
          {
            medicineCode: 'MED-004',
            name: 'Template Formula D (Gastro-Protective Cap)',
            genericName: 'Esomeprazole 20mg (Clinician Template Slot)',
            category: 'PPI',
            strength: '20mg',
            dosageForm: 'Capsule',
            defaultSupplierId: sup1.id,
            purchasePrice: '5.00',
            sellingPrice: '8.00',
            minStock: 60,
          },
          {
            medicineCode: 'MED-005',
            name: 'Template Formula E (Antiseptic Sitz Solution)',
            genericName: 'Povidone-Iodine 10% (Clinician Template Slot)',
            category: 'Antiseptic',
            strength: '100ml',
            dosageForm: 'Syrup',
            defaultSupplierId: sup2.id,
            purchasePrice: '65.00',
            sellingPrice: '95.00',
            minStock: 20,
          },
          {
            medicineCode: 'MED-006',
            name: 'Template Formula F (Stool Softener Syrup)',
            genericName: 'Lactulose Solution (Clinician Template Slot)',
            category: 'Osmotic Laxative',
            strength: '100ml',
            dosageForm: 'Syrup',
            defaultSupplierId: sup2.id,
            purchasePrice: '110.00',
            sellingPrice: '150.00',
            minStock: 25,
          },
        ])
        .returning();

      // Seed branch inventory batches for both Jessore and Dhaka
      for (const bId of [jessoreBranchId, dhakaBranchId]) {
        for (let i = 0; i < insertedMeds.length; i++) {
          const med = insertedMeds[i];
          await db
            .insert(inventory)
            .values({
              branchId: bId,
              medicineId: med.id,
              batchNumber: `BTH-${bId === jessoreBranchId ? 'JSR' : 'DHK'}-260${i + 1}`,
              expiryDate: i === 4 ? '2026-12-20' : '2027-09-30',
              currentStock: i === 2 ? 14 : 120,
              minStock: med.minStock,
              purchasePrice: med.purchasePrice,
              sellingPrice: med.sellingPrice,
            })
            .onConflictDoNothing();
        }
      }

      // 6. Seed Clinician-Configured Medicine Templates (requires clinician approval per patient)
      const piles = insertedDiseases.find((d) => d.code === 'DIS-PILES')!;
      const fistula = insertedDiseases.find((d) => d.code === 'DIS-FISTULA')!;
      const fissure = insertedDiseases.find((d) => d.code === 'DIS-FISSURE')!;

      const [tplPiles, tplFistula, tplFissure] = await db
        .insert(medicineTemplates)
        .values([
          {
            diseaseId: piles.id,
            name: 'Standard Hemorrhoids Supportive Protocol',
            nameBn: 'পাইলস সাপোর্টিভ প্রোটোকল',
            description: 'Preconfigured clinician template for Grade I–II hemorrhoids. Requires clinician review.',
            clinicalNotes: 'Advise warm sitz bath 15 min BD and fiber-rich diet.',
          },
          {
            diseaseId: fistula.id,
            name: 'Perianal Fistula Dressing & Hygiene Protocol',
            nameBn: 'ফিস্টুলা ড্রেসিং ও পরিচর্যা প্রোটোকল',
            description: 'Preconfigured clinician hygiene and supportive care template. Requires clinician approval.',
            clinicalNotes: 'Keep tract area clean and dry; schedule follow-up examination.',
          },
          {
            diseaseId: fissure.id,
            name: 'Acute Anal Fissure Conservative Protocol',
            nameBn: 'এনাল ফিশার কনজারভেটিভ প্রোটোকল',
            description: 'Preconfigured clinician template for acute fissure relief. Requires clinician review.',
            clinicalNotes: 'Avoid constipation and spicy foods; review after 14 days.',
          },
        ])
        .returning();

      await db.insert(medicineTemplateItems).values([
        {
          templateId: tplPiles.id,
          medicineId: insertedMeds[0].id,
          medicineName: insertedMeds[0].name,
          dosage: '1 Tablet',
          frequency: '1 + 0 + 1',
          duration: '14 Days',
          instructions: 'After meal (খাবারের পরে)',
          defaultQuantity: 28,
          sortOrder: 1,
        },
        {
          templateId: tplPiles.id,
          medicineId: insertedMeds[1].id,
          medicineName: insertedMeds[1].name,
          dosage: '1 Sachet',
          frequency: '0 + 0 + 1',
          duration: '14 Days',
          instructions: 'Mix with 1 glass of water at bedtime',
          defaultQuantity: 14,
          sortOrder: 2,
        },
        {
          templateId: tplPiles.id,
          medicineId: insertedMeds[2].id,
          medicineName: insertedMeds[2].name,
          dosage: 'Thin layer',
          frequency: '2 times daily',
          duration: '10 Days',
          instructions: 'Apply locally after warm sitz bath',
          defaultQuantity: 1,
          sortOrder: 3,
        },
        {
          templateId: tplPiles.id,
          medicineId: insertedMeds[3].id,
          medicineName: insertedMeds[3].name,
          dosage: '1 Capsule',
          frequency: '1 + 0 + 0',
          duration: '14 Days',
          instructions: '30 minutes before breakfast',
          defaultQuantity: 14,
          sortOrder: 4,
        },
        {
          templateId: tplFistula.id,
          medicineId: insertedMeds[4].id,
          medicineName: insertedMeds[4].name,
          dosage: '2 capfuls in warm water',
          frequency: '2 times daily',
          duration: '10 Days',
          instructions: 'Sitz bath immersion for 10–15 minutes',
          defaultQuantity: 1,
          sortOrder: 1,
        },
        {
          templateId: tplFistula.id,
          medicineId: insertedMeds[5].id,
          medicineName: insertedMeds[5].name,
          dosage: '2 tsp (10ml)',
          frequency: '0 + 0 + 1',
          duration: '10 Days',
          instructions: 'At bedtime with water',
          defaultQuantity: 1,
          sortOrder: 2,
        },
        {
          templateId: tplFistula.id,
          medicineId: insertedMeds[3].id,
          medicineName: insertedMeds[3].name,
          dosage: '1 Capsule',
          frequency: '1 + 0 + 1',
          duration: '10 Days',
          instructions: 'Before meal',
          defaultQuantity: 20,
          sortOrder: 3,
        },
        {
          templateId: tplFissure.id,
          medicineId: insertedMeds[2].id,
          medicineName: insertedMeds[2].name,
          dosage: 'Local application',
          frequency: '2 times daily',
          duration: '14 Days',
          instructions: 'Before and after defecation',
          defaultQuantity: 1,
          sortOrder: 1,
        },
        {
          templateId: tplFissure.id,
          medicineId: insertedMeds[5].id,
          medicineName: insertedMeds[5].name,
          dosage: '2 tsp (10ml)',
          frequency: '0 + 0 + 1',
          duration: '14 Days',
          instructions: 'Nightly stool softening',
          defaultQuantity: 1,
          sortOrder: 2,
        },
        {
          templateId: tplFissure.id,
          medicineId: insertedMeds[1].id,
          medicineName: insertedMeds[1].name,
          dosage: '1 Sachet',
          frequency: '0 + 0 + 1',
          duration: '14 Days',
          instructions: 'With plenty of water',
          defaultQuantity: 14,
          sortOrder: 3,
        },
      ]);
    }

    // 7. Seed Initial Doctors if none exist
    const existingDoctors = await db.select().from(doctors);
    if (existingDoctors.length === 0) {
      await db.insert(doctors).values([
        {
          branchId: jessoreBranchId,
          name: 'Dr. Rafiqul Islam',
          nameBn: 'ডা. রফিকুল ইসলাম',
          specialization: 'Colorectal & Proctology Specialist',
          qualification: 'MBBS, FCPS (Surgery)',
          bmdcNumber: 'A-48219',
          phone: '+880 1711-550101',
          email: 'dr.rafiqul@clinicos-erp.com',
          defaultVisitFee: '600.00',
          compensationModel: 'FIXED_PER_VISIT',
          compensationValue: '400.00',
          scheduleJson: { days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'], hours: '10:00 AM - 08:00 PM' },
        },
        {
          branchId: dhakaBranchId,
          name: 'Dr. Nasreen Sultana',
          nameBn: 'ডা. নাসরিন সুলতানা',
          specialization: 'Colorectal & General Surgeon',
          qualification: 'MBBS, MS (General Surgery)',
          bmdcNumber: 'A-51904',
          phone: '+880 1711-550202',
          email: 'dr.nasreen@clinicos-erp.com',
          defaultVisitFee: '600.00',
          compensationModel: 'PERCENTAGE',
          compensationValue: '70.00',
          scheduleJson: { days: ['Sat', 'Sun', 'Tue', 'Wed', 'Thu'], hours: '11:00 AM - 09:00 PM' },
        },
        {
          branchId: dhakaBranchId,
          name: 'Dr. Tariqul Alam',
          nameBn: 'ডা. তারিকুল আলম',
          specialization: 'Gastroenterology & Proctology',
          qualification: 'MBBS, BCS (Health), MD',
          bmdcNumber: 'A-60312',
          phone: '+880 1711-550303',
          email: 'dr.tariqul@clinicos-erp.com',
          defaultVisitFee: '600.00',
          compensationModel: 'FIXED_PER_VISIT',
          compensationValue: '420.00',
          scheduleJson: { days: ['Sat', 'Mon', 'Wed', 'Thu'], hours: '04:00 PM - 09:00 PM' },
        },
      ]);
    }

    // 8. Seed Global System Settings
    const existingSettings = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.settingKey, 'clinic_profile'));

    if (existingSettings.length === 0) {
      await db
        .insert(systemSettings)
        .values([
          {
            branchId: null,
            settingKey: 'clinic_profile',
            valueJson: {
              clinicName: 'ClinicOS Specialized Healthcare',
              clinicNameBn: 'ক্লিনিকওএস স্পেশালাইজড হেলথকেয়ার',
              tagline: 'Multi-Branch Colorectal & Outpatient Care',
              currency: 'BDT',
              currencySymbol: '৳',
              timezone: 'Asia/Dhaka',
              defaultLanguage: 'en',
              defaultDoctorVisitFee: 600,
              dateFormat: 'DD MMM YYYY',
              printHeaderNote: 'Clinician-approved outpatient records & transparent billing.',
              whatsappEnabled: false,
              smsEnabled: false,
            },
          },
          {
            branchId: null,
            settingKey: 'payment_methods',
            valueJson: ['Cash', 'bKash', 'Nagad', 'Bank Transfer', 'Other'],
          },
          {
            branchId: null,
            settingKey: 'expense_categories',
            valueJson: [
              'Staff Salary',
              'Rent',
              'Electricity',
              'Internet',
              'Medicine Purchase',
              'Doctor Payment',
              'Maintenance',
              'Marketing',
              'Other Expenses',
            ],
          },
        ])
        .onConflictDoNothing();
    }

    seededOnce = true;
  } catch (err) {
    console.error('Master data seed warning:', err);
  }
}
