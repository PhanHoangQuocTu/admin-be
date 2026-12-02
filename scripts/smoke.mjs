// API smoke test for a running instance (local/disposable database only: it writes data).
//   node scripts/smoke.mjs [baseUrl] [apiPrefix]
// Environment:
//   SMOKE_EMAIL     SUPER_ADMIN/ADMIN email           (default tuphan694@gmail.com)
//   SMOKE_PASSWORD  current password                  (default admin123@, the dev bootstrap one)
//   SMOKE_NEW_PASSWORD  strong password used when a change is forced
//                       (default Smoke-Test-Strong-Password-2026)
// Re-running after the forced change: SMOKE_PASSWORD=<the new password>.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const prefix = process.argv[3] ?? 'api/v1';
const email = process.env.SMOKE_EMAIL ?? 'tuphan694@gmail.com';
let password = process.env.SMOKE_PASSWORD ?? 'admin123@';
const newPassword =
  process.env.SMOKE_NEW_PASSWORD ?? 'Smoke-Test-Strong-Password-2026';
const tag = randomUUID().slice(0, 6);
let step = 0;
const results = [];
let token = '';
let cookie = '';

async function call(
  method,
  path,
  { body, status = 200, auth = true, headers = {}, raw = false, form } = {},
) {
  const response = await fetch(
    `${base}/${path === 'health' ? '' : `${prefix}/`}${path}`,
    {
      method,
      signal: AbortSignal.timeout(20000),
      headers: {
        ...(form || raw ? {} : { 'content-type': 'application/json' }),
        ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
        ...(headers.cookie === undefined && cookie ? {} : {}),
        ...headers,
      },
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    },
  );
  assert.equal(
    response.status,
    status,
    `${method} ${path} → HTTP ${response.status} (expected ${status})`,
  );
  const setCookie = response.headers.get('set-cookie');
  if (setCookie?.startsWith('refresh_token=')) cookie = setCookie.split(';')[0];
  if (raw)
    return { response, buffer: Buffer.from(await response.arrayBuffer()) };
  const json = await response.json();
  assert.equal(json.success, status < 400, `${path}: envelope.success`);
  assert.equal(json.statusCode, status);
  assert.ok(json.requestId && json.timestamp, `${path}: requestId/timestamp`);
  assert.doesNotMatch(
    JSON.stringify(json),
    /passwordHash|password_hash|tokenHash|token_hash|"refreshToken"/,
  );
  return json;
}
async function run(name, fn) {
  step += 1;
  try {
    await fn();
    results.push([step, name, 'PASS']);
    process.stdout.write(`PASS ${String(step).padStart(2)} ${name}\n`);
  } catch (error) {
    results.push([step, name, 'FAIL']);
    process.stdout.write(
      `FAIL ${String(step).padStart(2)} ${name}: ${error.message}\n`,
    );
    throw error;
  }
}

