import { ForbiddenException } from '@nestjs/common';
import { LedgerEntryType, Role, type LedgerEntry } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { LedgerService } from './ledger.service';
import type { LedgerEntryRepository } from './repositories/ledger-entry.repository';

const entry = (id: string, workshopId: string, day: number, amount: number): LedgerEntry => ({
  id,
  workshopId,
  type: amount > 0 ? LedgerEntryType.INVOICE : LedgerEntryType.PAYMENT,
  amount,
  referenceType: amount > 0 ? 'INVOICE' : 'PAYMENT',
  referenceId: `ref-${id}`,
  reversesEntryId: null,
  description: id,
  createdById: 's1',
  createdAt: new Date(Date.UTC(2026, 10, day)),
});

const entries = [
  entry('inv', 'w1', 1, 10_000),
  entry('pay', 'w1', 3, -4_000),
  entry('other', 'w2', 2, 99_000),
];
const repo = {
  findByWorkshop: async (workshopId: string) => entries.filter((e) => e.workshopId === workshopId),
};
const service = new LedgerService(repo as unknown as LedgerEntryRepository);

const workshop: AuthUser = {
  id: 'u1',
  email: 'w@x',
  name: 'W',
  role: Role.WORKSHOP,
  workshopId: 'w1',
};
const staff: AuthUser = { ...workshop, id: 's1', role: Role.SUPPLIER_STAFF, workshopId: null };

describe('LedgerService statement', () => {
  it("returns the workshop's own entries with debit, credit and running balance", async () => {
    const view = await service.statement(workshop);
    expect(view.rows.map((r) => [r.entryId, r.debit, r.credit, r.balance])).toEqual([
      ['inv', 10_000, 0, 10_000],
      ['pay', 0, 4_000, 6_000],
    ]);
    expect(view).toMatchObject({ workshopId: 'w1', closingBalance: 6_000, totalDebit: 10_000 });
  });

  it("returns 403 when a workshop asks for another workshop's statement", async () => {
    await expect(service.statement(workshop, 'w2')).rejects.toThrow(ForbiddenException);
  });

  it('lets a supplier user read any workshop, but requires the workshop id', async () => {
    await expect(service.statement(staff, 'w2')).resolves.toMatchObject({ closingBalance: 99_000 });
    await expect(service.statement(staff)).rejects.toMatchObject({ statusCode: 400 });
  });
});
