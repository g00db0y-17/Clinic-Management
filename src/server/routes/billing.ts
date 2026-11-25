import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  invoices,
  invoiceItems,
  payments,
  patients,
  branches,
  doctors,
  doctorVisits,
  doctorSettlements,
  incomeTransactions,
  expenses,
  patientBranchRecords,
} from '../../db/schema.ts';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { computeDoctorSplit, dhakaToday, generateCode, logAudit, toMoney } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

// === INVOICES & BILLING ===
router.get('/invoices', requirePermission('billing:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const onlyDue = req.query.onlyDue === 'true';
    const patientId = req.query.patientId ? Number(req.query.patientId) : null;

    const conditions = [];
    if (branchId) conditions.push(eq(invoices.branchId, branchId));
    if (patientId && Number.isFinite(patientId)) conditions.push(eq(invoices.patientId, patientId));
    if (onlyDue) {
      conditions.push(sql`${invoices.dueAmount}::numeric > 0`);
      conditions.push(sql`${invoices.status} <> 'CANCELLED'`);
    }

    const invRows = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoiceNumber,
        branchId: invoices.branchId,
        branchName: branches.name,
        branchAddress: branches.address,
        branchPhone: branches.phone,
        patientId: invoices.patientId,
        patientCode: patients.patientCode,
        patientName: patients.fullName,
        patientMobile: patients.mobile,
        invoiceDate: invoices.invoiceDate,
        totalAmount: invoices.totalAmount,
        discountAmount: invoices.discountAmount,
        finalAmount: invoices.finalAmount,
        paidAmount: invoices.paidAmount,
        dueAmount: invoices.dueAmount,
        status: invoices.status,
        notes: invoices.notes,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .innerJoin(branches, eq(invoices.branchId, branches.id))
      .innerJoin(patients, eq(invoices.patientId, patients.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(invoices.createdAt))
      .limit(200);

    const invIds = invRows.map((i) => i.id);
    const items =
      invIds.length > 0
        ? await db.select().from(invoiceItems).where(inArray(invoiceItems.invoiceId, invIds))
        : [];
    const pays =
      invIds.length > 0
        ? await db
            .select()
            .from(payments)
            .where(inArray(payments.invoiceId, invIds))
            .orderBy(asc(payments.createdAt))
        : [];

    res.json({
      invoices: invRows.map((inv) => ({
        ...inv,
        items: items.filter((it) => it.invoiceId === inv.id),
        payments: pays.filter((p) => p.invoiceId === inv.id),
      })),
    });
  } catch (err) {
    console.error('List invoices error:', err);
    res.status(500).json({ error: 'Failed to load invoices.' });
  }
});

const createInvoiceSchema = z.object({
  patientId: z.coerce.number().int().positive(),
  branchId: z.coerce.number().int().positive().optional(),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  discountAmount: z.coerce.number().min(0).default(0),
  initialPayment: z.coerce.number().min(0).default(0),
  paymentMethod: z.string().default('Cash'),
  paymentReference: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        itemType: z.enum(['TREATMENT', 'MEDICINE', 'PROCEDURE', 'OTHER']).default('TREATMENT'),
        description: z.string().trim().min(1).max(200),
        quantity: z.coerce.number().int().min(1).default(1),
        unitPrice: z.coerce.number().min(0),
      })
    )
    .min(1),
});

