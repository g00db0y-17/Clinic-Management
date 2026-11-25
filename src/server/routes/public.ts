import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  branches,
  doctors,
  diseases,
  appointments,
  serialTokens,
  queueEntries,
  patients,
  invoices,
  notifications,
  systemSettings,
} from '../../db/schema.ts';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { ensureMasterData } from '../../db/seed.ts';
import { dhakaToday, generateCode, logAudit, reserveUniqueRandomSerial } from '../helpers.ts';

const router = Router();

const publicBookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP. Please try again shortly.' },
});

const portalLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many lookup attempts. Please wait a few minutes.' },
});

router.get('/clinic-info', async (_req, res) => {
  try {
    await ensureMasterData();
    const [activeBranches, activeDoctors, activeDiseases, profileSetting] = await Promise.all([
      db.select().from(branches).where(eq(branches.isActive, true)).orderBy(asc(branches.id)),
      db.select().from(doctors).where(eq(doctors.isActive, true)).orderBy(asc(doctors.id)),
      db.select().from(diseases).where(eq(diseases.isActive, true)).orderBy(asc(diseases.id)),
      db.select().from(systemSettings).where(eq(systemSettings.settingKey, 'clinic_profile')),
    ]);

    res.json({
      profile: profileSetting[0]?.valueJson ?? {
        clinicName: 'ClinicOS Specialized Healthcare',
        clinicNameBn: 'ক্লিনিকওএস স্পেশালাইজড হেলথকেয়ার',
        currencySymbol: '৳',
        defaultDoctorVisitFee: 600,
      },
      branches: activeBranches,
      doctors: activeDoctors,
      diseases: activeDiseases,
      today: dhakaToday(),
    });
  } catch (err) {
    console.error('Public clinic info error:', err);
    res.status(500).json({ error: 'Unable to load clinic information.' });
  }
});

