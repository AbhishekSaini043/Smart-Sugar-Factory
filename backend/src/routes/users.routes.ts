import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../config/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logAudit } from '../utils/audit.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { createUserBodySchema, updateUserBodySchema, uuidParamSchema } from '../validators/schemas.js';

const router = Router();
router.use(authenticate);

// GET /api/users/roles
router.get('/roles', requirePermission('users:read'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const roles = await prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: { rolePermissions: { include: { permission: true } } },
    });
    res.json({
      data: roles.map((r) => ({
        id: r.id,
        name: r.name,
        displayName: r.displayName,
        description: r.description,
        permissions: r.rolePermissions.map((rp) => rp.permission.code),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/users
router.get('/', requirePermission('users:read'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      include: { role: true },
      orderBy: { fullName: 'asc' },
    });
    res.json({
      data: users.map((u) => ({
        id: u.id,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        role: u.role.name,
        roleDisplayName: u.role.displayName,
        assignedModules: u.assignedModules,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/users
router.post(
  '/',
  requirePermission('users:write'),
  validate({ body: createUserBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const b = req.body;
      const email = b.email.toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) throw new ConflictError('An employee with this email already exists');

      const role = await prisma.role.findUnique({ where: { name: b.roleName } });
      if (!role) throw new NotFoundError('Role not found');

      const count = await prisma.user.count();
      const employeeCode = `EMP-${String(count + 1).padStart(3, '0')}`;
      const passwordHash = await bcrypt.hash(b.password, 12);

      const created = await prisma.user.create({
        data: {
          employeeCode,
          fullName: b.fullName,
          email,
          passwordHash,
          phone: b.phone ?? null,
          roleId: role.id,
          assignedModules: b.assignedModules,
          isActive: b.isActive,
        },
        include: { role: true },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'USER_CREATED',
        entityType: 'user',
        entityId: created.id,
        details: { email: created.email, role: created.role.name },
        ipAddress: req.ip,
      });

      res.status(201).json({
        data: {
          id: created.id,
          employeeCode: created.employeeCode,
          fullName: created.fullName,
          email: created.email,
          phone: created.phone,
          role: created.role.name,
          roleDisplayName: created.role.displayName,
          assignedModules: created.assignedModules,
          isActive: created.isActive,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/users/:id
router.put(
  '/:id',
  requirePermission('users:write'),
  validate({ params: uuidParamSchema, body: updateUserBodySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.user.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('User not found');

      const b = req.body;
      let roleId: string | undefined;
      if (b.roleName) {
        const role = await prisma.role.findUnique({ where: { name: b.roleName } });
        if (!role) throw new NotFoundError('Role not found');
        roleId = role.id;
      }

      const passwordHash = b.password ? await bcrypt.hash(b.password, 12) : undefined;
      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: {
          ...(b.fullName ? { fullName: b.fullName } : {}),
          ...(b.phone !== undefined ? { phone: b.phone } : {}),
          ...(roleId ? { roleId } : {}),
          ...(b.assignedModules ? { assignedModules: b.assignedModules } : {}),
          ...(b.isActive !== undefined ? { isActive: b.isActive } : {}),
          ...(passwordHash ? { passwordHash } : {}),
        },
        include: { role: true },
      });

      await logAudit({
        userId: req.user!.id,
        userEmail: req.user!.email,
        userRole: req.user!.role,
        action: 'USER_UPDATED',
        entityType: 'user',
        entityId: updated.id,
        details: { email: updated.email, role: updated.role.name, isActive: updated.isActive },
        ipAddress: req.ip,
      });

      res.json({
        data: {
          id: updated.id,
          employeeCode: updated.employeeCode,
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone,
          role: updated.role.name,
          roleDisplayName: updated.role.displayName,
          assignedModules: updated.assignedModules,
          isActive: updated.isActive,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/users/:id (soft delete + revoke refresh tokens)
router.delete(
  '/:id',
  requirePermission('users:write'),
  validate({ params: uuidParamSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const existing = await prisma.user.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
      if (!existing) throw new NotFoundError('User not found');

      await prisma.$transaction([
        prisma.user.update({ where: { id: existing.id }, data: { deletedAt: new Date(), isActive: false } }),
        prisma.refreshToken.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } }),
      ]);

      res.json({ message: 'Employee deactivated successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
