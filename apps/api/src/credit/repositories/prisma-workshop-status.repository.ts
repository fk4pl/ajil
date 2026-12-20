import { Injectable } from '@nestjs/common';
import type { WorkshopStatus } from '@prisma/client';
import { TransactionClient } from '../../shared/persistence/transaction-runner';
import { WorkshopStatusRepository } from './workshop-status.repository';

@Injectable()
export class PrismaWorkshopStatusRepository implements WorkshopStatusRepository {
  async setStatus(
    workshopId: string,
    status: WorkshopStatus,
    tx: TransactionClient,
  ): Promise<void> {
    await tx.workshop.update({ where: { id: workshopId }, data: { status } });
  }
}
