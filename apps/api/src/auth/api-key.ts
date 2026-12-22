import { and, eq, isNull } from 'drizzle-orm';
import type { ApiKeyScope } from '@trelliser/shared';
import { db } from '../db/index.js';
import { apiKeys, users } from '../db/schema.js';
import { randomToken, sha256Hex } from '../lib/crypto.js';
import type { AuthContext } from './types.js';

export async function createApiKeyRecord(params: {
  userId: string;
  name: string;
  scopes: ApiKeyScope[];
  locationIds?: string[] | null;
  expiresAt?: Date | null;
}) {
  const rawKey = `trl_${randomToken(28)}`;
  const keyPrefix = rawKey.slice(0, 12);
  const keyHash = sha256Hex(rawKey);

  const [created] = await db
    .insert(apiKeys)
    .values({
      userId: params.userId,
      name: params.name,
      keyPrefix,
      keyHash,
      scopes: params.scopes,
      locationIds: params.locationIds ?? null,
      expiresAt: params.expiresAt ?? null,
    })
    .returning();

  if (!created) {
    throw new Error('Failed to create API key');
  }

  return {
    record: created,
    rawKey,
  };
}

export async function authenticateApiKey(rawKey: string): Promise<AuthContext | null> {
  if (!rawKey.startsWith('trl_')) return null;
  const keyHash = sha256Hex(rawKey);

  const row = await db.query.apiKeys.findFirst({
    where: and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)),
  });
  if (!row) return null;
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return null;

  const userRow = await db.query.users.findFirst({
    where: eq(users.id, row.userId),
  });
  if (!userRow) return null;

  // Update lastUsedAt asynchronously (non-blocking)
  void db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.id))
    .catch(() => {});

  return {
    user: {
      id: userRow.id,
      oidcSub: userRow.oidcSub,
      email: userRow.email,
      displayName: userRow.displayName,
      avatarUrl: userRow.avatarUrl,
      unitSystem: userRow.unitSystem === 'imperial' ? 'imperial' : 'metric',
    },
    authMethod: 'api-key',
    scopes: (row.scopes as ApiKeyScope[]) || ['read'],
    allowedLocationIds: row.locationIds ?? null,
  };
}
