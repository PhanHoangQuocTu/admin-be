import { Injectable } from '@nestjs/common';
import { IMPORT_COLUMNS } from './import-columns.js';
import { VocabularyCategoriesService } from '../vocabulary-categories/vocabulary-categories.service.js';
import { toCsv } from './spreadsheet-safety.js';
import { SAMPLE_TEMPLATE_ROWS, buildTemplateWorkbook } from './workbook.js';

/** CSV/XLSX import templates built from the same column catalog (spec §21). */
@Injectable()
export class VocabularyTemplatesService {
  constructor(private readonly categories: VocabularyCategoriesService) {}

  csv(): Buffer {
    return toCsv([IMPORT_COLUMNS, ...SAMPLE_TEMPLATE_ROWS]);
  }

  async xlsx(): Promise<Buffer> {
    return buildTemplateWorkbook(await this.categories.listActive());
  }
}