router.post('/invoices', requirePermission('billing:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = createInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid invoice payload.', details: parsed.error.flatten() });
    }
    const d = parsed.data;
    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? 1;

    const totalAmount = d.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const discountAmount = Math.min(totalAmount, d.discountAmount);
    const finalAmount = Math.max(0, totalAmount - discountAmount);
    const paidAmount = Math.min(finalAmount, d.initialPayment);
    const dueAmount = Math.max(0, finalAmount - paidAmount);
    const status = dueAmount === 0 ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID';
    const invDate = d.invoiceDate || dhakaToday();

    const result = await db.transaction(async (tx) => {
      const [inv] = await tx
        .insert(invoices)
        .values({
          invoiceNumber: generateCode('INV'),
          branchId: targetBranchId,
          patientId: d.patientId,
          invoiceDate: invDate,
          totalAmount: toMoney(totalAmount),
          discountAmount: toMoney(discountAmount),
          finalAmount: toMoney(finalAmount),
          paidAmount: toMoney(paidAmount),
          dueAmount: toMoney(dueAmount),
          status,
          notes: d.notes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      await tx.insert(invoiceItems).values(
        d.items.map((item) => ({
          invoiceId: inv.id,
          itemType: item.itemType,
          description: item.description,
          quantity: item.quantity,
          unitPrice: toMoney(item.unitPrice),
          totalPrice: toMoney(item.quantity * item.unitPrice),
        }))
      );

      let receipt = null;
      if (paidAmount > 0) {
        const [pay] = await tx
          .insert(payments)
          .values({
            receiptNumber: generateCode('RCP'),
            invoiceId: inv.id,
            branchId: targetBranchId,
            patientId: d.patientId,
            amount: toMoney(paidAmount),
            paymentMethod: d.paymentMethod,
            paymentDate: invDate,
            reference: d.paymentReference ?? null,
            notes: `Initial payment for ${inv.invoiceNumber}`,
            status: 'VALID',
            createdBy: req.dbUser!.id,
          })
          .returning();
        receipt = pay;

        // Record income ONCE (accounting rule: dues are not income until collected)
        await tx.insert(incomeTransactions).values({
          transactionCode: generateCode('INC'),
          branchId: targetBranchId,
          incomeDate: invDate,
          category: 'Patient Treatment Collection',
          amount: toMoney(paidAmount),
          paymentMethod: d.paymentMethod,
          sourceType: 'PAYMENT',
          sourceId: pay.id,
          description: `Invoice ${inv.invoiceNumber} — Receipt ${pay.receiptNumber}`,
          status: 'VALID',
          createdBy: req.dbUser!.id,
        });
      }

      await tx
        .insert(patientBranchRecords)
        .values({
          patientId: d.patientId,
          branchId: targetBranchId,
          firstVisitDate: invDate,
          lastVisitDate: invDate,
        })
        .onConflictDoUpdate({
          target: [patientBranchRecords.patientId, patientBranchRecords.branchId],
          set: { lastVisitDate: invDate },
        });

      return { invoice: inv, payment: receipt };
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'INVOICE_CREATED',
      entityType: 'invoice',
      entityId: result.invoice.id,
      details: {
        invoiceNumber: result.invoice.invoiceNumber,
        finalAmount,
        paidAmount,
        dueAmount,
      },
      ipAddress: req.ip,
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Create invoice error:', err);
    res.status(500).json({ error: 'Failed to create invoice.' });
  }
});

// === PAYMENTS (Multiple Partial Payments + Immutable Audit History) ===
router.get('/payments', requirePermission('billing:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const conditions = [];
    if (branchId) conditions.push(eq(payments.branchId, branchId));

    const rows = await db
      .select({
        id: payments.id,
        receiptNumber: payments.receiptNumber,
        invoiceId: payments.invoiceId,
        invoiceNumber: invoices.invoiceNumber,
        branchId: payments.branchId,
        branchName: branches.name,
        branchAddress: branches.address,
        branchPhone: branches.phone,
        patientId: payments.patientId,
        patientCode: patients.patientCode,
        patientName: patients.fullName,
        patientMobile: patients.mobile,
        amount: payments.amount,
        paymentMethod: payments.paymentMethod,
        paymentDate: payments.paymentDate,
        reference: payments.reference,
        notes: payments.notes,
        status: payments.status,
        cancelledReason: payments.cancelledReason,
        cancelledAt: payments.cancelledAt,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
      .innerJoin(branches, eq(payments.branchId, branches.id))
      .innerJoin(patients, eq(payments.patientId, patients.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(payments.createdAt))
      .limit(250);

    res.json({ payments: rows });
  } catch (err) {
    console.error('List payments error:', err);
    res.status(500).json({ error: 'Failed to load payments.' });
  }
});

const addPaymentSchema = z.object({
  invoiceId: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive(),
  paymentMethod: z.string().min(2).max(40).default('Cash'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reference: z.string().max(120).optional().nullable(),
  notes: z.string().max(400).optional().nullable(),
});

router.post('/payments', requirePermission('billing:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = addPaymentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid payment payload.' });
    const d = parsed.data;

    const [inv] = await db.select().from(invoices).where(eq(invoices.id, d.invoiceId));
    if (!inv) return res.status(404).json({ error: 'Invoice not found.' });
    if (inv.status === 'CANCELLED') return res.status(400).json({ error: 'Cannot pay a cancelled invoice.' });

    const { forbidden } = resolveScopedBranchId(req, inv.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const currentDue = Number(inv.dueAmount);
    if (d.amount > currentDue + 0.01) {
      return res.status(400).json({ error: `Payment exceeds remaining due of ৳${currentDue.toFixed(2)}.` });
    }

    const payDate = d.paymentDate || dhakaToday();

    const result = await db.transaction(async (tx) => {
      const [pay] = await tx
        .insert(payments)
        .values({
          receiptNumber: generateCode('RCP'),
          invoiceId: inv.id,
          branchId: inv.branchId,
          patientId: inv.patientId,
          amount: toMoney(d.amount),
          paymentMethod: d.paymentMethod,
          paymentDate: payDate,
          reference: d.reference ?? null,
          notes: d.notes ?? null,
          status: 'VALID',
          createdBy: req.dbUser!.id,
        })
        .returning();

      // Recompute invoice totals strictly from all VALID payments
      const validSumRows = await tx
        .select({ totalValid: sql<string>`coalesce(sum(${payments.amount}), 0)` })
        .from(payments)
        .where(and(eq(payments.invoiceId, inv.id), eq(payments.status, 'VALID')));

      const newPaid = Number(validSumRows[0]?.totalValid ?? 0);
      const finalAmt = Number(inv.finalAmount);
      const newDue = Math.max(0, Number((finalAmt - newPaid).toFixed(2)));
      const newStatus = newDue <= 0 ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'UNPAID';

      const [updatedInv] = await tx
        .update(invoices)
        .set({
          paidAmount: toMoney(newPaid),
          dueAmount: toMoney(newDue),
          status: newStatus,
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, inv.id))
        .returning();

      await tx.insert(incomeTransactions).values({
        transactionCode: generateCode('INC'),
        branchId: inv.branchId,
        incomeDate: payDate,
        category: 'Patient Treatment Collection',
        amount: toMoney(d.amount),
        paymentMethod: d.paymentMethod,
        sourceType: 'PAYMENT',
        sourceId: pay.id,
        description: `Due Collection for ${inv.invoiceNumber} — Receipt ${pay.receiptNumber}`,
        status: 'VALID',
        createdBy: req.dbUser!.id,
      });

      return { payment: pay, invoice: updatedInv };
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: inv.branchId,
      action: 'PAYMENT_COLLECTED',
      entityType: 'payment',
      entityId: result.payment.id,
      details: { receiptNumber: result.payment.receiptNumber, amount: d.amount, invoiceNumber: inv.invoiceNumber },
      ipAddress: req.ip,
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Collect payment error:', err);
    res.status(500).json({ error: 'Failed to record payment.' });
  }
});

router.post('/payments/:id/cancel', requirePermission('payments:cancel'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body.reason ?? '').trim();
    if (reason.length < 3) {
      return res.status(400).json({ error: 'A cancellation reason is required for audit compliance.' });
    }

    const [pay] = await db.select().from(payments).where(eq(payments.id, id));
    if (!pay) return res.status(404).json({ error: 'Payment record not found.' });
    if (pay.status === 'CANCELLED') return res.status(400).json({ error: 'Payment is already cancelled.' });

    const { forbidden } = resolveScopedBranchId(req, pay.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    await db.transaction(async (tx) => {
      await tx
        .update(payments)
        .set({
          status: 'CANCELLED',
          cancelledBy: req.dbUser!.id,
          cancelledReason: reason,
          cancelledAt: new Date(),
        })
        .where(eq(payments.id, id));

      // Cancel matching income entry so cancelled transactions are excluded from totals
      await tx
        .update(incomeTransactions)
        .set({ status: 'CANCELLED' })
        .where(and(eq(incomeTransactions.sourceType, 'PAYMENT'), eq(incomeTransactions.sourceId, id)));

      // Recalculate invoice strictly from remaining VALID payments
      const [inv] = await tx.select().from(invoices).where(eq(invoices.id, pay.invoiceId));
      const validSumRows = await tx
        .select({ totalValid: sql<string>`coalesce(sum(${payments.amount}), 0)` })
        .from(payments)
        .where(and(eq(payments.invoiceId, pay.invoiceId), eq(payments.status, 'VALID')));

      const newPaid = Number(validSumRows[0]?.totalValid ?? 0);
      const finalAmt = Number(inv.finalAmount);
      const newDue = Math.max(0, Number((finalAmt - newPaid).toFixed(2)));
      const newStatus = newDue <= 0 ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'UNPAID';

      await tx
        .update(invoices)
        .set({
          paidAmount: toMoney(newPaid),
          dueAmount: toMoney(newDue),
          status: newStatus,
          updatedAt: new Date(),
        })
        .where(eq(invoices.id, pay.invoiceId));
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: pay.branchId,
      action: 'PAYMENT_CANCELLED',
      entityType: 'payment',
      entityId: pay.id,
      details: { receiptNumber: pay.receiptNumber, amount: pay.amount, reason },
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Cancel payment error:', err);
    res.status(500).json({ error: 'Failed to cancel payment.' });
  }
});

// === DOCTORS & COMPENSATION ===
router.get('/doctors', async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const docRows = await db
      .select({
        id: doctors.id,
        branchId: doctors.branchId,
        branchName: branches.name,
        name: doctors.name,
        nameBn: doctors.nameBn,
        specialization: doctors.specialization,
        qualification: doctors.qualification,
        bmdcNumber: doctors.bmdcNumber,
        phone: doctors.phone,
        email: doctors.email,
        defaultVisitFee: doctors.defaultVisitFee,
        compensationModel: doctors.compensationModel,
        compensationValue: doctors.compensationValue,
        scheduleJson: doctors.scheduleJson,
        isActive: doctors.isActive,
      })
      .from(doctors)
      .innerJoin(branches, eq(doctors.branchId, branches.id))
      .where(branchId ? eq(doctors.branchId, branchId) : undefined)
      .orderBy(asc(doctors.id));

    // Attach payable vs settled totals per doctor
    const visitTotals = await db
      .select({
        doctorId: doctorVisits.doctorId,
        visitCount: sql<number>`count(*)::int`,
        totalCollected: sql<string>`coalesce(sum(${doctorVisits.actualReceived}), 0)`,
        totalPayable: sql<string>`coalesce(sum(${doctorVisits.doctorPayable}), 0)`,
        totalClinicRetained: sql<string>`coalesce(sum(${doctorVisits.clinicRetained}), 0)`,
      })
      .from(doctorVisits)
      .where(eq(doctorVisits.status, 'VALID'))
      .groupBy(doctorVisits.doctorId);

    const settlementTotals = await db
      .select({
        doctorId: doctorSettlements.doctorId,
        totalSettled: sql<string>`coalesce(sum(${doctorSettlements.amountPaid}), 0)`,
      })
      .from(doctorSettlements)
      .groupBy(doctorSettlements.doctorId);

    const enriched = docRows.map((doc) => {
      const vt = visitTotals.find((v) => v.doctorId === doc.id);
      const st = settlementTotals.find((s) => s.doctorId === doc.id);
      const payable = Number(vt?.totalPayable ?? 0);
      const settled = Number(st?.totalSettled ?? 0);
      return {
        ...doc,
        visitCount: vt?.visitCount ?? 0,
        totalCollected: Number(vt?.totalCollected ?? 0),
        totalPayable: payable,
        totalClinicRetained: Number(vt?.totalClinicRetained ?? 0),
        totalSettled: settled,
        outstandingSettlement: Math.max(0, Number((payable - settled).toFixed(2))),
      };
    });

    res.json({ doctors: enriched });
  } catch (err) {
    console.error('List doctors error:', err);
    res.status(500).json({ error: 'Failed to load doctors.' });
  }
});

const doctorSchema = z.object({
  branchId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().max(120).optional().nullable(),
  specialization: z.string().trim().min(2).max(120),
  qualification: z.string().trim().min(2).max(160),
  bmdcNumber: z.string().trim().max(60).optional().nullable(),
  phone: z.string().trim().min(7).max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  defaultVisitFee: z.coerce.number().min(0).default(600),
  compensationModel: z.enum(['FIXED_PER_VISIT', 'PERCENTAGE', 'MONTHLY_SALARY', 'CUSTOM']).default('FIXED_PER_VISIT'),
  compensationValue: z.coerce.number().min(0).default(400),
  isActive: z.boolean().optional(),
});

router.post('/doctors', requirePermission('doctors:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = doctorSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid doctor data.' });
    const d = parsed.data;
    const { forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const [created] = await db
      .insert(doctors)
      .values({
        branchId: d.branchId,
        name: d.name,
        nameBn: d.nameBn || null,
        specialization: d.specialization,
        qualification: d.qualification,
        bmdcNumber: d.bmdcNumber || null,
        phone: d.phone,
        email: d.email || null,
        defaultVisitFee: toMoney(d.defaultVisitFee),
        compensationModel: d.compensationModel,
        compensationValue: toMoney(d.compensationValue),
        isActive: d.isActive ?? true,
      })
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: d.branchId,
      action: 'DOCTOR_CREATED',
      entityType: 'doctor',
      entityId: created.id,
      details: { name: created.name, compensationModel: created.compensationModel },
      ipAddress: req.ip,
    });

    res.status(201).json({ doctor: created });
  } catch (err) {
    console.error('Create doctor error:', err);
    res.status(500).json({ error: 'Failed to create doctor.' });
  }
});

