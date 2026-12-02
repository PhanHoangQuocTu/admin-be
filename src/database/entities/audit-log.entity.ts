import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/** Append-only audit trail; the application exposes no update/delete path. */
@Entity('audit_logs')
@Index('audit_logs_created_idx', ['createdAt'])
@Index('audit_logs_actor_idx', ['actorId', 'createdAt'])
@Index('audit_logs_target_idx', ['targetType', 'targetId'])
@Index('audit_logs_action_idx', ['action'])
@Index('audit_logs_bulk_ids_idx', { synchronize: false })
export class AuditLog {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId!: string | null;
  @Column({ type: 'varchar', length: 64 }) action!: string;
  @Column({ name: 'target_type', type: 'varchar', length: 64 })
  targetType!: string;
  @Column({ name: 'target_id', type: 'varchar', length: 64, nullable: true })
  targetId!: string | null;
  @Column({ name: 'request_id', type: 'varchar', length: 64, nullable: true })
  requestId!: string | null;
  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress!: string | null;
  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent!: string | null;
  @Column({ type: 'jsonb', nullable: true })
  metadata!: object | null;
  @Column({ name: 'before_value', type: 'jsonb', nullable: true })
  beforeValue!: object | null;
  @Column({ name: 'after_value', type: 'jsonb', nullable: true })
  afterValue!: object | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
