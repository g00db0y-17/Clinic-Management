import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  patients,
  patientBranchRecords,
  patientDiseases,
  diseases,
  branches,
  prescriptions,
  prescriptionItems,
  invoices,
  payments,
  doctorVisits,
  doctors,
  appointments,
  documents,
} from '../../db/schema.ts';
import { and, desc, eq, ilike, isNull, or, inArray } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { dhakaToday, generateCode, logAudit } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

router.get('/check-duplicate', requirePermission('patients:view'), async (req: AuthRequest, res) => {
  try {
    const mobile = String(req.query.mobile ?? '').trim();
    if (mobile.length < 6) {
      return res.json({ duplicates: [] });
    }
    const matches = await db
      .select({
        id: patients.id,
        patientCode: patients.patientCode,
        fullName: patients.fullName,
        mobile: patients.mobile,
        address: patients.address,
        district: patients.district,
        primaryBranchId: patients.primaryBranchId,
        branchName: branches.name,
        registrationDate: patients.registrationDate,
      })
      .from(patients)
      .innerJoin(branches, eq(patients.primaryBranchId, branches.id))
      .where(and(isNull(patients.deletedAt), or(eq(patients.mobile, mobile), eq(patients.altMobile, mobile))))
      .limit(10);

    res.json({ duplicates: matches });
  } catch (err) {
    console.error('Duplicate check error:', err);
    res.status(500).json({ error: 'Failed to check duplicate patient.' });
  }
});

router.get('/', requirePermission('patients:view'), async (req: AuthRequest, res) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const diseaseId = req.query.diseaseId ? Number(req.query.diseaseId) : null;
    const regDate = typeof req.query.registrationDate === 'string' ? req.query.registrationDate.trim() : '';
    const crossBranch = req.query.crossBranch === 'true';

    const canCrossBranch =
      req.dbUser!.roleCode === 'SUPER_ADMIN' || req.dbUser!.permissions.includes('patients:cross_branch');

    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden && !crossBranch) {
      return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    }

    const conditions = [isNull(patients.deletedAt)];

    if (!(crossBranch && canCrossBranch) && branchId) {
      conditions.push(eq(patients.primaryBranchId, branchId));
    }

    if (regDate) {
      conditions.push(eq(patients.registrationDate, regDate));
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(patients.patientCode, pattern),
          ilike(patients.fullName, pattern),
          ilike(patients.mobile, pattern),
          ilike(patients.altMobile, pattern),
          ilike(patients.address, pattern),
          ilike(patients.village, pattern),
          ilike(patients.upazila, pattern),
          ilike(patients.district, pattern)
        )!
      );
    }

    if (diseaseId && Number.isFinite(diseaseId)) {
      const matchedPds = await db
        .select({ patientId: patientDiseases.patientId })
        .from(patientDiseases)
        .where(eq(patientDiseases.diseaseId, diseaseId));
      const ids = matchedPds.map((r) => r.patientId);
      if (ids.length === 0) {
        return res.json({ patients: [] });
      }
      conditions.push(inArray(patients.id, ids));
    }

    const rows = await db
      .select({
        id: patients.id,
        patientCode: patients.patientCode,
        fullName: patients.fullName,
        mobile: patients.mobile,
        altMobile: patients.altMobile,
        address: patients.address,
        village: patients.village,
        unionWard: patients.unionWard,
        upazila: patients.upazila,
        district: patients.district,
        age: patients.age,
        dateOfBirth: patients.dateOfBirth,
        gender: patients.gender,
        bloodGroup: patients.bloodGroup,
        emergencyContact: patients.emergencyContact,
        primaryBranchId: patients.primaryBranchId,
        branchName: branches.name,
        registrationDate: patients.registrationDate,
        createdAt: patients.createdAt,
      })
      .from(patients)
      .innerJoin(branches, eq(patients.primaryBranchId, branches.id))
      .where(and(...conditions))
      .orderBy(desc(patients.createdAt))
      .limit(250);

    res.json({ patients: rows });
  } catch (err) {
    console.error('List patients error:', err);
    res.status(500).json({ error: 'Failed to load patients.' });
  }
});

const createPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  mobile: z.string().trim().min(7).max(20),
  altMobile: z.string().trim().max(20).optional().nullable(),
  address: z.string().trim().min(2).max(300),
  village: z.string().trim().max(120).optional().nullable(),
  unionWard: z.string().trim().max(120).optional().nullable(),
  upazila: z.string().trim().max(120).optional().nullable(),
  district: z.string().trim().max(120).optional().nullable(),
  age: z.coerce.number().int().min(0).max(130).optional().nullable(),
  dateOfBirth: z.string().max(20).optional().nullable(),
  gender: z.enum(['Male', 'Female', 'Other']),
  bloodGroup: z.string().max(10).optional().nullable(),
  emergencyContact: z.string().max(120).optional().nullable(),
  medicalNotes: z.string().max(2000).optional().nullable(),
  branchId: z.coerce.number().int().positive().optional(),
  diseaseIds: z.array(z.coerce.number().int().positive()).optional(),
  allowDuplicate: z.boolean().optional(),
});

