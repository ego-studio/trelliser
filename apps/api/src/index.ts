import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { ensurePhotoBucket } from './services/storage.js';
import { startWeatherScheduler, stopWeatherScheduler } from './services/weather.js';

async function main() {
  if (config.autoMigrate) {
    console.log('Running database migrations...');
    await runMigrations();
    console.log('Database migrations complete.');
  }

  void ensurePhotoBucket().catch((err) => {
    console.warn('S3 bucket check skipped on startup:', err instanceof Error ? err.message : err);
  });

  startWeatherScheduler();

  const app = createApp();
  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
      hostname: '0.0.0.0',
    },
    (info) => {
      console.log(`Trelliser API & MCP listening on http://0.0.0.0:${info.port}`);
      console.log(`  Public URL : ${config.publicUrl}`);
      console.log(`  OIDC Issuer: ${config.oidc.issuerUrl}`);
      console.log(`  MCP        : ${config.publicUrl}/mcp`);
      console.log(`  API Docs   : ${config.publicUrl}/api/docs`);
    },
  );

  const shutdown = async () => {
    console.log('Shutting down Trelliser...');
    stopWeatherScheduler();
    server.close();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
