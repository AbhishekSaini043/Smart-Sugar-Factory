import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export type RoleName =
  | 'SUPER_ADMIN'
  | 'FACTORY_ADMIN'
  | 'EMPLOYEE'
  | 'ACCOUNTS_MANAGER'
  | 'DATA_ENTRY_OPERATOR';

export interface AuthUser {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  role: RoleName;
  permissions: string[];
  assignedModules: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: RoleName;
  type: 'access';
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) throw new UnauthorizedError('Empty bearer token');

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
        issuer: 'sugar-factory-backend',
        audience: 'sugar-factory-api',
      }) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedError('Access token is invalid or expired');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedError('Invalid token type');
    }

    const user = await prisma.user.findFirst({
      where: { id: payload.sub, isActive: true, deletedAt: null },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('User account is inactive or no longer exists');
    }

    req.user = {
      id: user.id,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      role: user.role.name as RoleName,
      permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
      assignedModules: user.assignedModules,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(...required: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (req.user.role === 'SUPER_ADMIN') {
      next();
      return;
    }
    const allowed = required.every((perm) => req.user!.permissions.includes(perm));
    if (!allowed) {
      next(new ForbiddenError(`Missing required permission: ${required.join(', ')}`));
      return;
    }
    next();
  };
}

export function requireRoles(...roles: RoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError(`Role ${req.user.role} is not authorized for this operation`));
      return;
    }
    next();
  };
}