router.patch('/doctors/:id', requirePermission('doctors:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = doctorSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid doctor update.' });
    const d = parsed.data;

    const [updated] = await db
      .update(doctors)
      .set({
        ...(d.branchId !== undefined ? { branchId: d.branchId } : {}),
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.nameBn !== undefined ? { nameBn: d.nameBn } : {}),
        ...(d.specialization !== undefined ? { specialization: d.specialization } : {}),
        ...(d.qualification !== undefined ? { qualification: d.qualification } : {}),
        ...(d.bmdcNumber !== undefined ? { bmdcNumber: d.bmdcNumber } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.defaultVisitFee !== undefined ? { defaultVisitFee: toMoney(d.defaultVisitFee) } : {}),
        ...(d.compensationModel !== undefined ? { compensationModel: d.compensationModel } : {}),
        ...(d.compensationValue !== undefined ? { compensationValue: toMoney(d.compensationValue) } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(doctors.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Doctor not found.' });
    res.json({ doctor: updated });
  } catch (err) {
    console.error('Update doctor error:', err);
    res.status(500).json({ error: 'Failed to update doctor.' });
  }
});

// === DOCTOR VISITS (Default ৳600, Editable Actual Received Amount) ===
router.get('/doctor-visits', requirePermission('doctor_visits:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
    const fromDate = typeof req.query.fromDate === 'string' && req.query.fromDate ? req.query.fromDate : null;
    const toDate = typeof req.query.toDate === 'string' && req.query.toDate ? req.query.toDate : null;

    const conditions = [];
    if (branchId) conditions.push(eq(doctorVisits.branchId, branchId));
    if (doctorId && Number.isFinite(doctorId)) conditions.push(eq(doctorVisits.doctorId, doctorId));
    if (fromDate) conditions.push(sql`${doctorVisits.visitDate} >= ${fromDate}`);
    if (toDate) conditions.push(sql`${doctorVisits.visitDate} <= ${toDate}`);

    const rows = await db
      .select({
        id: doctorVisits.id,
        visitCode: doctorVisits.visitCode,
        branchId: doctorVisits.branchId,
        branchName: branches.name,
        branchAddress: branches.address,
        branchPhone: branches.phone,
        patientId: doctorVisits.patientId,
        patientCode: patients.patientCode,
        patientName: patients.fullName,
        patientMobile: patients.mobile,
        doctorId: doctorVisits.doctorId,
        doctorName: doctors.name,
        visitDate: doctorVisits.visitDate,
        defaultFee: doctorVisits.defaultFee,
        actualReceived: doctorVisits.actualReceived,
        discountAmount: doctorVisits.discountAmount,
        doctorPayable: doctorVisits.doctorPayable,
        clinicRetained: doctorVisits.clinicRetained,
        paymentMethod: doctorVisits.paymentMethod,
        notes: doctorVisits.notes,
        status: doctorVisits.status,
        createdAt: doctorVisits.createdAt,
      })
      .from(doctorVisits)
      .innerJoin(branches, eq(doctorVisits.branchId, branches.id))
      .innerJoin(patients, eq(doctorVisits.patientId, patients.id))
      .innerJoin(doctors, eq(doctorVisits.doctorId, doctors.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(doctorVisits.visitDate), desc(doctorVisits.createdAt))
      .limit(250);

    const valid = rows.filter((r) => r.status === 'VALID');
    const summary = {
      totalPatientsSeen: valid.length,
      totalDefaultFees: valid.reduce((s, r) => s + Number(r.defaultFee), 0),
      actualVisitCollection: valid.reduce((s, r) => s + Number(r.actualReceived), 0),
      totalDiscounts: valid.reduce((s, r) => s + Number(r.discountAmount), 0),
      totalDoctorPayable: valid.reduce((s, r) => s + Number(r.doctorPayable), 0),
      totalClinicRetained: valid.reduce((s, r) => s + Number(r.clinicRetained), 0),
    };

    res.json({ visits: rows, summary });
  } catch (err) {
    console.error('List doctor visits error:', err);
    res.status(500).json({ error: 'Failed to load doctor visits.' });
  }
});

