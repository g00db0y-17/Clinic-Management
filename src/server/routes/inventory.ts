import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  suppliers,
  medicines,
  inventory,
  inventoryTransactions,
  medicinePurchases,
  stockTransfers,
  branches,
  expenses,
} from '../../db/schema.ts';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  type AuthRequest,
  requireAuth,
  requirePermission,
  resolveScopedBranchId,
} from '../../middleware/auth.ts';
import { dhakaDateOffset, dhakaToday, generateCode, logAudit, toMoney } from '../helpers.ts';

const router = Router();
router.use(requireAuth);

// === SUPPLIERS ===
router.get('/suppliers', requirePermission('inventory:manage'), async (_req, res) => {
  try {
    const rows = await db.select().from(suppliers).orderBy(asc(suppliers.name));
    res.json({ suppliers: rows });
  } catch (err) {
    console.error('List suppliers error:', err);
    res.status(500).json({ error: 'Failed to load suppliers.' });
  }
});

router.post('/suppliers', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(160),
      contactPerson: z.string().max(120).optional().nullable(),
      phone: z.string().trim().min(7).max(25),
      email: z.string().email().optional().nullable().or(z.literal('')),
      address: z.string().max(300).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid supplier details.' });

    const [created] = await db
      .insert(suppliers)
      .values({
        name: parsed.data.name,
        contactPerson: parsed.data.contactPerson || null,
        phone: parsed.data.phone,
        email: parsed.data.email || null,
        address: parsed.data.address || null,
      })
      .returning();

    res.status(201).json({ supplier: created });
  } catch (err) {
    console.error('Create supplier error:', err);
    res.status(500).json({ error: 'Failed to create supplier.' });
  }
});

// === MASTER MEDICINES CATALOG ===
router.get('/medicines', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: medicines.id,
        medicineCode: medicines.medicineCode,
        name: medicines.name,
        genericName: medicines.genericName,
        category: medicines.category,
        strength: medicines.strength,
        dosageForm: medicines.dosageForm,
        defaultSupplierId: medicines.defaultSupplierId,
        supplierName: suppliers.name,
        purchasePrice: medicines.purchasePrice,
        sellingPrice: medicines.sellingPrice,
        minStock: medicines.minStock,
        isActive: medicines.isActive,
      })
      .from(medicines)
      .leftJoin(suppliers, eq(medicines.defaultSupplierId, suppliers.id))
      .orderBy(asc(medicines.name));

    res.json({ medicines: rows });
  } catch (err) {
    console.error('List medicines error:', err);
    res.status(500).json({ error: 'Failed to load medicines.' });
  }
});

const medicineSchema = z.object({
  medicineCode: z.string().trim().min(2).max(40).optional(),
  name: z.string().trim().min(2).max(160),
  genericName: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  strength: z.string().max(60).optional().nullable(),
  dosageForm: z.string().trim().min(2).max(60),
  defaultSupplierId: z.coerce.number().int().positive().optional().nullable(),
  purchasePrice: z.coerce.number().min(0).default(0),
  sellingPrice: z.coerce.number().min(0).default(0),
  minStock: z.coerce.number().int().min(0).default(20),
  isActive: z.boolean().optional(),
});

router.post('/medicines', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const parsed = medicineSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid medicine data.' });
    const d = parsed.data;

    const [created] = await db
      .insert(medicines)
      .values({
        medicineCode: d.medicineCode || generateCode('MED'),
        name: d.name,
        genericName: d.genericName,
        category: d.category,
        strength: d.strength || null,
        dosageForm: d.dosageForm,
        defaultSupplierId: d.defaultSupplierId ?? null,
        purchasePrice: toMoney(d.purchasePrice),
        sellingPrice: toMoney(d.sellingPrice),
        minStock: d.minStock,
        isActive: d.isActive ?? true,
      })
      .returning();

    res.status(201).json({ medicine: created });
  } catch (err) {
    console.error('Create medicine error:', err);
    res.status(500).json({ error: 'Failed to create medicine.' });
  }
});

