import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** 10 million TRY in kuruş: a sanity limit for a spare part. */
const MAX_PRICE = 1_000_000_000;

export class ProductQueryDto {
  @IsOptional()
  @IsString()
  @Length(0, 100)
  @Transform(trim)
  text?: string;

  @IsOptional()
  @IsString()
  @Length(0, 60)
  @Transform(trim)
  brand?: string;
}

export class CreateProductDto {
  @IsString()
  @Length(1, 40)
  @Transform(trim)
  sku: string;

  @IsString()
  @Length(1, 120)
  @Transform(trim)
  name: string;

  @IsString()
  @Length(1, 60)
  @Transform(trim)
  brand: string;

  @IsString()
  @Length(1, 200)
  @Transform(trim)
  compatibility: string;

  /** Price in kuruş (integer), e.g. 12550 = 125.50 TRY. */
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  unitPrice: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

/** Every field is optional; only the sent fields change. The SKU cannot change. */
export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @Length(1, 120)
  @Transform(trim)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  @Transform(trim)
  brand?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Transform(trim)
  compatibility?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  unitPrice?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
