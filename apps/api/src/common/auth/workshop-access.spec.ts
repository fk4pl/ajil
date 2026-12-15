import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from './auth-user';
import { assertCanAccessWorkshop, canAccessWorkshop } from './workshop-access';

const user = (role: Role, workshopId: string | null = null): AuthUser => ({
  id: 'u1',
  email: 'u@example.com',
  name: 'User',
  role,
  workshopId,
});

describe('Workshop access', () => {
  it('allows supplier admin and staff to access any workshop', () => {
    expect(canAccessWorkshop(user(Role.SUPPLIER_ADMIN), 'w1')).toBe(true);
    expect(canAccessWorkshop(user(Role.SUPPLIER_STAFF), 'w2')).toBe(true);
  });

  it('allows a workshop user to access their own workshop', () => {
    expect(canAccessWorkshop(user(Role.WORKSHOP, 'w1'), 'w1')).toBe(true);
  });

  it("denies a workshop user access to another workshop's data", () => {
    expect(canAccessWorkshop(user(Role.WORKSHOP, 'w1'), 'w2')).toBe(false);
    expect(() => assertCanAccessWorkshop(user(Role.WORKSHOP, 'w1'), 'w2')).toThrow(
      ForbiddenException,
    );
  });

  it('denies a workshop user without a workshop', () => {
    expect(canAccessWorkshop(user(Role.WORKSHOP, null), 'w1')).toBe(false);
  });
});