// === BRANCH INVENTORY & ALERTS ===
router.get('/inventory', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const rows = await db
      .select({
        id: inventory.id,
        branchId: inventory.branchId,
        branchName: branches.name,
        medicineId: inventory.medicineId,
        medicineCode: medicines.medicineCode,
        medicineName: medicines.name,
        genericName: medicines.genericName,
        category: medicines.category,
        strength: medicines.strength,
        dosageForm: medicines.dosageForm,
        batchNumber: inventory.batchNumber,
        expiryDate: inventory.expiryDate,
        currentStock: inventory.currentStock,
        minStock: inventory.minStock,
        purchasePrice: inventory.purchasePrice,
        sellingPrice: inventory.sellingPrice,
        updatedAt: inventory.updatedAt,
      })
      .from(inventory)
      .innerJoin(branches, eq(inventory.branchId, branches.id))
      .innerJoin(medicines, eq(inventory.medicineId, medicines.id))
      .where(branchId ? eq(inventory.branchId, branchId) : undefined)
      .orderBy(asc(inventory.expiryDate));

    const today = dhakaToday();
    const soonThreshold = dhakaDateOffset(60);

    const enriched = rows.map((r) => ({
      ...r,
      isLowStock: r.currentStock <= r.minStock,
      isExpired: r.expiryDate < today,
      isExpiringSoon: r.expiryDate >= today && r.expiryDate <= soonThreshold,
    }));

    const transactions = await db
      .select({
        id: inventoryTransactions.id,
        branchName: branches.name,
        medicineName: medicines.name,
        transactionType: inventoryTransactions.transactionType,
        quantity: inventoryTransactions.quantity,
        previousStock: inventoryTransactions.previousStock,
        newStock: inventoryTransactions.newStock,
        notes: inventoryTransactions.notes,
        createdAt: inventoryTransactions.createdAt,
      })
      .from(inventoryTransactions)
      .innerJoin(branches, eq(inventoryTransactions.branchId, branches.id))
      .innerJoin(medicines, eq(inventoryTransactions.medicineId, medicines.id))
      .where(branchId ? eq(inventoryTransactions.branchId, branchId) : undefined)
      .orderBy(desc(inventoryTransactions.createdAt))
      .limit(100);

    res.json({
      inventory: enriched,
      transactions,
      alerts: {
        lowStockCount: enriched.filter((e) => e.isLowStock).length,
        expiringSoonCount: enriched.filter((e) => e.isExpiringSoon || e.isExpired).length,
      },
    });
  } catch (err) {
    console.error('Get inventory error:', err);
    res.status(500).json({ error: 'Failed to load inventory.' });
  }
});

// === MEDICINE PURCHASE (Atomic Stock In + Optional Expense Entry) ===
router.get('/purchases', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const { branchId, forbidden } = resolveScopedBranchId(req, req.query.branchId as string | undefined);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const rows = await db
      .select({
        id: medicinePurchases.id,
        purchaseCode: medicinePurchases.purchaseCode,
        branchName: branches.name,
        supplierName: suppliers.name,
        medicineName: medicines.name,
        batchNumber: medicinePurchases.batchNumber,
        expiryDate: medicinePurchases.expiryDate,
        quantity: medicinePurchases.quantity,
        unitCost: medicinePurchases.unitCost,
        totalCost: medicinePurchases.totalCost,
        purchaseDate: medicinePurchases.purchaseDate,
        notes: medicinePurchases.notes,
      })
      .from(medicinePurchases)
      .innerJoin(branches, eq(medicinePurchases.branchId, branches.id))
      .innerJoin(suppliers, eq(medicinePurchases.supplierId, suppliers.id))
      .innerJoin(medicines, eq(medicinePurchases.medicineId, medicines.id))
      .where(branchId ? eq(medicinePurchases.branchId, branchId) : undefined)
      .orderBy(desc(medicinePurchases.createdAt))
      .limit(150);

    res.json({ purchases: rows });
  } catch (err) {
    console.error('List purchases error:', err);
    res.status(500).json({ error: 'Failed to load purchases.' });
  }
});

