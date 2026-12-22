import { createRemoteJWKSet, jwtVerify } from 'jose';
import { eq } from 'drizzle-orm';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import type { AuthUser } from './types.js';

interface OidcMetadata {
  issuer: string;
  jwks_uri: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
}

let cachedMetadata: { data: OidcMetadata; fetchedAt: number } | null = null;
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let cachedJwksUri: string | null = null;

export async function getOidcDiscoveryMetadata(): Promise<OidcMetadata> {
  const now = Date.now();
  if (cachedMetadata && now - cachedMetadata.fetchedAt < 5 * 60_000) {
    return cachedMetadata.data;
  }
  const url = `${config.oidc.issuerUrl}/.well-known/openid-configuration`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`OIDC discovery failed (${res.status}) at ${url}`);
  }
  const data = (await res.json()) as OidcMetadata;
  cachedMetadata = { data, fetchedAt: now };
  return data;
}

export async function upsertOidcUser(claims: {
  sub: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  picture?: string;
}): Promise<AuthUser> {
  const email = claims.email || `${claims.sub}@oidc.local`;
  const displayName = claims.name || claims.preferred_username || email.split('@')[0] || 'Gardener';

  const existing = await db.query.users.findFirst({
    where: eq(users.oidcSub, claims.sub),
  });

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        email,
        avatarUrl: claims.picture ?? existing.avatarUrl,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    const row = updated ?? existing;
    return {
      id: row.id,
      oidcSub: row.oidcSub,
      email: row.email,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      unitSystem: row.unitSystem === 'imperial' ? 'imperial' : 'metric',
    };
  }

  const [created] = await db
    .insert(users)
    .values({
      oidcSub: claims.sub,
      email,
      displayName,
      avatarUrl: claims.picture ?? null,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to provision user from OIDC claims');
  }

  return {
    id: created.id,
    oidcSub: created.oidcSub,
    email: created.email,
    displayName: created.displayName,
    avatarUrl: created.avatarUrl,
    unitSystem: created.unitSystem === 'imperial' ? 'imperial' : 'metric',
  };
}

export async function verifyMcpOidcBearerToken(token: string): Promise<AuthUser> {
  const meta = await getOidcDiscoveryMetadata();
  if (!cachedJwks || cachedJwksUri !== meta.jwks_uri) {
    cachedJwks = createRemoteJWKSet(new URL(meta.jwks_uri));
    cachedJwksUri = meta.jwks_uri;
  }

  const acceptedAudiences = Array.from(
    new Set([config.oidc.mcpAudience, `${config.publicUrl}/mcp`, config.oidc.clientId]),
  ).filter(Boolean);

  const { payload } = await jwtVerify(token, cachedJwks, {
    issuer: meta.issuer,
    audience: acceptedAudiences,
  });

  if (!payload.sub) {
    throw new Error('OIDC token missing sub claim');
  }

  return upsertOidcUser({
    sub: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    preferred_username:
      typeof payload.preferred_username === 'string' ? payload.preferred_username : undefined,
    picture: typeof payload.picture === 'string' ? payload.picture : undefined,
  });
}
