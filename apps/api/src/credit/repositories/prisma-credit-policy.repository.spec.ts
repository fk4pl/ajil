import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { PrismaCreditPolicyRepository } from './prisma-credit-policy.repository';

const values = {
  version: 3,
  effectiveFrom: new Date('2099-01-01T00:00:00Z'),
  defaultPaymentTermDays: 30,
  maxOverdueDaysBeforeHold: 15,
  dueSoonReminderDays: 3,
  createdById: 'admin-1',
};

/** A Prisma client whose creditPolicy.create fails with the given error. */
function prismaFailingWith(error: unknown): PrismaService {
  return {
    creditPolicy: { create: async () => Promise.reject(error) },
  } as unknown as PrismaService;
}

describe('PrismaCreditPolicyRepository.create', () => {
  it('turns a duplicate version (two admins saving at once) into 409 CONCURRENT_UPDATE', async () => {
    const duplicate = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const repository = new PrismaCreditPolicyRepository(prismaFailingWith(duplicate));

    const attempt = repository.create(values);
    await expect(attempt).rejects.toBeInstanceOf(DomainError);
    await expect(attempt).rejects.toMatchObject({ code: 'CONCURRENT_UPDATE', statusCode: 409 });
  });

  it('passes any other database error through unchanged', async () => {
    const other = new Error('connection lost');
    const repository = new PrismaCreditPolicyRepository(prismaFailingWith(other));
    await expect(repository.create(values)).rejects.toBe(other);
  });
});
