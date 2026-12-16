import { IsOptional, IsUUID } from 'class-validator';

export class StatementQueryDto {
  /** Required for supplier users; workshop users always get their own statement. */
  @IsOptional()
  @IsUUID()
  workshopId?: string;
}
