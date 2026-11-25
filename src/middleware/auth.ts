import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users, roles, userPermissions, branches } from '../db/schema.ts';
import { eq } from 'drizzle-orm';
import { ensureMasterData } from '../db/seed.ts';
import { verifySessionToken } from '../server/auth-crypto.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleId: number;
  roleCode: string;
  roleName: string;
  branchId: number | null;
  branchName: string | null;
  permissions: string[];
  isActive: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AuthenticatedUser;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
  }

  try {
    await ensureMasterData();
    let dbUserRow: typeof users.$inferSelect | undefined;

    if (token.startsWith('cos.')) {
      const session = verifySessionToken(token);
      if (!session) {
        return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
      }
      const rows = await db.select().from(users).where(eq(users.id, session.userId));
      dbUserRow = rows[0];
      if (!dbUserRow || dbUserRow.uid !== session.uid) {
        return res.status(401).json({ error: 'Unauthorized: Session account not found.' });
      }
    } else {
      const decoded = await adminAuth.verifyIdToken(token);
      req.firebaseUser = decoded;

      const email = (decoded.email || `${decoded.uid}@clinicos.local`).toLowerCase();
      const displayName = decoded.name || email.split('@')[0];

      // Check if user exists by uid or pre-created email
      const existingUsers = await db.select().from(users).where(eq(users.uid, decoded.uid));
      dbUserRow = existingUsers[0];

      if (!dbUserRow) {
        const byEmail = await db.select().from(users).where(eq(users.email, email));
        if (byEmail.length > 0) {
          const updated = await db
            .update(users)
            .set({ uid: decoded.uid, lastLoginAt: new Date(), updatedAt: new Date() })
            .where(eq(users.id, byEmail[0].id))
            .returning();
          dbUserRow = updated[0];
        } else {
          // First user ever gets SUPER_ADMIN; subsequent uninvited users get RECEPTIONIST until promoted
          const allUsers = await db.select({ id: users.id }).from(users).limit(1);
          const targetRoleCode = allUsers.length === 0 ? 'SUPER_ADMIN' : 'RECEPTIONIST';
          const roleRows = await db.select().from(roles).where(eq(roles.code, targetRoleCode));
          const defaultBranchRows = await db.select().from(branches).limit(1);

          const inserted = await db
            .insert(users)
            .values({
              uid: decoded.uid,
              email,
              fullName: displayName,
              roleId: roleRows[0].id,
              branchId: targetRoleCode === 'SUPER_ADMIN' ? null : defaultBranchRows[0]?.id ?? null,
              isActive: true,
              lastLoginAt: new Date(),
            })
            .onConflictDoUpdate({
              target: users.uid,
              set: { lastLoginAt: new Date(), updatedAt: new Date() },
            })
            .returning();
          dbUserRow = inserted[0];
        }
      } else {
        await db
          .update(users)
          .set({ lastLoginAt: new Date() })
          .where(eq(users.id, dbUserRow.id));
      }
    }

    if (!dbUserRow.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact your Super Admin.' });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.id, dbUserRow.roleId));
    const overrides = await db
      .select()
      .from(userPermissions)
      .where(eq(userPermissions.userId, dbUserRow.id));

    const permSet = new Set<string>(roleRow?.defaultPermissions ?? []);
    for (const ov of overrides) {
      if (ov.granted) permSet.add(ov.permissionCode);
      else permSet.delete(ov.permissionCode);
    }

    let branchName: string | null = null;
    if (dbUserRow.branchId) {
      const [b] = await db.select({ name: branches.name }).from(branches).where(eq(branches.id, dbUserRow.branchId));
      branchName = b?.name ?? null;
    }

    req.dbUser = {
      id: dbUserRow.id,
      uid: dbUserRow.uid,
      email: dbUserRow.email,
      fullName: dbUserRow.fullName,
      roleId: dbUserRow.roleId,
      roleCode: roleRow?.code ?? 'ASSISTANT',
      roleName: roleRow?.name ?? 'Assistant',
      branchId: dbUserRow.branchId,
      branchName,
      permissions: Array.from(permSet),
      isActive: dbUserRow.isActive,
    };

    return next();
  } catch (err) {
    console.error('Auth verification failed:', err);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
}

export function requirePermission(permissionCode: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (req.dbUser.roleCode === 'SUPER_ADMIN' || req.dbUser.permissions.includes(permissionCode)) {
      return next();
    }
    return res.status(403).json({
      error: `Forbidden: Missing required permission (${permissionCode}).`,
    });
  };
}

/**
 * Enforces strict branch isolation:
 * - SUPER_ADMIN can view any branch or all branches (returns null for all).
 * - Non-Super Admin users are strictly confined to their assigned branchId.
 */
export function resolveScopedBranchId(
  req: AuthRequest,
  requestedBranchId?: string | number | null
): { branchId: number | null; forbidden: boolean } {
  const user = req.dbUser;
  if (!user) return { branchId: null, forbidden: true };

  const parsedRequested =
    requestedBranchId !== undefined && requestedBranchId !== null && requestedBranchId !== '' && requestedBranchId !== 'all'
      ? Number(requestedBranchId)
      : null;

  if (user.roleCode === 'SUPER_ADMIN') {
    return {
      branchId: parsedRequested && Number.isFinite(parsedRequested) ? parsedRequested : null,
      forbidden: false,
    };
  }

  if (!user.branchId) {
    return { branchId: null, forbidden: true };
  }

  if (parsedRequested && parsedRequested !== user.branchId) {
    return { branchId: user.branchId, forbidden: true };
  }

  return { branchId: user.branchId, forbidden: false };
}
