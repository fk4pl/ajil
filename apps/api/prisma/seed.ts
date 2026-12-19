/**
 * Demo and development seed data.
 *
 * Every date is computed relative to the moment the seed runs ("40 days ago"),
 * never a fixed calendar date, so the "due soon" and "overdue" scenarios are
 * correct whenever the demo is given. Re-run with `npm run db:reset`.
 *
 * Workshops:
 *  - Yildiz Oto Servis : close to its credit limit, one invoice due in 2 days,
 *                        a pending order that is larger than the available credit.
 *  - Demir Motor Tamir : an invoice overdue by 30 days (partially paid), a rejected order.
 *  - Kaya Fren Debriyaj: clean account, a paid invoice with a received return,
 *                        an advance payment, approved / cancelled / pending orders.
 *
 * All amounts are integer kuruş. The ledger entries are consistent with the
 * invoices, payments and returns created here.
 */
import {
  LedgerEntryType,
  LedgerReferenceType,
  NotificationType,
  OrderStatus,
  PaymentMethod,
  Prisma,
  PrismaClient,
  ReturnStatus,
  Role,
  User,
  Workshop,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { Money } from '../src/shared/domain/money';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Date helpers (relative to "now")
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date();

function daysAgo(days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Lira to kuruş, for readable amounts in this file: lira(1450) = 145000. */
function lira(amount: number): number {
  return Math.round(amount * 100);
}

// ---------------------------------------------------------------------------
// Static demo data
// ---------------------------------------------------------------------------

export const DEMO_PASSWORDS = {
  admin: 'Admin123!',
  staff: 'Staff123!',
  workshop: 'Workshop123!',
};

const POLICY = {
  version: 1,
  defaultPaymentTermDays: 30,
  maxOverdueDaysBeforeHold: 15,
  dueSoonReminderDays: 3,
};

// [sku, name, brand, compatibility, price in lira, active]
const PRODUCTS: [string, string, string, string, number, boolean][] = [
  ['BRK-PAD-001', 'Front brake pad set', 'Bosch', 'Renault Clio IV 2013-2019', 1450, true],
  ['BRK-PAD-002', 'Rear brake pad set', 'Brembo', 'Fiat Egea 2015-2023', 1180, true],
  ['BRK-DSC-001', 'Front brake disc (pair)', 'Brembo', 'VW Golf VII 2012-2020', 3250, true],
  ['BRK-DSC-002', 'Front brake disc (pair)', 'TRW', 'Ford Focus III 2011-2018', 2890, true],
  ['OIL-FLT-001', 'Oil filter', 'Mann-Filter', 'Renault / Dacia 1.5 dCi', 245, true],
  ['OIL-FLT-002', 'Oil filter', 'Bosch', 'Fiat 1.3 Multijet', 210, true],
  ['AIR-FLT-001', 'Air filter', 'Mann-Filter', 'VW Golf VII 1.6 TDI', 390, true],
  [
    'CAB-FLT-001',
    'Cabin filter (activated carbon)',
    'Bosch',
    'Toyota Corolla 2013-2019',
    420,
    true,
  ],
  ['FUE-FLT-001', 'Fuel filter', 'Mahle', 'Ford Focus III 1.6 TDCi', 560, true],
  ['SPK-PLG-001', 'Spark plug set (4 pcs)', 'NGK', 'Honda Civic 1.6 i-VTEC', 980, true],
  ['TIM-KIT-001', 'Timing belt kit', 'Gates', 'Renault Clio IV 1.5 dCi', 4750, true],
  ['TIM-KIT-002', 'Timing belt kit with water pump', 'SKF', 'VW Golf VII 1.6 TDI', 7900, true],
  ['CLT-KIT-001', 'Clutch kit', 'LuK', 'Fiat Egea 1.4', 8650, true],
  ['CLT-KIT-002', 'Clutch kit', 'Valeo', 'Renault Megane IV 1.5 dCi', 9200, true],
  ['SHK-ABS-001', 'Front shock absorber', 'Sachs', 'Toyota Corolla 2013-2019', 2650, true],
  ['SHK-ABS-002', 'Rear shock absorber', 'Monroe', 'Ford Focus III 2011-2018', 1980, true],
  ['BAT-001', 'Battery 12V 60Ah', 'Varta', 'Universal', 3400, true],
  ['BAT-002', 'Battery 12V 72Ah', 'Mutlu', 'Universal', 3850, true],
  ['WIP-BLD-001', 'Wiper blade set 600/400 mm', 'Bosch', 'Universal', 650, true],
  ['BUL-H7-001', 'H7 headlight bulb (pair)', 'Osram', 'Universal', 480, true],
  ['WAT-PMP-001', 'Water pump', 'SKF', 'Fiat Egea 1.3 Multijet', 2150, true],
  ['ALT-001', 'Alternator (remanufactured)', 'Valeo', 'Renault Clio IV 1.5 dCi', 11500, true],
  ['STR-001', 'Starter motor (remanufactured)', 'Bosch', 'VW Golf VII 1.6 TDI', 9800, true],
  ['OIL-ENG-001', 'Engine oil 5W-30 (4 L)', 'Castrol', 'Universal', 1350, true],
  ['CTL-ARM-001', 'Front control arm', 'Lemförder', 'VW Golf VII 2012-2020', 2350, true],
  ['IGN-COI-001', 'Ignition coil (discontinued)', 'Bosch', 'Fiat Egea 1.4', 1250, false],
];

type Item = [sku: string, quantity: number];

// ---------------------------------------------------------------------------
// Seeder
// ---------------------------------------------------------------------------

class DemoSeeder {
  private productBySku = new Map<string, { id: string; unitPrice: number }>();
  private invoiceCounter = 0;
  /** Running ledger balance per workshop, used to write realistic credit-check snapshots. */
  private balance = new Map<string, number>();
  private workshopNames = new Map<string, string>();
  private admin!: User;
  private staff!: User;

  async run(): Promise<void> {
    if ((await prisma.user.count()) > 0) {
      throw new Error('The database already contains data. Run `npm run db:reset` instead.');
    }

    await this.createSupplierUsersAndPolicy();
    await this.createProducts();

    const yildiz = await this.createWorkshop({
      name: 'Yildiz Oto Servis',
      taxNumber: '1234567890',
      phone: '+90 212 555 10 10',
      address: 'Ikitelli OSB, Basaksehir, Istanbul',
      limitLira: 50_000,
      user: { email: 'yildiz@ajil.local', name: 'Mehmet Yildiz' },
      previousLimitLira: 40_000,
    });
    const demir = await this.createWorkshop({
      name: 'Demir Motor Tamir',
      taxNumber: '2345678901',
      phone: '+90 216 555 20 20',
      address: 'Sanayi Mah., Kartal, Istanbul',
      limitLira: 40_000,
      user: { email: 'demir@ajil.local', name: 'Ayse Demir' },
    });
    const kaya = await this.createWorkshop({
      name: 'Kaya Fren Debriyaj',
      taxNumber: '3456789012',
      phone: '+90 232 555 30 30',
      address: 'Kucuk Sanayi Sitesi, Bornova, Izmir',
      limitLira: 30_000,
      user: { email: 'kaya@ajil.local', name: 'Emre Kaya' },
    });

    // Created in chronological order of invoice issue dates, so numbers are sequential.
    await this.scenarioDemirOverdue(demir.workshop, demir.user, 'part1');
    await this.scenarioKayaClean(kaya.workshop, kaya.user, 'part1');
    await this.scenarioYildizNearLimit(yildiz.workshop, yildiz.user, 'part1');
    await this.scenarioDemirOverdue(demir.workshop, demir.user, 'part2');
    await this.scenarioKayaClean(kaya.workshop, kaya.user, 'part2');
    await this.scenarioYildizNearLimit(yildiz.workshop, yildiz.user, 'part2');

    this.printSummary();
  }

  // --- setup --------------------------------------------------------------

  private async createSupplierUsersAndPolicy(): Promise<void> {
    this.admin = await prisma.user.create({
      data: {
        email: 'admin@ajil.local',
        name: 'Selin Aksoy (Admin)',
        role: Role.SUPPLIER_ADMIN,
        passwordHash: await bcrypt.hash(DEMO_PASSWORDS.admin, 10),
        createdAt: daysAgo(200),
      },
    });
    this.staff = await prisma.user.create({
      data: {
        email: 'staff@ajil.local',
        name: 'Burak Celik (Staff)',
        role: Role.SUPPLIER_STAFF,
        passwordHash: await bcrypt.hash(DEMO_PASSWORDS.staff, 10),
        createdAt: daysAgo(200),
      },
    });
    await prisma.creditPolicy.create({
      data: {
        ...POLICY,
        effectiveFrom: daysAgo(180),
        createdById: this.admin.id,
        createdAt: daysAgo(180),
      },
    });
  }

  private async createProducts(): Promise<void> {
    for (const [sku, name, brand, compatibility, price, active] of PRODUCTS) {
      const product = await prisma.product.create({
        data: {
          sku,
          name,
          brand,
          compatibility,
          unitPrice: lira(price),
          active,
          createdById: this.admin.id,
          createdAt: daysAgo(180),
        },
      });
      this.productBySku.set(sku, { id: product.id, unitPrice: product.unitPrice });
    }
  }

  private async createWorkshop(input: {
    name: string;
    taxNumber: string;
    phone: string;
    address: string;
    limitLira: number;
    previousLimitLira?: number;
    user: { email: string; name: string };
  }): Promise<{ workshop: Workshop; user: User }> {
    const workshop = await prisma.workshop.create({
      data: {
        name: input.name,
        taxNumber: input.taxNumber,
        phone: input.phone,
        address: input.address,
        createdAt: daysAgo(170),
      },
    });
    const firstLimit = input.previousLimitLira ?? input.limitLira;
    await prisma.creditAccount.create({
      data: {
        workshopId: workshop.id,
        creditLimit: lira(input.limitLira),
        paymentTermDays: POLICY.defaultPaymentTermDays,
      },
    });
    await prisma.creditLimitChange.create({
      data: {
        workshopId: workshop.id,
        oldLimit: 0,
        newLimit: lira(firstLimit),
        oldPaymentTermDays: POLICY.defaultPaymentTermDays,
        newPaymentTermDays: POLICY.defaultPaymentTermDays,
        reason: 'Initial credit limit at account opening',
        changedById: this.admin.id,
        changedAt: daysAgo(170),
      },
    });
    if (input.previousLimitLira !== undefined) {
      await prisma.creditLimitChange.create({
        data: {
          workshopId: workshop.id,
          oldLimit: lira(input.previousLimitLira),
          newLimit: lira(input.limitLira),
          oldPaymentTermDays: POLICY.defaultPaymentTermDays,
          newPaymentTermDays: POLICY.defaultPaymentTermDays,
          reason: 'Limit raised after six months of on-time payments',
          changedById: this.admin.id,
          changedAt: daysAgo(60),
        },
      });
      await this.audit(
        this.admin.id,
        'CREDIT_LIMIT_CHANGED',
        'Workshop',
        workshop.id,
        daysAgo(60),
        {
          oldLimit: lira(input.previousLimitLira),
          newLimit: lira(input.limitLira),
        },
      );
    }
    const user = await prisma.user.create({
      data: {
        email: input.user.email,
        name: input.user.name,
        role: Role.WORKSHOP,
        workshopId: workshop.id,
        passwordHash: await bcrypt.hash(DEMO_PASSWORDS.workshop, 10),
        createdAt: daysAgo(170),
      },
    });
    this.balance.set(workshop.id, 0);
    this.workshopNames.set(workshop.id, workshop.name);
    return { workshop, user };
  }

  // --- scenarios ----------------------------------------------------------

  /** Overdue invoice (30 days past due, partially paid) and a rejected order. */
  private async scenarioDemirOverdue(workshop: Workshop, user: User, part: string): Promise<void> {
    if (part === 'part1') {
      const overdue = await this.deliveredOrder(workshop, user, {
        orderedDaysAgo: 62,
        deliveredDaysAgo: 60, // due 30 days ago
        items: [
          ['CLT-KIT-001', 1],
          ['BRK-DSC-002', 2],
        ],
      });
      await this.payment(workshop, {
        amount: lira(5_000),
        receivedDaysAgo: 20,
        method: PaymentMethod.CASH,
        reference: 'Receipt 0412',
        allocations: [[overdue.id, lira(5_000)]],
      });
      await this.notification(
        user,
        NotificationType.INVOICE_OVERDUE,
        1,
        overdue.id,
        `Invoice ${overdue.number} is overdue. Please arrange payment.`,
      );
      return;
    }

    await this.deliveredOrder(workshop, user, {
      orderedDaysAgo: 21,
      deliveredDaysAgo: 20, // due in 10 days
      items: [
        ['SHK-ABS-002', 2],
        ['BRK-PAD-002', 2],
      ],
    });
    const overdueInvoice = await prisma.invoice.findFirstOrThrow({
      where: { workshopId: workshop.id },
      orderBy: { issueDate: 'asc' },
    });
    const rejected = await this.order(workshop, user, OrderStatus.REJECTED, {
      orderedDaysAgo: 3,
      decidedDaysAgo: 2,
      items: [['TIM-KIT-001', 1]],
      rejectionReason: `Invoice ${overdueInvoice.number} is overdue by 28 days (maximum allowed: ${POLICY.maxOverdueDaysBeforeHold}).`,
      failedRule: 'OverdueInvoiceRule',
    });
    await this.notification(
      user,
      NotificationType.ORDER_REJECTED,
      2,
      null,
      `Your order was rejected: ${rejected.rejectionReason}`,
    );
  }

  /** Clean account: paid invoice with a received return, advance payment, several order states. */
  private async scenarioKayaClean(workshop: Workshop, user: User, part: string): Promise<void> {
    if (part === 'part1') {
      const invoice = await this.deliveredOrder(workshop, user, {
        orderedDaysAgo: 52,
        deliveredDaysAgo: 50,
        items: [
          ['BRK-PAD-001', 4],
          ['OIL-FLT-002', 5],
        ],
      });
      await this.receivedReturn(workshop, user, invoice.id, 'BRK-PAD-001', 1, {
        requestedDaysAgo: 45,
        decidedDaysAgo: 44,
        receivedDaysAgo: 42,
        reason: 'One set ordered by mistake, box unopened',
      });
      // 6,850 - 1,450 returned = 5,400 open; this payment pays it in full.
      await this.payment(workshop, {
        amount: lira(5_400),
        receivedDaysAgo: 25,
        method: PaymentMethod.BANK_TRANSFER,
        reference: 'EFT 2025-KAYA-01',
        allocations: [[invoice.id, lira(5_400)]],
      });
      return;
    }

    const invoice = await this.deliveredOrder(workshop, user, {
      orderedDaysAgo: 11,
      deliveredDaysAgo: 10,
      items: [
        ['SPK-PLG-001', 2],
        ['BUL-H7-001', 3],
      ],
    });
    // Pays the 3,400 invoice and leaves 600 as an advance (workshop credit).
    await this.payment(workshop, {
      amount: lira(4_000),
      receivedDaysAgo: 5,
      method: PaymentMethod.BANK_TRANSFER,
      reference: 'EFT 2025-KAYA-02',
      allocations: [[invoice.id, lira(3_400)]],
    });
    await this.notification(
      user,
      NotificationType.PAYMENT_RECORDED,
      5,
      null,
      'Your payment of ₺4.000,00 was recorded. ₺600,00 was kept as credit on your account.',
    );

    await this.order(workshop, user, OrderStatus.CANCELLED, {
      orderedDaysAgo: 6,
      decidedDaysAgo: 6,
      items: [['BAT-002', 1]],
    });
    const approved = await this.order(workshop, user, OrderStatus.APPROVED, {
      orderedDaysAgo: 2,
      decidedDaysAgo: 1,
      items: [
        ['AIR-FLT-001', 5],
        ['CAB-FLT-001', 5],
      ],
    });
    await this.notification(
      user,
      NotificationType.ORDER_APPROVED,
      1,
      null,
      `Your order of ${Money.fromKurus(approved.totalAmount).format()} was approved.`,
    );
    await this.order(workshop, user, OrderStatus.PENDING_APPROVAL, {
      orderedDaysAgo: 0,
      items: [['WAT-PMP-001', 1]],
    });
  }

  /** Close to the limit: invoice due in 2 days, a pending order that exceeds the available credit. */
  private async scenarioYildizNearLimit(
    workshop: Workshop,
    user: User,
    part: string,
  ): Promise<void> {
    if (part === 'part1') {
      const big = await this.deliveredOrder(workshop, user, {
        orderedDaysAgo: 30,
        deliveredDaysAgo: 28, // due in 2 days
        items: [
          ['CLT-KIT-002', 2],
          ['TIM-KIT-002', 2],
          ['ALT-001', 1],
        ],
      });
      await this.payment(workshop, {
        amount: lira(3_000),
        receivedDaysAgo: 10,
        method: PaymentMethod.CHEQUE,
        reference: 'Cheque 778812',
        allocations: [[big.id, lira(3_000)]],
      });
      await this.notification(
        user,
        NotificationType.INVOICE_DUE_SOON,
        1,
        big.id,
        `Invoice ${big.number} is due in 3 days.`,
      );
      return;
    }

    await this.deliveredOrder(workshop, user, {
      orderedDaysAgo: 6,
      deliveredDaysAgo: 5,
      items: [
        ['OIL-FLT-001', 10],
        ['WIP-BLD-001', 2],
      ],
    });
    // Balance is now 46,450 of a 50,000 limit; this 6,800 order will fail the limit rule.
    await this.order(workshop, user, OrderStatus.PENDING_APPROVAL, {
      orderedDaysAgo: 1,
      items: [['BAT-001', 2]],
    });
  }

  // --- building blocks ----------------------------------------------------

  private lines(items: Item[]) {
    return items.map(([sku, quantity]) => {
      const product = this.productBySku.get(sku);
      if (!product) throw new Error(`Unknown SKU in seed: ${sku}`);
      return {
        productId: product.id,
        quantity,
        unitPrice: product.unitPrice,
        lineTotal: product.unitPrice * quantity,
      };
    });
  }

  /** A credit-check snapshot as it would have been stored at approval or rejection time. */
  private snapshot(workshopId: string, limit: number, orderTotal: number, failedRule?: string) {
    const exposure = this.balance.get(workshopId) ?? 0;
    const available = limit - exposure;
    const rule = (name: string) => ({ rule: name, passed: name !== failedRule });
    return {
      limit,
      exposure,
      available,
      orderTotal,
      policyVersion: POLICY.version,
      rules: [rule('AccountStatusRule'), rule('OverdueInvoiceRule'), rule('CreditLimitRule')],
    };
  }

  private async order(
    workshop: Workshop,
    user: User,
    status: OrderStatus,
    input: {
      orderedDaysAgo: number;
      decidedDaysAgo?: number;
      items: Item[];
      rejectionReason?: string;
      failedRule?: string;
    },
  ) {
    const lines = this.lines(input.items);
    const totalAmount = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const account = await prisma.creditAccount.findUniqueOrThrow({
      where: { workshopId: workshop.id },
    });
    const decided =
      status === OrderStatus.APPROVED ||
      status === OrderStatus.REJECTED ||
      status === OrderStatus.DELIVERED;
    const decidedAt = input.decidedDaysAgo !== undefined ? daysAgo(input.decidedDaysAgo) : null;

    const order = await prisma.order.create({
      data: {
        workshopId: workshop.id,
        status,
        totalAmount,
        createdById: user.id,
        createdAt: daysAgo(input.orderedDaysAgo),
        decidedById: decided ? this.staff.id : null,
        decidedAt: decided ? decidedAt : null,
        cancelledAt: status === OrderStatus.CANCELLED ? decidedAt : null,
        rejectionReason: input.rejectionReason ?? null,
        creditCheckSnapshot: decided
          ? this.snapshot(workshop.id, account.creditLimit, totalAmount, input.failedRule)
          : Prisma.DbNull,
        policyVersion: decided ? POLICY.version : null,
        lines: { create: lines },
      },
    });

    if (decided && decidedAt) {
      const action = status === OrderStatus.REJECTED ? 'ORDER_REJECTED' : 'ORDER_APPROVED';
      await this.audit(this.staff.id, action, 'Order', order.id, decidedAt, { totalAmount });
    }
    return order;
  }

  /** Order -> approval -> delivery -> invoice + INVOICE ledger entry. */
  private async deliveredOrder(
    workshop: Workshop,
    user: User,
    input: { orderedDaysAgo: number; deliveredDaysAgo: number; items: Item[] },
  ) {
    const order = await this.order(workshop, user, OrderStatus.DELIVERED, {
      orderedDaysAgo: input.orderedDaysAgo,
      decidedDaysAgo: input.orderedDaysAgo - 1,
      items: input.items,
    });
    const deliveredAt = daysAgo(input.deliveredDaysAgo);
    const account = await prisma.creditAccount.findUniqueOrThrow({
      where: { workshopId: workshop.id },
    });
    await prisma.delivery.create({
      data: {
        orderId: order.id,
        deliveredAt,
        deliveredById: this.staff.id,
        createdAt: deliveredAt,
      },
    });

    this.invoiceCounter += 1;
    const invoice = await prisma.invoice.create({
      data: {
        number: `INV-${String(this.invoiceCounter).padStart(5, '0')}`,
        orderId: order.id,
        workshopId: workshop.id,
        issueDate: deliveredAt,
        dueDate: addDays(deliveredAt, account.paymentTermDays),
        amount: order.totalAmount,
        createdById: this.staff.id,
        createdAt: deliveredAt,
        lines: { create: this.lines(input.items) },
      },
    });
    await this.ledger(
      workshop.id,
      LedgerEntryType.INVOICE,
      invoice.amount,
      LedgerReferenceType.INVOICE,
      invoice.id,
      `Invoice ${invoice.number}`,
      deliveredAt,
    );
    await this.audit(this.staff.id, 'INVOICE_ISSUED', 'Invoice', invoice.id, deliveredAt, {
      amount: invoice.amount,
    });
    return invoice;
  }

  /** Payment + allocations + PAYMENT ledger entry (negative). Allocations follow FIFO. */
  private async payment(
    workshop: Workshop,
    input: {
      amount: number;
      receivedDaysAgo: number;
      method: PaymentMethod;
      reference: string;
      allocations: [invoiceId: string, amount: number][];
    },
  ): Promise<void> {
    const receivedAt = daysAgo(input.receivedDaysAgo);
    const payment = await prisma.payment.create({
      data: {
        workshopId: workshop.id,
        amount: input.amount,
        method: input.method,
        reference: input.reference,
        receivedAt,
        recordedById: this.staff.id,
        createdAt: receivedAt,
        allocations: {
          create: input.allocations.map(([invoiceId, amount]) => ({
            invoiceId,
            amount,
            createdAt: receivedAt,
          })),
        },
      },
    });
    await this.ledger(
      workshop.id,
      LedgerEntryType.PAYMENT,
      -input.amount,
      LedgerReferenceType.PAYMENT,
      payment.id,
      `Payment (${input.reference})`,
      receivedAt,
    );
    await this.audit(this.staff.id, 'PAYMENT_RECORDED', 'Payment', payment.id, receivedAt, {
      amount: input.amount,
    });
  }

  /** A return that went REQUESTED -> APPROVED -> RECEIVED, with its credit allocation and a RETURN_CREDIT entry. */
  private async receivedReturn(
    workshop: Workshop,
    user: User,
    invoiceId: string,
    sku: string,
    quantity: number,
    input: {
      requestedDaysAgo: number;
      decidedDaysAgo: number;
      receivedDaysAgo: number;
      reason: string;
    },
  ): Promise<void> {
    const product = this.productBySku.get(sku)!;
    const invoiceLine = await prisma.invoiceLine.findFirstOrThrow({
      where: { invoiceId, productId: product.id },
    });
    const amount = invoiceLine.unitPrice * quantity;
    const receivedAt = daysAgo(input.receivedDaysAgo);
    const ret = await prisma.return.create({
      data: {
        invoiceId,
        workshopId: workshop.id,
        status: ReturnStatus.RECEIVED,
        reason: input.reason,
        requestedById: user.id,
        createdAt: daysAgo(input.requestedDaysAgo),
        decidedById: this.staff.id,
        decidedAt: daysAgo(input.decidedDaysAgo),
        receivedById: this.staff.id,
        receivedAt,
        lines: { create: [{ invoiceLineId: invoiceLine.id, quantity, amount }] },
        // The invoice is still open, so the whole credit goes to it (see ReturnService.receive).
        allocations: { create: [{ invoiceId, amount, createdAt: receivedAt }] },
      },
    });
    await this.ledger(
      workshop.id,
      LedgerEntryType.RETURN_CREDIT,
      -amount,
      LedgerReferenceType.RETURN,
      ret.id,
      `Return credit (${quantity} x ${sku})`,
      receivedAt,
    );
    await this.audit(this.staff.id, 'RETURN_RECEIVED', 'Return', ret.id, receivedAt, { amount });
  }

  private async ledger(
    workshopId: string,
    type: LedgerEntryType,
    amount: number,
    referenceType: LedgerReferenceType,
    referenceId: string,
    description: string,
    createdAt: Date,
  ): Promise<void> {
    await prisma.ledgerEntry.create({
      data: {
        workshopId,
        type,
        amount,
        referenceType,
        referenceId,
        description,
        createdById: this.staff.id,
        createdAt,
      },
    });
    this.balance.set(workshopId, (this.balance.get(workshopId) ?? 0) + amount);
  }

  private async notification(
    user: User,
    type: NotificationType,
    createdDaysAgo: number,
    relatedInvoiceId: string | null,
    message: string,
  ): Promise<void> {
    await prisma.notification.create({
      data: {
        userId: user.id,
        type,
        message,
        relatedInvoiceId,
        createdAt: daysAgo(createdDaysAgo),
      },
    });
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    createdAt: Date,
    data: Prisma.InputJsonValue,
  ): Promise<void> {
    await prisma.auditLog.create({
      data: { actorId, action, entityType, entityId, createdAt, data },
    });
  }

  private printSummary(): void {
    console.log('Seed completed. Ledger balances (TRY):');
    for (const [workshopId, kurus] of this.balance) {
      console.log(`  ${this.workshopNames.get(workshopId)}: ${(kurus / 100).toFixed(2)}`);
    }
    console.log(
      'Demo users: admin@ajil.local, staff@ajil.local, yildiz@ajil.local, demir@ajil.local, kaya@ajil.local',
    );
  }
}

new DemoSeeder()
  .run()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
