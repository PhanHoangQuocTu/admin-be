import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/** Durable login-attempt log powering brute-force throttling (no Redis). */
@Entity('auth_login_attempts')
@Index('auth_login_attempts_account_ip_idx', [
  'normalizedEmail',
  'ipAddress',
  'createdAt',
])
@Index('auth_login_attempts_ip_idx', ['ipAddress', 'createdAt'])
@Index('auth_login_attempts_created_idx', ['createdAt'])
export class LoginAttempt {
  @PrimaryColumn('uuid') id!: string;
  @Column({ name: 'normalized_email', type: 'varchar', length: 254 })
  normalizedEmail!: string;
  @Column({ name: 'ip_address', type: 'varchar', length: 64 })
  ipAddress!: string;
  @Column({ type: 'boolean' }) succeeded!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