const bookingSchema = z.object({
  patientName: z.string().trim().min(2).max(120),
  mobile: z.string().trim().min(7).max(20),
  address: z.string().trim().min(3).max(300),
  branchId: z.coerce.number().int().positive(),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  doctorId: z.coerce.number().int().positive().optional().nullable(),
  diseaseId: z.coerce.number().int().positive().optional().nullable(),
  timeSlot: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

router.post('/appointments', publicBookingLimiter, async (req, res) => {
  try {
    await ensureMasterData();
    const parsed = bookingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid booking data.', details: parsed.error.flatten() });
    }
    const data = parsed.data;

    const [branch] = await db
      .select()
      .from(branches)
      .where(and(eq(branches.id, data.branchId), eq(branches.isActive, true)));

    if (!branch) {
      return res.status(404).json({ error: 'Selected clinic branch is not available.' });
    }

    const result = await db.transaction(async (tx) => {
      // Enforce daily appointment limit per branch
      const countRows = await tx
        .select({ cnt: sql<number>`count(*)::int` })
        .from(appointments)
        .where(
          and(
            eq(appointments.branchId, branch.id),
            eq(appointments.appointmentDate, data.appointmentDate),
            ne(appointments.status, 'CANCELLED')
          )
        );

      if ((countRows[0]?.cnt ?? 0) >= branch.dailyAppointmentLimit) {
        throw new Error('DAILY_LIMIT_REACHED');
      }

      // Match existing patient if mobile already exists
      const existingPatients = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(eq(patients.mobile, data.mobile))
        .limit(1);

      const { tokenId, serialNumber } = await reserveUniqueRandomSerial(
        tx,
        branch.id,
        data.appointmentDate,
        branch.serialPrefix,
        branch.serialMin,
        branch.serialMax
      );

      const appointmentCode = generateCode('APT');
      const [created] = await tx
        .insert(appointments)
        .values({
          appointmentCode,
          branchId: branch.id,
          patientId: existingPatients[0]?.id ?? null,
          doctorId: data.doctorId ?? null,
          diseaseId: data.diseaseId ?? null,
          patientName: data.patientName,
          mobile: data.mobile,
          address: data.address,
          appointmentDate: data.appointmentDate,
          timeSlot: data.timeSlot ?? 'Morning (09:00 AM - 01:30 PM)',
          serialNumber,
          status: 'PENDING',
          source: 'ONLINE',
          notes: data.notes ?? null,
        })
        .returning();

      await tx
        .update(serialTokens)
        .set({ appointmentId: created.id })
        .where(eq(serialTokens.id, tokenId));

      await tx.insert(notifications).values({
        branchId: branch.id,
        recipientPhone: data.mobile,
        channel: 'IN_APP',
        title: `New Online Appointment ${serialNumber}`,
        message: `${data.patientName} booked for ${data.appointmentDate} at ${branch.name} (Token: ${serialNumber}).`,
        status: 'SENT',
        relatedType: 'APPOINTMENT',
        relatedId: created.id,
      });

      return created;
    });

    await logAudit({
      branchId: branch.id,
      action: 'PUBLIC_APPOINTMENT_BOOKED',
      entityType: 'appointment',
      entityId: result.id,
      details: { serialNumber: result.serialNumber, appointmentDate: result.appointmentDate },
      ipAddress: req.ip,
    });

    let doctorName: string | null = null;
    if (result.doctorId) {
      const [doc] = await db.select({ name: doctors.name }).from(doctors).where(eq(doctors.id, result.doctorId));
      doctorName = doc?.name ?? null;
    }

    res.status(201).json({
      appointment: {
        ...result,
        branchName: branch.name,
        branchNameBn: branch.nameBn,
        branchAddress: branch.address,
        branchPhone: branch.phone,
        doctorName,
      },
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'DAILY_LIMIT_REACHED') {
      return res.status(409).json({
        error: 'Daily appointment limit reached for this branch and date. Please choose another date.',
      });
    }
    console.error('Public booking error:', err);
    res.status(500).json({ error: 'Failed to create appointment. Please try again.' });
  }
});

const portalLookupSchema = z.object({
  mobile: z.string().trim().min(7).max(20),
  verificationCode: z.string().trim().min(3).max(40), // Serial number (#4821), Appointment Code (APT-...), or Patient ID (PAT-...)
});

router.post('/portal/lookup', portalLookupLimiter, async (req, res) => {
  try {
    await ensureMasterData();
    const parsed = portalLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please provide both mobile number and verification code.' });
    }
    const { mobile, verificationCode } = parsed.data;
    const normalizedCode = verificationCode.trim().toUpperCase();
    const withHash = normalizedCode.startsWith('#') ? normalizedCode : `#${normalizedCode}`;

    // Verify identity strictly by pairing mobile + booking token / appointment code / patient code
    const matchedAppointments = await db
      .select({
        id: appointments.id,
        appointmentCode: appointments.appointmentCode,
        branchId: appointments.branchId,
        patientId: appointments.patientId,
        patientName: appointments.patientName,
        appointmentDate: appointments.appointmentDate,
        timeSlot: appointments.timeSlot,
        serialNumber: appointments.serialNumber,
        status: appointments.status,
        branchName: branches.name,
        branchNameBn: branches.nameBn,
        branchPhone: branches.phone,
        branchAddress: branches.address,
        doctorName: doctors.name,
      })
      .from(appointments)
      .innerJoin(branches, eq(appointments.branchId, branches.id))
      .leftJoin(doctors, eq(appointments.doctorId, doctors.id))
      .where(eq(appointments.mobile, mobile))
      .orderBy(desc(appointments.createdAt));

    const matchedPatient = await db
      .select()
      .from(patients)
      .where(eq(patients.mobile, mobile))
      .limit(1);

    const verifiedByAppointment = matchedAppointments.some(
      (a) =>
        a.appointmentCode.toUpperCase() === normalizedCode ||
        a.serialNumber.toUpperCase() === normalizedCode ||
        a.serialNumber.toUpperCase() === withHash
    );
    const verifiedByPatientCode =
      matchedPatient.length > 0 && matchedPatient[0].patientCode.toUpperCase() === normalizedCode;

    if (!verifiedByAppointment && !verifiedByPatientCode) {
      return res.status(404).json({
        error: 'No matching record found. Please verify your mobile number and serial/patient code.',
      });
    }

    let dueSummary: {
      patientCode: string;
      fullName: string;
      totalFinalBilled: number;
      totalPaid: number;
      totalDue: number;
      invoices: Array<{
        invoiceNumber: string;
        invoiceDate: string;
        finalAmount: string;
        paidAmount: string;
        dueAmount: string;
        status: string;
      }>;
    } | null = null;

    if (matchedPatient.length > 0) {
      const p = matchedPatient[0];
      const invs = await db
        .select({
          invoiceNumber: invoices.invoiceNumber,
          invoiceDate: invoices.invoiceDate,
          finalAmount: invoices.finalAmount,
          paidAmount: invoices.paidAmount,
          dueAmount: invoices.dueAmount,
          status: invoices.status,
        })
        .from(invoices)
        .where(and(eq(invoices.patientId, p.id), ne(invoices.status, 'CANCELLED')))
        .orderBy(desc(invoices.createdAt));

      const totalFinalBilled = invs.reduce((acc, i) => acc + Number(i.finalAmount), 0);
      const totalPaid = invs.reduce((acc, i) => acc + Number(i.paidAmount), 0);
      const totalDue = invs.reduce((acc, i) => acc + Number(i.dueAmount), 0);

      dueSummary = {
        patientCode: p.patientCode,
        fullName: p.fullName,
        totalFinalBilled,
        totalPaid,
        totalDue,
        invoices: invs,
      };
    }

    res.json({
      appointments: matchedAppointments,
      dueSummary,
    });
  } catch (err) {
    console.error('Portal lookup error:', err);
    res.status(500).json({ error: 'Unable to verify patient portal record.' });
  }
});

const cancelRequestSchema = z.object({
  mobile: z.string().trim().min(7).max(20),
  appointmentCode: z.string().trim().min(4).max(40),
  reason: z.string().trim().max(250).optional(),
});

router.post('/portal/cancel-request', portalLookupLimiter, async (req, res) => {
  try {
    const parsed = cancelRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid cancellation request.' });
    }
    const { mobile, appointmentCode, reason } = parsed.data;

    const [apt] = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.mobile, mobile), eq(appointments.appointmentCode, appointmentCode)));

    if (!apt) {
      return res.status(404).json({ error: 'Appointment not found for provided credentials.' });
    }
    if (apt.status === 'COMPLETED' || apt.status === 'CANCELLED') {
      return res.status(400).json({ error: `Cannot cancel appointment with status ${apt.status}.` });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(appointments)
        .set({
          status: 'CANCELLED',
          notes: reason ? `Patient cancelled: ${reason}` : 'Cancelled via Patient Portal',
          updatedAt: new Date(),
        })
        .where(eq(appointments.id, apt.id));

      // Mark serial token CANCELLED (never delete so it can never be reused)
      await tx
        .update(serialTokens)
        .set({ status: 'CANCELLED' })
        .where(eq(serialTokens.appointmentId, apt.id));

      await tx
        .update(queueEntries)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(eq(queueEntries.appointmentId, apt.id));

      await tx.insert(notifications).values({
        branchId: apt.branchId,
        recipientPhone: apt.mobile,
        channel: 'IN_APP',
        title: `Appointment ${apt.serialNumber} Cancelled`,
        message: `${apt.patientName} requested cancellation for ${apt.appointmentDate}.`,
        status: 'SENT',
        relatedType: 'APPOINTMENT',
        relatedId: apt.id,
      });
    });

    await logAudit({
      branchId: apt.branchId,
      action: 'PORTAL_APPOINTMENT_CANCELLED',
      entityType: 'appointment',
      entityId: apt.id,
      details: { appointmentCode, reason },
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Appointment cancelled successfully.' });
  } catch (err) {
    console.error('Portal cancel error:', err);
    res.status(500).json({ error: 'Failed to cancel appointment.' });
  }
});

