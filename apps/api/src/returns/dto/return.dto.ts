import { ReturnStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ReturnLineDto {
  @IsUUID()
  invoiceLineId: string;

  @IsInt()
  @Min(1)
  @Max(10_000)
  quantity: number;
}

export class RequestReturnDto {
  @IsUUID()
  invoiceId: string;

  @IsString()
  @Transform(trim)
  @Length(3, 500)
  reason: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  lines: ReturnLineDto[];
}

export class RejectReturnDto {
  @IsString()
  @Transform(trim)
  @Length(3, 500)
  reason: string;
}

export class ReturnQueryDto {
  @IsOptional()
  @IsEnum(ReturnStatus)
  status?: ReturnStatus;

  /** Only used by supplier users; workshop users always get their own returns. */
  @IsOptional()
  @IsUUID()
  workshopId?: string;
}
