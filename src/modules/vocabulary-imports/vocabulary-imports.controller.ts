import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApiEnvelope,
  RawResponse,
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
  ErrorReportQueryDto,
  ImportListQueryDto,
  ImportRowsQueryDto,
  SaveMappingDto,
  UploadImportDto,
} from './dto/import.dto.js';
import { VocabularyImportConfirmService } from './vocabulary-import-confirm.service.js';
import {
  VocabularyImportsService,
  type UploadedFileLike,
} from './vocabulary-imports.service.js';
import { VocabularyTemplatesService } from './vocabulary-templates.service.js';

const object = { type: 'object' } as const;

/** Binary downloads bypass the JSON envelope; failures still use the standard error format. */
@ApiTags('Vocabulary Imports')
@ApiBearerAuth()
@Controller('admin/vocabulary/templates')
export class VocabularyTemplatesController {
  constructor(private readonly templates: VocabularyTemplatesService) {}

  @Get('csv')
  @RawResponse()
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @ApiOperation({
    summary: 'Download the CSV import template',
    description:
      'UTF-8 with BOM (Excel-safe Vietnamese), stable snake_case headers and sample rows.',
  })
  @ApiProduces('text/csv')
  @ApiOkResponse({
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  csv(): StreamableFile {
    return new StreamableFile(this.templates.csv(), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="vocabulary-import-template.csv"',
    });
  }

  @Get('xlsx')
  @RawResponse()
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @ApiOperation({
    summary: 'Download the XLSX import template',
    description:
      'Three sheets: Instructions (Vietnamese), Vocabulary (headers + samples + dropdowns) and Allowed Values (including the current active categories).',
  })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  async xlsx(): Promise<StreamableFile> {
    return new StreamableFile(await this.templates.xlsx(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="vocabulary-import-template.xlsx"',
    });
  }
}

@ApiTags('Vocabulary Imports')
@ApiBearerAuth()
@Controller('admin/vocabulary-imports')
export class VocabularyImportsController {
  constructor(
    private readonly imports: VocabularyImportsService,
    private readonly confirmation: VocabularyImportConfirmService,
  ) {}

  @Post('uploads')
  @HttpCode(201)
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @UseInterceptors(FileInterceptor('file'))
  @SuccessResponse(
    'IMPORT_UPLOADED',
    'Tải tệp lên thành công. Chưa có dữ liệu nào được nhập.',
  )
  @ApiOperation({
    summary: 'Step 1 – upload a CSV/XLSX and create a staging batch',
    description:
      'multipart/form-data, field `file` (optional `sheet`). Limits (configurable): 5 MB, 2,000 data rows. The file type is verified from its content. Nothing is imported at this step; the staging batch expires after IMPORT_STAGING_TTL_SECONDS.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        sheet: { type: 'string' },
      },
    },
  })
  @ApiEnvelope(object, 201)
  upload(
    @CurrentUser() actor: Principal,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() body: UploadImportDto,
  ) {
    return this.imports.upload(actor, file, body.sheet);
  }

  @Get()
  @RequirePermissions(Permission.IMPORTS_READ)
  @SuccessResponse('IMPORTS_FETCHED', 'Lấy lịch sử nhập dữ liệu thành công.')
  @ApiOperation({ summary: 'Import history' })
  @ApiEnvelope({ type: 'array', items: object }, 200, true)
  list(@Query() query: ImportListQueryDto) {
    return this.imports.list(query);
  }

  @Put(':id/mapping')
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @SuccessResponse('IMPORT_MAPPING_SAVED', 'Lưu ánh xạ cột thành công.')
  @ApiOperation({
    summary: 'Step 2 – save the column mapping',
    description:
      'target → source header. Required targets: word, ipa_us, part_of_speech, meaning_vi, example_en, example_vi. Re-mapping resets validation.',
  })
  @ApiEnvelope(object)
  mapping(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Body() input: SaveMappingDto,
  ) {
    return this.imports.saveMapping(actor, id, input);
  }

  @Post(':id/validate')
  @HttpCode(200)
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @SuccessResponse('IMPORT_VALIDATED', 'Kiểm tra dữ liệu thành công.')
  @ApiOperation({
    summary: 'Step 3 – validate the staged rows (no vocabulary is written)',
    description:
      'Validates every row, groups Entry/Sense/Example, detects duplicates and conflicts, and stores the findings.',
  })
  @ApiEnvelope(object)
  validate(@CurrentUser() actor: Principal, @UuidParam() id: string) {
    return this.imports.validate(actor, id);
  }

  @Get(':id/preview')
  @RequirePermissions(Permission.IMPORTS_READ)
  @SuccessResponse('IMPORT_PREVIEW_FETCHED', 'Lấy bản xem trước thành công.')
  @ApiOperation({
    summary: 'Preview grouped data and paginated rows (read-only)',
    description:
      'Counts: totalRows/validRows/invalidRows/duplicateRows/conflictRows are ROW counts; newEntries/newSenses/newExamples are ENTITY counts.',
  })
  @ApiEnvelope(object, 200, true)
  preview(@UuidParam() id: string, @Query() query: ImportRowsQueryDto) {
    return this.imports.preview(id, query);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermissions(Permission.IMPORTS_CREATE)
  @SuccessResponse('IMPORT_CONFIRMED', 'Nhập dữ liệu hoàn tất.')
  @ApiOperation({
    summary: 'Step 4 – confirm and import (idempotent)',
    description:
      'Re-validates against the current catalog, then creates new entries/senses/examples and appends new examples to existing senses. Never overwrites existing content. Confirming a finished batch again returns the stored result and writes nothing.',
  })
  @ApiEnvelope(object)
  confirm(
    @CurrentUser() actor: Principal,
    @UuidParam() id: string,
    @Meta() meta: RequestMeta,
  ) {
    return this.confirmation.confirm(actor, id, meta);
  }

  @Get(':id/rows')
  @RequirePermissions(Permission.IMPORTS_READ)
  @SuccessResponse('IMPORT_ROWS_FETCHED', 'Lấy kết quả từng dòng thành công.')
  @ApiOperation({
    summary: 'Row-level validation and import results (paginated)',
  })
  @ApiEnvelope({ type: 'array', items: object }, 200, true)
  rows(@UuidParam() id: string, @Query() query: ImportRowsQueryDto) {
    return this.imports.rows(id, query);
  }

  @Get(':id/error-report')
  @RawResponse()
  @RequirePermissions(Permission.IMPORTS_READ)
  @ApiOperation({
    summary: 'Download the validation/error report (CSV default, or XLSX)',
    description:
      'Columns: row_number, word, field, original_value, error_code, error_message, suggested_correction.',
  })
  @ApiProduces(
    'text/csv',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  @ApiOkResponse({
    content: { 'text/csv': { schema: { type: 'string', format: 'binary' } } },
  })
  async errorReport(
    @UuidParam() id: string,
    @Query() query: ErrorReportQueryDto,
  ): Promise<StreamableFile> {
    const report = await this.imports.errorReport(id, query);
    return new StreamableFile(report.buffer, {
      type: report.type,
      disposition: `attachment; filename="${report.fileName}"`,
    });
  }

  @Get(':id')
  @RequirePermissions(Permission.IMPORTS_READ)
  @SuccessResponse('IMPORT_FETCHED', 'Lấy chi tiết lô nhập dữ liệu thành công.')
  @ApiOperation({
    summary: 'Batch details (mapping, validation, result, timestamps)',
  })
  @ApiEnvelope(object)
  get(@UuidParam() id: string) {
    return this.imports.get(id);
  }
}
