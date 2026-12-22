import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { ZodError } from 'zod';
import { HttpError } from './auth/middleware.js';
import type { AppVariables } from './auth/types.js';
import { mcpRoutes } from './mcp/server.js';
import { authRoutes } from './routes/auth.js';
import { bedRoutes } from './routes/beds.js';
import { locationRoutes } from './routes/locations.js';
import { openApiRoutes } from './routes/openapi.js';
import { recordRoutes } from './routes/records.js';
import { settingsRoutes } from './routes/settings.js';
import { treeRoutes } from './routes/trees.js';
import { weatherRoutes } from './routes/weather.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use(
    '*',
    cors({
      origin: (origin) => origin || '*',
      credentials: true,
      allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'Mcp-Session-Id'],
      exposeHeaders: ['WWW-Authenticate', 'Mcp-Session-Id'],
    }),
  );

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.message }, err.status as 400 | 401 | 403 | 404 | 500);
    }
    if (err instanceof ZodError) {
      return c.json(
        {
          error: 'Validation failed',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
        400,
      );
    }
    console.error('[API Error]', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return c.json({ error: message }, 500);
  });

  app.get('/healthz', (c) =>
    c.json({
      status: 'ok',
      service: 'trelliser',
      timestamp: new Date().toISOString(),
    }),
  );

  // OpenAPI & MCP
  app.route('/', openApiRoutes);
  app.route('/', mcpRoutes);

  // Auth routes
  app.route('/api/auth', authRoutes);

  // REST API v1
  app.route('/api/v1/locations', locationRoutes);
  app.route('/api/v1', weatherRoutes);
  app.route('/api/v1', treeRoutes);
  app.route('/api/v1', bedRoutes);
  app.route('/api/v1', recordRoutes);
  app.route('/api/v1', settingsRoutes);

  // Serve built React SPA in production when apps/web/dist exists
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    app.use('/*', serveStatic({ root: path.relative(process.cwd(), webDistDir) }));
    app.get('*', (c) => {
      const indexPath = path.join(webDistDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        return c.html(fs.readFileSync(indexPath, 'utf8'));
      }
      return c.text('Frontend build not found', 404);
    });
  }

  return app;
}
