import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  diseases,
  medicineTemplates,
  medicineTemplateItems,
  prescriptions,
  prescriptionItems,
  patients,
  doctors,
  branches,
  inventory,
  inventoryTransactions,
  patientBranchRecords,
} from '../../db/schema.ts';
import { and, asc, desc, eq, inArray, gt } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { dhakaToday, generateCode, logAudit } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

// === DISEASES ===
router.get('/diseases', async (_req, res) => {
  try {
    const rows = await db.select().from(diseases).orderBy(asc(diseases.id));
    res.json({ diseases: rows });
  } catch (err) {
    console.error('Get diseases error:', err);
    res.status(500).json({ error: 'Failed to fetch diseases.' });
  }
});

const diseaseSchema = z.object({
  code: z.string().trim().min(2).max(30).optional(),
  name: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional().nullable(),
  defaultNotes: z.string().max(1000).optional().nullable(),
  followUpIntervalDays: z.coerce.number().int().min(1).max(365).default(14),
  isActive: z.boolean().optional(),
});

router.post('/diseases', requirePermission('diseases:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = diseaseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid disease payload.' });
    const d = parsed.data;
    const code = d.code || `DIS-${d.name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)}-${Date.now().toString().slice(-3)}`;

    const [created] = await db
      .insert(diseases)
      .values({
        code,
        name: d.name,
        nameBn: d.nameBn,
        description: d.description ?? null,
        defaultNotes: d.defaultNotes ?? null,
        followUpIntervalDays: d.followUpIntervalDays,
        isActive: d.isActive ?? true,
      })
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'DISEASE_CREATED',
      entityType: 'disease',
      entityId: created.id,
      details: { name: created.name },
      ipAddress: req.ip,
    });

    res.status(201).json({ disease: created });
  } catch (err) {
    console.error('Create disease error:', err);
    res.status(500).json({ error: 'Failed to create disease.' });
  }
});

router.patch('/diseases/:id', requirePermission('diseases:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = diseaseSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid disease update.' });
    const [updated] = await db
      .update(diseases)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(diseases.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Disease not found.' });
    res.json({ disease: updated });
  } catch (err) {
    console.error('Update disease error:', err);
    res.status(500).json({ error: 'Failed to update disease.' });
  }
});

// === SMART MEDICINE TEMPLATES ===
router.get('/medicine-templates', async (req, res) => {
  try {
    const diseaseId = req.query.diseaseId ? Number(req.query.diseaseId) : null;
    const tplRows = diseaseId
      ? await db
          .select({
            id: medicineTemplates.id,
            diseaseId: medicineTemplates.diseaseId,
            diseaseName: diseases.name,
            diseaseNameBn: diseases.nameBn,
            name: medicineTemplates.name,
            nameBn: medicineTemplates.nameBn,
            description: medicineTemplates.description,
            clinicalNotes: medicineTemplates.clinicalNotes,
            isActive: medicineTemplates.isActive,
            createdAt: medicineTemplates.createdAt,
          })
          .from(medicineTemplates)
          .innerJoin(diseases, eq(medicineTemplates.diseaseId, diseases.id))
          .where(eq(medicineTemplates.diseaseId, diseaseId))
          .orderBy(asc(medicineTemplates.id))
      : await db
          .select({
            id: medicineTemplates.id,
            diseaseId: medicineTemplates.diseaseId,
            diseaseName: diseases.name,
            diseaseNameBn: diseases.nameBn,
            name: medicineTemplates.name,
            nameBn: medicineTemplates.nameBn,
            description: medicineTemplates.description,
            clinicalNotes: medicineTemplates.clinicalNotes,
            isActive: medicineTemplates.isActive,
            createdAt: medicineTemplates.createdAt,
          })
          .from(medicineTemplates)
          .innerJoin(diseases, eq(medicineTemplates.diseaseId, diseases.id))
          .orderBy(asc(medicineTemplates.id));

    const tplIds = tplRows.map((t) => t.id);
    const items =
      tplIds.length > 0
        ? await db
            .select()
            .from(medicineTemplateItems)
            .where(inArray(medicineTemplateItems.templateId, tplIds))
            .orderBy(asc(medicineTemplateItems.sortOrder))
        : [];

    res.json({
      templates: tplRows.map((t) => ({
        ...t,
        items: items.filter((i) => i.templateId === t.id),
      })),
    });
  } catch (err) {
    console.error('Get templates error:', err);
    res.status(500).json({ error: 'Failed to load medicine templates.' });
  }
});