router.post('/purchases', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      branchId: z.coerce.number().int().positive().optional(),
      supplierId: z.coerce.number().int().positive(),
      medicineId: z.coerce.number().int().positive(),
      batchNumber: z.string().trim().min(2).max(60),
      expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      quantity: z.coerce.number().int().positive(),
      unitCost: z.coerce.number().min(0),
      sellingPrice: z.coerce.number().min(0).optional(),
      purchaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      paymentMethod: z.string().default('Bank Transfer'),
      recordAsExpense: z.boolean().default(true),
      notes: z.string().max(400).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid purchase entry.' });
    const d = parsed.data;

    const { branchId, forbidden } = resolveScopedBranchId(req, d.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });
    const targetBranchId = branchId ?? d.branchId ?? 1;
    const totalCost = d.quantity * d.unitCost;
    const pDate = d.purchaseDate || dhakaToday();

    const [med] = await db.select().from(medicines).where(eq(medicines.id, d.medicineId));
    if (!med) return res.status(404).json({ error: 'Medicine not found.' });

    const created = await db.transaction(async (tx) => {
      const [purchase] = await tx
        .insert(medicinePurchases)
        .values({
          purchaseCode: generateCode('PUR'),
          branchId: targetBranchId,
          supplierId: d.supplierId,
          medicineId: d.medicineId,
          batchNumber: d.batchNumber,
          expiryDate: d.expiryDate,
          quantity: d.quantity,
          unitCost: toMoney(d.unitCost),
          totalCost: toMoney(totalCost),
          purchaseDate: pDate,
          notes: d.notes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      const existingBatch = await tx
        .select()
        .from(inventory)
        .where(
          and(
            eq(inventory.branchId, targetBranchId),
            eq(inventory.medicineId, d.medicineId),
            eq(inventory.batchNumber, d.batchNumber)
          )
        );

      let invId: number;
      let prevStock = 0;
      let newStock = d.quantity;

      if (existingBatch.length > 0) {
        prevStock = existingBatch[0].currentStock;
        newStock = prevStock + d.quantity;
        invId = existingBatch[0].id;
        await tx
          .update(inventory)
          .set({
            currentStock: newStock,
            expiryDate: d.expiryDate,
            purchasePrice: toMoney(d.unitCost),
            ...(d.sellingPrice !== undefined ? { sellingPrice: toMoney(d.sellingPrice) } : {}),
            updatedAt: new Date(),
          })
          .where(eq(inventory.id, invId));
      } else {
        const [newInv] = await tx
          .insert(inventory)
          .values({
            branchId: targetBranchId,
            medicineId: d.medicineId,
            batchNumber: d.batchNumber,
            expiryDate: d.expiryDate,
            currentStock: d.quantity,
            minStock: med.minStock,
            purchasePrice: toMoney(d.unitCost),
            sellingPrice: toMoney(d.sellingPrice ?? med.sellingPrice),
          })
          .returning();
        invId = newInv.id;
      }

      await tx.insert(inventoryTransactions).values({
        branchId: targetBranchId,
        medicineId: d.medicineId,
        inventoryId: invId,
        transactionType: 'STOCK_IN',
        quantity: d.quantity,
        previousStock: prevStock,
        newStock,
        referenceType: 'PURCHASE',
        referenceId: purchase.id,
        notes: `Purchase ${purchase.purchaseCode} (Batch ${d.batchNumber})`,
        createdBy: req.dbUser!.id,
      });

      if (d.recordAsExpense && totalCost > 0) {
        await tx.insert(expenses).values({
          transactionCode: generateCode('EXP'),
          branchId: targetBranchId,
          expenseDate: pDate,
          category: 'Medicine Purchase',
          amount: toMoney(totalCost),
          paymentMethod: d.paymentMethod,
          description: `Medicine Purchase ${purchase.purchaseCode}: ${med.name} x${d.quantity}`,
          status: 'VALID',
          createdBy: req.dbUser!.id,
        });
      }

      return purchase;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: targetBranchId,
      action: 'MEDICINE_PURCHASED',
      entityType: 'medicine_purchase',
      entityId: created.id,
      details: { purchaseCode: created.purchaseCode, medicineName: med.name, quantity: d.quantity, totalCost },
      ipAddress: req.ip,
    });

    res.status(201).json({ purchase: created });
  } catch (err) {
    console.error('Create purchase error:', err);
    res.status(500).json({ error: 'Failed to record purchase.' });
  }
});

