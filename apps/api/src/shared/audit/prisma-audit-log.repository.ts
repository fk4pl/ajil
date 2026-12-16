import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionClient } from '../persistence/transaction-runner';
import { AuditLogRepository, AuditRecord } from './audit-log.repository';

@Injectable()
export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditRecord, tx?: TransactionClient): Promise<void> {
    await (tx ?? this.prisma).auditLog.create({ data: entry });
  }
}
