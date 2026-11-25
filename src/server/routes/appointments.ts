import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  appointments,
  branches,
  doctors,
  diseases,
  serialTokens,
  queueEntries,
  patients,
  notifications,
} from '../../db/schema.ts';
import { and, asc, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { dhakaToday, generateCode, logAudit, reserveUniqueRandomSerial } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

router.get('/appointments', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : null;
    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : null;
    const doctorId = req.query.doctorId ? Number(req.query.doctorId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const conditions = [];
    if (branchId) conditions.push(eq(appointments.branchId, branchId));
    if (date) conditions.push(eq(appointments.appointmentDate, date));
    if (status) conditions.push(eq(appointments.status, status));
    if (doctorId && Number.isFinite(doctorId)) conditions.push(eq(appointments.doctorId, doctorId));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(appointments.patientName, pattern),
          ilike(appointments.mobile, pattern),
          ilike(appointments.serialNumber, pattern),
          ilike(appointments.appointmentCode, pattern)
        )!
      );
    }

    const rows = await db
      .select({
        id: appointments.id,
        appointmentCode: appointments.appointmentCode,
        branchId: appointments.branchId,
        branchName: branches.name,
        patientId: appointments.patientId,
        doctorId: appointments.doctorId,
        doctorName: doctors.name,
        diseaseId: appointments.diseaseId,
        diseaseName: diseases.name,
        patientName: appointments.patientName,
        mobile: appointments.mobile,
        address: appointments.address,
        appointmentDate: appointments.appointmentDate,
        timeSlot: appointments.timeSlot,
        serialNumber: appointments.serialNumber,
        status: appointments.status,
        source: appointments.source,
        notes: appointments.notes,
        createdAt: appointments.createdAt,
      })
      .from(appointments)
      .innerJoin(branches, eq(appointments.branchId, branches.id))
      .leftJoin(doctors, eq(appointments.doctorId, doctors.id))
      .leftJoin(diseases, eq(appointments.diseaseId, diseases.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(appointments.appointmentDate), desc(appointments.createdAt))
      .limit(250);

    res.json({ appointments: rows });
  } catch (err) {
    console.error('List appointments error:', err);
    res.status(500).json({ error: 'Failed to load appointments.' });
  }
});

const createAptSchema = z.object({
  branchId: z.coerce.number().int().positive().optional(),
  patientId: z.coerce.number().int().positive().optional().nullable(),
  doctorId: z.coerce.number().int().positive().optional().nullable(),
  diseaseId: z.coerce.number().int().positive().optional().nullable(),
  patientName: z.string().trim().min(2).max(120),
  mobile: z.string().trim().min(7).max(20),
  address: z.string().trim().min(2).max(300),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSlot: z.string().max(60).optional().nullable(),
  source: z.enum(['ONLINE', 'WALK_IN', 'PHONE']).default('WALK_IN'),
  notes: z.string().max(500).optional().nullable(),
  addToQueueNow: z.boolean().optional(),
});