// === STOCK ADJUSTMENT (Stock In / Out / Dispense) ===
router.post('/inventory/adjust', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      inventoryId: z.coerce.number().int().positive(),
      transactionType: z.enum(['STOCK_IN', 'STOCK_OUT', 'DISPENSE', 'ADJUSTMENT']),
      quantity: z.coerce.number().int().positive(),
      notes: z.string().trim().min(2).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid stock adjustment.' });
    const d = parsed.data;

    const [batch] = await db.select().from(inventory).where(eq(inventory.id, d.inventoryId));
    if (!batch) return res.status(404).json({ error: 'Inventory batch not found.' });

    const { forbidden } = resolveScopedBranchId(req, batch.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Branch access denied.' });

    const delta = d.transactionType === 'STOCK_IN' ? d.quantity : -d.quantity;
    const newStock = batch.currentStock + delta;
    if (newStock < 0) {
      return res.status(400).json({ error: `Insufficient stock. Available: ${batch.currentStock}.` });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(inventory)
        .set({ currentStock: newStock, updatedAt: new Date() })
        .where(eq(inventory.id, batch.id));

      await tx.insert(inventoryTransactions).values({
        branchId: batch.branchId,
        medicineId: batch.medicineId,
        inventoryId: batch.id,
        transactionType: d.transactionType,
        quantity: delta,
        previousStock: batch.currentStock,
        newStock,
        notes: d.notes,
        createdBy: req.dbUser!.id,
      });
    });

    res.json({ success: true, newStock });
  } catch (err) {
    console.error('Stock adjust error:', err);
    res.status(500).json({ error: 'Failed to adjust stock.' });
  }
});

// === STOCK TRANSFERS BETWEEN BRANCHES ===
router.get('/inventory/transfers', requirePermission('inventory:manage'), async (_req, res) => {
  try {
    const allBranches = await db.select().from(branches);
    const branchMap = new Map(allBranches.map((b) => [b.id, b.name]));
    const rows = await db
      .select({
        id: stockTransfers.id,
        transferCode: stockTransfers.transferCode,
        fromBranchId: stockTransfers.fromBranchId,
        toBranchId: stockTransfers.toBranchId,
        medicineId: stockTransfers.medicineId,
        medicineName: medicines.name,
        batchNumber: stockTransfers.batchNumber,
        quantity: stockTransfers.quantity,
        status: stockTransfers.status,
        notes: stockTransfers.notes,
        createdAt: stockTransfers.createdAt,
      })
      .from(stockTransfers)
      .innerJoin(medicines, eq(stockTransfers.medicineId, medicines.id))
      .orderBy(desc(stockTransfers.createdAt))
      .limit(100);

    res.json({
      transfers: rows.map((r) => ({
        ...r,
        fromBranchName: branchMap.get(r.fromBranchId) ?? `#${r.fromBranchId}`,
        toBranchName: branchMap.get(r.toBranchId) ?? `#${r.toBranchId}`,
      })),
    });
  } catch (err) {
    console.error('List transfers error:', err);
    res.status(500).json({ error: 'Failed to load stock transfers.' });
  }
});