const templateItemSchema = z.object({
  medicineId: z.coerce.number().int().positive().optional().nullable(),
  medicineName: z.string().trim().min(1).max(160),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(80),
  duration: z.string().trim().min(1).max(80),
  instructions: z.string().max(250).optional().nullable(),
  defaultQuantity: z.coerce.number().int().min(1).default(10),
});

const templateSchema = z.object({
  diseaseId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(160),
  nameBn: z.string().trim().max(160).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  clinicalNotes: z.string().max(1000).optional().nullable(),
  items: z.array(templateItemSchema).min(1),
});

router.post('/medicine-templates', requirePermission('diseases:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = templateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid medicine template.', details: parsed.error.flatten() });
    const d = parsed.data;

    const created = await db.transaction(async (tx) => {
      const [tpl] = await tx
        .insert(medicineTemplates)
        .values({
          diseaseId: d.diseaseId,
          name: d.name,
          nameBn: d.nameBn ?? null,
          description: d.description ?? null,
          clinicalNotes: d.clinicalNotes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      const insertedItems = await tx
        .insert(medicineTemplateItems)
        .values(
          d.items.map((item, idx) => ({
            templateId: tpl.id,
            medicineId: item.medicineId ?? null,
            medicineName: item.medicineName,
            dosage: item.dosage,
            frequency: item.frequency,
            duration: item.duration,
            instructions: item.instructions ?? null,
            defaultQuantity: item.defaultQuantity,
            sortOrder: idx + 1,
          }))
        )
        .returning();

      return { ...tpl, items: insertedItems };
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'TEMPLATE_CREATED',
      entityType: 'medicine_template',
      entityId: created.id,
      details: { name: created.name, itemCount: created.items.length },
      ipAddress: req.ip,
    });

    res.status(201).json({ template: created });
  } catch (err) {
    console.error('Create template error:', err);
    res.status(500).json({ error: 'Failed to create medicine template.' });
  }
});

router.delete('/medicine-templates/:id', requirePermission('diseases:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [updated] = await db
      .update(medicineTemplates)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(medicineTemplates.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Template not found.' });
    res.json({ success: true });
  } catch (err) {
    console.error('Deactivate template error:', err);
    res.status(500).json({ error: 'Failed to deactivate template.' });
  }
});

// === PRESCRIPTIONS (Clinician Approval Enforced) ===
router.get('/prescriptions', async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : null;
    const conditions = [];
    if (branchId) conditions.push(eq(prescriptions.branchId, branchId));
    if (status) conditions.push(eq(prescriptions.status, status));

    const rxRows = await db
      .select({
        id: prescriptions.id,
        prescriptionCode: prescriptions.prescriptionCode,
        patientId: prescriptions.patientId,
        patientCode: patients.patientCode,
        patientName: patients.fullName,
        patientMobile: patients.mobile,
        patientAge: patients.age,
        patientGender: patients.gender,
        branchId: prescriptions.branchId,
        branchName: branches.name,
        branchAddress: branches.address,
        branchPhone: branches.phone,
        doctorId: prescriptions.doctorId,
        doctorName: doctors.name,
        doctorQualification: doctors.qualification,
        doctorBmdc: doctors.bmdcNumber,
        diseaseId: prescriptions.diseaseId,
        diseaseName: diseases.name,
        status: prescriptions.status,
        clinicianNotes: prescriptions.clinicianNotes,
        followUpDate: prescriptions.followUpDate,
        approvedAt: prescriptions.approvedAt,
        createdAt: prescriptions.createdAt,
      })
      .from(prescriptions)
      .innerJoin(patients, eq(prescriptions.patientId, patients.id))
      .innerJoin(branches, eq(prescriptions.branchId, branches.id))
      .innerJoin(doctors, eq(prescriptions.doctorId, doctors.id))
      .leftJoin(diseases, eq(prescriptions.diseaseId, diseases.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(prescriptions.createdAt))
      .limit(150);

    const rxIds = rxRows.map((r) => r.id);
    const items =
      rxIds.length > 0
        ? await db.select().from(prescriptionItems).where(inArray(prescriptionItems.prescriptionId, rxIds))
        : [];

    res.json({
      prescriptions: rxRows.map((rx) => ({
        ...rx,
        items: items.filter((i) => i.prescriptionId === rx.id),
      })),
    });
  } catch (err) {
    console.error('List prescriptions error:', err);
    res.status(500).json({ error: 'Failed to load prescriptions.' });
  }
});