router.get('/queue-display/:branchSlug', async (req, res) => {
  try {
    await ensureMasterData();
    const { branchSlug } = req.params;
    const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : dhakaToday();

    const [branch] = await db.select().from(branches).where(eq(branches.slug, branchSlug));
    if (!branch) {
      return res.status(404).json({ error: 'Branch not found.' });
    }

    const entries = await db
      .select({
        id: queueEntries.id,
        serialNumber: queueEntries.serialNumber,
        patientName: queueEntries.patientName,
        queuePosition: queueEntries.queuePosition,
        status: queueEntries.status,
        doctorName: doctors.name,
        calledAt: queueEntries.calledAt,
      })
      .from(queueEntries)
      .leftJoin(doctors, eq(queueEntries.doctorId, doctors.id))
      .where(and(eq(queueEntries.branchId, branch.id), eq(queueEntries.appointmentDate, date)))
      .orderBy(asc(queueEntries.queuePosition));

    // Privacy-safe masking for public waiting room screens (First name + initial)
    const masked = entries.map((e) => {
      const parts = e.patientName.trim().split(/\s+/);
      const display = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
      return {
        ...e,
        patientDisplay: display,
      };
    });

    res.json({
      branch: { id: branch.id, name: branch.name, nameBn: branch.nameBn, slug: branch.slug },
      date,
      current: masked.find((m) => m.status === 'CALLED') ?? null,
      waiting: masked.filter((m) => m.status === 'WAITING'),
      completedCount: masked.filter((m) => m.status === 'COMPLETED').length,
      cancelledCount: masked.filter((m) => m.status === 'CANCELLED').length,
    });
  } catch (err) {
    console.error('Public queue display error:', err);
    res.status(500).json({ error: 'Unable to load waiting room display.' });
  }
});

export default router;
