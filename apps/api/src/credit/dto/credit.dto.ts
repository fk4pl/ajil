import { Transform, Type } from 'class-transformer';
import { IsDate, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreatePolicyVersionDto {
  @IsInt()
  @Min(0)
  @Max(365)
  defaultPaymentTermDays: number;

  @IsInt()
  @Min(0)
  @Max(365)
  maxOverdueDaysBeforeHold: number;

  @IsInt()
  @Min(0)
  @Max(60)
  dueSoonReminderDays: number;

  /** When the version takes effect; defaults to now. Must not be in the past. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  effectiveFrom?: Date;
}

export class ChangeCreditLimitDto {
  /** Integer kuruş. 0 is allowed (no credit); the upper bound keeps it a safe 32-bit Int. */
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  newLimit: number;

  /** Why the limit changed; kept in the limit history. */
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(3, 500)
  reason: string;
}
