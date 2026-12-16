import { PaymentMethod } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class RecordPaymentDto {
  @IsUUID()
  workshopId: string;

  /** Integer kuruş, at least 0.01 TRY. The upper bound keeps it a safe 32-bit Int. */
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  amount: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  /** Bank transfer number, cheque number, receipt number, ... */
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(0, 100)
  reference?: string;

  /** When the money was received; defaults to now. Must not be in the future. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  receivedAt?: Date;
}

export class PaymentQueryDto {
  /** Only used by supplier users; workshop users always get their own payments. */
  @IsOptional()
  @IsUUID()
  workshopId?: string;
}
