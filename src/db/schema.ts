import {
  pgTable,
  serial,
  text,
  integer,
  numeric,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// 1. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nameBn: text('name_bn').notNull(),
  description: text('description'),
  defaultPermissions: jsonb('default_permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Permissions
export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  module: text('module').notNull(),
  description: text('description'),
});

// 3. Branches
export const branches = pgTable('branches', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameBn: text('name_bn').notNull(),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  defaultVisitFee: numeric('default_visit_fee', { precision: 12, scale: 2 }).notNull().default('600.00'),
  serialPrefix: text('serial_prefix').notNull().default('#'),
  serialMin: integer('serial_min').notNull().default(1000),
  serialMax: integer('serial_max').notNull().default(9999),
  dailyAppointmentLimit: integer('daily_appointment_limit').notNull().default(120),
  scheduleJson: jsonb('schedule_json').$type<Record<string, unknown>>().notNull().default({}),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Users (linked to Firebase Auth UID)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    passwordHash: text('password_hash'),
    phone: text('phone'),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    branchId: integer('branch_id').references(() => branches.id),
    isActive: boolean('is_active').notNull().default(true),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_branch').on(table.branchId)]
);

// 5. User Permissions (per-user overrides)
export const userPermissions = pgTable(
  'user_permissions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    permissionCode: text('permission_code').notNull(),
    granted: boolean('granted').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_user_permission').on(table.userId, table.permissionCode)]
);

// 6. Doctors
export const doctors = pgTable(
  'doctors',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    name: text('name').notNull(),
    nameBn: text('name_bn'),
    specialization: text('specialization').notNull(),
    qualification: text('qualification').notNull(),
    bmdcNumber: text('bmdc_number'),
    phone: text('phone').notNull(),
    email: text('email'),
    defaultVisitFee: numeric('default_visit_fee', { precision: 12, scale: 2 }).notNull().default('600.00'),
    compensationModel: text('compensation_model').notNull().default('FIXED_PER_VISIT'), // FIXED_PER_VISIT | PERCENTAGE | MONTHLY_SALARY | CUSTOM
    compensationValue: numeric('compensation_value', { precision: 12, scale: 2 }).notNull().default('400.00'),
    scheduleJson: jsonb('schedule_json').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_doctors_branch').on(table.branchId)]
);

// 7. Staff
export const staff = pgTable(
  'staff',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    employeeCode: text('employee_code').notNull().unique(),
    fullName: text('full_name').notNull(),
    designation: text('designation').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    salary: numeric('salary', { precision: 12, scale: 2 }).notNull().default('0.00'),
    joinDate: text('join_date').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_staff_branch').on(table.branchId)]
);

// 8. Patients (Global unique Patient ID across all branches)
export const patients = pgTable(
  'patients',
  {
    id: serial('id').primaryKey(),
    patientCode: text('patient_code').notNull().unique(),
    fullName: text('full_name').notNull(),
    mobile: text('mobile').notNull(),
    altMobile: text('alt_mobile'),
    address: text('address').notNull(),
    village: text('village'),
    unionWard: text('union_ward'),
    upazila: text('upazila'),
    district: text('district'),
    age: integer('age'),
    dateOfBirth: text('date_of_birth'),
    gender: text('gender').notNull(), // Male | Female | Other
    bloodGroup: text('blood_group'),
    emergencyContact: text('emergency_contact'),
    photoUrl: text('photo_url'),
    primaryBranchId: integer('primary_branch_id')
      .references(() => branches.id)
      .notNull(),
    registrationDate: text('registration_date').notNull(),
    medicalNotes: text('medical_notes'),
    createdBy: integer('created_by').references(() => users.id),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_patients_mobile').on(table.mobile),
    index('idx_patients_branch').on(table.primaryBranchId),
    index('idx_patients_reg_date').on(table.registrationDate),
  ]
);

// 9. Patient Branch Records
export const patientBranchRecords = pgTable(
  'patient_branch_records',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    firstVisitDate: text('first_visit_date').notNull(),
    lastVisitDate: text('last_visit_date').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_patient_branch').on(table.patientId, table.branchId)]
);

