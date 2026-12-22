import { and, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { createApiKeySchema, updateVisionSettingsSchema } from '@trelliser/shared';
import { db } from '../db/index.js';
import { apiKeys } from '../db/schema.js';
import { createApiKeyRecord } from '../auth/api-key.js';
import { requireSessionAuth } from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';
import {
  getVisionConfig,
  saveVisionConfig,
  testVisionConnection,
} from '../services/growth-vision.js';

export const settingsRoutes = new Hono<{ Variables: AppVariables }>();

// API key management & runtime Vision LLM settings require a web session (not an API key)
settingsRoutes.use('*', requireSessionAuth);

settingsRoutes.get('/api-keys', async (c) => {
  const auth = c.get('auth');
  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      scopes: apiKeys.scopes,
      locationIds: apiKeys.locationIds,
      lastUsedAt: apiKeys.lastUsedAt,
      expiresAt: apiKeys.expiresAt,
      revokedAt: apiKeys.revokedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(and(eq(apiKeys.userId, auth.user.id), isNull(apiKeys.revokedAt)))
    .orderBy(desc(apiKeys.createdAt));

  return c.json({ apiKeys: rows });
});

settingsRoutes.post('/api-keys', async (c) => {
  const auth = c.get('auth');
  const body = createApiKeySchema.parse(await c.req.json());

  const { record, rawKey } = await createApiKeyRecord({
    userId: auth.user.id,
    name: body.name,
    scopes: body.scopes,
    locationIds: body.locationIds ?? null,
    expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
  });

  return c.json(
    {
      apiKey: {
        id: record.id,
        name: record.name,
        keyPrefix: record.keyPrefix,
        scopes: record.scopes,
        locationIds: record.locationIds,
        expiresAt: record.expiresAt,
        createdAt: record.createdAt,
      },
      token: rawKey,
    },
    201,
  );
});

settingsRoutes.delete('/api-keys/:id', async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');

  await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, auth.user.id)));

  return c.json({ ok: true });
});

settingsRoutes.get('/settings/vision', async (c) => {
  const cfg = await getVisionConfig();
  return c.json({
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    hasApiKey: Boolean(cfg.apiKey),
    source: cfg.source,
  });
});

settingsRoutes.put('/settings/vision', async (c) => {
  const body = updateVisionSettingsSchema.parse(await c.req.json());
  await saveVisionConfig(body);
  const cfg = await getVisionConfig();
  return c.json({
    ok: true,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    hasApiKey: Boolean(cfg.apiKey),
    source: cfg.source,
  });
});

settingsRoutes.post('/settings/vision/test', async (c) => {
  const res = await testVisionConnection();
  return c.json(res);
});
