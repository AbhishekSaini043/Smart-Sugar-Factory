import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Request, type Response, type NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { authenticate, type RoleName } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { sha256Hex } from '../utils/crypto.js';
import { UnauthorizedError } from '../utils/errors.js';
import { loginSchema } from '../validators/schemas.js';

const router = Router();
const REFRESH_COOKIE_NAME = 'ssf_refresh_token';

function signAccessToken(user: { id: string; email: string; role: RoleName }): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: 'access' },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      issuer: 'sugar-factory-backend',
      audience: 'sugar-factory-api',
    }
  );
}

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

async function issueRefreshToken(userId: string, req: Request): Promise<string> {
  const rawToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      userAgent: (req.headers['user-agent'] ?? '').slice(0, 250) || null,
      ipAddress: req.ip ?? null,
    },
  });
  return rawToken;
}

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const normalizedEmail = email.toLowerCase();

      const user = await prisma.user.findFirst({
        where: { email: normalizedEmail, deletedAt: null },
        include: {
          role: {
            include: { rolePermissions: { include: { permission: true } } },
          },
        },
      });

      if (!user || !user.isActive) {
        await logAudit({
          userEmail: normalizedEmail,
          action: 'LOGIN_FAILED',
          entityType: 'user',
          details: { reason: 'user_not_found_or_inactive' },
          ipAddress: req.ip,
        });
        throw new UnauthorizedError('Invalid email or password');
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        await logAudit({
          userId: user.id,
          userEmail: user.email,
          userRole: user.role.name,
          action: 'LOGIN_FAILED',
          entityType: 'user',
          entityId: user.id,
          details: { reason: 'invalid_password' },
          ipAddress: req.ip,
        });
        throw new UnauthorizedError('Invalid email or password');
      }

      const roleName = user.role.name as RoleName;
      const accessToken = signAccessToken({ id: user.id, email: user.email, role: roleName });
      const rawRefresh = await issueRefreshToken(user.id, req);

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await logAudit({
        userId: user.id,
        userEmail: user.email,
        userRole: roleName,
        action: 'LOGIN_SUCCESS',
        entityType: 'user',
        entityId: user.id,
        ipAddress: req.ip,
      });

      res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getRefreshCookieOptions());
      res.json({
        accessToken,
        user: {
          id: user.id,
          employeeCode: user.employeeCode,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: roleName,
          roleDisplayName: user.role.displayName,
          permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
          assignedModules: user.assignedModules,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/guest (One-click read-only guest session with real JWT & least-privilege RBAC)
router.post('/guest', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const guestEmail = 'guest@kopargaonsugar.example';
    let guestUser = await prisma.user.findFirst({
      where: { email: guestEmail, deletedAt: null },
      include: {
        role: {
          include: { rolePermissions: { include: { permission: true } } },
        },
      },
    });

    if (!guestUser) {
      const readOnlyRole = await prisma.role.findUnique({ where: { name: 'EMPLOYEE' } });
      if (!readOnlyRole) {
        throw new UnauthorizedError('Guest role is not initialized. Please run database seed.');
      }
      const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
      guestUser = await prisma.user.create({
        data: {
          employeeCode: 'GUEST-001',
          fullName: 'Guest Visitor',
          email: guestEmail,
          passwordHash: randomPasswordHash,
          roleId: readOnlyRole.id,
          assignedModules: ['dashboard', 'farmers', 'supply', 'weighment', 'lands'],
          isActive: true,
        },
        include: {
          role: {
            include: { rolePermissions: { include: { permission: true } } },
          },
        },
      });
    }

    if (!guestUser.isActive) {
      throw new UnauthorizedError('Guest access is currently disabled by administrator');
    }

    const roleName = guestUser.role.name as RoleName;
    const accessToken = signAccessToken({ id: guestUser.id, email: guestUser.email, role: roleName });
    const rawRefresh = await issueRefreshToken(guestUser.id, req);

    await prisma.user.update({
      where: { id: guestUser.id },
      data: { lastLoginAt: new Date() },
    });

    await logAudit({
      userId: guestUser.id,
      userEmail: guestUser.email,
      userRole: roleName,
      action: 'LOGIN_GUEST_SUCCESS',
      entityType: 'user',
      entityId: guestUser.id,
      details: { mode: 'read_only_guest' },
      ipAddress: req.ip,
    });

    res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getRefreshCookieOptions());
    res.json({
      accessToken,
      user: {
        id: guestUser.id,
        employeeCode: guestUser.employeeCode,
        fullName: guestUser.fullName,
        email: guestUser.email,
        phone: guestUser.phone,
        role: roleName,
        roleDisplayName: 'Guest (Read-Only)',
        permissions: guestUser.role.rolePermissions.map((rp) => rp.permission.code),
        assignedModules: guestUser.assignedModules,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/refresh
router.post('/refresh', authLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawCookie) {
      throw new UnauthorizedError('Refresh token cookie missing');
    }

    const tokenHash = sha256Hex(rawCookie);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            role: { include: { rolePermissions: { include: { permission: true } } } },
          },
        },
      },
    });

    if (!stored || stored.revokedAt || stored.expiresAt.getTime() < Date.now()) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      throw new UnauthorizedError('Refresh token is invalid or expired');
    }

    if (!stored.user.isActive || stored.user.deletedAt) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      throw new UnauthorizedError('User account is inactive');
    }

    // Rotate refresh token atomically
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const newRawRefresh = await issueRefreshToken(stored.user.id, req);
    const roleName = stored.user.role.name as RoleName;
    const accessToken = signAccessToken({ id: stored.user.id, email: stored.user.email, role: roleName });

    res.cookie(REFRESH_COOKIE_NAME, newRawRefresh, getRefreshCookieOptions());
    res.json({
      accessToken,
      user: {
        id: stored.user.id,
        employeeCode: stored.user.employeeCode,
        fullName: stored.user.fullName,
        email: stored.user.email,
        phone: stored.user.phone,
        role: roleName,
        roleDisplayName: stored.user.role.displayName,
        permissions: stored.user.role.rolePermissions.map((rp) => rp.permission.code),
        assignedModules: stored.user.assignedModules,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawCookie) {
      const tokenHash = sha256Hex(rawCookie);
      await prisma.refreshToken
        .updateMany({ where: { tokenHash, revokedAt: null }, data: { revokedAt: new Date() } })
        .catch(() => undefined);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: Request, res: Response) => {
  res.json({ user: req.user });
});

export default router;
