import { Inject, Injectable } from '@nestjs/common';
import {
  INVOICE_REPOSITORY,
  type InvoiceRepository,
} from '../invoicing/repositories/invoice.repository';
import {
  LEDGER_ENTRY_REPOSITORY,
  type LedgerEntryRepository,
} from '../ledger/repositories/ledger-entry.repository';
import { DomainError } from '../shared/domain/domain-error';
import { Money } from '../shared/domain/money';
import { TransactionClient } from '../shared/persistence/transaction-runner';
import { CreditCheckResult } from './domain/credit-check-result';
import {
  availableCredit,
  CREDIT_RULES,
  type CreditCheckContext,
  type CreditRule,
} from './domain/credit-rule';
import { oldestOverdueDays } from './domain/overdue';
import {
  CREDIT_ACCOUNT_REPOSITORY,
  type CreditAccountRepository,
  type CreditAccountWithWorkshop,
} from './repositories/credit-account.repository';
import {
  CREDIT_POLICY_REPOSITORY,
  type CreditPolicyRepository,
} from './repositories/credit-policy.repository';

export interface CreditCheckInput {
  workshopId: string;
  orderTotal: Money;
  /**
   * Total of approved orders that are not delivered yet. The caller (orders
   * module) provides it, so the credit module does not depend on orders.
   */
  approvedNotDelivered: Money;
}

/** Numbers shown to a workshop before it places an order (kuruş). */
export interface CreditPreview {
  limit: number;
  ledgerBalance: number;
  approvedNotDelivered: number;
  exposure: number;
  available: number;
}

/**
 * Runs the credit rules (Strategy pattern) for an order. It only knows the
 * CreditRule interface: the concrete rules and their order come from the
 * CREDIT_RULES provider in credit.module.ts.
 */
@Injectable()
export class CreditApprovalService {
  constructor(
    @Inject(CREDIT_RULES) private readonly rules: CreditRule[],
    @Inject(CREDIT_ACCOUNT_REPOSITORY) private readonly accounts: CreditAccountRepository,
    @Inject(CREDIT_POLICY_REPOSITORY) private readonly policies: CreditPolicyRepository,
    @Inject(LEDGER_ENTRY_REPOSITORY) private readonly ledger: LedgerEntryRepository,
    @Inject(INVOICE_REPOSITORY) private readonly invoices: InvoiceRepository,
  ) {}

  /**
   * Locks the workshop's credit account row until the transaction ends and
   * returns it. Call it first in the approval (or delivery) transaction,
   * before reading any balance.
   */
  async lockAccount(workshopId: string, tx: TransactionClient): Promise<CreditAccountWithWorkshop> {
    const account = await this.accounts.lockByWorkshopId(workshopId, tx);
    if (!account) throw noAccount();
    return account;
  }

  /** Evaluates every rule (in order) and returns all results, not only the first failure. */
  async check(input: CreditCheckInput, tx?: TransactionClient): Promise<CreditCheckResult> {
    const now = new Date();
    const { context, policyVersion } = await this.buildContext(input, now, tx);
    const results = this.rules.map((rule) => rule.evaluate(context));
    return new CreditCheckResult(context, results, policyVersion, now);
  }

  async preview(workshopId: string, approvedNotDelivered: Money): Promise<CreditPreview> {
    const account = await this.accounts.findByWorkshopId(workshopId);
    if (!account) throw noAccount();
    const ledgerBalance = Money.fromKurus(await this.ledger.balanceOf(workshopId));
    const exposure = ledgerBalance.add(approvedNotDelivered);
    const limit = Money.fromKurus(account.creditLimit);
    return {
      limit: limit.toKurus(),
      ledgerBalance: ledgerBalance.toKurus(),
      approvedNotDelivered: approvedNotDelivered.toKurus(),
      exposure: exposure.toKurus(),
      available: availableCredit({ creditLimit: limit, exposure }).toKurus(),
    };
  }

  /** exposure = ledger balance + approved orders not yet delivered. */
  private async buildContext(
    input: CreditCheckInput,
    now: Date,
    tx?: TransactionClient,
  ): Promise<{ context: CreditCheckContext; policyVersion: number }> {
    const account = await this.accounts.findByWorkshopId(input.workshopId, tx);
    if (!account) throw noAccount();
    const policy = await this.policies.findActive(now, tx);
    if (!policy) {
      throw new DomainError('NO_ACTIVE_POLICY', 'There is no credit policy in force.');
    }
    const balance = Money.fromKurus(await this.ledger.balanceOf(input.workshopId, tx));
    const invoices = await this.invoices.findByWorkshop(input.workshopId, tx);

    return {
      policyVersion: policy.version,
      context: {
        workshopStatus: account.workshop.status,
        creditLimit: Money.fromKurus(account.creditLimit),
        exposure: balance.add(input.approvedNotDelivered),
        orderTotal: input.orderTotal,
        oldestOverdueDays: oldestOverdueDays(invoices, now),
        maxOverdueDaysBeforeHold: policy.maxOverdueDaysBeforeHold,
      },
    };
  }
}

function noAccount(): DomainError {
  return new DomainError('CREDIT_ACCOUNT_NOT_FOUND', 'The workshop has no credit account.');
}
