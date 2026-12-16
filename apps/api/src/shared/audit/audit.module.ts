import { Global, Module } from '@nestjs/common';
import { AUDIT_LOG_REPOSITORY } from './audit-log.repository';
import { PrismaAuditLogRepository } from './prisma-audit-log.repository';

/** Makes the audit log repository available to every module. */
@Global()
@Module({
  providers: [{ provide: AUDIT_LOG_REPOSITORY, useClass: PrismaAuditLogRepository }],
  exports: [AUDIT_LOG_REPOSITORY],
})
export class AuditModule {}