try {
  await run(
    'health: /health and readiness (database only, no Redis)',
    async () => {
      const health = await call('GET', 'health', { auth: false });
      assert.deepEqual(health.data, {
        status: 'ok',
        checks: { database: 'up' },
      });
      await call('GET', 'health/ready', { auth: false });
    },
  );
  await run('protected endpoints reject unauthenticated access', async () => {
    for (const path of [
      'admin/users',
      'admin/dashboard/overview',
      'admin/vocabulary',
      'admin/vocabulary-imports',
    ])
      assert.equal(
        (await call('GET', path, { status: 401, auth: false })).code,
        'AUTH_UNAUTHORIZED',
      );
  });
  let forced = false;
  await run('login with the bootstrap/admin account', async () => {
    const login = await call('POST', 'admin/auth/login', {
      auth: false,
      body: { email, password },
    });
    token = login.data.accessToken;
    forced = login.data.requiresPasswordChange;
    assert.equal(login.data.tokenType, 'Bearer');
    assert.ok(cookie.startsWith('refresh_token='), 'refresh cookie set');
    assert.ok(!('refreshToken' in login.data), 'refresh token not in JSON');
    assert.ok(login.data.permissions.includes('dashboard:read'));
  });
  if (forced) {
    await run(
      'first login: password change is enforced on admin APIs',
      async () => {
        const blocked = await call('GET', 'admin/users', { status: 403 });
        assert.equal(blocked.code, 'PASSWORD_CHANGE_REQUIRED');
        assert.equal(
          (await call('GET', 'admin/auth/me')).data.mustChangePassword,
          true,
        );
      },
    );
    await run(
      'change password to a strong credential (all sessions revoked)',
      async () => {
        await call('POST', 'admin/auth/change-password', {
          body: {
            currentPassword: password,
            newPassword,
            confirmPassword: newPassword,
          },
        });
        await call('GET', 'admin/auth/me', { status: 401 });
        password = newPassword;
      },
    );
    await run('login again with the new password', async () => {
      const login = await call('POST', 'admin/auth/login', {
        auth: false,
        body: { email, password },
      });
      assert.equal(login.data.requiresPasswordChange, false);
      token = login.data.accessToken;
    });
  }
  await run('fetch the current admin', async () => {
    const me = await call('GET', 'admin/auth/me');
    assert.equal(me.data.email, email);
    assert.equal(me.data.mustChangePassword, false);
  });
  await run('dashboard overview', async () => {
    const overview = await call('GET', 'admin/dashboard/overview');
    assert.equal(typeof overview.data.totalVocabularyEntries, 'number');
  });

  let learnerId = '';
  await run('create, update, deactivate and reactivate a learner', async () => {
    const created = await call('POST', 'admin/users', {
      status: 201,
      body: { fullName: 'Smoke Learner', email: `smoke-${tag}@example.test` },
    });
    learnerId = created.data.id;
    assert.equal(created.data.role, 'LEARNER');
    assert.equal(
      (
        await call('PATCH', `admin/users/${learnerId}`, {
          body: { fullName: 'Smoke Learner Updated' },
        })
      ).data.fullName,
      'Smoke Learner Updated',
    );
    assert.equal(
      (
        await call('PATCH', `admin/users/${learnerId}/status`, {
          body: { status: 'INACTIVE', reason: 'smoke' },
        })
      ).data.status,
      'INACTIVE',
    );
    assert.equal(
      (
        await call('PATCH', `admin/users/${learnerId}/status`, {
          body: { status: 'ACTIVE' },
        })
      ).data.status,
      'ACTIVE',
    );
    const list = await call('GET', `admin/users?search=smoke-${tag}`);
    assert.equal(list.data.length, 1);
    assert.equal(list.meta.pagination.totalItems, 1);
  });

  let categoryId = '';
  await run('create a category', async () => {
    const category = await call('POST', 'admin/vocabulary/categories', {
      status: 201,
      body: { name: `Smoke Topic ${tag}` },
    });
    categoryId = category.data.id;
    assert.match(category.data.slug, /^smoke-topic-/);
  });

  let entry;
  const word = `smoke-${tag}`;
  await run(
    'create an entry with two senses and multiple examples; fetch details',
    async () => {
      const created = await call('POST', 'admin/vocabulary', {
        status: 201,
        body: {
          word,
          senses: [
            {
              partOfSpeech: 'NOUN',
              ipaUS: '/ʃəˈbʊk/',
              meaningVi: 'quyển sách thử',
              cefrLevel: 'A1',
              categoryIds: [categoryId],
              examples: [
                {
                  exampleEn: 'A smoke book.',
                  exampleVi: 'Một quyển sách thử.',
                },
                {
                  exampleEn: 'Another smoke book.',
                  exampleVi: 'Một quyển sách thử khác.',
                },
              ],
            },
            {
              partOfSpeech: 'VERB',
              ipaUS: '/ʃəˈbʊk/',
              meaningVi: 'đặt thử',
              cefrLevel: 'A2',
              examples: [
                { exampleEn: 'Smoke book it.', exampleVi: 'Đặt thử đi.' },
              ],
            },
          ],
        },
      });
      assert.equal(created.data.senses.length, 2);
      entry = (await call('GET', `admin/vocabulary/${created.data.id}`)).data;
      assert.equal(entry.senses[0].examples.length, 2);
    },
  );
  await run('update the entry and verify stable child ids', async () => {
    const body = {
      version: entry.version,
      word: entry.word,
      senses: entry.senses.map((sense) => ({
        id: sense.id,
        partOfSpeech: sense.partOfSpeech,
        ipaUS: sense.ipaUS,
        ipaUK: sense.ipaUK,
        meaningVi: sense.meaningVi,
        cefrLevel: sense.cefrLevel,
        usageNote: 'Ghi chú smoke',
        categoryIds: sense.categories.map((category) => category.id),
        examples: sense.examples.map((example) => ({
          id: example.id,
          exampleEn: example.exampleEn,
          exampleVi: example.exampleVi,
        })),
      })),
    };
    const updated = await call('PUT', `admin/vocabulary/${entry.id}`, { body });
    assert.equal(updated.data.version, entry.version + 1);
    assert.deepEqual(
      updated.data.senses.map((sense) => sense.id),
      entry.senses.map((sense) => sense.id),
    );
    assert.deepEqual(
      updated.data.senses[0].examples.map((example) => example.id),
      entry.senses[0].examples.map((example) => example.id),
    );
    const stale = await call('PUT', `admin/vocabulary/${entry.id}`, {
      status: 409,
      body,
    });
    assert.equal(stale.code, 'RESOURCE_VERSION_CONFLICT');
  });
  await run('filter vocabulary by Sense-level criteria', async () => {
    const hit = await call(
      'GET',
      `admin/vocabulary?search=${word}&partOfSpeech=VERB&cefrLevels=A2`,
    );
    assert.equal(hit.data.length, 1);
    const miss = await call(
      'GET',
      `admin/vocabulary?search=${word}&partOfSpeech=VERB&cefrLevels=A1`,
    );
    assert.equal(miss.data.length, 0);
  });

  await run('download CSV and XLSX templates (real files)', async () => {
    const csv = await call('GET', 'admin/vocabulary/templates/csv', {
      raw: true,
    });
    assert.match(csv.response.headers.get('content-type'), /^text\/csv/);
    assert.match(csv.response.headers.get('content-disposition'), /attachment/);
    assert.ok(csv.buffer.toString('utf8').includes('quả táo'));
    const xlsx = await call('GET', 'admin/vocabulary/templates/xlsx', {
      raw: true,
    });
    assert.equal(xlsx.buffer.subarray(0, 2).toString(), 'PK');
  });

  const importWord = `import-${tag}`;
  let batchId = '';
  await run('upload sample CSV, map, validate and preview', async () => {
    const header =
      'word,ipa_us,ipa_uk,part_of_speech,meaning_vi,cefr_level,categories,usage_note,example_en,example_vi,status';
    const rows = [
      `${importWord},/ɪmˈpɔːrt/,,noun,hàng nhập khẩu,B1,Smoke Topic ${tag},,Import goods.,Hàng nhập khẩu.,`,
      `${importWord},/ɪmˈpɔːrt/,,noun,hàng nhập khẩu,B1,Smoke Topic ${tag},,Import more goods.,Nhập thêm hàng.,`,
      `${importWord},/ɪmˈpɔːrt/,,verb,nhập khẩu,B1,,,We import tea.,Chúng tôi nhập khẩu trà.,`,
      `bad-${tag},/b/,,nounn,sai loại từ,,,,Bad.,Sai.,`,
    ];
    const form = new FormData();
    form.append(
      'file',
      new Blob([`﻿${[header, ...rows].join('\r\n')}\r\n`], {
        type: 'text/csv',
      }),
      'smoke.csv',
    );
    const upload = await call('POST', 'admin/vocabulary-imports/uploads', {
      status: 201,
      form,
    });
    batchId = upload.data.importBatchId;
    assert.equal(upload.data.totalRows, 4);
    await call('PUT', `admin/vocabulary-imports/${batchId}/mapping`, {
      body: { mapping: upload.data.suggestedColumnMapping },
    });
    const validated = await call(
      'POST',
      `admin/vocabulary-imports/${batchId}/validate`,
    );
    assert.deepEqual(
      Object.fromEntries(
        [
          'validRows',
          'invalidRows',
          'newEntries',
          'newSenses',
          'newExamples',
        ].map((key) => [key, validated.data.validation[key]]),
      ),
      {
        validRows: 3,
        invalidRows: 1,
        newEntries: 1,
        newSenses: 2,
        newExamples: 3,
      },
    );
    const preview = await call(
      'GET',
      `admin/vocabulary-imports/${batchId}/preview`,
    );
    assert.equal(preview.data.groups.length, 1);
    const report = await call(
      'GET',
      `admin/vocabulary-imports/${batchId}/error-report`,
      { raw: true },
    );
    assert.match(report.buffer.toString('utf8'), /INVALID_PART_OF_SPEECH/);
  });
  await run(
    'confirm the import and verify the created Entry/Sense/Example',
    async () => {
      const result = await call(
        'POST',
        `admin/vocabulary-imports/${batchId}/confirm`,
      );
      assert.equal(result.data.status, 'PARTIALLY_COMPLETED');
      assert.deepEqual(
        [
          result.data.createdEntries,
          result.data.createdSenses,
          result.data.createdExamples,
        ],
        [1, 2, 3],
      );
      const again = await call(
        'POST',
        `admin/vocabulary-imports/${batchId}/confirm`,
      );
      assert.deepEqual(again.data, result.data);
      const found = await call('GET', `admin/vocabulary?search=${importWord}`);
      assert.equal(found.data[0].sensesCount, 2);
    },
  );
  await run('import history and dashboard statistics', async () => {
    const history = await call(
      'GET',
      `admin/vocabulary-imports?search=smoke.csv`,
    );
    assert.ok(
      history.data.some(
        (item) => item.id === batchId && item.status === 'PARTIALLY_COMPLETED',
      ),
    );
    const overview = await call('GET', 'admin/dashboard/overview');
    assert.ok(overview.data.totalVocabularyEntries >= 2);
    const distribution = await call(
      'GET',
      'admin/dashboard/category-distribution',
    );
    assert.ok(
      distribution.data.some(
        (row) => row.categoryId === categoryId && row.senseCount >= 2,
      ),
    );
  });
  await run('refresh rotation, then logout revokes the session', async () => {
    const refreshed = await call('POST', 'admin/auth/refresh', {
      auth: false,
      headers: { cookie },
    });
    token = refreshed.data.accessToken;
    const usedCookie = cookie;
    await call('POST', 'admin/auth/logout', {
      auth: false,
      headers: { cookie },
    });
    assert.equal(
      (
        await call('POST', 'admin/auth/refresh', {
          status: 401,
          auth: false,
          headers: { cookie: usedCookie },
        })
      ).success,
      false,
    );
    assert.equal(
      (await call('GET', 'admin/auth/me', { status: 401 })).code,
      'AUTH_SESSION_REVOKED',
    );
  });
  process.stdout.write(
    `\nSMOKE OK: ${results.length}/${results.length} steps passed\n`,
  );
} catch {
  process.stdout.write(
    `\nSMOKE FAILED at step ${step}: ${results.filter(([, , state]) => state === 'PASS').length} passed\n`,
  );
  process.exitCode = 1;
}
