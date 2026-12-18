import { Module } from '@nestjs/common';
import { InvoicingModule } from '../invoicing/invoicing.module';
import { LedgerModule } from '../ledger/ledger.module';
import { CreditApprovalService } from './credit-approval.service';
import { CreditController } from './credit.controller';
import { CREDIT_RULES, CreditRule } from './domain/credit-rule';
import { AccountStatusRule } from './domain/rules/account-status.rule';
import { CreditLimitRule } from './domain/rules/credit-limit.rule';
import { OverdueInvoiceRule } from './domain/rules/overdue-invoice.rule';
import { CREDIT_ACCOUNT_REPOSITORY } from './repositories/credit-account.repository';
import { CREDIT_POLICY_REPOSITORY } from './repositories/credit-policy.repository';
import { PrismaCreditAccountRepository } from './repositories/prisma-credit-account.repository';
import { PrismaCreditPolicyRepository } from './repositories/prisma-credit-policy.repository';

/**
 * Phase 1 (credit rules) and Phase 5 (policy and limit history).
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
    { provide: CREDIT_ACCOUNT_REPOSITORY, useClass: PrismaCreditAccountRepository },
    { provide: CREDIT_POLICY_REPOSITORY, useClass: PrismaCreditPolicyRepository },
  ],
  exports: [CreditApprovalService, CREDIT_ACCOUNT_REPOSITORY, CREDIT_POLICY_REPOSITORY],
})
export class CreditModule {}