router.post('/', requirePermission('patients:create'), async (req: AuthRequest, res) => {
  try {
    const parsed = createPatientSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid patient details.', details: parsed.error.flatten() });
    }
    const data = parsed.data;
    const targetBranchId =
      req.dbUser!.roleCode === 'SUPER_ADMIN'
        ? data.branchId ?? req.dbUser!.branchId
        : req.dbUser!.branchId;

    let resolvedBranchId = targetBranchId;
    if (!resolvedBranchId) {
      const [firstBranch] = await db.select().from(branches).limit(1);
      resolvedBranchId = firstBranch?.id;
    }
    if (!resolvedBranchId) {
      return res.status(400).json({ error: 'No active branch found.' });
    }

    if (!data.allowDuplicate) {
      const existing = await db
        .select({ id: patients.id, patientCode: patients.patientCode, fullName: patients.fullName })
        .from(patients)
        .where(and(isNull(patients.deletedAt), eq(patients.mobile, data.mobile)));
      if (existing.length > 0) {
        return res.status(409).json({
          error: 'A patient with this mobile number already exists.',
          duplicates: existing,
        });
      }
    }

    const today = dhakaToday();
    const patientCode = generateCode('PAT');

    const created = await db.transaction(async (tx) => {
      const [patient] = await tx
        .insert(patients)
        .values({
          patientCode,
          fullName: data.fullName,
          mobile: data.mobile,
          altMobile: data.altMobile || null,
          address: data.address,
          village: data.village || null,
          unionWard: data.unionWard || null,
          upazila: data.upazila || null,
          district: data.district || null,
          age: data.age ?? null,
          dateOfBirth: data.dateOfBirth || null,
          gender: data.gender,
          bloodGroup: data.bloodGroup || null,
          emergencyContact: data.emergencyContact || null,
          medicalNotes: data.medicalNotes || null,
          primaryBranchId: resolvedBranchId!,
          registrationDate: today,
          createdBy: req.dbUser!.id,
        })
        .returning();

      await tx.insert(patientBranchRecords).values({
        patientId: patient.id,
        branchId: resolvedBranchId!,
        firstVisitDate: today,
        lastVisitDate: today,
      });

      if (data.diseaseIds && data.diseaseIds.length > 0) {
        for (const dId of data.diseaseIds) {
          await tx.insert(patientDiseases).values({
            patientId: patient.id,
            diseaseId: dId,
            branchId: resolvedBranchId!,
            diagnosedDate: today,
            status: 'ACTIVE',
          });
        }
      }

      return patient;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: resolvedBranchId,
      action: 'PATIENT_REGISTERED',
      entityType: 'patient',
      entityId: created.id,
      details: { patientCode: created.patientCode, fullName: created.fullName },
      ipAddress: req.ip,
    });

    res.status(201).json({ patient: created });
  } catch (err) {
    console.error('Create patient error:', err);
    res.status(500).json({ error: 'Failed to register patient.' });
  }
});