const createVisitSchema = z.object({
  patientId: z.coerce.number().int().positive(),
  doctorId: z.coerce.number().int().positive(),
  branchId: z.coerce.number().int().positive().optional(),
  visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  defaultFee: z.coerce.number().min(0).optional(),
  actualReceived: z.coerce.number().min(0),
  paymentMethod: z.string().min(2).max(40).default('Cash'),
  notes: z.string().max(500).optional().nullable(),
});

router.post('/doctor-visits', requirePermission('doctor_visits:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = createVisitSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid doctor visit data.' });
    const d = parsed.data;

    const [doc] = await db.select().from(doctors).where(eq(doctors.id, d.doctorId));
    if (!doc) return res.status(404).json({ error: 'Doctor not found.' });

    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId ?? doc.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? doc.branchId;

    const defaultFee = d.defaultFee ?? Number(doc.defaultVisitFee ?? 600);
    const actualReceived = d.actualReceived;
    const discountAmount = Math.max(0, Number((defaultFee - actualReceived).toFixed(2)));
    const { doctorPayable, clinicRetained } = computeDoctorSplit(
      actualReceived,
      doc.compensationModel,
      Number(doc.compensationValue)
    );
    const visitDate = d.visitDate || dhakaToday();

    const created = await db.transaction(async (tx) => {
      const [visit] = await tx
        .insert(doctorVisits)
        .values({
          visitCode: generateCode('VST'),
          branchId: targetBranchId,
          patientId: d.patientId,
          doctorId: d.doctorId,
          visitDate,
          defaultFee: toMoney(defaultFee),
          actualReceived: toMoney(actualReceived),
          discountAmount: toMoney(discountAmount),
          doctorPayable: toMoney(doctorPayable),
          clinicRetained: toMoney(clinicRetained),
          paymentMethod: d.paymentMethod,
          notes: d.notes ?? null,
          status: 'VALID',
          createdBy: req.dbUser!.id,
        })
        .returning();

      // Single income entry for doctor visit collection (never double counted)
      if (actualReceived > 0) {
        await tx.insert(incomeTransactions).values({
          transactionCode: generateCode('INC'),
          branchId: targetBranchId,
          incomeDate: visitDate,
          category: 'Doctor Visit Collection',
          amount: toMoney(actualReceived),
          paymentMethod: d.paymentMethod,
          sourceType: 'DOCTOR_VISIT',
          sourceId: visit.id,
          description: `Doctor Visit ${visit.visitCode} (${doc.name})`,
          status: 'VALID',
          createdBy: req.dbUser!.id,
        });
      }

      await tx
        .insert(patientBranchRecords)
        .values({
          patientId: d.patientId,
          branchId: targetBranchId,
          firstVisitDate: visitDate,
          lastVisitDate: visitDate,
        })
        .onConflictDoUpdate({
          target: [patientBranchRecords.patientId, patientBranchRecords.branchId],
          set: { lastVisitDate: visitDate },
        });

      return visit;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'DOCTOR_VISIT_RECORDED',
      entityType: 'doctor_visit',
      entityId: created.id,
      details: { visitCode: created.visitCode, defaultFee, actualReceived, discountAmount, doctorPayable },
      ipAddress: req.ip,
    });

    res.status(201).json({ visit: created });
  } catch (err) {
    console.error('Create doctor visit error:', err);
    res.status(500).json({ error: 'Failed to record doctor visit.' });
  }
});

