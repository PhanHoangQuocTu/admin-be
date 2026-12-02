/** Non-production, deterministic values for isolated HTTP/unit fixtures only. */
export function testEnvironment(): Record<string, string> {
  return {
    NODE_ENV: 'test',
    DB_USERNAME: 'boilerplate_test',
    DB_PASSWORD: 'local-test-fixture-only',
    DB_DATABASE: 'boilerplate_test',
    JWT_ACCESS_SECRET: 'test-access-signing-key-with-at-least-32-characters',
    JWT_REFRESH_SECRET: 'test-refresh-signing-key-with-at-least-32-characters',
    APP_CORS_ORIGINS: 'https://allowed.test',
    SWAGGER_ENABLED: 'true',
    LOG_LEVEL: 'error',
  };
}
