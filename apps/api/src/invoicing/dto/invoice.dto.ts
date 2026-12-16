import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { InvoiceStatus } from '../domain/invoice';

export class InvoiceQueryDto {
  /** Derived status; filtered after the status is calculated. */
  @IsOptional()
  @IsIn(Object.values(InvoiceStatus))
  status?: InvoiceStatus;

  /** Only used by supplier users; workshop users always get their own invoices. */
  @IsOptional()
  @IsUUID()
  workshopId?: string;
}
