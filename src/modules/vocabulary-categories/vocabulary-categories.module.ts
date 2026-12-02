import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VocabularyCategory } from '../../database/entities/vocabulary.entities.js';
import { AuditModule } from '../audit/audit.module.js';
import { VocabularyCategoriesController } from './vocabulary-categories.controller.js';
import { VocabularyCategoriesService } from './vocabulary-categories.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([VocabularyCategory]), AuditModule],
  controllers: [VocabularyCategoriesController],
  providers: [VocabularyCategoriesService],
  exports: [VocabularyCategoriesService],
})
export class VocabularyCategoriesModule {}
