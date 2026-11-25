import crypto from 'crypto';
import { db } from '../db/index.ts';
import { auditLogs, serialTokens } from '../db/schema.ts';

export function dhakaToday(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function dhakaMonthRange(dateStr?: string): { start: string; end: string } {
  const base = dateStr || dhakaToday();
  const [y, m] = base.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}

export function dhakaDateOffset(daysOffset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function generateCode(prefix: string): string {
  const datePart = dhakaToday().replace(/-/g, '').slice(2);
  const rand = crypto.randomInt(1000, 9999);
  const rand2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}${rand2.slice(0, 2)}`;
}

export async function logAudit(params: {
  userId?: number | null;
  userEmail?: string | null;
  branchId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId ?? null,
      userEmail: params.userEmail ?? null,
      branchId: params.branchId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      detailsJson: params.details ?? {},
      ipAddress: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error('Audit log write failed:', err);
  }
}

export function computeDoctorSplit(
  actualReceived: number,
  compensationModel: string,
  compensationValue: number
): { doctorPayable: number; clinicRetained: number } {
  let doctorPayable = 0;
  switch (compensationModel) {
    case 'FIXED_PER_VISIT':
      doctorPayable = Math.min(actualReceived, Math.max(0, compensationValue));
      break;
    case 'PERCENTAGE':
      doctorPayable = Number(((actualReceived * Math.min(100, Math.max(0, compensationValue))) / 100).toFixed(2));
      break;
    case 'MONTHLY_SALARY':
      doctorPayable = 0;
      break;
    case 'CUSTOM':
      doctorPayable = Math.min(actualReceived, Math.max(0, compensationValue));
      break;
    default:
      doctorPayable = 0;
  }
  const clinicRetained = Number(Math.max(0, actualReceived - doctorPayable).toFixed(2));
  return { doctorPayable, clinicRetained };
}

/**
 * Generates a cryptographically random serial token unique per (branchId, appointmentDate).
 * Relies on PostgreSQL unique constraint `uq_serial_branch_date_num` to safely handle
 * concurrent bookings and ensure cancelled serial tokens are never reused.
 */
export async function reserveUniqueRandomSerial(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  branchId: number,
  appointmentDate: string,
  prefix: string,
  min: number,
  max: number
): Promise<{ tokenId: number; serialNumber: string }> {
  const safeMin = Math.max(100, min || 1000);
  const safeMax = Math.max(safeMin + 50, max || 9999);
  const cleanPrefix = prefix || '#';

  for (let attempt = 0; attempt < 40; attempt++) {
    const num = crypto.randomInt(safeMin, safeMax + 1);
    const serialNumber = `${cleanPrefix}${num}`;
    const inserted = await tx
      .insert(serialTokens)
      .values({
        branchId,
        appointmentDate,
        serialNumber,
        status: 'ACTIVE',
      })
      .onConflictDoNothing({
        target: [serialTokens.branchId, serialTokens.appointmentDate, serialTokens.serialNumber],
      })
      .returning();

    if (inserted.length > 0) {
      return { tokenId: inserted[0].id, serialNumber: inserted[0].serialNumber };
    }
  }
  throw new Error('Unable to allocate unique serial token for this branch and date.');
}

export function toMoney(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return (Number.isFinite(num) ? num : 0).toFixed(2);
}
