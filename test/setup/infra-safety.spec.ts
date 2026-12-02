import { assertInfraTestEnvironment } from './infra-safety.js';

describe('infrastructure test safety boundary', () => {
  const safe = {
    RUN_INFRA_TESTS: 'true',
    NODE_ENV: 'test',
    DB_DATABASE: 'boilerplate_test',
    DB_USERNAME: 'test',
    DB_PASSWORD: 'test',
  };

  it('accepts only explicit isolated test configuration', () => {
    expect(() => assertInfraTestEnvironment(safe)).not.toThrow();
  });

  it.each([
    { RUN_INFRA_TESTS: undefined },
    { RUN_INFRA_TESTS: 'false' },
    { NODE_ENV: 'production' },
    { NODE_ENV: 'development' },
    { DB_DATABASE: 'boilerplate' },
    { DB_DATABASE: '' },
    { DB_USERNAME: '' },
    { DB_PASSWORD: '' },
  ])('refuses unsafe configuration %j', (override) => {
    expect(() => assertInfraTestEnvironment({ ...safe, ...override })).toThrow(
      'Infrastructure tests require',
    );
  });
});