// === DOCTOR SETTLEMENTS ===
router.get('/doctor-settlements', requirePermission('doctors:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const rows = await db
      .select({
        id: doctorSettlements.id,
        settlementCode: doctorSettlements.settlementCode,
        branchId: doctorSettlements.branchId,
        branchName: branches.name,
        doctorId: doctorSettlements.doctorId,
        doctorName: doctors.name,
        periodStart: doctorSettlements.periodStart,
        periodEnd: doctorSettlements.periodEnd,
        totalVisits: doctorSettlements.totalVisits,
        totalPayable: doctorSettlements.totalPayable,
        amountPaid: doctorSettlements.amountPaid,
        paymentMethod: doctorSettlements.paymentMethod,
        paymentDate: doctorSettlements.paymentDate,
        notes: doctorSettlements.notes,
        createdAt: doctorSettlements.createdAt,
      })
      .from(doctorSettlements)
      .innerJoin(branches, eq(doctorSettlements.branchId, branches.id))
      .innerJoin(doctors, eq(doctorSettlements.doctorId, doctors.id))
      .where(branchId ? eq(doctorSettlements.branchId, branchId) : undefined)
      .orderBy(desc(doctorSettlements.createdAt));

    res.json({ settlements: rows });
  } catch (err) {
    console.error('List settlements error:', err);
    res.status(500).json({ error: 'Failed to load doctor settlements.' });
  }
});

