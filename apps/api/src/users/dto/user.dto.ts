import { Transform } from 'class-transformer';
import { IsEmail, IsInt, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** The login of a new user. bcrypt only reads the first 72 bytes, hence the maximum. */
class NewLoginFields {
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @Length(2, 200)
  name: string;

  @IsString()
  @Length(8, 72)
  password: string;
}

export class CreateStaffDto extends NewLoginFields {}

/** A new workshop, its credit account and its first login user, created together. */
export class CreateWorkshopDto {
  @Transform(trim)
  @IsString()
  @Length(2, 200)
  workshopName: string;

  /** Turkish tax number (10 digits) or national id number (11 digits). */
  @Transform(trim)
  @Matches(/^\d{10,11}$/, { message: 'taxNumber must be 10 or 11 digits' })
  taxNumber: string;

  @Transform(trim)
  @IsString()
  @Length(3, 30)
  phone: string;

  @Transform(trim)
  @IsString()
  @Length(3, 300)
  address: string;

  /** Integer kuruş. 0 is allowed (no credit yet). */
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  creditLimit: number;

  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @Length(2, 200)
  userName: string;

  @IsString()
  @Length(8, 72)
  password: string;
}
