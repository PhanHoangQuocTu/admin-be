import { checkPasswordStrength } from './password-policy.js';

describe('administrator password policy', () => {
  it.each([
    'NewSecurePassword@2026',
    'correct horse battery staple',
    'Valid-integration-password-2026',
    'tôi-yêu-tiếng-việt-2026 ✓',
  ])('accepts %s', (password) => {
    expect(checkPasswordStrength(password)).toBeNull();
  });

  it('enforces a 12 character minimum and 128 maximum', () => {
    expect(checkPasswordStrength('Short1!')).toBe('TOO_SHORT');
    expect(checkPasswordStrength('a1B2c3D4e5F')).toBe('TOO_SHORT');
    expect(checkPasswordStrength('a1B2c3D4e5F6')).toBeNull();
    expect(checkPasswordStrength('x'.repeat(129))).toBe('TOO_LONG');
  });

  it.each([
    'password123456',
    'Password-1234-56',
    'QWERTY123456',
    'adminadmin123',
    '123456789012',
    'letmein123456',
  ])(
    'rejects commonly compromised %s (punctuation/case ignored)',
    (password) => {
      expect(checkPasswordStrength(password)).toBe('COMMON');
    },
  );

  it('rejects the development bootstrap credential pattern', () => {
    expect(checkPasswordStrength('admin123@')).toBe('TOO_SHORT');
  });

  it('rejects low character variety', () => {
    expect(checkPasswordStrength('aaaaaaaaaaaaaaaa')).toBe('LOW_VARIETY');
    expect(checkPasswordStrength('abababababababab')).toBe('LOW_VARIETY');
  });

  it('rejects passwords built from personal data', () => {
    const personal = {
      email: 'tuphan694@gmail.com',
      fullName: 'System Administrator',
    };
    expect(checkPasswordStrength('tuphan694@gmail.com', personal)).toBe(
      'PERSONAL',
    );
    expect(checkPasswordStrength('my-tuphan694-secret', personal)).toBe(
      'PERSONAL',
    );
    expect(checkPasswordStrength('system administrator', personal)).toBe(
      'PERSONAL',
    );
    expect(
      checkPasswordStrength('unrelated passphrase here', personal),
    ).toBeNull();
  });

  it('does not restrict special characters', () => {
    expect(
      checkPasswordStrength('p@$$w0rd-ΩΩ-~`!^&*()_+={}[]|\\:;"\'<>,.?/'),
    ).toBeNull();
  });
});