router.get('/:id', requirePermission('patients:view'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid patient ID.' });

    const [patient] = await db
      .select({
        id: patients.id,
        patientCode: patients.patientCode,
        fullName: patients.fullName,
        mobile: patients.mobile,
        altMobile: patients.altMobile,
        address: patients.address,
        village: patients.village,
        unionWard: patients.unionWard,
        upazila: patients.upazila,
        district: patients.district,
        age: patients.age,
        dateOfBirth: patients.dateOfBirth,
        gender: patients.gender,
        bloodGroup: patients.bloodGroup,
        emergencyContact: patients.emergencyContact,
        photoUrl: patients.photoUrl,
        primaryBranchId: patients.primaryBranchId,
        branchName: branches.name,
        registrationDate: patients.registrationDate,
        medicalNotes: patients.medicalNotes,
        createdAt: patients.createdAt,
      })
      .from(patients)
      .innerJoin(branches, eq(patients.primaryBranchId, branches.id))
      .where(and(eq(patients.id, id), isNull(patients.deletedAt)));

    if (!patient) return res.status(404).json({ error: 'Patient not found.' });

    const canCrossBranch =
      req.dbUser!.roleCode === 'SUPER_ADMIN' || req.dbUser!.permissions.includes('patients:cross_branch');
    if (!canCrossBranch && req.dbUser!.branchId && patient.primaryBranchId !== req.dbUser!.branchId) {
      return res.status(403).json({ error: 'Forbidden: Patient belongs to another branch.' });
    }

    const [
      patientDiseaseRows,
      rxRows,
      invRows,
      payRows,
      visitRows,
      aptRows,
      docRows,
      branchHistRows,
    ] = await Promise.all([
      db
        .select({
          id: patientDiseases.id,
          diseaseId: patientDiseases.diseaseId,
          diseaseName: diseases.name,
          diseaseNameBn: diseases.nameBn,
          status: patientDiseases.status,
          notes: patientDiseases.notes,
          diagnosedDate: patientDiseases.diagnosedDate,
          nextFollowUpDate: patientDiseases.nextFollowUpDate,
        })
        .from(patientDiseases)
        .innerJoin(diseases, eq(patientDiseases.diseaseId, diseases.id))
        .where(eq(patientDiseases.patientId, id))
        .orderBy(desc(patientDiseases.createdAt)),
      db
        .select({
          id: prescriptions.id,
          prescriptionCode: prescriptions.prescriptionCode,
          branchId: prescriptions.branchId,
          branchName: branches.name,
          doctorId: prescriptions.doctorId,
          doctorName: doctors.name,
          diseaseId: prescriptions.diseaseId,
          diseaseName: diseases.name,
          status: prescriptions.status,
          clinicianNotes: prescriptions.clinicianNotes,
          followUpDate: prescriptions.followUpDate,
          approvedAt: prescriptions.approvedAt,
          createdAt: prescriptions.createdAt,
        })
        .from(prescriptions)
        .innerJoin(branches, eq(prescriptions.branchId, branches.id))
        .innerJoin(doctors, eq(prescriptions.doctorId, doctors.id))
        .leftJoin(diseases, eq(prescriptions.diseaseId, diseases.id))
        .where(eq(prescriptions.patientId, id))
        .orderBy(desc(prescriptions.createdAt)),
      db.select().from(invoices).where(eq(invoices.patientId, id)).orderBy(desc(invoices.createdAt)),
      db.select().from(payments).where(eq(payments.patientId, id)).orderBy(desc(payments.createdAt)),
      db
        .select({
          id: doctorVisits.id,
          visitCode: doctorVisits.visitCode,
          visitDate: doctorVisits.visitDate,
          doctorName: doctors.name,
          branchName: branches.name,
          defaultFee: doctorVisits.defaultFee,
          actualReceived: doctorVisits.actualReceived,
          discountAmount: doctorVisits.discountAmount,
          paymentMethod: doctorVisits.paymentMethod,
          notes: doctorVisits.notes,
          status: doctorVisits.status,
        })
        .from(doctorVisits)
        .innerJoin(doctors, eq(doctorVisits.doctorId, doctors.id))
        .innerJoin(branches, eq(doctorVisits.branchId, branches.id))
        .where(eq(doctorVisits.patientId, id))
        .orderBy(desc(doctorVisits.createdAt)),
      db
        .select({
          id: appointments.id,
          appointmentCode: appointments.appointmentCode,
          appointmentDate: appointments.appointmentDate,
          serialNumber: appointments.serialNumber,
          status: appointments.status,
          branchName: branches.name,
          doctorName: doctors.name,
        })
        .from(appointments)
        .innerJoin(branches, eq(appointments.branchId, branches.id))
        .leftJoin(doctors, eq(appointments.doctorId, doctors.id))
        .where(eq(appointments.patientId, id))
        .orderBy(desc(appointments.createdAt)),
      db.select().from(documents).where(eq(documents.patientId, id)).orderBy(desc(documents.createdAt)),
      db
        .select({
          id: patientBranchRecords.id,
          branchId: patientBranchRecords.branchId,
          branchName: branches.name,
          firstVisitDate: patientBranchRecords.firstVisitDate,
          lastVisitDate: patientBranchRecords.lastVisitDate,
        })
        .from(patientBranchRecords)
        .innerJoin(branches, eq(patientBranchRecords.branchId, branches.id))
        .where(eq(patientBranchRecords.patientId, id)),
    ]);

    const rxIds = rxRows.map((r) => r.id);
    const rxItems =
      rxIds.length > 0
        ? await db.select().from(prescriptionItems).where(inArray(prescriptionItems.prescriptionId, rxIds))
        : [];

    const prescriptionsWithItems = rxRows.map((rx) => ({
      ...rx,
      items: rxItems.filter((item) => item.prescriptionId === rx.id),
    }));

    const validInvoices = invRows.filter((i) => i.status !== 'CANCELLED');
    const financialSummary = {
      totalBilled: validInvoices.reduce((s, i) => s + Number(i.finalAmount), 0),
      totalPaid: validInvoices.reduce((s, i) => s + Number(i.paidAmount), 0),
      totalDue: validInvoices.reduce((s, i) => s + Number(i.dueAmount), 0),
    };

    res.json({
      patient,
      diseases: patientDiseaseRows,
      prescriptions: prescriptionsWithItems,
      invoices: invRows,
      payments: payRows,
      doctorVisits: visitRows,
      appointments: aptRows,
      documents: docRows,
      branchHistory: branchHistRows,
      financialSummary,
    });
  } catch (err) {
    console.error('Patient profile error:', err);
    res.status(500).json({ error: 'Failed to load patient profile.' });
  }
});