router.post('/doctor-settlements', requirePermission('doctors:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      doctorId: z.coerce.number().int().positive(),
      branchId: z.coerce.number().int().positive().optional(),
      periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      amountPaid: z.coerce.number().positive(),
      paymentMethod: z.string().default('Bank Transfer'),
      paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      notes: z.string().max(400).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid settlement payload.' });
    const d = parsed.data;

    const [doc] = await db.select().from(doctors).where(eq(doctors.id, d.doctorId));
    if (!doc) return res.status(404).json({ error: 'Doctor not found.' });

    const targetBranchId = d.branchId ?? doc.branchId;
    const { forbidden } = resolveScopedBranchId(req, targetBranchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const payDate = d.paymentDate || dhakaToday();

    const created = await db.transaction(async (tx) => {
      const stats = await tx
        .select({
          cnt: sql<number>`count(*)::int`,
          payable: sql<string>`coalesce(sum(${doctorVisits.doctorPayable}), 0)`,
        })
        .from(doctorVisits)
        .where(
          and(
            eq(doctorVisits.doctorId, d.doctorId),
            eq(doctorVisits.status, 'VALID'),
            sql`${doctorVisits.visitDate} >= ${d.periodStart}`,
            sql`${doctorVisits.visitDate} <= ${d.periodEnd}`
          )
        );

      const [settlement] = await tx
        .insert(doctorSettlements)
        .values({
          settlementCode: generateCode('STL'),
          branchId: targetBranchId,
          doctorId: d.doctorId,
          periodStart: d.periodStart,
          periodEnd: d.periodEnd,
          totalVisits: stats[0]?.cnt ?? 0,
          totalPayable: toMoney(stats[0]?.payable ?? d.amountPaid),
          amountPaid: toMoney(d.amountPaid),
          paymentMethod: d.paymentMethod,
          paymentDate: payDate,
          notes: d.notes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      // Record Doctor Payment as an Expense (reduces cash/bank balance without double counting revenue)
      await tx.insert(expenses).values({
        transactionCode: generateCode('EXP'),
        branchId: targetBranchId,
        expenseDate: payDate,
        category: 'Doctor Payment',
        amount: toMoney(d.amountPaid),
        paymentMethod: d.paymentMethod,
        description: `Doctor Settlement ${settlement.settlementCode} — ${doc.name} (${d.periodStart} to ${d.periodEnd})`,
        status: 'VALID',
        createdBy: req.dbUser!.id,
      });

      return settlement;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'DOCTOR_SETTLEMENT_PAID',
      entityType: 'doctor_settlement',
      entityId: created.id,
      details: { doctorName: doc.name, amountPaid: d.amountPaid },
      ipAddress: req.ip,
    });

    res.status(201).json({ settlement: created });
  } catch (err) {
    console.error('Create settlement error:', err);
    res.status(500).json({ error: 'Failed to record doctor settlement.' });
  }
});

export default router;
