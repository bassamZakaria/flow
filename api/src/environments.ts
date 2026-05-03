import * as fs from 'node:fs';
import * as path from 'node:path';
import { plainToInstance } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';

// Tiny .env loader — only runs once, reads `.env` from process.cwd() and the
// api package root. Existing process.env values take precedence.
function loadDotEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '..', '.env'),
    path.resolve(__dirname, '..', '..', '.env'),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
    break; // first match wins
  }
}

loadDotEnv();

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
  return false;
}

export class Environment {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 4000;

  @IsString()
  API_PREFIX: string = '/api/v1';

  @IsString()
  @Matches(/^postgres(ql)?:\/\//, { message: 'DATABASE_URL must be a postgres:// or postgresql:// URL' })
  DATABASE_URL: string = 'postgres://flow:flow@localhost:5432/flow';

  @IsBoolean()
  DATABASE_SYNC: boolean = false;

  @IsBoolean()
  DATABASE_LOGGING: boolean = false;

  @IsBoolean()
  DATABASE_SSL: boolean = false;

  /** When DATABASE_SSL=true, controls TLS certificate verification. Defaults to true so a stray production deploy fails closed against MITM. */
  @IsBoolean()
  DATABASE_SSL_REJECT_UNAUTHORIZED: boolean = true;

  @IsBoolean()
  SEED_ON_STARTUP: boolean = false;

  /** When true (and SEED_ON_STARTUP=true), truncate all snapshot tables before reapplying. Use to force a re-seed of an already-populated database. Intended as a one-shot toggle: flip on, deploy, flip off. */
  @IsBoolean()
  SEED_FORCE_RESET: boolean = false;

  @IsString()
  @IsOptional()
  LOG_LEVEL: string = 'info';

  @IsString()
  CORS_ORIGIN: string = 'http://localhost:5173';

  @IsString()
  UPLOAD_DIR: string = './uploads';

  @IsInt()
  @Min(1)
  MAX_UPLOAD_MB: number = 25;

  @IsBoolean()
  SWAGGER_ENABLED: boolean = true;

  // --- Feature flags ---
  @IsBoolean()
  FEATURE_WATCHERS_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_CHECKLISTS_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_ATTACHMENTS_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_GANTT_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_SCHEDULER_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_WORKLOAD_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_STANDUP_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_TIMESHEETS_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_SQUADS_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_HR_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_IMPORT_ENABLED: boolean = true;

  @IsBoolean()
  FEATURE_REPORTS_ENABLED: boolean = true;

  // --- Google OAuth ---
  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_ID: string = '';

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_SECRET: string = '';

  @IsString()
  @IsOptional()
  GOOGLE_CALENDAR_REDIRECT_URI: string = '';

  @IsString()
  @IsOptional()
  APP_URL: string = 'http://localhost:4000';

  @IsString()
  @IsOptional()
  WEB_APP_URL: string = 'http://localhost:5173';

  // When NODE_ENV=production AND Google login is configured, AUTH_ALLOWED_DOMAIN
  // MUST be set — otherwise any Google-authenticated user worldwide can sign in.
  @ValidateIf((o: Environment) => o.NODE_ENV === NodeEnv.Production && o.GOOGLE_CLIENT_ID.length > 0)
  @IsString()
  @MinLength(1, { message: 'AUTH_ALLOWED_DOMAIN must be set in production when GOOGLE_CLIENT_ID is configured' })
  AUTH_ALLOWED_DOMAIN: string = '';

  // --- JWT signing secret ---
  // Required, must be ≥32 chars. No fallback default — predictable secrets
  // allow trivial token forgery.
  @IsString()
  @MinLength(32, { message: 'AUTH_JWT_SECRET must be at least 32 characters' })
  @Matches(/^(?!flow-dev-jwt-secret-change-me-in-prod$).+$/, {
    message: 'AUTH_JWT_SECRET must not be the well-known placeholder; rotate it (openssl rand -base64 48).',
  })
  AUTH_JWT_SECRET: string = '';

  // --- OAuth state-token signing secret ---
  // Used by the Google Calendar integration to HMAC-sign the OAuth `state`
  // parameter so the callback can't be forged with another user's UUID.
  // Required only when the Calendar OAuth flow is actually wired (i.e. the
  // redirect URI is set). Sign-in via Google Identity Services does not
  // need this secret — Google verifies its own ID token there.
  @ValidateIf((o: Environment) => o.GOOGLE_CLIENT_ID.length > 0 || o.GOOGLE_CALENDAR_REDIRECT_URI.length > 0)
  @IsString()
  @MinLength(32, { message: 'OAUTH_STATE_SECRET must be at least 32 characters' })
  OAUTH_STATE_SECRET: string = '';

  // --- GitHub webhook ---
  // Mandatory in production: unsigned webhooks let anyone forge PR events.
  @ValidateIf((o: Environment) => o.NODE_ENV === NodeEnv.Production || !o.WEBHOOKS_ALLOW_UNSIGNED)
  @IsString()
  @MinLength(16, { message: 'GITHUB_WEBHOOK_SECRET must be set (or WEBHOOKS_ALLOW_UNSIGNED=true for local dev only)' })
  GITHUB_WEBHOOK_SECRET: string = '';

  /** Dev-only escape hatch: when true AND NODE_ENV !== production, accept unsigned webhooks. NEVER enable in any shared environment. */
  @IsBoolean()
  WEBHOOKS_ALLOW_UNSIGNED: boolean = false;

  // --- Mail ---
  // Gmail API via Google Workspace service account with domain-wide delegation.
  // GOOGLE_SERVICE_ACCOUNT_JSON: raw JSON of the service account key.
  // MAIL_FROM: workspace user the service account impersonates (e.g. noreply@yourdomain).
  @IsString()
  @IsOptional()
  GOOGLE_SERVICE_ACCOUNT_JSON: string = '';

  @IsString()
  @IsOptional()
  MAIL_FROM: string = '';
}

let cachedEnv: Environment | null = null;

export function getEnv(): Environment {
  if (cachedEnv) return cachedEnv;

  const raw = {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT ? Number(process.env.PORT) : undefined,
    API_PREFIX: process.env.API_PREFIX,
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_SYNC: process.env.DATABASE_SYNC !== undefined ? toBool(process.env.DATABASE_SYNC) : undefined,
    DATABASE_LOGGING:
      process.env.DATABASE_LOGGING !== undefined ? toBool(process.env.DATABASE_LOGGING) : undefined,
    DATABASE_SSL:
      process.env.DATABASE_SSL !== undefined ? toBool(process.env.DATABASE_SSL) : undefined,
    DATABASE_SSL_REJECT_UNAUTHORIZED:
      process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== undefined
        ? toBool(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED)
        : undefined,
    SEED_ON_STARTUP:
      process.env.SEED_ON_STARTUP !== undefined ? toBool(process.env.SEED_ON_STARTUP) : undefined,
    SEED_FORCE_RESET:
      process.env.SEED_FORCE_RESET !== undefined ? toBool(process.env.SEED_FORCE_RESET) : undefined,
    LOG_LEVEL: process.env.LOG_LEVEL,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    UPLOAD_DIR: process.env.UPLOAD_DIR,
    MAX_UPLOAD_MB: process.env.MAX_UPLOAD_MB ? Number(process.env.MAX_UPLOAD_MB) : undefined,
    SWAGGER_ENABLED:
      process.env.SWAGGER_ENABLED !== undefined ? toBool(process.env.SWAGGER_ENABLED) : undefined,
    FEATURE_WATCHERS_ENABLED:
      process.env.FEATURE_WATCHERS_ENABLED !== undefined ? toBool(process.env.FEATURE_WATCHERS_ENABLED) : undefined,
    FEATURE_CHECKLISTS_ENABLED:
      process.env.FEATURE_CHECKLISTS_ENABLED !== undefined ? toBool(process.env.FEATURE_CHECKLISTS_ENABLED) : undefined,
    FEATURE_ATTACHMENTS_ENABLED:
      process.env.FEATURE_ATTACHMENTS_ENABLED !== undefined ? toBool(process.env.FEATURE_ATTACHMENTS_ENABLED) : undefined,
    FEATURE_GANTT_ENABLED:
      process.env.FEATURE_GANTT_ENABLED !== undefined ? toBool(process.env.FEATURE_GANTT_ENABLED) : undefined,
    FEATURE_SCHEDULER_ENABLED:
      process.env.FEATURE_SCHEDULER_ENABLED !== undefined ? toBool(process.env.FEATURE_SCHEDULER_ENABLED) : undefined,
    FEATURE_WORKLOAD_ENABLED:
      process.env.FEATURE_WORKLOAD_ENABLED !== undefined ? toBool(process.env.FEATURE_WORKLOAD_ENABLED) : undefined,
    FEATURE_STANDUP_ENABLED:
      process.env.FEATURE_STANDUP_ENABLED !== undefined ? toBool(process.env.FEATURE_STANDUP_ENABLED) : undefined,
    FEATURE_TIMESHEETS_ENABLED:
      process.env.FEATURE_TIMESHEETS_ENABLED !== undefined ? toBool(process.env.FEATURE_TIMESHEETS_ENABLED) : undefined,
    FEATURE_SQUADS_ENABLED:
      process.env.FEATURE_SQUADS_ENABLED !== undefined ? toBool(process.env.FEATURE_SQUADS_ENABLED) : undefined,
    FEATURE_HR_ENABLED:
      process.env.FEATURE_HR_ENABLED !== undefined ? toBool(process.env.FEATURE_HR_ENABLED) : undefined,
    FEATURE_IMPORT_ENABLED:
      process.env.FEATURE_IMPORT_ENABLED !== undefined ? toBool(process.env.FEATURE_IMPORT_ENABLED) : undefined,
    FEATURE_REPORTS_ENABLED:
      process.env.FEATURE_REPORTS_ENABLED !== undefined ? toBool(process.env.FEATURE_REPORTS_ENABLED) : undefined,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_CALENDAR_REDIRECT_URI: process.env.GOOGLE_CALENDAR_REDIRECT_URI,
    APP_URL: process.env.APP_URL,
    WEB_APP_URL: process.env.WEB_APP_URL,
    AUTH_ALLOWED_DOMAIN: process.env.AUTH_ALLOWED_DOMAIN,
    AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET,
    OAUTH_STATE_SECRET: process.env.OAUTH_STATE_SECRET,
    GITHUB_WEBHOOK_SECRET: process.env.GITHUB_WEBHOOK_SECRET,
    WEBHOOKS_ALLOW_UNSIGNED:
      process.env.WEBHOOKS_ALLOW_UNSIGNED !== undefined ? toBool(process.env.WEBHOOKS_ALLOW_UNSIGNED) : undefined,
    GOOGLE_SERVICE_ACCOUNT_JSON: process.env.GOOGLE_SERVICE_ACCOUNT_JSON,
    MAIL_FROM: process.env.MAIL_FROM,
  };

  // Drop undefined so class defaults kick in
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined));

  const env = plainToInstance(Environment, cleaned, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length) {
    throw new Error(`Invalid environment: ${errors.map((e) => e.toString()).join('; ')}`);
  }

  // Cross-field invariants
  if (env.OAUTH_STATE_SECRET && env.AUTH_JWT_SECRET && env.OAUTH_STATE_SECRET === env.AUTH_JWT_SECRET) {
    throw new Error('OAUTH_STATE_SECRET must be distinct from AUTH_JWT_SECRET (cross-purpose secret reuse).');
  }
  if (env.NODE_ENV === NodeEnv.Production && env.SWAGGER_ENABLED) {
    throw new Error('SWAGGER_ENABLED must be false in production (it disables CSP).');
  }
  if (env.NODE_ENV === NodeEnv.Production && env.WEBHOOKS_ALLOW_UNSIGNED) {
    throw new Error('WEBHOOKS_ALLOW_UNSIGNED is forbidden in production.');
  }
  if (env.NODE_ENV === NodeEnv.Production && env.SEED_ON_STARTUP) {
    throw new Error('SEED_ON_STARTUP must be false in production.');
  }

  cachedEnv = env;
  return cachedEnv;
}

export function isProd(): boolean {
  return getEnv().NODE_ENV === NodeEnv.Production;
}

export function isTest(): boolean {
  return getEnv().NODE_ENV === NodeEnv.Test;
}

/**
 * Test-only: drop the cached environment so a subsequent `getEnv()` re-reads
 * `process.env`. Used by the test harness to ensure variants pick up env tweaks.
 */
export function __resetEnvCacheForTests(): void {
  cachedEnv = null;
}
