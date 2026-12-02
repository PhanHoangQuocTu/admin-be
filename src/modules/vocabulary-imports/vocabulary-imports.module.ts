import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RuntimeConfig } from '../../config/runtime-config.js';
import { User } from '../../database/entities/user.entity.js';
import {
  VocabularyImportBatch,
  VocabularyImportRow,
} from '../../database/entities/vocabulary-import.entities.js';
import { AuditModule } from '../audit/audit.module.js';
import { VocabularyCategoriesModule } from '../vocabulary-categories/vocabulary-categories.module.js';
import { ImportMaintenanceService } from './import-maintenance.service.js';
import { VocabularyImportConfirmService } from './vocabulary-import-confirm.service.js';
import {
  VocabularyImportsController,
  VocabularyTemplatesController,
} from './vocabulary-imports.controller.js';
import { VocabularyImportsService } from './vocabulary-imports.service.js';
import { VocabularyTemplatesService } from './vocabulary-templates.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VocabularyImportBatch,
      VocabularyImportRow,
      User,
    ]),
    AuditModule,
    VocabularyCategoriesModule,
    // Memory storage (multer default): the upload never touches the file system and is
    // bounded by the configured size, a single file and a handful of form fields.
    MulterModule.registerAsync({
      inject: [RuntimeConfig],
      useFactory: (config: RuntimeConfig) => ({
        limits: {
          fileSize: config.env.IMPORT_MAX_FILE_SIZE_BYTES,
          files: 1,
          fields: 5,
          parts: 6,
        },
      }),
    }),
  ],
  controllers: [VocabularyTemplatesController, VocabularyImportsController],
  providers: [
    VocabularyImportsService,
    VocabularyImportConfirmService,
    VocabularyTemplatesService,
    ImportMaintenanceService,
  ],
})
export class VocabularyImportsModule {}
