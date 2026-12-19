import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { emailTaken, taxNumberTaken } from '../domain/user-errors';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import {
  NewUser,
  NewWorkshopAccount,
  UserAdminRepository,
  UserSummary,
} from './user-admin.repository';

const SUMMARY = {
  id: true,
  email: true,
  name: true,
  role: true,
  workshopId: true,
  createdAt: true,
  workshop: { select: { name: true } },
} as const;

type SummaryRow = Prisma.UserGetPayload<{ select: typeof SUMMARY }>;

@Injectable()
export class PrismaUserAdminRepository implements UserAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<UserSummary[]> {
    const rows = await this.prisma.user.findMany({
      select: SUMMARY,
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toSummary);
  }

  async emailExists(email: string, tx?: TransactionClient): Promise<boolean> {
    return (await (tx ?? this.prisma).user.count({ where: { email } })) > 0;
  }

  async taxNumberExists(taxNumber: string, tx?: TransactionClient): Promise<boolean> {
    return (await (tx ?? this.prisma).workshop.count({ where: { taxNumber } })) > 0;
  }

  async createWorkshopAccount(
    workshop: NewWorkshopAccount,
    tx: TransactionClient,
  ): Promise<{ id: string; name: string }> {
    return uniqueOr409(() =>
      tx.workshop.create({
        data: {
          name: workshop.name,
          taxNumber: workshop.taxNumber,
          phone: workshop.phone,
          address: workshop.address,
          creditAccount: {
            create: {
              creditLimit: workshop.creditLimit,
              paymentTermDays: workshop.paymentTermDays,
            },
          },
          creditLimitChanges: {
            create: {
              oldLimit: 0,
              newLimit: workshop.creditLimit,
              oldPaymentTermDays: workshop.paymentTermDays,
              newPaymentTermDays: workshop.paymentTermDays,
              reason: 'Initial credit limit at account opening',
              changedById: workshop.createdById,
            },
          },
        },
        select: { id: true, name: true },
      }),
    );
  }

  async createUser(user: NewUser, tx?: TransactionClient): Promise<UserSummary> {
    const row = await uniqueOr409(() =>
      (tx ?? this.prisma).user.create({ data: user, select: SUMMARY }),
    );
    return toSummary(row);
  }
}

function toSummary({ workshop, ...user }: SummaryRow): UserSummary {
  return { ...user, workshopName: workshop?.name ?? null };
}

/**
 * The service checks for a taken email or tax number first; this catches the
 * rare case of two admins creating the same one at the same moment, which the
 * unique index refuses.
 */
async function uniqueOr409<T>(create: () => Promise<T>): Promise<T> {
  try {
    return await create();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = String(error.meta?.target ?? '');
      throw target.includes('taxNumber') ? taxNumberTaken() : emailTaken();
    }
    throw error;
  }
}