router.post('/appointments', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = createAptSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid appointment payload.' });
    const d = parsed.data;
    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? 1;

    const [branch] = await db.select().from(branches).where(eq(branches.id, targetBranchId));
    if (!branch) return res.status(404).json({ error: 'Branch not found.' });

    const created = await db.transaction(async (tx) => {
      const countRows = await tx
        .select({ cnt: sql<number>`count(*)::int` })
        .from(appointments)
        .where(
          and(
            eq(appointments.branchId, branch.id),
            eq(appointments.appointmentDate, d.appointmentDate),
            ne(appointments.status, 'CANCELLED')
          )
        );
      if ((countRows[0]?.cnt ?? 0) >= branch.dailyAppointmentLimit) {
        throw new Error('DAILY_LIMIT_REACHED');
      }

      const { tokenId, serialNumber } = await reserveUniqueRandomSerial(
        tx,
        branch.id,
        d.appointmentDate,
        branch.serialPrefix,
        branch.serialMin,
        branch.serialMax
      );

      let matchedPatientId = d.patientId ?? null;
      if (!matchedPatientId) {
        const pRows = await tx.select({ id: patients.id }).from(patients).where(eq(patients.mobile, d.mobile)).limit(1);
        matchedPatientId = pRows[0]?.id ?? null;
      }

      const initialStatus = d.addToQueueNow ? 'WAITING' : 'CONFIRMED';
      const [apt] = await tx
        .insert(appointments)
        .values({
          appointmentCode: generateCode('APT'),
          branchId: branch.id,
          patientId: matchedPatientId,
          doctorId: d.doctorId ?? null,
          diseaseId: d.diseaseId ?? null,
          patientName: d.patientName,
          mobile: d.mobile,
          address: d.address,
          appointmentDate: d.appointmentDate,
          timeSlot: d.timeSlot ?? 'Morning (09:00 AM - 01:30 PM)',
          serialNumber,
          status: initialStatus,
          source: d.source,
          notes: d.notes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      await tx.update(serialTokens).set({ appointmentId: apt.id }).where(eq(serialTokens.id, tokenId));

      if (d.addToQueueNow) {
        const maxPosRows = await tx
          .select({ maxPos: sql<number>`coalesce(max(${queueEntries.queuePosition}), 0)::int` })
          .from(queueEntries)
          .where(and(eq(queueEntries.branchId, branch.id), eq(queueEntries.appointmentDate, d.appointmentDate)));

        await tx.insert(queueEntries).values({
          branchId: branch.id,
          appointmentId: apt.id,
          appointmentDate: d.appointmentDate,
          serialNumber: apt.serialNumber,
          patientName: apt.patientName,
          doctorId: apt.doctorId,
          queuePosition: (maxPosRows[0]?.maxPos ?? 0) + 1,
          status: 'WAITING',
        });
      }

      return apt;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: branch.id,
      action: 'APPOINTMENT_CREATED',
      entityType: 'appointment',
      entityId: created.id,
      details: { serialNumber: created.serialNumber, source: created.source },
      ipAddress: req.ip,
    });

    res.status(201).json({ appointment: created });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'DAILY_LIMIT_REACHED') {
      return res.status(409).json({ error: 'Daily appointment limit reached for this branch and date.' });
    }
    console.error('Create appointment error:', err);
    res.status(500).json({ error: 'Failed to create appointment.' });
  }
});

