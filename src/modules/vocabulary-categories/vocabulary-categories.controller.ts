import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  ApiEnvelope,
  SuccessResponse,
} from '../../common/http/api-contract.js';
import { Meta, type RequestMeta } from '../../common/http/request-meta.js';
import { UuidParam } from '../../common/http/validation.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../authorization/auth.decorators.js';
import type { Principal } from '../authorization/auth.decorators.js';
import { Permission } from '../authorization/permissions.js';
import {
  CategoriesQueryDto,
  CategoryResponseDto,
  ChangeCategoryStatusDto,
  CreateCategoryDto,
  RestoreCategoryDto,
  UpdateCategoryDto,
} from './dto/category.dto.js';
import { VocabularyCategoriesService } from './vocabulary-categories.service.js';

const envelope = { allOf: [{ $ref: getSchemaPath(CategoryResponseDto) }] };

/**
 * Registered before the Vocabulary module so `/admin/vocabulary/categories` is never
 * captured by `GET /admin/vocabulary/:id`.
 */
@ApiTags('Vocabulary Categories')
@ApiExtraModels(CategoryResponseDto)
@ApiBearerAuth()
@Controller('admin/vocabulary/categories')
export class VocabularyCategoriesController {
  constructor(private readonly categories: VocabularyCategoriesService) {}

  @Get()
  @RequirePermissions(Permission.CATEGORIES_READ)
  @SuccessResponse('CATEGORIES_FETCHED', 'Lấy danh sách chủ đề thành công.')
  @ApiOperation({
    summary: 'List categories with usage counts',
    description:
      'senseCount = non-archived Senses (of non-archived Entries) in the category; entryCount = distinct such Entries. Archived categories are excluded unless status=ARCHIVED.',
  })
  @ApiEnvelope(
    { type: 'array', items: { $ref: getSchemaPath(CategoryResponseDto) } },
    200,
    true,
  )
  list(@Query() query: CategoriesQueryDto) {
    return this.categories.list(query);
  }

  @Post()
  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @SuccessResponse('CATEGORY_CREATED', 'Tạo chủ đề thành công.')
  @ApiOperation({ summary: 'Create a category (slug generated when omitted)' })
  @ApiEnvelope(envelope, 201)
  create(
    @CurrentUser() actor: Principal,
    @Body() input: CreateCategoryDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.categories.create(actor, input, meta);
  }

  @Get(':id')
  @RequirePermissions(Permission.CATEGORIES_READ)
  @SuccessResponse('CATEGORY_FETCHED', 'Lấy thông tin chủ đề thành công.')
  @ApiOperation({ summary: 'Category details with usage counts' })
  @ApiEnvelope(envelope)
  get(@UuidParam() id: string) {
    return this.categories.get(id);
  }

  @Patch(':id')
  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @SuccessResponse('CATEGORY_UPDATED', 'Cập nhật chủ đề thành công.')
  @ApiOperation({
    summary: 'Update name, slug, description or order',
    description:
      'Renaming keeps the id, so existing sense links are unaffected.',
  })
  @ApiEnvelope(envelope)
  update(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: UpdateCategoryDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.categories.update(actor, id, input, meta);
  }

  @Patch(':id/status')
  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @SuccessResponse(
    'CATEGORY_STATUS_CHANGED',
    'Cập nhật trạng thái chủ đề thành công.',
  )
  @ApiOperation({
    summary: 'Activate or deactivate a category',
    description:
      'Inactive categories cannot receive new sense associations; existing links remain.',
  })
  @ApiEnvelope(envelope)
  changeStatus(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: ChangeCategoryStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.categories.changeStatus(actor, id, input, meta);
  }

  @Delete(':id')
  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @SuccessResponse('CATEGORY_ARCHIVED', 'Lưu trữ chủ đề thành công.')
  @ApiOperation({
    summary: 'Archive a category (soft delete)',
    description: 'Referenced vocabulary and links are preserved.',
  })
  @ApiEnvelope(envelope)
  archive(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Meta() meta: RequestMeta,
  ) {
    return this.categories.archive(actor, id, meta);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions(Permission.CATEGORIES_MANAGE)
  @SuccessResponse('CATEGORY_RESTORED', 'Khôi phục chủ đề thành công.')
  @ApiOperation({ summary: 'Restore an archived category' })
  @ApiEnvelope(envelope)
  restore(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: RestoreCategoryDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.categories.restore(actor, id, input, meta);
  }
}
