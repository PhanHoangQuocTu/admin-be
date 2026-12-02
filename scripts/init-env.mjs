import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const path = '.env';
const existing = existsSync(path);
let content = readFileSync(existing ? path : '.env.example', 'utf8');
for (const key of ['DB_PASSWORD', 'JWT_ACCESS_SECRET']) {
  content = content.replace(new RegExp(`^${key}=(.*)$`, 'm'), (line, value) =>
    !value.trim() || /replace_with/.test(value)
      ? `${key}=${randomBytes(48).toString('base64url')}`
      : line,
  );
}
writeFileSync(path, content, { mode: 0o600, flag: existing ? 'w' : 'wx' });
process.stdout.write(
  'Local environment ready; existing custom values preserved.\n',
);
