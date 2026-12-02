import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../../database/entities/audit-log.entity.js';
import { AuditService } from './audit.service.js';
import { AuditHistoryController } from './audit-history.controller.js';
import { AuditHistoryRepository } from './audit-history.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  controllers: [AuditHistoryController],
  providers: [AuditService, AuditHistoryRepository],
  exports: [AuditService],
})
export class AuditModule {}
