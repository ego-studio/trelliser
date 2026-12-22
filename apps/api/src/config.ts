import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load apps/api/.env first (if present), then monorepo root .env as fallback
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isDev: (process.env.NODE_ENV || 'development') !== 'production',
  publicUrl: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  appSecret: process.env.APP_SECRET || 'dev-only-insecure-secret-change-me-32-bytes',
  autoMigrate: parseBool(process.env.AUTO_MIGRATE, true),
  databaseUrl:
    process.env.DATABASE_URL || 'postgres://trelliser:trelliser@localhost:5432/trelliser',

  s3: {
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    region: process.env.S3_REGION || 'us-east-1',
    bucket: process.env.S3_BUCKET || 'trelliser-photos',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || 'trelliser',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || 'trelliser-minio-secret',
    forcePathStyle: parseBool(process.env.S3_FORCE_PATH_STYLE, true),
    usePresignedUrls: parseBool(process.env.S3_USE_PRESIGNED_URLS, false),
  },

  oidc: {
    issuerUrl: (process.env.OIDC_ISSUER_URL || 'http://localhost:8080/default').replace(/\/+$/, ''),
    clientId: process.env.OIDC_CLIENT_ID || 'trelliser-web',
    clientSecret: process.env.OIDC_CLIENT_SECRET || 'trelliser-dev-secret',
    scopes: process.env.OIDC_SCOPES || 'openid profile email',
    mcpAudience: process.env.OIDC_MCP_AUDIENCE || process.env.OIDC_CLIENT_ID || 'trelliser-web',
  },

  vision: {
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_VISION_MODEL || 'gpt-4o',
  },

  weatherSyncCron: process.env.WEATHER_SYNC_CRON || '30 5 * * *',
};