// 10. Diseases
export const diseases = pgTable('diseases', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nameBn: text('name_bn').notNull(),
  description: text('description'),
  defaultNotes: text('default_notes'),
  followUpIntervalDays: integer('follow_up_interval_days').notNull().default(14),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 11. Patient Diseases (multiple conditions per patient)
export const patientDiseases = pgTable(
  'patient_diseases',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    diseaseId: integer('disease_id')
      .references(() => diseases.id)
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    doctorId: integer('doctor_id').references(() => doctors.id),
    notes: text('notes'),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | RECOVERED | FOLLOW_UP
    diagnosedDate: text('diagnosed_date').notNull(),
    nextFollowUpDate: text('next_follow_up_date'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_patient_diseases_patient').on(table.patientId)]
);

// 12. Suppliers
export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  contactPerson: text('contact_person'),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Medicines (Master catalog, separate from disease templates and branch stock)
export const medicines = pgTable('medicines', {
  id: serial('id').primaryKey(),
  medicineCode: text('medicine_code').notNull().unique(),
  name: text('name').notNull(),
  genericName: text('generic_name').notNull(),
  category: text('category').notNull(),
  strength: text('strength'),
  dosageForm: text('dosage_form').notNull(), // Tablet | Capsule | Syrup | Ointment | Suppository | Injection | Powder
  defaultSupplierId: integer('default_supplier_id').references(() => suppliers.id),
  purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
  sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
  minStock: integer('min_stock').notNull().default(20),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 14. Medicine Templates (Clinician-configured templates per disease)
export const medicineTemplates = pgTable(
  'medicine_templates',
  {
    id: serial('id').primaryKey(),
    diseaseId: integer('disease_id')
      .references(() => diseases.id)
      .notNull(),
    name: text('name').notNull(),
    nameBn: text('name_bn'),
    description: text('description'),
    clinicalNotes: text('clinical_notes'),
    createdBy: integer('created_by').references(() => users.id),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_med_templates_disease').on(table.diseaseId)]
);

// 15. Medicine Template Items
export const medicineTemplateItems = pgTable(
  'medicine_template_items',
  {
    id: serial('id').primaryKey(),
    templateId: integer('template_id')
      .references(() => medicineTemplates.id, { onDelete: 'cascade' })
      .notNull(),
    medicineId: integer('medicine_id').references(() => medicines.id),
    medicineName: text('medicine_name').notNull(),
    dosage: text('dosage').notNull(),
    frequency: text('frequency').notNull(),
    duration: text('duration').notNull(),
    instructions: text('instructions'),
    defaultQuantity: integer('default_quantity').notNull().default(10),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [index('idx_med_template_items_tpl').on(table.templateId)]
);

// 16. Prescriptions (Requires explicit clinician approval before finalization)
export const prescriptions = pgTable(
  'prescriptions',
  {
    id: serial('id').primaryKey(),
    prescriptionCode: text('prescription_code').notNull().unique(),
    patientId: integer('patient_id')
      .references(() => patients.id)
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    doctorId: integer('doctor_id')
      .references(() => doctors.id)
      .notNull(),
    diseaseId: integer('disease_id').references(() => diseases.id),
    templateId: integer('template_id').references(() => medicineTemplates.id),
    status: text('status').notNull().default('PENDING_APPROVAL'), // PENDING_APPROVAL | APPROVED | DISPENSED | CANCELLED
    clinicianNotes: text('clinician_notes'),
    followUpDate: text('follow_up_date'),
    preparedBy: integer('prepared_by').references(() => users.id),
    approvedBy: integer('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_prescriptions_patient').on(table.patientId),
    index('idx_prescriptions_branch').on(table.branchId),
  ]
);

// 17. Prescription Items
export const prescriptionItems = pgTable(
  'prescription_items',
  {
    id: serial('id').primaryKey(),
    prescriptionId: integer('prescription_id')
      .references(() => prescriptions.id, { onDelete: 'cascade' })
      .notNull(),
    medicineId: integer('medicine_id').references(() => medicines.id),
    medicineName: text('medicine_name').notNull(),
    dosage: text('dosage').notNull(),
    frequency: text('frequency').notNull(),
    duration: text('duration').notNull(),
    instructions: text('instructions'),
    quantity: integer('quantity').notNull().default(1),
  },
  (table) => [index('idx_prescription_items_rx').on(table.prescriptionId)]
);

// 18. Appointments
export const appointments = pgTable(
  'appointments',
  {
    id: serial('id').primaryKey(),
    appointmentCode: text('appointment_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    patientId: integer('patient_id').references(() => patients.id),
    doctorId: integer('doctor_id').references(() => doctors.id),
    diseaseId: integer('disease_id').references(() => diseases.id),
    patientName: text('patient_name').notNull(),
    mobile: text('mobile').notNull(),
    address: text('address').notNull(),
    appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD (Asia/Dhaka)
    timeSlot: text('time_slot'),
    serialNumber: text('serial_number').notNull(),
    status: text('status').notNull().default('PENDING'), // PENDING | CONFIRMED | ARRIVED | WAITING | CALLED | COMPLETED | CANCELLED | NO_SHOW
    source: text('source').notNull().default('ONLINE'), // ONLINE | WALK_IN | PHONE
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_appointments_branch_date').on(table.branchId, table.appointmentDate),
    index('idx_appointments_mobile').on(table.mobile),
  ]
);

// 19. Serial Tokens (Enforces DB uniqueness per branch + date; cancelled tokens never reused)
export const serialTokens = pgTable(
  'serial_tokens',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    appointmentDate: text('appointment_date').notNull(),
    serialNumber: text('serial_number').notNull(),
    appointmentId: integer('appointment_id').references(() => appointments.id),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | CANCELLED
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_serial_branch_date_num').on(
      table.branchId,
      table.appointmentDate,
      table.serialNumber
    ),
  ]
);

// 20. Queue Entries (Decoupled from random booking token)
export const queueEntries = pgTable(
  'queue_entries',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    appointmentId: integer('appointment_id')
      .references(() => appointments.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    appointmentDate: text('appointment_date').notNull(),
    serialNumber: text('serial_number').notNull(),
    patientName: text('patient_name').notNull(),
    doctorId: integer('doctor_id').references(() => doctors.id),
    queuePosition: integer('queue_position').notNull(),
    status: text('status').notNull().default('WAITING'), // WAITING | CALLED | COMPLETED | SKIPPED | CANCELLED
    calledAt: timestamp('called_at'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_queue_branch_date').on(table.branchId, table.appointmentDate)]
);

// 21. Invoices
export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    patientId: integer('patient_id')
      .references(() => patients.id)
      .notNull(),
    invoiceDate: text('invoice_date').notNull(),
    totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    finalAmount: numeric('final_amount', { precision: 12, scale: 2 }).notNull(),
    paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    dueAmount: numeric('due_amount', { precision: 12, scale: 2 }).notNull(),
    status: text('status').notNull().default('UNPAID'), // UNPAID | PARTIAL | PAID | CANCELLED
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_invoices_branch_date').on(table.branchId, table.invoiceDate),
    index('idx_invoices_patient').on(table.patientId),
  ]
);

// 22. Invoice Items
export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .references(() => invoices.id, { onDelete: 'cascade' })
      .notNull(),
    itemType: text('item_type').notNull().default('TREATMENT'), // TREATMENT | MEDICINE | PROCEDURE | OTHER
    description: text('description').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull(),
    totalPrice: numeric('total_price', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [index('idx_invoice_items_inv').on(table.invoiceId)]
);

// 23. Payments (Immutable ledger with audit trail on cancellation)
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    receiptNumber: text('receipt_number').notNull().unique(),
    invoiceId: integer('invoice_id')
      .references(() => invoices.id)
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    patientId: integer('patient_id')
      .references(() => patients.id)
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull(), // Cash | bKash | Nagad | Bank Transfer | Other
    paymentDate: text('payment_date').notNull(),
    reference: text('reference'),
    notes: text('notes'),
    status: text('status').notNull().default('VALID'), // VALID | CANCELLED
    cancelledBy: integer('cancelled_by').references(() => users.id),
    cancelledReason: text('cancelled_reason'),
    cancelledAt: timestamp('cancelled_at'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payments_branch_date').on(table.branchId, table.paymentDate),
    index('idx_payments_invoice').on(table.invoiceId),
  ]
);

// 24. Doctor Visits (Default ৳600, editable actual received amount & discount, tracks doctor payable vs clinic retained)
export const doctorVisits = pgTable(
  'doctor_visits',
  {
    id: serial('id').primaryKey(),
    visitCode: text('visit_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    patientId: integer('patient_id')
      .references(() => patients.id)
      .notNull(),
    doctorId: integer('doctor_id')
      .references(() => doctors.id)
      .notNull(),
    visitDate: text('visit_date').notNull(),
    defaultFee: numeric('default_fee', { precision: 12, scale: 2 }).notNull().default('600.00'),
    actualReceived: numeric('actual_received', { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
    doctorPayable: numeric('doctor_payable', { precision: 12, scale: 2 }).notNull().default('0.00'),
    clinicRetained: numeric('clinic_retained', { precision: 12, scale: 2 }).notNull().default('0.00'),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    notes: text('notes'),
    status: text('status').notNull().default('VALID'), // VALID | CANCELLED
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_doc_visits_branch_date').on(table.branchId, table.visitDate),
    index('idx_doc_visits_doctor').on(table.doctorId),
  ]
);

// 25. Doctor Settlements
export const doctorSettlements = pgTable(
  'doctor_settlements',
  {
    id: serial('id').primaryKey(),
    settlementCode: text('settlement_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    doctorId: integer('doctor_id')
      .references(() => doctors.id)
      .notNull(),
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    totalVisits: integer('total_visits').notNull().default(0),
    totalPayable: numeric('total_payable', { precision: 12, scale: 2 }).notNull(),
    amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Bank Transfer'),
    paymentDate: text('payment_date').notNull(),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_doc_settlements_doctor').on(table.doctorId)]
);

// 26. Expenses
export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    transactionCode: text('transaction_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    expenseDate: text('expense_date').notNull(),
    category: text('category').notNull(), // Staff Salary | Rent | Electricity | Internet | Medicine Purchase | Doctor Payment | Maintenance | Marketing | Other Expenses
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    description: text('description').notNull(),
    attachmentUrl: text('attachment_url'),
    status: text('status').notNull().default('VALID'), // VALID | CANCELLED
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_expenses_branch_date').on(table.branchId, table.expenseDate)]
);

// 27. Income Transactions (Unified ledger preventing duplicate revenue counting)
export const incomeTransactions = pgTable(
  'income_transactions',
  {
    id: serial('id').primaryKey(),
    transactionCode: text('transaction_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    incomeDate: text('income_date').notNull(),
    category: text('category').notNull(), // Patient Treatment Collection | Doctor Visit Collection | Medicine Sales | Other Income
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    sourceType: text('source_type'), // PAYMENT | DOCTOR_VISIT | MEDICINE_SALE | MANUAL
    sourceId: integer('source_id'),
    description: text('description').notNull(),
    status: text('status').notNull().default('VALID'), // VALID | CANCELLED
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_income_branch_date').on(table.branchId, table.incomeDate),
    index('idx_income_source').on(table.sourceType, table.sourceId),
  ]
);

// 28. Medicine Purchases
export const medicinePurchases = pgTable(
  'medicine_purchases',
  {
    id: serial('id').primaryKey(),
    purchaseCode: text('purchase_code').notNull().unique(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    supplierId: integer('supplier_id')
      .references(() => suppliers.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    batchNumber: text('batch_number').notNull(),
    expiryDate: text('expiry_date').notNull(),
    quantity: integer('quantity').notNull(),
    unitCost: numeric('unit_cost', { precision: 12, scale: 2 }).notNull(),
    totalCost: numeric('total_cost', { precision: 12, scale: 2 }).notNull(),
    purchaseDate: text('purchase_date').notNull(),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_purchases_branch').on(table.branchId)]
);

// 29. Inventory (Branch-wise physical stock & batches)
export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    batchNumber: text('batch_number').notNull(),
    expiryDate: text('expiry_date').notNull(),
    currentStock: integer('current_stock').notNull().default(0),
    minStock: integer('min_stock').notNull().default(20),
    purchasePrice: numeric('purchase_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    sellingPrice: numeric('selling_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_inventory_branch_med_batch').on(
      table.branchId,
      table.medicineId,
      table.batchNumber
    ),
    index('idx_inventory_branch').on(table.branchId),
  ]
);

// 30. Inventory Transactions
export const inventoryTransactions = pgTable(
  'inventory_transactions',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    inventoryId: integer('inventory_id').references(() => inventory.id),
    transactionType: text('transaction_type').notNull(), // STOCK_IN | STOCK_OUT | DISPENSE | ADJUSTMENT | TRANSFER_IN | TRANSFER_OUT
    quantity: integer('quantity').notNull(),
    previousStock: integer('previous_stock').notNull(),
    newStock: integer('new_stock').notNull(),
    referenceType: text('reference_type'),
    referenceId: integer('reference_id'),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_inv_tx_branch').on(table.branchId)]
);

// 31. Stock Transfers
export const stockTransfers = pgTable(
  'stock_transfers',
  {
    id: serial('id').primaryKey(),
    transferCode: text('transfer_code').notNull().unique(),
    fromBranchId: integer('from_branch_id')
      .references(() => branches.id)
      .notNull(),
    toBranchId: integer('to_branch_id')
      .references(() => branches.id)
      .notNull(),
    medicineId: integer('medicine_id')
      .references(() => medicines.id)
      .notNull(),
    batchNumber: text('batch_number').notNull(),
    quantity: integer('quantity').notNull(),
    status: text('status').notNull().default('COMPLETED'),
    notes: text('notes'),
    createdBy: integer('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_stock_transfers_from').on(table.fromBranchId)]
);

// 32. Notifications
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').references(() => branches.id),
    recipientPhone: text('recipient_phone'),
    recipientEmail: text('recipient_email'),
    channel: text('channel').notNull().default('IN_APP'), // IN_APP | WHATSAPP | SMS | EMAIL
    title: text('title').notNull(),
    message: text('message').notNull(),
    status: text('status').notNull().default('SENT'), // QUEUED | SENT | READ
    relatedType: text('related_type'),
    relatedId: integer('related_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_branch').on(table.branchId)]
);

// 33. Documents (Patient uploaded medical records/reports)
export const documents = pgTable(
  'documents',
  {
    id: serial('id').primaryKey(),
    patientId: integer('patient_id')
      .references(() => patients.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: integer('branch_id')
      .references(() => branches.id)
      .notNull(),
    title: text('title').notNull(),
    documentType: text('document_type').notNull().default('LAB_REPORT'),
    fileUrl: text('file_url').notNull(),
    fileSize: integer('file_size'),
    mimeType: text('mime_type'),
    notes: text('notes'),
    uploadedBy: integer('uploaded_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_documents_patient').on(table.patientId)]
);

// 34. Audit Logs
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    userEmail: text('user_email'),
    branchId: integer('branch_id').references(() => branches.id),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    detailsJson: jsonb('details_json').$type<Record<string, unknown>>(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_branch').on(table.branchId),
    index('idx_audit_created').on(table.createdAt),
  ]
);

// 35. System Settings
export const systemSettings = pgTable(
  'system_settings',
  {
    id: serial('id').primaryKey(),
    branchId: integer('branch_id').references(() => branches.id),
    settingKey: text('setting_key').notNull(),
    valueJson: jsonb('value_json').$type<unknown>().notNull(),
    updatedBy: integer('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_settings_branch_key').on(table.branchId, table.settingKey)]
);

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  branch: one(branches, { fields: [users.branchId], references: [branches.id] }),
  customPermissions: many(userPermissions),
}));

export const branchesRelations = relations(branches, ({ many }) => ({
  doctors: many(doctors),
  staff: many(staff),
  appointments: many(appointments),
  invoices: many(invoices),
  inventory: many(inventory),
}));

export const patientsRelations = relations(patients, ({ one, many }) => ({
  primaryBranch: one(branches, { fields: [patients.primaryBranchId], references: [branches.id] }),
  diseases: many(patientDiseases),
  prescriptions: many(prescriptions),
  invoices: many(invoices),
  payments: many(payments),
  doctorVisits: many(doctorVisits),
  appointments: many(appointments),
  documents: many(documents),
}));

export const medicineTemplatesRelations = relations(medicineTemplates, ({ one, many }) => ({
  disease: one(diseases, { fields: [medicineTemplates.diseaseId], references: [diseases.id] }),
  items: many(medicineTemplateItems),
}));

export const prescriptionsRelations = relations(prescriptions, ({ one, many }) => ({
  patient: one(patients, { fields: [prescriptions.patientId], references: [patients.id] }),
  doctor: one(doctors, { fields: [prescriptions.doctorId], references: [doctors.id] }),
  disease: one(diseases, { fields: [prescriptions.diseaseId], references: [diseases.id] }),
  items: many(prescriptionItems),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  patient: one(patients, { fields: [invoices.patientId], references: [patients.id] }),
  branch: one(branches, { fields: [invoices.branchId], references: [branches.id] }),
  items: many(invoiceItems),
  payments: many(payments),
}));
