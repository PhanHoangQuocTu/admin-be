import { existsSync } from 'node:fs';

// Tooling boundary: runtime application configuration lives in src/config.
if (
  process.env.HUSKY !== '0' &&
  process.env.CI !== 'true' &&
  process.env.NODE_ENV !== 'production' &&
  existsSync('.git')
) {
  const { default: husky } = await import('husky');
  const result = husky();
  if (result) process.stderr.write(`${result}\n`);
}
