import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { updateUserPreferencesSchema } from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import {
  authenticateSessionCookie,
  handleOidcCallback,
  logoutSession,
  startOidcLogin,
} from '../auth/oidc.js';
import { requireWebOrApiAuth } from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';

export const authRoutes = new Hono<{ Variables: AppVariables }>();

authRoutes.get('/login', (c) => startOidcLogin(c));

authRoutes.get('/callback', (c) => handleOidcCallback(c));

authRoutes.post('/logout', async (c) => {
  await logoutSession(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', async (c) => {
  const sessionCtx = await authenticateSessionCookie(c);
  return c.json({
    authenticated: Boolean(sessionCtx),
    user: sessionCtx?.user ?? null,
    oidc: {
      issuerUrl: config.oidc.issuerUrl,
      mcpEndpoint: `${config.publicUrl}/mcp`,
      protectedResourceMetadata: `${config.publicUrl}/.well-known/oauth-protected-resource`,
    },
  });
});

authRoutes.patch('/me', requireWebOrApiAuth, async (c) => {
  const auth = c.get('auth');
  const body = updateUserPreferencesSchema.parse(await c.req.json());

  const [updated] = await db
    .update(users)
    .set({
      ...(body.displayName ? { displayName: body.displayName } : {}),
      ...(body.unitSystem ? { unitSystem: body.unitSystem } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, auth.user.id))
    .returning();

  return c.json({ user: updated });
});