const updateAptSchema = z.object({
  status: z
    .enum(['PENDING', 'CONFIRMED', 'ARRIVED', 'WAITING', 'CALLED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
    .optional(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  doctorId: z.coerce.number().int().positive().optional().nullable(),
  timeSlot: z.string().max(60).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

router.patch('/appointments/:id', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = updateAptSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid appointment update.' });
    const d = parsed.data;

    const [existing] = await db.select().from(appointments).where(eq(appointments.id, id));
    if (!existing) return res.status(404).json({ error: 'Appointment not found.' });

    const { forbidden } = resolveScopedBranchId(req, existing.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const updated = await db.transaction(async (tx) => {
      let nextSerial = existing.serialNumber;
      const nextDate = d.appointmentDate ?? existing.appointmentDate;

      // If rescheduled to a new date, retire old token and issue a fresh unique random serial
      if (d.appointmentDate && d.appointmentDate !== existing.appointmentDate) {
        const [branch] = await tx.select().from(branches).where(eq(branches.id, existing.branchId));
        await tx
          .update(serialTokens)
          .set({ status: 'CANCELLED' })
          .where(eq(serialTokens.appointmentId, existing.id));

        const { tokenId, serialNumber } = await reserveUniqueRandomSerial(
          tx,
          existing.branchId,
          nextDate,
          branch.serialPrefix,
          branch.serialMin,
          branch.serialMax
        );
        await tx.update(serialTokens).set({ appointmentId: existing.id }).where(eq(serialTokens.id, tokenId));
        nextSerial = serialNumber;
      }

      const [apt] = await tx
        .update(appointments)
        .set({
          ...(d.status !== undefined ? { status: d.status } : {}),
          ...(d.doctorId !== undefined ? { doctorId: d.doctorId } : {}),
          ...(d.timeSlot !== undefined ? { timeSlot: d.timeSlot } : {}),
          ...(d.notes !== undefined ? { notes: d.notes } : {}),
          appointmentDate: nextDate,
          serialNumber: nextSerial,
          updatedAt: new Date(),
        })
        .where(eq(appointments.id, id))
        .returning();

      if (d.status === 'CANCELLED') {
        await tx.update(serialTokens).set({ status: 'CANCELLED' }).where(eq(serialTokens.appointmentId, id));
        await tx
          .update(queueEntries)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(eq(queueEntries.appointmentId, id));
      } else if (d.status === 'ARRIVED' || d.status === 'WAITING') {
        const existingQueue = await tx
          .select()
          .from(queueEntries)
          .where(eq(queueEntries.appointmentId, id));
        if (existingQueue.length === 0) {
          const maxPosRows = await tx
            .select({ maxPos: sql<number>`coalesce(max(${queueEntries.queuePosition}), 0)::int` })
            .from(queueEntries)
            .where(and(eq(queueEntries.branchId, apt.branchId), eq(queueEntries.appointmentDate, apt.appointmentDate)));

          await tx.insert(queueEntries).values({
            branchId: apt.branchId,
            appointmentId: apt.id,
            appointmentDate: apt.appointmentDate,
            serialNumber: apt.serialNumber,
            patientName: apt.patientName,
            doctorId: apt.doctorId,
            queuePosition: (maxPosRows[0]?.maxPos ?? 0) + 1,
            status: 'WAITING',
          });
        } else {
          await tx
            .update(queueEntries)
            .set({ status: 'WAITING', updatedAt: new Date() })
            .where(eq(queueEntries.appointmentId, id));
        }
      } else if (d.status === 'COMPLETED') {
        await tx
          .update(queueEntries)
          .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
          .where(eq(queueEntries.appointmentId, id));
      } else if (d.status === 'CONFIRMED') {
        await tx.insert(notifications).values({
          branchId: apt.branchId,
          recipientPhone: apt.mobile,
          channel: 'IN_APP',
          title: `Appointment Confirmed (${apt.serialNumber})`,
          message: `Confirmed for ${apt.patientName} on ${apt.appointmentDate}.`,
          status: 'SENT',
          relatedType: 'APPOINTMENT',
          relatedId: apt.id,
        });
      }

      return apt;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: updated.branchId,
      action: 'APPOINTMENT_UPDATED',
      entityType: 'appointment',
      entityId: updated.id,
      details: { status: updated.status, appointmentDate: updated.appointmentDate },
      ipAddress: req.ip,
    });

    res.json({ appointment: updated });
  } catch (err) {
    console.error('Update appointment error:', err);
    res.status(500).json({ error: 'Failed to update appointment.' });
  }
});

// === LIVE QUEUE MANAGEMENT ===
router.get('/queue', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const date =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : dhakaToday();

    const conditions = [eq(queueEntries.appointmentDate, date)];
    if (branchId) conditions.push(eq(queueEntries.branchId, branchId));

    const entries = await db
      .select({
        id: queueEntries.id,
        branchId: queueEntries.branchId,
        branchName: branches.name,
        branchSlug: branches.slug,
        appointmentId: queueEntries.appointmentId,
        appointmentDate: queueEntries.appointmentDate,
        serialNumber: queueEntries.serialNumber,
        patientName: queueEntries.patientName,
        doctorId: queueEntries.doctorId,
        doctorName: doctors.name,
        queuePosition: queueEntries.queuePosition,
        status: queueEntries.status,
        calledAt: queueEntries.calledAt,
        completedAt: queueEntries.completedAt,
      })
      .from(queueEntries)
      .innerJoin(branches, eq(queueEntries.branchId, branches.id))
      .leftJoin(doctors, eq(queueEntries.doctorId, doctors.id))
      .where(and(...conditions))
      .orderBy(asc(queueEntries.queuePosition));

    res.json({
      date,
      current: entries.find((e) => e.status === 'CALLED') ?? null,
      next: entries.find((e) => e.status === 'WAITING') ?? null,
      waiting: entries.filter((e) => e.status === 'WAITING'),
      skipped: entries.filter((e) => e.status === 'SKIPPED'),
      completed: entries.filter((e) => e.status === 'COMPLETED'),
      cancelled: entries.filter((e) => e.status === 'CANCELLED'),
      entries,
    });
  } catch (err) {
    console.error('Get queue error:', err);
    res.status(500).json({ error: 'Failed to load live queue.' });
  }
});

router.post('/queue/call-next', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.body.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? Number(req.body.branchId) ?? 1;
    const date = typeof req.body.date === 'string' ? req.body.date : dhakaToday();

    const called = await db.transaction(async (tx) => {
      // Complete currently called patient if any
      const currentlyCalled = await tx
        .select()
        .from(queueEntries)
        .where(
          and(
            eq(queueEntries.branchId, targetBranchId),
            eq(queueEntries.appointmentDate, date),
            eq(queueEntries.status, 'CALLED')
          )
        );

      for (const cur of currentlyCalled) {
        await tx
          .update(queueEntries)
          .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
          .where(eq(queueEntries.id, cur.id));
        await tx
          .update(appointments)
          .set({ status: 'COMPLETED', updatedAt: new Date() })
          .where(eq(appointments.id, cur.appointmentId));
      }

      const [nextEntry] = await tx
        .select()
        .from(queueEntries)
        .where(
          and(
            eq(queueEntries.branchId, targetBranchId),
            eq(queueEntries.appointmentDate, date),
            eq(queueEntries.status, 'WAITING')
          )
        )
        .orderBy(asc(queueEntries.queuePosition))
        .limit(1);

      if (!nextEntry) return null;

      const [updated] = await tx
        .update(queueEntries)
        .set({ status: 'CALLED', calledAt: new Date(), updatedAt: new Date() })
        .where(eq(queueEntries.id, nextEntry.id))
        .returning();

      await tx
        .update(appointments)
        .set({ status: 'CALLED', updatedAt: new Date() })
        .where(eq(appointments.id, nextEntry.appointmentId));

      return updated;
    });

    res.json({ called });
  } catch (err) {
    console.error('Call next error:', err);
    res.status(500).json({ error: 'Failed to call next patient.' });
  }
});

