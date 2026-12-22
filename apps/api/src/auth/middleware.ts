import { and, eq, inArray } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import type { ApiKeyScope, MemberRole } from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { locationMembers } from '../db/schema.js';
import { authenticateApiKey } from './api-key.js';
import { verifyMcpOidcBearerToken } from './jwt.js';
import { authenticateSessionCookie } from './oidc.js';
import { type AppVariables, type AuthContext, ROLE_RANK } from './types.js';

export const requireWebOrApiAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  // 1. Check API key via X-API-Key or Authorization: Bearer trl_...
  const xApiKey = c.req.header('X-API-Key');
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (xApiKey || (bearerToken && bearerToken.startsWith('trl_'))) {
    const ctx = await authenticateApiKey(xApiKey || bearerToken || '');
    if (!ctx) {
      return c.json({ error: 'Invalid or expired API key' }, 401);
    }
    c.set('auth', ctx);
    await next();
    return;
  }

  // 2. Check OIDC Bearer JWT (optional convenience for REST API clients)
  if (bearerToken) {
    try {
      const user = await verifyMcpOidcBearerToken(bearerToken);
      c.set('auth', {
        user,
        authMethod: 'oidc-jwt',
        scopes: ['read', 'write', 'weather:write'],
        allowedLocationIds: null,
      });
      await next();
      return;
    } catch {
      return c.json({ error: 'Invalid Bearer token' }, 401);
    }
  }

  // 3. Check Web Session Cookie
  const sessionCtx = await authenticateSessionCookie(c);
  if (sessionCtx) {
    c.set('auth', sessionCtx);
    await next();
    return;
  }

  return c.json({ error: 'Authentication required' }, 401);
};

export const requireSessionAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const sessionCtx = await authenticateSessionCookie(c);
  if (!sessionCtx) {
    return c.json({ error: 'Web session authentication required' }, 401);
  }
  c.set('auth', sessionCtx);
  await next();
};

export const requireMcpOidcAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource`;
  const authHeader = c.req.header('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    c.header(
      'WWW-Authenticate',
      `Bearer resource_metadata="${metadataUrl}", scope="${config.oidc.scopes}"`,
    );
    return c.json({ error: 'OIDC Bearer token required for MCP' }, 401);
  }

  const token = authHeader.slice(7).trim();
  try {
    const user = await verifyMcpOidcBearerToken(token);
    c.set('auth', {
      user,
      authMethod: 'oidc-jwt',
      scopes: ['read', 'write', 'weather:write'],
      allowedLocationIds: null,
    });
    await next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token verification failed';
    c.header(
      'WWW-Authenticate',
      `Bearer error="invalid_token", error_description="${message.replace(/"/g, '')}", resource_metadata="${metadataUrl}"`,
    );
    return c.json({ error: 'Invalid OIDC token' }, 401);
  }
};

export function hasScope(auth: AuthContext, required: ApiKeyScope): boolean {
  if (auth.scopes.includes('write') && (required === 'read' || required === 'weather:write')) {
    return true;
  }
  return auth.scopes.includes(required);
}

export function requireScope(scope: ApiKeyScope): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (c, next) => {
    const auth = c.get('auth');
    if (!hasScope(auth, scope)) {
      return c.json({ error: `Missing required scope: ${scope}` }, 403);
    }
    await next();
  };
}

export async function getLocationRole(
  auth: AuthContext,
  locationId: string,
): Promise<MemberRole | null> {
  if (auth.allowedLocationIds && !auth.allowedLocationIds.includes(locationId)) {
    return null;
  }
  const membership = await db.query.locationMembers.findFirst({
    where: and(
      eq(locationMembers.locationId, locationId),
      eq(locationMembers.userId, auth.user.id),
    ),
  });
  if (!membership) return null;
  return membership.role as MemberRole;
}

export async function assertLocationAccess(
  auth: AuthContext,
  locationId: string,
  minRole: MemberRole = 'viewer',
): Promise<MemberRole> {
  const role = await getLocationRole(auth, locationId);
  if (!role || ROLE_RANK[role] < ROLE_RANK[minRole]) {
    throw new HttpError(403, 'Forbidden: insufficient permissions for this location');
  }
  return role;
}

export async function getAccessibleLocationIds(auth: AuthContext): Promise<string[]> {
  const rows = await db
    .select({ locationId: locationMembers.locationId })
    .from(locationMembers)
    .where(
      auth.allowedLocationIds && auth.allowedLocationIds.length > 0
        ? and(
            eq(locationMembers.userId, auth.user.id),
            inArray(locationMembers.locationId, auth.allowedLocationIds),
          )
        : eq(locationMembers.userId, auth.user.id),
    );
  return rows.map((r) => r.locationId);
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function getAuth(c: Context<{ Variables: AppVariables }>): AuthContext {
  return c.get('auth');
}
