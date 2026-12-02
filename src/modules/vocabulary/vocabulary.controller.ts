import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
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
  BulkVocabularyResultDto,
  BulkVocabularyStatusDto,
  ChangeVocabularyStatusDto,
  CreateVocabularyDto,
  RestoreVocabularyDto,
  UpdateVocabularyDto,
  VocabularyDetailDto,
  VocabularyQueryDto,
  VocabularySummaryDto,
} from './dto/vocabulary.dto.js';
import { VocabularyService } from './vocabulary.service.js';

const detail = { allOf: [{ $ref: getSchemaPath(VocabularyDetailDto) }] };

/**
 * Static segments (`options`, `bulk-status`) are declared before `:id`. The Categories
 * and Templates controllers are registered by modules imported before this one, so
 * `/admin/vocabulary/categories` and `/admin/vocabulary/templates/*` never reach `:id`.
 */
@ApiTags('Vocabulary')
@ApiExtraModels(
  VocabularyDetailDto,
  VocabularySummaryDto,
  BulkVocabularyResultDto,
)
@ApiBearerAuth()
@Controller('admin/vocabulary')
export class VocabularyController {
  constructor(private readonly vocabulary: VocabularyService) {}

  @Get()
  @RequirePermissions(Permission.VOCABULARY_READ)
  @SuccessResponse('VOCABULARY_FETCHED', 'Lấy danh sách từ vựng thành công.')
  @ApiOperation({
    summary: 'List vocabulary entries (summary rows)',
    description:
      'Search matches the English word or a Vietnamese meaning. partOfSpeech, categoryIds and cefrLevels must hold on the SAME active Sense. Archived entries are excluded unless status=ARCHIVED.',
  })
  @ApiEnvelope(
    { type: 'array', items: { $ref: getSchemaPath(VocabularySummaryDto) } },
    200,
    true,
  )
  list(@Query() query: VocabularyQueryDto) {
    return this.vocabulary.list(query);
  }

  @Post()
  @RequirePermissions(Permission.VOCABULARY_CREATE)
  @SuccessResponse('VOCABULARY_CREATED', 'Tạo từ vựng thành công.')
  @ApiOperation({
    summary: 'Create an entry with its senses and examples (atomic)',
    description:
      'At least one sense; every sense needs at least one example. Duplicate words (including archived) are rejected with 409.',
  })
  @ApiEnvelope(detail, 201)
  create(
    @CurrentUser() actor: Principal,
    @Body() input: CreateVocabularyDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.create(actor, input, meta);
  }

  @Get('options')
  @RequirePermissions(Permission.VOCABULARY_READ)
  @SuccessResponse(
    'VOCABULARY_OPTIONS_FETCHED',
    'Lấy danh mục lựa chọn thành công.',
  )
  @ApiOperation({
    summary: 'Form/filter metadata',
    description:
      'Parts of speech and CEFR levels with labels, status values and assignable (active) categories. cefrFilterOptions adds UNASSIGNED for filtering.',
  })
  @ApiEnvelope({ type: 'object' })
  options() {
    return this.vocabulary.options();
  }

  @Post('bulk-status')
  @HttpCode(200)
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @SuccessResponse(
    'VOCABULARY_BULK_STATUS_UPDATED',
    'Cập nhật trạng thái hàng loạt thành công.',
  )
  @ApiOperation({ summary: 'Bulk ACTIVE/INACTIVE (all-or-nothing, max 100)' })
  @ApiEnvelope({ allOf: [{ $ref: getSchemaPath(BulkVocabularyResultDto) }] })
  bulkStatus(
    @CurrentUser() actor: Principal,
    @Body() input: BulkVocabularyStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.bulkStatus(actor, input, meta);
  }

  @Get(':id')
  @RequirePermissions(Permission.VOCABULARY_READ)
  @SuccessResponse('VOCABULARY_FETCHED', 'Lấy thông tin từ vựng thành công.')
  @ApiOperation({
    summary: 'Entry details with all active senses and examples',
  })
  @ApiEnvelope(detail)
  get(@UuidParam() id: string) {
    return this.vocabulary.get(id);
  }

  @Put(':id')
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @SuccessResponse('VOCABULARY_UPDATED', 'Cập nhật từ vựng thành công.')
  @ApiOperation({
    summary: 'Update the whole aggregate (optimistic concurrency)',
    description:
      'Send the `version` you read. Persisted senses/examples keep their ids; include `id` for them and omit it for new ones. Persisted children missing from the payload must be listed in removedSenseIds / removedExampleIds (soft removal) — otherwise the request is rejected, so partial payloads never delete data. Stale version → 409 RESOURCE_VERSION_CONFLICT.',
  })
  @ApiEnvelope(detail)
  update(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: UpdateVocabularyDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.update(actor, id, input, meta);
  }

  @Patch(':id/status')
  @RequirePermissions(Permission.VOCABULARY_UPDATE)
  @SuccessResponse(
    'VOCABULARY_STATUS_CHANGED',
    'Cập nhật trạng thái từ vựng thành công.',
  )
  @ApiOperation({ summary: 'Activate or deactivate an entry' })
  @ApiEnvelope(detail)
  changeStatus(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: ChangeVocabularyStatusDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.changeStatus(actor, id, input, meta);
  }

  @Delete(':id')
  @RequirePermissions(Permission.VOCABULARY_ARCHIVE)
  @SuccessResponse('VOCABULARY_ARCHIVED', 'Lưu trữ từ vựng thành công.')
  @ApiOperation({
    summary: 'Archive an entry (soft delete)',
    description: 'Senses, examples and category links are preserved.',
  })
  @ApiEnvelope(detail)
  archive(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.archive(actor, id, meta);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions(Permission.VOCABULARY_ARCHIVE)
  @SuccessResponse('VOCABULARY_RESTORED', 'Khôi phục từ vựng thành công.')
  @ApiOperation({ summary: 'Restore an archived entry' })
  @ApiEnvelope(detail)
  restore(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: RestoreVocabularyDto,
    @Meta() meta: RequestMeta,
  ) {
    return this.vocabulary.restore(actor, id, input, meta);
  }
}
