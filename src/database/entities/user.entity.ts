import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { RecordStatus, Role } from './enums.js';

export { Role, RecordStatus };

@Entity('users')
@Unique('users_normalized_email_unique', ['normalizedEmail'])
@Check(
  'users_normalized_email_lower',
  'normalized_email = lower(btrim(normalized_email))',
)
@Check('users_role_valid', "role IN ('SUPER_ADMIN', 'ADMIN', 'LEARNER')")
@Check('users_status_valid', "status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')")
@Index('users_role_idx', ['role'])
@Index('users_status_idx', ['status'])
@Index('users_created_at_idx', ['createdAt'])
export class User {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'full_name', type: 'varchar', length: 150 })
  fullName!: string;
  /** Display email as typed (trimmed); uniqueness uses `normalizedEmail`. */
  @Column({ type: 'varchar', length: 254 }) email!: string;
  @Column({ name: 'normalized_email', type: 'varchar', length: 254 })
  normalizedEmail!: string;
  /** Null for credential-less learner records; null is never a valid credential. */
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  passwordHash!: string | null;
  @Column({ type: 'varchar', length: 20, default: Role.LEARNER }) role!: Role;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE })
  status!: RecordStatus;
  @Column({ name: 'must_change_password', type: 'boolean', default: false })
  mustChangePassword!: boolean;
  /** Bumped on password/role/status change and logout-all to invalidate access tokens. */
  @Column({ name: 'auth_version', type: 'integer', default: 0 })
  authVersion!: number;
  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;
  @Column({ name: 'last_active_at', type: 'timestamptz', nullable: true })
  lastActiveAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt!: Date | null;
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null;
}
