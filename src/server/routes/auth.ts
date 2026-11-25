import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users, roles } from '../../db/schema.ts';
import { ensureMasterData } from '../../db/seed.ts';
import {
  createSessionToken,
  hashPassword,
  revokeSessionToken,
  verifyPassword,
} from '../auth-crypto.ts';
import { logAudit } from '../helpers.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';

const router = Router();

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

// Public check: does the clinic still need initial Super Admin claim?
router.get('/bootstrap-status', async (_req, res) => {
  try {
    await ensureMasterData();
    const existing = await db.select({ id: users.id }).from(users).limit(1);
    res.json({ needsSetup: existing.length === 0 });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Unable to check clinic setup status.' });
  }
});

// One-time atomic Super Admin setup route (locks itself permanently once any user exists)
router.post('/setup-admin', authAttemptLimiter, async (req, res) => {
  try {
    await ensureMasterData();
    const schema = z.object({
      fullName: z.string().trim().min(2, 'Full name is required').max(120),
      email: z.string().trim().email('Valid email address is required'),
      password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid setup information.',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = hashPassword(parsed.data.password);

    const created = await db.transaction(async (tx) => {
      const anyUser = await tx.select({ id: users.id }).from(users).limit(1);
      if (anyUser.length > 0) {
        return null;
      }

      const [superAdminRole] = await tx.select().from(roles).where(eq(roles.code, 'SUPER_ADMIN'));
      if (!superAdminRole) {
        throw new Error('SUPER_ADMIN role not initialized.');
      }

      const [inserted] = await tx
        .insert(users)
        .values({
          uid: `local:${crypto.randomUUID()}`,
          email,
          fullName: parsed.data.fullName,
          passwordHash,
          roleId: superAdminRole.id,
          branchId: null,
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();

      return inserted;
    });

    if (!created) {
      return res.status(409).json({
        error: 'Super Admin account has already been configured. Please sign in instead.',
      });
    }

    await logAudit({
      userId: created.id,
      userEmail: created.email,
      action: 'SUPER_ADMIN_SETUP',
      entityType: 'user',
      entityId: created.id,
      details: { method: 'password_bootstrap' },
      ipAddress: req.ip,
    });

    const token = createSessionToken({
      id: created.id,
      uid: created.uid,
      email: created.email,
    });

    res.status(201).json({ token });
  } catch (err) {
    console.error('Setup admin error:', err);
    res.status(500).json({ error: 'Failed to create Super Admin account.' });
  }
});

// Standard Staff Email & Password login
router.post('/login', authAttemptLimiter, async (req, res) => {
  try {
    await ensureMasterData();
    const schema = z.object({
      email: z.string().trim().email('Valid email address is required'),
      password: z.string().min(1, 'Password is required').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid email and password.' });
    }

    const email = parsed.data.email.toLowerCase();
    const [userRow] = await db.select().from(users).where(eq(users.email, email));

    if (!userRow || !verifyPassword(parsed.data.password, userRow.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!userRow.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated. Contact your Super Admin.' });
    }

    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    await logAudit({
      userId: userRow.id,
      userEmail: userRow.email,
      branchId: userRow.branchId,
      action: 'USER_LOGIN',
      entityType: 'user',
      entityId: userRow.id,
      details: { method: 'email_password' },
      ipAddress: req.ip,
    });

    const token = createSessionToken({
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
    });

    res.json({ token });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

// Revoke custom session token on logout
router.post('/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeSessionToken(authHeader.slice(7).trim());
  }
  res.json({ success: true });
});

// Authenticated user password change / set password
router.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      currentPassword: z.string().optional(),
      newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password.' });
    }

    const [userRow] = await db.select().from(users).where(eq(users.id, req.dbUser!.id));
    if (!userRow) return res.status(404).json({ error: 'User not found.' });

    if (userRow.passwordHash) {
      if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, userRow.passwordHash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    await logAudit({
      userId: userRow.id,
      userEmail: userRow.email,
      action: 'PASSWORD_UPDATED',
      entityType: 'user',
      entityId: userRow.id,
      ipAddress: req.ip,
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

export default router;
