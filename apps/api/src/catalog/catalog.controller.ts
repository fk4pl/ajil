import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Role, type Product } from '@prisma/client';
import type { AuthUser } from '../common/auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CatalogService } from './catalog.service';
import { CreateProductDto, ProductQueryDto, UpdateProductDto } from './dto/product.dto';

/** Any logged-in user may browse; only supplier users may change products. */
@Controller('catalog/products')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  search(@CurrentUser() user: AuthUser, @Query() query: ProductQueryDto): Promise<Product[]> {
    return this.catalog.search(user, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<Product> {
    return this.catalog.get(user, id);
  }

  @Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto): Promise<Product> {
    return this.catalog.create(user, dto);
  }

  @Roles(Role.SUPPLIER_ADMIN, Role.SUPPLIER_STAFF)
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<Product> {
    return this.catalog.update(user, id, dto);
  }
}
