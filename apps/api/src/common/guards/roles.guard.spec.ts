import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { RolesGuard } from './roles.guard';

function contextFor(role: Role | undefined): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  } as unknown as ExecutionContext;
}

function guardAllowing(roles: Role[] | undefined): RolesGuard {
  const reflector = { getAllAndOverride: () => roles } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  it('allows any logged-in user when the endpoint has no @Roles', () => {
    expect(guardAllowing(undefined).canActivate(contextFor(Role.WORKSHOP))).toBe(true);
  });

  it('allows a user whose role is listed', () => {
    const guard = guardAllowing([Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF]);
    expect(guard.canActivate(contextFor(Role.SUPPLIER_STAFF))).toBe(true);
  });

  it('rejects a user whose role is not listed with 403', () => {
    const guard = guardAllowing([Role.SUPPLIER_ADMIN]);
    expect(() => guard.canActivate(contextFor(Role.WORKSHOP))).toThrow(ForbiddenException);
  });
});
