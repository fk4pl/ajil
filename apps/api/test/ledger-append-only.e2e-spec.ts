import { PrismaClient } from '@prisma/client';

/**
 * Hard rule: the ledger is append-only. Even code that bypasses the
 * repositories (or a person with SQL access) cannot change or delete entries,
 * because a PostgreSQL trigger rejects UPDATE and DELETE.
 */
describe('LedgerEntry append-only trigger (integration)', () => {
  const prisma = new PrismaClient();
  let entryId: string;

  beforeAll(async () => {
    const entry = await prisma.ledgerEntry.findFirstOrThrow();
    entryId = entry.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('allows inserting a new ledger entry', async () => {
    const existing = await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: entryId } });
    const created = await prisma.ledgerEntry.create({
      data: {
        workshopId: existing.workshopId,
        type: 'REVERSAL',
        amount: -existing.amount,
        referenceType: 'LEDGER_ENTRY',
        referenceId: existing.id,
        reversesEntryId: existing.id,
        description: 'Test reversal',
        createdById: existing.createdById,
      },
    });
    expect(created.amount).toBe(-existing.amount);
  });

  it('rejects UPDATE on a ledger entry at the database level', async () => {
    await expect(
      prisma.$executeRaw`UPDATE "LedgerEntry" SET "amount" = 1 WHERE "id" = ${entryId}`,
    ).rejects.toThrow(/append-only/);
  });

  it('rejects DELETE on a ledger entry at the database level', async () => {
    await expect(
      prisma.$executeRaw`DELETE FROM "LedgerEntry" WHERE "id" = ${entryId}`,
    ).rejects.toThrow(/append-only/);
  });

  it('rejects updates made through the Prisma client as well', async () => {
    await expect(
      prisma.ledgerEntry.update({ where: { id: entryId }, data: { description: 'changed' } }),
    ).rejects.toThrow(/append-only/);
  });

  it('keeps the entry unchanged after the rejected attempts', async () => {
    const entry = await prisma.ledgerEntry.findUniqueOrThrow({ where: { id: entryId } });
    expect(entry.description).not.toBe('changed');
    expect(entry.amount).not.toBe(1);
  });
});