router.post('/inventory/transfers', requirePermission('inventory:manage'), async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      inventoryId: z.coerce.number().int().positive(),
      toBranchId: z.coerce.number().int().positive(),
      quantity: z.coerce.number().int().positive(),
      notes: z.string().max(300).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid stock transfer payload.' });
    const d = parsed.data;

    const [source] = await db.select().from(inventory).where(eq(inventory.id, d.inventoryId));
    if (!source) return res.status(404).json({ error: 'Source batch not found.' });
    if (source.branchId === d.toBranchId) {
      return res.status(400).json({ error: 'Destination branch must differ from source branch.' });
    }
    if (source.currentStock < d.quantity) {
      return res.status(400).json({ error: `Insufficient stock in source branch (Available: ${source.currentStock}).` });
    }

    const { forbidden } = resolveScopedBranchId(req, source.branchId);
    if (forbidden) return res.status(403).json({ error: 'Forbidden: Source branch access denied.' });

    const transfer = await db.transaction(async (tx) => {
      const sourceNewStock = source.currentStock - d.quantity;
      await tx
        .update(inventory)
        .set({ currentStock: sourceNewStock, updatedAt: new Date() })
        .where(eq(inventory.id, source.id));

      const destExisting = await tx
        .select()
        .from(inventory)
        .where(
          and(
            eq(inventory.branchId, d.toBranchId),
            eq(inventory.medicineId, source.medicineId),
            eq(inventory.batchNumber, source.batchNumber)
          )
        );

      let destInvId: number;
      let destPrev = 0;
      let destNew = d.quantity;

      if (destExisting.length > 0) {
        destPrev = destExisting[0].currentStock;
        destNew = destPrev + d.quantity;
        destInvId = destExisting[0].id;
        await tx
          .update(inventory)
          .set({ currentStock: destNew, updatedAt: new Date() })
          .where(eq(inventory.id, destInvId));
      } else {
        const [insertedDest] = await tx
          .insert(inventory)
          .values({
            branchId: d.toBranchId,
            medicineId: source.medicineId,
            batchNumber: source.batchNumber,
            expiryDate: source.expiryDate,
            currentStock: d.quantity,
            minStock: source.minStock,
            purchasePrice: source.purchasePrice,
            sellingPrice: source.sellingPrice,
          })
          .returning();
        destInvId = insertedDest.id;
      }

      const [trf] = await tx
        .insert(stockTransfers)
        .values({
          transferCode: generateCode('TRF'),
          fromBranchId: source.branchId,
          toBranchId: d.toBranchId,
          medicineId: source.medicineId,
          batchNumber: source.batchNumber,
          quantity: d.quantity,
          status: 'COMPLETED',
          notes: d.notes ?? null,
          createdBy: req.dbUser!.id,
        })
        .returning();

      await tx.insert(inventoryTransactions).values([
        {
          branchId: source.branchId,
          medicineId: source.medicineId,
          inventoryId: source.id,
          transactionType: 'TRANSFER_OUT',
          quantity: -d.quantity,
          previousStock: source.currentStock,
          newStock: sourceNewStock,
          referenceType: 'TRANSFER',
          referenceId: trf.id,
          notes: `Transfer ${trf.transferCode} out`,
          createdBy: req.dbUser!.id,
        },
        {
          branchId: d.toBranchId,
          medicineId: source.medicineId,
          inventoryId: destInvId,
          transactionType: 'TRANSFER_IN',
          quantity: d.quantity,
          previousStock: destPrev,
          newStock: destNew,
          referenceType: 'TRANSFER',
          referenceId: trf.id,
          notes: `Transfer ${trf.transferCode} in`,
          createdBy: req.dbUser!.id,
        },
      ]);

      return trf;
    });

    await logAudit({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      branchId: source.branchId,
      action: 'STOCK_TRANSFERRED',
      entityType: 'stock_transfer',
      entityId: transfer.id,
      details: { transferCode: transfer.transferCode, toBranchId: d.toBranchId, quantity: d.quantity },
      ipAddress: req.ip,
    });

    res.status(201).json({ transfer });
  } catch (err) {
    console.error('Stock transfer error:', err);
    res.status(500).json({ error: 'Failed to transfer stock.' });
  }
});

export default router;
