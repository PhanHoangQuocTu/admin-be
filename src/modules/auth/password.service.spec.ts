import { PasswordService } from './password.service.js';

describe('PasswordService', () => {
  const service = new PasswordService();
  it('uses salted Argon2id and verifies the password', async () => {
    const first = await service.hash('a-long-test-password');
    const second = await service.hash('a-long-test-password');
    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
    expect(await service.matches('a-long-test-password', first)).toBe(true);
    expect(await service.matches('wrong-password', first)).toBe(false);
  });
  it('performs verification but always rejects a missing account hash', async () => {
    expect(await service.matches('a-long-test-password')).toBe(false);
  });
});
