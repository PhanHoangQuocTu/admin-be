import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  VocabularyEntry,
  VocabularyExample,
  VocabularySense,
  VocabularySenseCategory,
} from '../../database/entities/vocabulary.entities.js';
import { AuditModule } from '../audit/audit.module.js';
import { VocabularyCategoriesModule } from '../vocabulary-categories/vocabulary-categories.module.js';
import { VocabularyController } from './vocabulary.controller.js';
import { VocabularyQueries } from './vocabulary.queries.js';
import { VocabularyService } from './vocabulary.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VocabularyEntry,
      VocabularySense,
      VocabularyExample,
      VocabularySenseCategory,
    ]),
    AuditModule,
    VocabularyCategoriesModule,
  ],
  controllers: [VocabularyController],
  providers: [VocabularyService, VocabularyQueries],
  exports: [VocabularyService, VocabularyQueries],
})
export class VocabularyModule {}
