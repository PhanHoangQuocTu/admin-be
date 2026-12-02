import { AuditService, sanitizeAudit } from './audit.service.js';

describe('audit sanitization', () => {
  it('strips credentials at any depth and keeps benign metadata', () => {
    const cleaned = sanitizeAudit({
      reason: 'Assigned',
      password: 'secret',
      nested: {
        passwordHash: 'x',
        accessToken: 'y',
        ok: 1,
        deeper: [{ refresh_token: 'z', keep: 'me' }],
      },
      Authorization: 'Bearer abc',
      cookie: 'a=b',
      newPassword: 'p',
      when: new Date('2026-11-03T10:00:00.000Z'),
    });
    expect(cleaned).toEqual({
      reason: 'Assigned',
      nested: { ok: 1, deeper: [{ keep: 'me' }] },
      when: '2026-11-03T10:00:00.000Z',
    });
  });

  it('passes primitives through unchanged', () => {
    expect(sanitizeAudit('text')).toBe('text');
    expect(sanitizeAudit(5)).toBe(5);
    expect(sanitizeAudit(null)).toBeNull();
  });
});

describe('AuditService.record', () => {
  it('persists a sanitized append-only row, using the transaction manager when given', async () => {
    const insert = vi.fn().mockResolvedValue(undefined);
    const managerInsert = vi.fn().mockResolvedValue(undefined);
    const service = new AuditService({ insert } as never);
    const entry = {
      actorId: 'actor',
      action: 'USER_UPDATED' as const,
      targetType: 'USER',
      targetId: 'target',
      meta: { requestId: 'req-1', ipAddress: '10.0.0.1', userAgent: 'jest' },
      before: { fullName: 'A', passwordHash: 'x' },
      after: { fullName: 'B' },
    };
    await service.record(entry);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'actor',
        action: 'USER_UPDATED',
        requestId: 'req-1',
        ipAddress: '10.0.0.1',
        beforeValue: { fullName: 'A' },
        afterValue: { fullName: 'B' },
        metadata: null,
      }),
    );
    await service.record(entry, {
      getRepository: () => ({ insert: managerInsert }),
    } as never);
    expect(managerInsert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
  });
});
