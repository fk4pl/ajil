import { Controller, Get, Query } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { StatementQueryDto } from './dto/statement.dto';
import { LedgerService, type StatementView } from './ledger.service';

/** HTTP only. The ledger has no write endpoints: entries come from business actions. */
@Controller('ledger')
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('statement')
  statement(
    @CurrentUser() user: AuthUser,
    @Query() query: StatementQueryDto,
  ): Promise<StatementView> {
    return this.ledger.statement(user, query.workshopId);
  }
}
