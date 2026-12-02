/** Never infer permission to mutate a developer or production database. */
export function assertInfraTestEnvironment(env: NodeJS.ProcessEnv): void {
  if (
    env.RUN_INFRA_TESTS !== 'true' ||
    env.NODE_ENV !== 'test' ||
    !env.DB_DATABASE?.endsWith('_test') ||
    !env.DB_USERNAME ||
    !env.DB_PASSWORD
  ) {
    throw new Error(
      'Infrastructure tests require RUN_INFRA_TESTS=true, NODE_ENV=test, explicit DB_USERNAME/DB_PASSWORD, and DB_DATABASE ending in _test. Use disposable PostgreSQL/Redis services.',
    );
  }
}