router.patch('/:id', requirePermission('patients:edit'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid patient ID.' });

    const updateSchema = createPatientSchema.partial();
    const parsed = updateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid update data.' });
    }
    const d = parsed.data;
    const [updated] = await db
      .update(patients)
      .set({
        ...(d.fullName !== undefined ? { fullName: d.fullName } : {}),
        ...(d.mobile !== undefined ? { mobile: d.mobile } : {}),
        ...(d.altMobile !== undefined ? { altMobile: d.altMobile } : {}),
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(d.village !== undefined ? { village: d.village } : {}),
        ...(d.unionWard !== undefined ? { unionWard: d.unionWard } : {}),
        ...(d.upazila !== undefined ? { upazila: d.upazila } : {}),
        ...(d.district !== undefined ? { district: d.district } : {}),
        ...(d.age !== undefined ? { age: d.age } : {}),
        ...(d.dateOfBirth !== undefined ? { dateOfBirth: d.dateOfBirth } : {}),
        ...(d.gender !== undefined ? { gender: d.gender } : {}),
        ...(d.bloodGroup !== undefined ? { bloodGroup: d.bloodGroup } : {}),
        ...(d.emergencyContact !== undefined ? { emergencyContact: d.emergencyContact } : {}),
        ...(d.medicalNotes !== undefined ? { medicalNotes: d.medicalNotes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(patients.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Patient not found.' });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: updated.primaryBranchId,
      action: 'PATIENT_UPDATED',
      entityType: 'patient',
      entityId: updated.id,
      details: { fullName: updated.fullName },
      ipAddress: req.ip,
    });

    res.json({ patient: updated });
  } catch (err) {
    console.error('Update patient error:', err);
    res.status(500).json({ error: 'Failed to update patient.' });
  }
});

router.post('/:id/diseases', requirePermission('patients:edit'), async (req: AuthRequest, res) => {
  try {
    const patientId = Number(req.params.id);
    const schema = z.object({
      diseaseId: z.coerce.number().int().positive(),
      notes: z.string().max(1000).optional().nullable(),
      nextFollowUpDate: z.string().max(20).optional().nullable(),
      branchId: z.coerce.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid disease assignment.' });

    const branchId = parsed.data.branchId ?? req.dbUser!.branchId ?? 1;
    const [created] = await db
      .insert(patientDiseases)
      .values({
        patientId,
        diseaseId: parsed.data.diseaseId,
        branchId,
        notes: parsed.data.notes ?? null,
        nextFollowUpDate: parsed.data.nextFollowUpDate ?? null,
        diagnosedDate: dhakaToday(),
        status: 'ACTIVE',
      })
      .returning();

    res.status(201).json({ record: created });
  } catch (err) {
    console.error('Add patient disease error:', err);
    res.status(500).json({ error: 'Failed to assign disease to patient.' });
  }
});

router.post('/:id/documents', requirePermission('patients:edit'), async (req: AuthRequest, res) => {
  try {
    const patientId = Number(req.params.id);
    const schema = z.object({
      title: z.string().trim().min(2).max(160),
      documentType: z.string().trim().max(50).default('LAB_REPORT'),
      fileUrl: z.string().trim().min(5).max(500000),
      mimeType: z.string().trim().max(100).optional(),
      fileSize: z.coerce.number().int().max(5_000_000).optional(),
      notes: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid document payload.' });

    const url = parsed.data.fileUrl;
    const isSafeUrl =
      url.startsWith('https://') ||
      url.startsWith('data:image/png;base64,') ||
      url.startsWith('data:image/jpeg;base64,') ||
      url.startsWith('data:application/pdf;base64,');

    if (!isSafeUrl) {
      return res.status(400).json({ error: 'Only HTTPS links, PNG/JPEG images, or PDF data are allowed.' });
    }

    const branchId = req.dbUser!.branchId ?? 1;
    const [doc] = await db
      .insert(documents)
      .values({
        patientId,
        branchId,
        title: parsed.data.title,
        documentType: parsed.data.documentType,
        fileUrl: url,
        mimeType: parsed.data.mimeType ?? null,
        fileSize: parsed.data.fileSize ?? null,
        notes: parsed.data.notes ?? null,
        uploadedBy: req.dbUser!.id,
      })
      .returning();

    res.status(201).json({ document: doc });
  } catch (err) {
    console.error('Upload patient document error:', err);
    res.status(500).json({ error: 'Failed to save document.' });
  }
});

export default router;
