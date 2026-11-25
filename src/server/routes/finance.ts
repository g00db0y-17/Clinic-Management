import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  branches,
  patients,
  appointments,
  invoices,
  payments,
  doctorVisits,
  doctors,
  doctorSettlements,
  incomeTransactions,
  expenses,
  diseases,
  patientDiseases,
  inventory,
  medicines,
  staff,
  users,
  roles,
  permissions,
  userPermissions,
  notifications,
  auditLogs,
  systemSettings,
} from '../../db/schema.ts';
import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { dhakaDateOffset, dhakaMonthRange, dhakaToday, generateCode, logAudit, toMoney } from '../helpers.ts';
import { hashPassword } from '../auth-crypto.ts';

const router = Router();
router.use(requireAuth);

// === CURRENT USER SESSION ===
router.get('/auth/me', async (req: AuthRequest, res) => {
  try {
    const allBranches =
      req.dbUser!.roleCode === 'SUPER_ADMIN'
        ? await db.select().from(branches).orderBy(asc(branches.id))
        : req.dbUser!.branchId
        ? await db.select().from(branches).where(eq(branches.id, req.dbUser!.branchId))
        : [];
    res.json({ user: req.dbUser, accessibleBranches: allBranches });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// === DASHBOARD (100% Real PostgreSQL Aggregations) ===
router.get('/dashboard', requirePermission('dashboard:view'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const range = String(req.query.range ?? 'today');
    const today = dhakaToday();
    const { start: monthStart, end: monthEnd } = dhakaMonthRange(today);

    let fromDate = today;
    let toDate = today;
    if (range === 'yesterday') {
      fromDate = dhakaDateOffset(-1);
      toDate = fromDate;
    } else if (range === 'week') {
      fromDate = dhakaDateOffset(-6);
      toDate = today;
    } else if (range === 'month') {
      fromDate = monthStart;
      toDate = monthEnd;
    } else if (range === 'custom' && typeof req.query.fromDate === 'string' && typeof req.query.toDate === 'string') {
      fromDate = req.query.fromDate;
      toDate = req.query.toDate;
    }

    const bFilter = <T,>(col: T) => (branchId ? eq(col as never, branchId) : undefined);

    const [
      todayPatientsRes,
      totalPatientsRes,
      todayAppointmentsRes,
      pendingAppointmentsRes,
      rangeIncomeRes,
      totalDueRes,
      doctorVisitCollRes,
      rangeExpenseRes,
      monthRevenueRes,
      monthExpenseRes,
      dailyIncomeRows,
      dailyExpenseRows,
      branchPerfRows,
      doctorPerfRows,
    ] = await Promise.all([
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(patients)
        .where(
          and(
            isNull(patients.deletedAt),
            sql`${patients.registrationDate} >= ${fromDate}`,
            sql`${patients.registrationDate} <= ${toDate}`,
            bFilter(patients.primaryBranchId)
          )
        ),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(patients)
        .where(and(isNull(patients.deletedAt), bFilter(patients.primaryBranchId))),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(appointments)
        .where(
          and(
            sql`${appointments.appointmentDate} >= ${fromDate}`,
            sql`${appointments.appointmentDate} <= ${toDate}`,
            ne(appointments.status, 'CANCELLED'),
            bFilter(appointments.branchId)
          )
        ),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(appointments)
        .where(and(eq(appointments.status, 'PENDING'), bFilter(appointments.branchId))),
      db
        .select({ total: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)` })
        .from(incomeTransactions)
        .where(
          and(
            eq(incomeTransactions.status, 'VALID'),
            sql`${incomeTransactions.incomeDate} >= ${fromDate}`,
            sql`${incomeTransactions.incomeDate} <= ${toDate}`,
            bFilter(incomeTransactions.branchId)
          )
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${invoices.dueAmount}), 0)` })
        .from(invoices)
        .where(and(ne(invoices.status, 'CANCELLED'), bFilter(invoices.branchId))),
      db
        .select({ total: sql<string>`coalesce(sum(${doctorVisits.actualReceived}), 0)` })
        .from(doctorVisits)
        .where(
          and(
            eq(doctorVisits.status, 'VALID'),
            sql`${doctorVisits.visitDate} >= ${fromDate}`,
            sql`${doctorVisits.visitDate} <= ${toDate}`,
            bFilter(doctorVisits.branchId)
          )
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)` })
        .from(expenses)
        .where(
          and(
            eq(expenses.status, 'VALID'),
            sql`${expenses.expenseDate} >= ${fromDate}`,
            sql`${expenses.expenseDate} <= ${toDate}`,
            bFilter(expenses.branchId)
          )
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)` })
        .from(incomeTransactions)
        .where(
          and(
            eq(incomeTransactions.status, 'VALID'),
            sql`${incomeTransactions.incomeDate} >= ${monthStart}`,
            sql`${incomeTransactions.incomeDate} <= ${monthEnd}`,
            bFilter(incomeTransactions.branchId)
          )
        ),
      db
        .select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)` })
        .from(expenses)
        .where(
          and(
            eq(expenses.status, 'VALID'),
            sql`${expenses.expenseDate} >= ${monthStart}`,
            sql`${expenses.expenseDate} <= ${monthEnd}`,
            bFilter(expenses.branchId)
          )
        ),
      db
        .select({
          date: incomeTransactions.incomeDate,
          total: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)`,
        })
        .from(incomeTransactions)
        .where(
          and(
            eq(incomeTransactions.status, 'VALID'),
            sql`${incomeTransactions.incomeDate} >= ${dhakaDateOffset(-13)}`,
            bFilter(incomeTransactions.branchId)
          )
        )
        .groupBy(incomeTransactions.incomeDate)
        .orderBy(asc(incomeTransactions.incomeDate)),
      db
        .select({
          date: expenses.expenseDate,
          total: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
        })
        .from(expenses)
        .where(
          and(
            eq(expenses.status, 'VALID'),
            sql`${expenses.expenseDate} >= ${dhakaDateOffset(-13)}`,
            bFilter(expenses.branchId)
          )
        )
        .groupBy(expenses.expenseDate)
        .orderBy(asc(expenses.expenseDate)),
      db
        .select({
          branchId: branches.id,
          branchName: branches.name,
          revenue: sql<string>`coalesce(sum(case when ${incomeTransactions.status} = 'VALID' then ${incomeTransactions.amount} else 0 end), 0)`,
        })
        .from(branches)
        .leftJoin(incomeTransactions, eq(branches.id, incomeTransactions.branchId))
        .where(branchId ? eq(branches.id, branchId) : undefined)
        .groupBy(branches.id, branches.name),
      db
        .select({
          doctorId: doctors.id,
          doctorName: doctors.name,
          visits: sql<number>`count(${doctorVisits.id})::int`,
          collected: sql<string>`coalesce(sum(case when ${doctorVisits.status} = 'VALID' then ${doctorVisits.actualReceived} else 0 end), 0)`,
        })
        .from(doctors)
        .leftJoin(doctorVisits, eq(doctors.id, doctorVisits.doctorId))
        .where(branchId ? eq(doctors.branchId, branchId) : undefined)
        .groupBy(doctors.id, doctors.name),
    ]);

    // Build 14-day daily chart series
    const incMap = new Map(dailyIncomeRows.map((r) => [r.date, Number(r.total)]));
    const expMap = new Map(dailyExpenseRows.map((r) => [r.date, Number(r.total)]));
    const dailySeries = [];
    for (let i = 13; i >= 0; i--) {
      const d = dhakaDateOffset(-i);
      dailySeries.push({
        date: d.slice(5),
        fullDate: d,
        income: incMap.get(d) ?? 0,
        expense: expMap.get(d) ?? 0,
      });
    }

    // Monthly revenue trend (last 6 months)
    const monthlyIncomeRows = await db
      .select({
        month: sql<string>`substring(${incomeTransactions.incomeDate} from 1 for 7)`,
        income: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)`,
      })
      .from(incomeTransactions)
      .where(and(eq(incomeTransactions.status, 'VALID'), bFilter(incomeTransactions.branchId)))
      .groupBy(sql`substring(${incomeTransactions.incomeDate} from 1 for 7)`)
      .orderBy(asc(sql`substring(${incomeTransactions.incomeDate} from 1 for 7)`));

    const monthlyExpenseRows = await db
      .select({
        month: sql<string>`substring(${expenses.expenseDate} from 1 for 7)`,
        expense: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
      })
      .from(expenses)
      .where(and(eq(expenses.status, 'VALID'), bFilter(expenses.branchId)))
      .groupBy(sql`substring(${expenses.expenseDate} from 1 for 7)`)
      .orderBy(asc(sql`substring(${expenses.expenseDate} from 1 for 7)`));

    const monthKeys = Array.from(
      new Set([today.slice(0, 7), ...monthlyIncomeRows.map((r) => r.month), ...monthlyExpenseRows.map((r) => r.month)])
    )
      .sort()
      .slice(-6);

    const mIncMap = new Map(monthlyIncomeRows.map((r) => [r.month, Number(r.income)]));
    const mExpMap = new Map(monthlyExpenseRows.map((r) => [r.month, Number(r.expense)]));
    const monthlySeries = monthKeys.map((m) => ({
      month: m,
      revenue: mIncMap.get(m) ?? 0,
      expense: mExpMap.get(m) ?? 0,
      net: (mIncMap.get(m) ?? 0) - (mExpMap.get(m) ?? 0),
    }));

    const monthRevenue = Number(monthRevenueRes[0]?.total ?? 0);
    const monthExpense = Number(monthExpenseRes[0]?.total ?? 0);

    res.json({
      period: { range, fromDate, toDate },
      kpis: {
        todayPatients: todayPatientsRes[0]?.cnt ?? 0,
        totalRegisteredPatients: totalPatientsRes[0]?.cnt ?? 0,
        todayAppointments: todayAppointmentsRes[0]?.cnt ?? 0,
        todayCollections: Number(rangeIncomeRes[0]?.total ?? 0),
        totalOutstandingDue: Number(totalDueRes[0]?.total ?? 0),
        doctorVisitCollections: Number(doctorVisitCollRes[0]?.total ?? 0),
        todayExpenses: Number(rangeExpenseRes[0]?.total ?? 0),
        currentMonthRevenue: monthRevenue,
        currentMonthNetIncome: Number((monthRevenue - monthExpense).toFixed(2)),
        pendingAppointments: pendingAppointmentsRes[0]?.cnt ?? 0,
      },
      charts: {
        dailySeries,
        monthlySeries,
        branchPerformance: branchPerfRows.map((b) => ({
          branchId: b.branchId,
          branchName: b.branchName,
          revenue: Number(b.revenue),
        })),
        doctorPerformance: doctorPerfRows.map((d) => ({
          doctorId: d.doctorId,
          doctorName: d.doctorName,
          visits: d.visits,
          collected: Number(d.collected),
        })),
      },
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard metrics.' });
  }
});

// === INCOME & EXPENSES ===
router.get('/income', requirePermission('finance:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const rows = await db
      .select({
        id: incomeTransactions.id,
        transactionCode: incomeTransactions.transactionCode,
        branchId: incomeTransactions.branchId,
        branchName: branches.name,
        incomeDate: incomeTransactions.incomeDate,
        category: incomeTransactions.category,
        amount: incomeTransactions.amount,
        paymentMethod: incomeTransactions.paymentMethod,
        sourceType: incomeTransactions.sourceType,
        description: incomeTransactions.description,
        status: incomeTransactions.status,
        createdAt: incomeTransactions.createdAt,
      })
      .from(incomeTransactions)
      .innerJoin(branches, eq(incomeTransactions.branchId, branches.id))
      .where(branchId ? eq(incomeTransactions.branchId, branchId) : undefined)
      .orderBy(desc(incomeTransactions.incomeDate), desc(incomeTransactions.createdAt))
      .limit(250);

    res.json({ income: rows });
  } catch (err) {
    console.error('List income error:', err);
    res.status(500).json({ error: 'Failed to load income ledger.' });
  }
});

router.post('/income', requirePermission('finance:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      incomeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      category: z.enum(['Patient Treatment Collection', 'Doctor Visit Collection', 'Medicine Sales', 'Other Income']),
      amount: z.coerce.number().positive(),
      paymentMethod: z.string().default('Cash'),
      description: z.string().trim().min(2).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid income entry.' });
    const d = parsed.data;
    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? 1;

    const [created] = await db
      .insert(incomeTransactions)
      .values({
        transactionCode: generateCode('INC'),
        branchId: targetBranchId,
        incomeDate: d.incomeDate || dhakaToday(),
        category: d.category,
        amount: toMoney(d.amount),
        paymentMethod: d.paymentMethod,
        sourceType: 'MANUAL',
        description: d.description,
        status: 'VALID',
        createdBy: req.dbUser!.id,
      })
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'INCOME_RECORDED',
      entityType: 'income',
      entityId: created.id,
      details: { category: d.category, amount: d.amount },
      ipAddress: req.ip,
    });

    res.status(201).json({ income: created });
  } catch (err) {
    console.error('Create income error:', err);
    res.status(500).json({ error: 'Failed to record income.' });
  }
});

router.get('/expenses', requirePermission('finance:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const rows = await db
      .select({
        id: expenses.id,
        transactionCode: expenses.transactionCode,
        branchId: expenses.branchId,
        branchName: branches.name,
        expenseDate: expenses.expenseDate,
        category: expenses.category,
        amount: expenses.amount,
        paymentMethod: expenses.paymentMethod,
        description: expenses.description,
        status: expenses.status,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .innerJoin(branches, eq(expenses.branchId, branches.id))
      .where(branchId ? eq(expenses.branchId, branchId) : undefined)
      .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
      .limit(250);

    res.json({ expenses: rows });
  } catch (err) {
    console.error('List expenses error:', err);
    res.status(500).json({ error: 'Failed to load expenses.' });
  }
});

router.post('/expenses', requirePermission('finance:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      category: z.string().trim().min(2).max(80),
      amount: z.coerce.number().positive(),
      paymentMethod: z.string().default('Cash'),
      description: z.string().trim().min(2).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid expense entry.' });
    const d = parsed.data;
    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? 1;

    const [created] = await db
      .insert(expenses)
      .values({
        transactionCode: generateCode('EXP'),
        branchId: targetBranchId,
        expenseDate: d.expenseDate || dhakaToday(),
        category: d.category,
        amount: toMoney(d.amount),
        paymentMethod: d.paymentMethod,
        description: d.description,
        status: 'VALID',
        createdBy: req.dbUser!.id,
      })
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'EXPENSE_RECORDED',
      entityType: 'expense',
      entityId: created.id,
      details: { category: d.category, amount: d.amount },
      ipAddress: req.ip,
    });

    res.status(201).json({ expense: created });
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Failed to record expense.' });
  }
});

router.post('/expenses/:id/cancel', requirePermission('finance:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [exp] = await db.select().from(expenses).where(eq(expenses.id, id));
    if (!exp) return res.status(404).json({ error: 'Expense not found.' });
    const { forbidden } = resolveScopedBranchId(req, exp.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    await db.update(expenses).set({ status: 'CANCELLED' }).where(eq(expenses.id, id));
    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: exp.branchId,
      action: 'EXPENSE_CANCELLED',
      entityType: 'expense',
      entityId: id,
      details: { transactionCode: exp.transactionCode, amount: exp.amount },
      ipAddress: req.ip,
    });
    res.json({ success: true });
  } catch (err) {
    console.error('Cancel expense error:', err);
    res.status(500).json({ error: 'Failed to cancel expense.' });
  }
});

// === COMPREHENSIVE REAL-DB REPORTS ===
router.get('/reports', requirePermission('reports:view'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const type = String(req.query.type ?? 'profit_loss');
    const today = dhakaToday();
    const { start: monthStart } = dhakaMonthRange(today);
    const fromDate = typeof req.query.fromDate === 'string' && req.query.fromDate ? req.query.fromDate : monthStart;
    const toDate = typeof req.query.toDate === 'string' && req.query.toDate ? req.query.toDate : today;
    const bFilter = <T,>(col: T) => (branchId ? eq(col as never, branchId) : undefined);

    if (type === 'patients') {
      const rows = await db
        .select({
          patientCode: patients.patientCode,
          fullName: patients.fullName,
          mobile: patients.mobile,
          gender: patients.gender,
          district: patients.district,
          branchName: branches.name,
          registrationDate: patients.registrationDate,
        })
        .from(patients)
        .innerJoin(branches, eq(patients.primaryBranchId, branches.id))
        .where(
          and(
            isNull(patients.deletedAt),
            sql`${patients.registrationDate} >= ${fromDate}`,
            sql`${patients.registrationDate} <= ${toDate}`,
            bFilter(patients.primaryBranchId)
          )
        )
        .orderBy(desc(patients.registrationDate));
      return res.json({ type, fromDate, toDate, rows, summary: { totalPatients: rows.length } });
    }

    if (type === 'diseases') {
      const rows = await db
        .select({
          diseaseName: diseases.name,
          diseaseNameBn: diseases.nameBn,
          patientCount: sql<number>`count(${patientDiseases.id})::int`,
        })
        .from(diseases)
        .leftJoin(
          patientDiseases,
          and(
            eq(diseases.id, patientDiseases.diseaseId),
            sql`${patientDiseases.diagnosedDate} >= ${fromDate}`,
            sql`${patientDiseases.diagnosedDate} <= ${toDate}`,
            bFilter(patientDiseases.branchId)
          )
        )
        .groupBy(diseases.id, diseases.name, diseases.nameBn)
        .orderBy(desc(sql`count(${patientDiseases.id})`));
      return res.json({ type, fromDate, toDate, rows, summary: { categories: rows.length } });
    }

    if (type === 'appointments') {
      const rows = await db
        .select({
          appointmentCode: appointments.appointmentCode,
          serialNumber: appointments.serialNumber,
          appointmentDate: appointments.appointmentDate,
          patientName: appointments.patientName,
          mobile: appointments.mobile,
          branchName: branches.name,
          status: appointments.status,
          source: appointments.source,
        })
        .from(appointments)
        .innerJoin(branches, eq(appointments.branchId, branches.id))
        .where(
          and(
            sql`${appointments.appointmentDate} >= ${fromDate}`,
            sql`${appointments.appointmentDate} <= ${toDate}`,
            bFilter(appointments.branchId)
          )
        )
        .orderBy(desc(appointments.appointmentDate));
      return res.json({ type, fromDate, toDate, rows, summary: { total: rows.length } });
    }

    if (type === 'doctor_visits') {
      const rows = await db
        .select({
          visitCode: doctorVisits.visitCode,
          visitDate: doctorVisits.visitDate,
          doctorName: doctors.name,
          patientName: patients.fullName,
          branchName: branches.name,
          defaultFee: doctorVisits.defaultFee,
          actualReceived: doctorVisits.actualReceived,
          discountAmount: doctorVisits.discountAmount,
          doctorPayable: doctorVisits.doctorPayable,
          clinicRetained: doctorVisits.clinicRetained,
          paymentMethod: doctorVisits.paymentMethod,
        })
        .from(doctorVisits)
        .innerJoin(doctors, eq(doctorVisits.doctorId, doctors.id))
        .innerJoin(patients, eq(doctorVisits.patientId, patients.id))
        .innerJoin(branches, eq(doctorVisits.branchId, branches.id))
        .where(
          and(
            eq(doctorVisits.status, 'VALID'),
            sql`${doctorVisits.visitDate} >= ${fromDate}`,
            sql`${doctorVisits.visitDate} <= ${toDate}`,
            bFilter(doctorVisits.branchId)
          )
        )
        .orderBy(desc(doctorVisits.visitDate));

      return res.json({
        type,
        fromDate,
        toDate,
        rows,
        summary: {
          visits: rows.length,
          totalCollected: rows.reduce((s, r) => s + Number(r.actualReceived), 0),
          totalDiscounts: rows.reduce((s, r) => s + Number(r.discountAmount), 0),
          totalDoctorPayable: rows.reduce((s, r) => s + Number(r.doctorPayable), 0),
          totalClinicRetained: rows.reduce((s, r) => s + Number(r.clinicRetained), 0),
        },
      });
    }

    if (type === 'collections') {
      const rows = await db
        .select({
          receiptNumber: payments.receiptNumber,
          paymentDate: payments.paymentDate,
          invoiceNumber: invoices.invoiceNumber,
          patientName: patients.fullName,
          branchName: branches.name,
          paymentMethod: payments.paymentMethod,
          amount: payments.amount,
          status: payments.status,
        })
        .from(payments)
        .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
        .innerJoin(patients, eq(payments.patientId, patients.id))
        .innerJoin(branches, eq(payments.branchId, branches.id))
        .where(
          and(
            eq(payments.status, 'VALID'),
            sql`${payments.paymentDate} >= ${fromDate}`,
            sql`${payments.paymentDate} <= ${toDate}`,
            bFilter(payments.branchId)
          )
        )
        .orderBy(desc(payments.paymentDate));
      return res.json({
        type,
        fromDate,
        toDate,
        rows,
        summary: { totalCollected: rows.reduce((s, r) => s + Number(r.amount), 0) },
      });
    }

    if (type === 'dues') {
      const rows = await db
        .select({
          invoiceNumber: invoices.invoiceNumber,
          invoiceDate: invoices.invoiceDate,
          patientCode: patients.patientCode,
          patientName: patients.fullName,
          mobile: patients.mobile,
          branchName: branches.name,
          finalAmount: invoices.finalAmount,
          paidAmount: invoices.paidAmount,
          dueAmount: invoices.dueAmount,
          status: invoices.status,
        })
        .from(invoices)
        .innerJoin(patients, eq(invoices.patientId, patients.id))
        .innerJoin(branches, eq(invoices.branchId, branches.id))
        .where(and(ne(invoices.status, 'CANCELLED'), sql`${invoices.dueAmount}::numeric > 0`, bFilter(invoices.branchId)))
        .orderBy(desc(invoices.dueAmount));
      return res.json({
        type,
        fromDate,
        toDate,
        rows,
        summary: {
          openInvoices: rows.length,
          totalOutstandingDue: rows.reduce((s, r) => s + Number(r.dueAmount), 0),
        },
      });
    }

    if (type === 'inventory') {
      const rows = await db
        .select({
          branchName: branches.name,
          medicineCode: medicines.medicineCode,
          medicineName: medicines.name,
          batchNumber: inventory.batchNumber,
          expiryDate: inventory.expiryDate,
          currentStock: inventory.currentStock,
          minStock: inventory.minStock,
          purchasePrice: inventory.purchasePrice,
          sellingPrice: inventory.sellingPrice,
        })
        .from(inventory)
        .innerJoin(branches, eq(inventory.branchId, branches.id))
        .innerJoin(medicines, eq(inventory.medicineId, medicines.id))
        .where(bFilter(inventory.branchId))
        .orderBy(asc(inventory.currentStock));
      return res.json({
        type,
        fromDate,
        toDate,
        rows,
        summary: {
          totalBatches: rows.length,
          stockValuation: rows.reduce((s, r) => s + r.currentStock * Number(r.purchasePrice), 0),
        },
      });
    }

    if (type === 'branch_performance') {
      const allBranches = await db
        .select()
        .from(branches)
        .where(branchId ? eq(branches.id, branchId) : undefined);

      const rows = await Promise.all(
        allBranches.map(async (b) => {
          const [incRes, expRes, patRes, dueRes] = await Promise.all([
            db
              .select({ t: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)` })
              .from(incomeTransactions)
              .where(
                and(
                  eq(incomeTransactions.branchId, b.id),
                  eq(incomeTransactions.status, 'VALID'),
                  sql`${incomeTransactions.incomeDate} >= ${fromDate}`,
                  sql`${incomeTransactions.incomeDate} <= ${toDate}`
                )
              ),
            db
              .select({ t: sql<string>`coalesce(sum(${expenses.amount}), 0)` })
              .from(expenses)
              .where(
                and(
                  eq(expenses.branchId, b.id),
                  eq(expenses.status, 'VALID'),
                  sql`${expenses.expenseDate} >= ${fromDate}`,
                  sql`${expenses.expenseDate} <= ${toDate}`
                )
              ),
            db
              .select({ c: sql<number>`count(*)::int` })
              .from(patients)
              .where(
                and(
                  eq(patients.primaryBranchId, b.id),
                  isNull(patients.deletedAt),
                  sql`${patients.registrationDate} >= ${fromDate}`,
                  sql`${patients.registrationDate} <= ${toDate}`
                )
              ),
            db
              .select({ t: sql<string>`coalesce(sum(${invoices.dueAmount}), 0)` })
              .from(invoices)
              .where(and(eq(invoices.branchId, b.id), ne(invoices.status, 'CANCELLED'))),
          ]);
          const income = Number(incRes[0]?.t ?? 0);
          const expense = Number(expRes[0]?.t ?? 0);
          return {
            branchCode: b.code,
            branchName: b.name,
            patientsRegistered: patRes[0]?.c ?? 0,
            totalIncome: income,
            totalExpense: expense,
            netProfit: Number((income - expense).toFixed(2)),
            outstandingDue: Number(dueRes[0]?.t ?? 0),
          };
        })
      );
      return res.json({
        type,
        fromDate,
        toDate,
        rows,
        summary: {
          totalIncome: rows.reduce((s, r) => s + r.totalIncome, 0),
          totalExpense: rows.reduce((s, r) => s + r.totalExpense, 0),
          netProfit: rows.reduce((s, r) => s + r.netProfit, 0),
        },
      });
    }

    // Default: Profit & Loss + Cash Flow
    const [incByCategory, expByCategory, docPayableRes, docSettledRes] = await Promise.all([
      db
        .select({
          category: incomeTransactions.category,
          total: sql<string>`coalesce(sum(${incomeTransactions.amount}), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(incomeTransactions)
        .where(
          and(
            eq(incomeTransactions.status, 'VALID'),
            sql`${incomeTransactions.incomeDate} >= ${fromDate}`,
            sql`${incomeTransactions.incomeDate} <= ${toDate}`,
            bFilter(incomeTransactions.branchId)
          )
        )
        .groupBy(incomeTransactions.category),
      db
        .select({
          category: expenses.category,
          total: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(expenses)
        .where(
          and(
            eq(expenses.status, 'VALID'),
            sql`${expenses.expenseDate} >= ${fromDate}`,
            sql`${expenses.expenseDate} <= ${toDate}`,
            bFilter(expenses.branchId)
          )
        )
        .groupBy(expenses.category),
      db
        .select({ t: sql<string>`coalesce(sum(${doctorVisits.doctorPayable}), 0)` })
        .from(doctorVisits)
        .where(and(eq(doctorVisits.status, 'VALID'), bFilter(doctorVisits.branchId))),
      db
        .select({ t: sql<string>`coalesce(sum(${doctorSettlements.amountPaid}), 0)` })
        .from(doctorSettlements)
        .where(bFilter(doctorSettlements.branchId)),
    ]);

    const totalIncome = incByCategory.reduce((s, r) => s + Number(r.total), 0);
    const totalExpense = expByCategory.reduce((s, r) => s + Number(r.total), 0);
    const rows = [
      ...incByCategory.map((i) => ({ type: 'INCOME', category: i.category, entries: i.count, amount: Number(i.total) })),
      ...expByCategory.map((e) => ({ type: 'EXPENSE', category: e.category, entries: e.count, amount: Number(e.total) })),
    ];

    res.json({
      type: 'profit_loss',
      fromDate,
      toDate,
      rows,
      summary: {
        totalIncome,
        totalExpense,
        netIncome: Number((totalIncome - totalExpense).toFixed(2)),
        outstandingDoctorPayable: Math.max(0, Number(docPayableRes[0]?.t ?? 0) - Number(docSettledRes[0]?.t ?? 0)),
      },
    });
  } catch (err) {
    console.error('Reports error:', err);
    res.status(500).json({ error: 'Failed to generate report.' });
  }
});

// === BRANCH MANAGEMENT ===
router.get('/branches', async (req: AuthRequest, res) => {
  try {
    const rows =
      req.dbUser!.roleCode === 'SUPER_ADMIN'
        ? await db.select().from(branches).orderBy(asc(branches.id))
        : req.dbUser!.branchId
        ? await db.select().from(branches).where(eq(branches.id, req.dbUser!.branchId))
        : [];
    res.json({ branches: rows });
  } catch (err) {
    console.error('List branches error:', err);
    res.status(500).json({ error: 'Failed to load branches.' });
  }
});

const branchSchema = z.object({
  code: z.string().trim().min(2).max(15),
  slug: z.string().trim().min(2).max(40).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(120),
  nameBn: z.string().trim().min(1).max(120),
  address: z.string().trim().min(3).max(300),
  phone: z.string().trim().min(7).max(30),
  email: z.string().email().optional().nullable().or(z.literal('')),
  defaultVisitFee: z.coerce.number().min(0).default(600),
  serialPrefix: z.string().trim().max(8).default('#'),
  serialMin: z.coerce.number().int().min(100).default(1000),
  serialMax: z.coerce.number().int().max(999999).default(9999),
  dailyAppointmentLimit: z.coerce.number().int().min(1).max(2000).default(120),
  isActive: z.boolean().optional(),
});

router.post('/branches', requirePermission('branches:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = branchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid branch details.', details: parsed.error.flatten() });
    const d = parsed.data;
    const [created] = await db
      .insert(branches)
      .values({
        code: d.code.toUpperCase(),
        slug: d.slug.toLowerCase(),
        name: d.name,
        nameBn: d.nameBn,
        address: d.address,
        phone: d.phone,
        email: d.email || null,
        defaultVisitFee: toMoney(d.defaultVisitFee),
        serialPrefix: d.serialPrefix,
        serialMin: d.serialMin,
        serialMax: d.serialMax,
        dailyAppointmentLimit: d.dailyAppointmentLimit,
        isActive: d.isActive ?? true,
      })
      .returning();

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: created.id,
      action: 'BRANCH_CREATED',
      entityType: 'branch',
      entityId: created.id,
      details: { name: created.name, code: created.code },
      ipAddress: req.ip,
    });

    res.status(201).json({ branch: created });
  } catch (err) {
    console.error('Create branch error:', err);
    res.status(500).json({ error: 'Failed to create branch. Code or slug may already exist.' });
  }
});

router.patch('/branches/:id', requirePermission('branches:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const parsed = branchSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid branch update.' });
    const d = parsed.data;
    const [updated] = await db
      .update(branches)
      .set({
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.nameBn !== undefined ? { nameBn: d.nameBn } : {}),
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email || null } : {}),
        ...(d.defaultVisitFee !== undefined ? { defaultVisitFee: toMoney(d.defaultVisitFee) } : {}),
        ...(d.serialPrefix !== undefined ? { serialPrefix: d.serialPrefix } : {}),
        ...(d.serialMin !== undefined ? { serialMin: d.serialMin } : {}),
        ...(d.serialMax !== undefined ? { serialMax: d.serialMax } : {}),
        ...(d.dailyAppointmentLimit !== undefined ? { dailyAppointmentLimit: d.dailyAppointmentLimit } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(branches.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Branch not found.' });
    res.json({ branch: updated });
  } catch (err) {
    console.error('Update branch error:', err);
    res.status(500).json({ error: 'Failed to update branch.' });
  }
});

// === STAFF, USERS, ROLES & PERMISSIONS ===
router.get('/staff', requirePermission('staff:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const [staffRows, userRows, roleRows, permRows, overrideRows] = await Promise.all([
      db
        .select({
          id: staff.id,
          employeeCode: staff.employeeCode,
          branchId: staff.branchId,
          branchName: branches.name,
          fullName: staff.fullName,
          designation: staff.designation,
          phone: staff.phone,
          email: staff.email,
          salary: staff.salary,
          joinDate: staff.joinDate,
          isActive: staff.isActive,
        })
        .from(staff)
        .innerJoin(branches, eq(staff.branchId, branches.id))
        .where(branchId ? eq(staff.branchId, branchId) : undefined)
        .orderBy(desc(staff.createdAt)),
      db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          roleId: users.roleId,
          roleCode: roles.code,
          roleName: roles.name,
          branchId: users.branchId,
          branchName: branches.name,
          isActive: users.isActive,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .leftJoin(branches, eq(users.branchId, branches.id))
        .where(branchId ? eq(users.branchId, branchId) : undefined)
        .orderBy(asc(users.id)),
      db.select().from(roles).orderBy(asc(roles.id)),
      db.select().from(permissions).orderBy(asc(permissions.module)),
      db.select().from(userPermissions),
    ]);

    res.json({
      staff: staffRows,
      users: userRows.map((u) => ({
        ...u,
        customPermissions: overrideRows.filter((o) => o.userId === u.id),
      })),
      roles: roleRows,
      permissions: permRows,
    });
  } catch (err) {
    console.error('List staff/users error:', err);
    res.status(500).json({ error: 'Failed to load staff and users.' });
  }
});

router.post('/staff', requirePermission('staff:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive(),
      fullName: z.string().trim().min(2).max(120),
      designation: z.string().trim().min(2).max(80),
      phone: z.string().trim().min(7).max(25),
      email: z.string().email().optional().nullable().or(z.literal('')),
      salary: z.coerce.number().min(0).default(0),
      joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid staff details.' });
    const d = parsed.data;
    const { forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const [created] = await db
      .insert(staff)
      .values({
        employeeCode: generateCode('EMP'),
        branchId: d.branchId,
        fullName: d.fullName,
        designation: d.designation,
        phone: d.phone,
        email: d.email || null,
        salary: toMoney(d.salary),
        joinDate: d.joinDate || dhakaToday(),
      })
      .returning();

    res.status(201).json({ staff: created });
  } catch (err) {
    console.error('Create staff error:', err);
    res.status(500).json({ error: 'Failed to add staff member.' });
  }
});

router.post('/users/invite', requirePermission('staff:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      fullName: z.string().trim().min(2).max(120),
      roleId: z.coerce.number().int().positive(),
      branchId: z.coerce.number().int().positive().nullable().optional(),
      password: z.string().min(8).max(128).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user invite details (password must be at least 8 chars if provided).' });
    const d = parsed.data;

    const [created] = await db
      .insert(users)
      .values({
        uid: `pending:${d.email.toLowerCase()}`,
        email: d.email.toLowerCase(),
        fullName: d.fullName,
        passwordHash: d.password ? hashPassword(d.password) : null,
        roleId: d.roleId,
        branchId: d.branchId ?? null,
        isActive: true,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        roleId: users.roleId,
        branchId: users.branchId,
        isActive: users.isActive,
      });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: d.branchId ?? null,
      action: 'USER_PRE_PROVISIONED',
      entityType: 'user',
      entityId: created.id,
      details: { email: created.email, roleId: d.roleId },
      ipAddress: req.ip,
    });

    res.status(201).json({ user: created });
  } catch (err) {
    console.error('Invite user error:', err);
    res.status(500).json({ error: 'Failed to provision user. Email may already exist.' });
  }
});

router.patch('/users/:id', requirePermission('staff:manage'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      roleId: z.coerce.number().int().positive().optional(),
      branchId: z.coerce.number().int().positive().nullable().optional(),
      isActive: z.boolean().optional(),
      newPassword: z.string().min(8).max(128).optional().or(z.literal('')),
      permissionOverrides: z
        .array(z.object({ permissionCode: z.string(), granted: z.boolean() }))
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user update.' });
    const d = parsed.data;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          ...(d.roleId !== undefined ? { roleId: d.roleId } : {}),
          ...(d.branchId !== undefined ? { branchId: d.branchId } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.newPassword ? { passwordHash: hashPassword(d.newPassword) } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id));

      if (d.permissionOverrides) {
        await tx.delete(userPermissions).where(eq(userPermissions.userId, id));
        if (d.permissionOverrides.length > 0) {
          await tx.insert(userPermissions).values(
            d.permissionOverrides.map((ov) => ({
              userId: id,
              permissionCode: ov.permissionCode,
              granted: ov.granted,
            }))
          );
        }
      }
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: id,
      details: { roleId: d.roleId, branchId: d.branchId, isActive: d.isActive, passwordReset: Boolean(d.newPassword) },
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

// === NOTIFICATIONS & AUDIT LOGS ===
router.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const rows = await db
      .select()
      .from(notifications)
      .where(branchId ? eq(notifications.branchId, branchId) : undefined)
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

router.post('/notifications/mark-read', async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.body?.branchId as string | number | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const id = req.body.id ? Number(req.body.id) : null;
    if (id && (!Number.isInteger(id) || id <= 0)) {
      return res.status(400).json({ error: 'Invalid notification ID.' });
    }

    if (id) {
      const condition = branchId
        ? and(eq(notifications.id, id), eq(notifications.branchId, branchId))
        : eq(notifications.id, id);
      await db.update(notifications).set({ status: 'READ' }).where(condition);
    } else if (branchId) {
      await db
        .update(notifications)
        .set({ status: 'READ' })
        .where(eq(notifications.branchId, branchId));
    } else if (req.dbUser?.roleCode === 'SUPER_ADMIN') {
      await db
        .update(notifications)
        .set({ status: 'READ' })
        .where(ne(notifications.status, 'READ'));
    } else {
      return res.status(403).json({ error: 'Forbidden: Branch scope required.' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

router.get('/audit-logs', requirePermission('audit:view'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const rows = await db
      .select()
      .from(auditLogs)
      .where(branchId ? eq(auditLogs.branchId, branchId) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(200);
    res.json({ logs: rows });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// === SYSTEM SETTINGS & LOGICAL BACKUP EXPORT ===
router.get('/settings', requirePermission('settings:manage'), async (_req, res) => {
  try {
    const rows = await db.select().from(systemSettings);
    const map: Record<string, unknown> = {};
    for (const r of rows) {
      if (r.branchId === null) map[r.settingKey] = r.valueJson;
    }
    res.json({ settings: map, rows });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Failed to load system settings.' });
  }
});

router.put('/settings', requirePermission('settings:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      settingKey: z.string().trim().min(2).max(80),
      valueJson: z.unknown(),
      branchId: z.coerce.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid setting payload.' });
    const d = parsed.data;

    const existing = await db
      .select()
      .from(systemSettings)
      .where(
        d.branchId
          ? and(eq(systemSettings.branchId, d.branchId), eq(systemSettings.settingKey, d.settingKey))
          : and(isNull(systemSettings.branchId), eq(systemSettings.settingKey, d.settingKey))
      );

    if (existing.length > 0) {
      await db
        .update(systemSettings)
        .set({ valueJson: d.valueJson, updatedBy: req.dbUser!.id, updatedAt: new Date() })
        .where(eq(systemSettings.id, existing[0].id));
    } else {
      await db.insert(systemSettings).values({
        branchId: d.branchId ?? null,
        settingKey: d.settingKey,
        valueJson: d.valueJson,
        updatedBy: req.dbUser!.id,
      });
    }

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'SETTINGS_UPDATED',
      entityType: 'system_settings',
      entityId: d.settingKey,
      details: { settingKey: d.settingKey },
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

router.get('/admin/backup-export', requirePermission('branches:manage'), async (req: AuthRequest, res) => {
  try {
    const [
      allBranches,
      allDiseases,
      allDoctors,
      allPatients,
      allAppointments,
      allInvoices,
      allPayments,
      allVisits,
      allIncome,
      allExpenses,
      allMedicines,
      allInventory,
    ] = await Promise.all([
      db.select().from(branches),
      db.select().from(diseases),
      db.select().from(doctors),
      db.select().from(patients),
      db.select().from(appointments),
      db.select().from(invoices),
      db.select().from(payments),
      db.select().from(doctorVisits),
      db.select().from(incomeTransactions),
      db.select().from(expenses),
      db.select().from(medicines),
      db.select().from(inventory),
    ]);

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'BACKUP_EXPORTED',
      entityType: 'database',
      details: { exportedAt: new Date().toISOString() },
      ipAddress: req.ip,
    });

    res.json({
      exportedAt: new Date().toISOString(),
      system: 'ClinicOS ERP',
      counts: {
        branches: allBranches.length,
        patients: allPatients.length,
        appointments: allAppointments.length,
        invoices: allInvoices.length,
        payments: allPayments.length,
        doctorVisits: allVisits.length,
      },
      data: {
        branches: allBranches,
        diseases: allDiseases,
        doctors: allDoctors,
        patients: allPatients,
        appointments: allAppointments,
        invoices: allInvoices,
        payments: allPayments,
        doctorVisits: allVisits,
        incomeTransactions: allIncome,
        expenses: allExpenses,
        medicines: allMedicines,
        inventory: allInventory,
      },
    });
  } catch (err) {
    console.error('Backup export error:', err);
    res.status(500).json({ error: 'Failed to export database backup.' });
  }
});

export default router;
