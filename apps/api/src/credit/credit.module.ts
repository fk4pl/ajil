import { Module } from '@nestjs/common';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { LedgerModule } from '../ledger/ledger.module';
import { CreditApprovalService } from './credit-approval.service';
import { CreditLimitService } from './credit-limit.service';
import { CreditPolicyService } from './credit-policy.service';
import { CreditController } from './credit.controller';
import { CREDIT_RULES, CreditRule } from './domain/credit-rule';
import { AccountStatusRule } from './domain/rules/account-status.rule';
import { CreditLimitRule } from './domain/rules/credit-limit.rule';
import { OverdueInvoiceRule } from './domain/rules/overdue-invoice.rule';
import { CREDIT_ACCOUNT_REPOSITORY } from './repositories/credit-account.repository';
import { CREDIT_LIMIT_REPOSITORY } from './repositories/credit-limit.repository';
import { CREDIT_POLICY_REPOSITORY } from './repositories/credit-policy.repository';
import { PrismaCreditAccountRepository } from './repositories/prisma-credit-account.repository';
import { PrismaCreditLimitRepository } from './repositories/prisma-credit-limit.repository';
import { PrismaCreditPolicyRepository } from './repositories/prisma-credit-policy.repository';
import { PrismaWorkshopStatusRepository } from './repositories/prisma-workshop-status.repository';
import { WORKSHOP_STATUS_REPOSITORY } from './repositories/workshop-status.repository';
import { WorkshopStatusService } from './workshop-status.service';

/**
 * Credit rules and the credit check, policy versions, credit terms (limit and
 * payment term) and workshop status.
 * To add a credit rule: write a class that implements CreditRule and add it
 * to the list below. No other code changes (Open/Closed).
 */
@Module({
  imports: [LedgerModule, InvoicingModule],
  controllers: [CreditController],
  providers: [
    {
      provide: CREDIT_RULES,
      useFactory: (): CreditRule[] => [
        new AccountStatusRule(),
        new OverdueInvoiceRule(),
        new CreditLimitRule(),
      ],
    },
    CreditApprovalService,
    CreditPolicyService,
    CreditLimitService,
    WorkshopStatusService,
    { provide: CREDIT_ACCOUNT_REPOSITORY, useClass: PrismaCreditAccountRepository },
    { provide: CREDIT_LIMIT_REPOSITORY, useClass: PrismaCreditLimitRepository },
    { provide: CREDIT_POLICY_REPOSITORY, useClass: PrismaCreditPolicyRepository },
    { provide: WORKSHOP_STATUS_REPOSITORY, useClass: PrismaWorkshopStatusRepository },
  ],
  exports: [CreditApprovalService, CREDIT_ACCOUNT_REPOSITORY, CREDIT_POLICY_REPOSITORY],
})
export class CreditModule {}