const createRxSchema = z.object({
  patientId: z.coerce.number().int().positive(),
  branchId: z.coerce.number().int().positive().optional(),
  doctorId: z.coerce.number().int().positive(),
  diseaseId: z.coerce.number().int().positive().optional().nullable(),
  templateId: z.coerce.number().int().positive().optional().nullable(),
  clinicianNotes: z.string().max(2000).optional().nullable(),
  followUpDate: z.string().max(20).optional().nullable(),
  approveNow: z.boolean().optional(),
  items: z
    .array(
      z.object({
        medicineId: z.coerce.number().int().positive().optional().nullable(),
        medicineName: z.string().trim().min(1).max(160),
        dosage: z.string().trim().min(1).max(80),
        frequency: z.string().trim().min(1).max(80),
        duration: z.string().trim().min(1).max(80),
        instructions: z.string().max(250).optional().nullable(),
        quantity: z.coerce.number().int().min(1).default(1),
      })
    )
    .min(1),
});

router.post('/prescriptions', requirePermission('prescriptions:prepare'), async (req: AuthRequest, res) => {
  try {
    const parsed = createRxSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid prescription data.', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const resolvedBranchId = branchId ?? d.branchId ?? 1;

    // Medical Safety Enforcement:
    // Only authorized clinicians (DOCTOR or SUPER_ADMIN with prescriptions:approve) can approve immediately.
    const canApprove =
      req.dbUser!.roleCode === 'SUPER_ADMIN' || req.dbUser!.permissions.includes('prescriptions:approve');
    const isApproved = Boolean(d.approveNow && canApprove);

    const prescriptionCode = generateCode('RX');
    const today = dhakaToday();

    const created = await db.transaction(async (tx) => {
      const [rx] = await tx
        .insert(prescriptions)
        .values({
          prescriptionCode,
          patientId: d.patientId,
          branchId: resolvedBranchId,
          doctorId: d.doctorId,
          diseaseId: d.diseaseId ?? null,
          templateId: d.templateId ?? null,
          status: isApproved ? 'APPROVED' : 'PENDING_APPROVAL',
          clinicianNotes: d.clinicianNotes ?? null,
          followUpDate: d.followUpDate ?? null,
          preparedBy: req.dbUser!.id,
          approvedBy: isApproved ? req.dbUser!.id : null,
          approvedAt: isApproved ? new Date() : null,
        })
        .returning();

      const insertedItems = await tx
        .insert(prescriptionItems)
        .values(
          d.items.map((item) => ({
            prescriptionId: rx.id,
            medicineId: item.medicineId ?? null,
            medicineName: item.medicineName,
            dosage: item.dosage,
            frequency: item.frequency,
            duration: item.duration,
            instructions: item.instructions ?? null,
            quantity: item.quantity,
          }))
        )
        .returning();

      // Track cross-branch visit history for this patient
      await tx
        .insert(patientBranchRecords)
        .values({
          patientId: d.patientId,
          branchId: resolvedBranchId,
          firstVisitDate: today,
          lastVisitDate: today,
        })
        .onConflictDoUpdate({
          target: [patientBranchRecords.patientId, patientBranchRecords.branchId],
          set: { lastVisitDate: today },
        });

      return { ...rx, items: insertedItems };
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: resolvedBranchId,
      action: isApproved ? 'PRESCRIPTION_CREATED_AND_APPROVED' : 'PRESCRIPTION_DRAFT_CREATED',
      entityType: 'prescription',
      entityId: created.id,
      details: { prescriptionCode: created.prescriptionCode, status: created.status },
      ipAddress: req.ip,
    });

    res.status(201).json({ prescription: created });
  } catch (err) {
    console.error('Create prescription error:', err);
    res.status(500).json({ error: 'Failed to create prescription.' });
  }
});

