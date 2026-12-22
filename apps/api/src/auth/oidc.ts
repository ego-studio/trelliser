import * as client from 'openid-client';
import { eq, lt } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import { randomToken, sha256Hex } from '../lib/crypto.js';
import { upsertOidcUser } from './jwt.js';
import type { AuthContext } from './types.js';

export const SESSION_COOKIE = 'trelliser_session';
const OIDC_FLOW_COOKIE = 'trelliser_oidc_flow';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

let cachedOidcConfig: { cfg: client.Configuration; fetchedAt: number } | null = null;

async function getOidcConfiguration(): Promise<client.Configuration> {
  const now = Date.now();
  if (cachedOidcConfig && now - cachedOidcConfig.fetchedAt < 5 * 60_000) {
    return cachedOidcConfig.cfg;
  }

  const issuer = new URL(config.oidc.issuerUrl);
  const execute: client.DiscoveryRequestOptions['execute'] =
    issuer.protocol === 'http:' ? [client.allowInsecureRequests] : undefined;

  const cfg = await client.discovery(
    issuer,
    config.oidc.clientId,
    config.oidc.clientSecret || undefined,
    config.oidc.clientSecret ? client.ClientSecretPost(config.oidc.clientSecret) : client.None(),
    execute ? { execute } : undefined,
  );

  cachedOidcConfig = { cfg, fetchedAt: now };
  return cfg;
}

function getPublicOrigin(c: Context): string {
  if (config.isDev) {
    const forwardedHost = c.req.header('x-forwarded-host')?.split(',')[0]?.trim();
    if (forwardedHost) {
      const forwardedProto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() || 'http';
      return `${forwardedProto}://${forwardedHost}`;
    }
  }
  return config.publicUrl;
}

export async function startOidcLogin(c: Context): Promise<Response> {
  const oidcCfg = await getOidcConfiguration();
  const codeVerifier = client.randomPKCECodeVerifier();
  const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);
  const state = client.randomState();
  const returnTo = c.req.query('returnTo') || '/';

  const origin = getPublicOrigin(c);
  const redirectUri = `${origin}/api/auth/callback`;
  const authUrl = client.buildAuthorizationUrl(oidcCfg, {
    redirect_uri: redirectUri,
    scope: config.oidc.scopes,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
  });

  setCookie(
    c,
    OIDC_FLOW_COOKIE,
    JSON.stringify({ codeVerifier, state, returnTo: returnTo.startsWith('/') ? returnTo : '/' }),
    {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.publicUrl.startsWith('https://'),
      path: '/api/auth',
      maxAge: 600,
    },
  );

  return c.redirect(authUrl.href);
}

export async function handleOidcCallback(c: Context): Promise<Response> {
  const rawFlow = getCookie(c, OIDC_FLOW_COOKIE);
  deleteCookie(c, OIDC_FLOW_COOKIE, { path: '/api/auth' });
  if (!rawFlow) {
    return c.json({ error: 'Missing or expired OIDC login state' }, 400);
  }

  let flow: { codeVerifier: string; state: string; returnTo: string };
  try {
    flow = JSON.parse(rawFlow);
  } catch {
    return c.json({ error: 'Corrupted OIDC state cookie' }, 400);
  }

  const oidcCfg = await getOidcConfiguration();
  const reqUrl = new URL(c.req.url);
  const origin = getPublicOrigin(c);
  const currentUrl = new URL(`${origin}${reqUrl.pathname}${reqUrl.search}`);

  const tokenSet = await client.authorizationCodeGrant(oidcCfg, currentUrl, {
    pkceCodeVerifier: flow.codeVerifier,
    expectedState: flow.state,
  });

  const idClaims = tokenSet.claims();
  let sub = idClaims?.sub;
  let email = typeof idClaims?.email === 'string' ? idClaims.email : undefined;
  let name = typeof idClaims?.name === 'string' ? idClaims.name : undefined;
  let preferredUsername =
    typeof idClaims?.preferred_username === 'string' ? idClaims.preferred_username : undefined;
  let picture = typeof idClaims?.picture === 'string' ? idClaims.picture : undefined;

  if ((!email || !name) && tokenSet.access_token && sub) {
    try {
      const userInfo = await client.fetchUserInfo(oidcCfg, tokenSet.access_token, sub);
      email = email || (typeof userInfo.email === 'string' ? userInfo.email : undefined);
      name = name || (typeof userInfo.name === 'string' ? userInfo.name : undefined);
      preferredUsername =
        preferredUsername ||
        (typeof userInfo.preferred_username === 'string'
          ? userInfo.preferred_username
          : undefined);
      picture = picture || (typeof userInfo.picture === 'string' ? userInfo.picture : undefined);
    } catch {
      // Some providers omit userinfo; ID token claims are sufficient
    }
  }

  if (!sub) {
    return c.json({ error: 'OIDC provider did not return a subject (sub) claim' }, 401);
  }

  const user = await upsertOidcUser({
    sub,
    email,
    name,
    preferred_username: preferredUsername,
    picture,
  });

  const rawSessionToken = randomToken(32);
  const tokenHash = sha256Hex(rawSessionToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    tokenHash,
    userId: user.id,
    expiresAt,
  });

  // Opportunistic cleanup of expired sessions
  void db
    .delete(sessions)
    .where(lt(sessions.expiresAt, new Date()))
    .catch(() => {});

  setCookie(c, SESSION_COOKIE, rawSessionToken, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.publicUrl.startsWith('https://'),
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });

  return c.redirect(flow.returnTo || '/');
}

export async function authenticateSessionCookie(c: Context): Promise<AuthContext | null> {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const sess = await db.query.sessions.findFirst({
    where: eq(sessions.tokenHash, tokenHash),
  });
  if (!sess) return null;
  if (sess.expiresAt.getTime() < Date.now()) {
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    return null;
  }

  const userRow = await db.query.users.findFirst({
    where: eq(users.id, sess.userId),
  });
  if (!userRow) return null;

  return {
    user: {
      id: userRow.id,
      oidcSub: userRow.oidcSub,
      email: userRow.email,
      displayName: userRow.displayName,
      avatarUrl: userRow.avatarUrl,
      unitSystem: userRow.unitSystem === 'imperial' ? 'imperial' : 'metric',
    },
    authMethod: 'session',
    scopes: ['read', 'write', 'weather:write'],
    allowedLocationIds: null,
  };
}

export async function logoutSession(c: Context): Promise<void> {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (rawToken) {
    await db.delete(sessions).where(eq(sessions.tokenHash, sha256Hex(rawToken)));
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}
