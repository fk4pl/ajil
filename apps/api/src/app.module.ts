import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './common/config/env.validation';
import { CatalogModule } from './catalog/catalog.module';
import { CreditModule } from './credit/credit.module';
import { InvoicingModule } from './invoicing/invoicing.module';
import { LedgerModule } from './ledger/ledger.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './reports/reports.module';
import { ReturnsModule } from './returns/returns.module';
import { UsersModule } from './users/users.module';
import { AuditModule } from './shared/audit/audit.module';

@Module({
  imports: [
    // Infrastructure
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    // Rate limiting is applied only where @UseGuards(ThrottlerGuard) is used (login).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    PrismaModule,
    AuditModule,
    // Business modules
    AuthModule,
    CatalogModule,
    OrdersModule,
    CreditModule,
    InvoicingModule,
    LedgerModule,
    PaymentsModule,
    ReturnsModule,
    NotificationsModule,
    ReportsModule,
    UsersModule,
  ],
})
export class AppModule {}