router.post('/prescriptions/:id/approve', requirePermission('prescriptions:approve'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const notes = typeof req.body.clinicianNotes === 'string' ? req.body.clinicianNotes : undefined;
    const [existing] = await db.select().from(prescriptions).where(eq(prescriptions.id, id));
    if (!existing) return res.status(404).json({ error: 'Prescription not found.' });

    const [updated] = await db
      .update(prescriptions)
      .set({
        status: 'APPROVED',
        approvedBy: req.dbUser!.id,
        approvedAt: new Date(),
        ...(notes !== undefined ? { clinicianNotes: notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(prescriptions.id, id))
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: updated.branchId,
      action: 'PRESCRIPTION_APPROVED',
      entityType: 'prescription',
      entityId: updated.id,
      details: { prescriptionCode: updated.prescriptionCode },
      ipAddress: req.ip,
    });

    res.json({ prescription: updated });
  } catch (err) {
    console.error('Approve prescription error:', err);
    res.status(500).json({ error: 'Failed to approve prescription.' });
  }
});

router.post('/prescriptions/:id/dispense', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, id));
    if (!rx) return res.status(404).json({ error: 'Prescription not found.' });
    if (rx.status !== 'APPROVED') {
      return res.status(400).json({ error: 'Only clinician-approved prescriptions can be dispensed.' });
    }

    const items = await db.select().from(prescriptionItems).where(eq(prescriptionItems.prescriptionId, id));

    await db.transaction(async (tx) => {
      for (const item of items) {
        if (!item.medicineId) continue;
        // Deduct from earliest-expiring available batch in this branch
        const batches = await tx
          .select()
          .from(inventory)
          .where(
            and(
              eq(inventory.branchId, rx.branchId),
              eq(inventory.medicineId, item.medicineId),
              gt(inventory.currentStock, 0)
            )
          )
          .orderBy(asc(inventory.expiryDate));

        let remaining = item.quantity;
        for (const batch of batches) {
          if (remaining <= 0) break;
          const deduct = Math.min(batch.currentStock, remaining);
          const newStock = batch.currentStock - deduct;
          await tx
            .update(inventory)
            .set({ currentStock: newStock, updatedAt: new Date() })
            .where(eq(inventory.id, batch.id));

          await tx.insert(inventoryTransactions).values({
            branchId: rx.branchId,
            medicineId: item.medicineId,
            inventoryId: batch.id,
            transactionType: 'DISPENSE',
            quantity: -deduct,
            previousStock: batch.currentStock,
            newStock,
            referenceType: 'PRESCRIPTION',
            referenceId: rx.id,
            notes: `Dispensed for ${rx.prescriptionCode}`,
            createdBy: req.dbUser!.id,
          });
          remaining -= deduct;
        }
      }

      await tx
        .update(prescriptions)
        .set({ status: 'DISPENSED', updatedAt: new Date() })
        .where(eq(prescriptions.id, id));
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: rx.branchId,
      action: 'PRESCRIPTION_DISPENSED',
      entityType: 'prescription',
      entityId: rx.id,
      details: { prescriptionCode: rx.prescriptionCode },
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Dispense prescription error:', err);
    res.status(500).json({ error: 'Failed to dispense prescription.' });
  }
});

export default router;
