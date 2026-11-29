process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://flow:flow@localhost:5432/flow_test';
process.env.DATABASE_SYNC = 'true';
process.env.SEED_ON_STARTUP = 'false';
process.env.SWAGGER_ENABLED = 'false';
process.env.AUTH_DEMO_LOGIN = 'false';
// Secrets required by the env validator. These values are test-only.
process.env.AUTH_JWT_SECRET ??= 'test-jwt-secret-please-do-not-use-in-prod-32+chars';
process.env.GITHUB_WEBHOOK_SECRET ??= 'test-github-webhook-secret-16+';
// The auth suite asserts the "not configured" path; an ambient value would make it hit the network.
delete process.env.GOOGLE_CLIENT_ID;