router.post('/queue/:id/action', requirePermission('appointments:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['CALL', 'RECALL', 'SKIP', 'COMPLETE', 'CANCEL', 'MOVE_UP', 'MOVE_DOWN', 'REQUEUE']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid queue action.' });

    const [entry] = await db.select().from(queueEntries).where(eq(queueEntries.id, id));
    if (!entry) return res.status(404).json({ error: 'Queue entry not found.' });

    const { forbidden } = resolveScopedBranchId(req, entry.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const act = parsed.data.action;

    await db.transaction(async (tx) => {
      if (act === 'CALL' || act === 'RECALL') {
        // Put any other CALLED entry back to WAITING if calling a specific entry
        if (act === 'CALL') {
          await tx
            .update(queueEntries)
            .set({ status: 'WAITING', updatedAt: new Date() })
            .where(
              and(
                eq(queueEntries.branchId, entry.branchId),
                eq(queueEntries.appointmentDate, entry.appointmentDate),
                eq(queueEntries.status, 'CALLED'),
                ne(queueEntries.id, entry.id)
              )
            );
        }
        await tx
          .update(queueEntries)
          .set({ status: 'CALLED', calledAt: new Date(), updatedAt: new Date() })
          .where(eq(queueEntries.id, entry.id));
        await tx
          .update(appointments)
          .set({ status: 'CALLED', updatedAt: new Date() })
          .where(eq(appointments.id, entry.appointmentId));
      } else if (act === 'SKIP') {
        await tx
          .update(queueEntries)
          .set({ status: 'SKIPPED', updatedAt: new Date() })
          .where(eq(queueEntries.id, entry.id));
        await tx
          .update(appointments)
          .set({ status: 'WAITING', updatedAt: new Date() })
          .where(eq(appointments.id, entry.appointmentId));
      } else if (act === 'REQUEUE') {
        await tx
          .update(queueEntries)
          .set({ status: 'WAITING', updatedAt: new Date() })
          .where(eq(queueEntries.id, entry.id));
      } else if (act === 'COMPLETE') {
        await tx
          .update(queueEntries)
          .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
          .where(eq(queueEntries.id, entry.id));
        await tx
          .update(appointments)
          .set({ status: 'COMPLETED', updatedAt: new Date() })
          .where(eq(appointments.id, entry.appointmentId));
      } else if (act === 'CANCEL') {
        await tx
          .update(queueEntries)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(eq(queueEntries.id, entry.id));
        await tx
          .update(appointments)
          .set({ status: 'CANCELLED', updatedAt: new Date() })
          .where(eq(appointments.id, entry.appointmentId));
        await tx
          .update(serialTokens)
          .set({ status: 'CANCELLED' })
          .where(eq(serialTokens.appointmentId, entry.appointmentId));
      } else if (act === 'MOVE_UP' || act === 'MOVE_DOWN') {
        // Swap queuePosition with adjacent waiting entry WITHOUT touching serialNumber!
        const waitingList = await tx
          .select()
          .from(queueEntries)
          .where(
            and(
              eq(queueEntries.branchId, entry.branchId),
              eq(queueEntries.appointmentDate, entry.appointmentDate),
              eq(queueEntries.status, 'WAITING')
            )
          )
          .orderBy(asc(queueEntries.queuePosition));

        const idx = waitingList.findIndex((w) => w.id === entry.id);
        const swapIdx = act === 'MOVE_UP' ? idx - 1 : idx + 1;
        if (idx >= 0 && swapIdx >= 0 && swapIdx < waitingList.length) {
          const other = waitingList[swapIdx];
          await tx
            .update(queueEntries)
            .set({ queuePosition: other.queuePosition, updatedAt: new Date() })
            .where(eq(queueEntries.id, entry.id));
          await tx
            .update(queueEntries)
            .set({ queuePosition: entry.queuePosition, updatedAt: new Date() })
            .where(eq(queueEntries.id, other.id));
        }
      }
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Queue action error:', err);
    res.status(500).json({ error: 'Failed to update queue.' });
  }
});

export default router;
