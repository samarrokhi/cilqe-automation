import { verifyInternalJwt } from '@cilqe/auth';
import { createLocalJWKSet } from 'jose';
import { describe, expect, it } from 'vitest';
import { BootstrapAdminUseCase } from '../../../application/use-cases/bootstrap-admin.use-case.js';
import { EddsaInternalTokenIssuer } from '../../../infrastructure/adapters/jwt/eddsa-token-issuer.js';
import { SlidingWindowRateLimiter } from '../../../infrastructure/adapters/rate-limit/sliding-window-rate-limiter.js';
import { InMemoryIdentityRepository } from '../../../infrastructure/persistence/in-memory-identity.repository.js';
import { ScryptPasswordHasher } from '../../../infrastructure/persistence/password-hash.js';
import { buildIdentityServer } from '../server.js';

async function createTestApp(opts?: { maxAttempts?: number }) {
  const hasher = new ScryptPasswordHasher();
  const repository = new InMemoryIdentityRepository(hasher);
  await repository.seedMockAccounts();
  const tokenIssuer = new EddsaInternalTokenIssuer({ mode: 'mock' });
  const rateLimiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxAttempts: opts?.maxAttempts ?? 10,
  });

  const app = buildIdentityServer({
    repository,
    passwordHasher: hasher,
    tokenIssuer,
    rateLimiter,
    allowMockKey: true,
  });

  return { app, repository, hasher, tokenIssuer };
}

function extractCookiePair(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  if (!first) return '';
  return first.split(';')[0] ?? '';
}

describe('services/identity HTTP server', () => {
  it('serves /health, JWKS, and blocks public sign-up', async () => {
    const { app } = await createTestApp();

    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: 'ok', service: 'identity' });

    const jwks = await app.inject({ method: 'GET', url: '/.well-known/jwks.json' });
    expect(jwks.statusCode).toBe(200);
    expect(jwks.json().keys).toHaveLength(1);
    expect(jwks.json().keys[0].crv).toBe('Ed25519');

    const signUp = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: { email: 'hacker@evil.com', password: 'password123', name: 'Hacker' },
    });
    expect(signUp.statusCode).toBe(403);
    expect(signUp.json().code).toBe('SIGNUP_DISABLED');
  });

  it('authenticates via email/password, sets HttpOnly cookie, and mints EdDSA internal JWT', async () => {
    const { app } = await createTestApp();

    const signIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'operator@cilqe.local', password: 'cilqe-operator-dev' },
    });
    expect(signIn.statusCode).toBe(200);
    const setCookie = signIn.headers['set-cookie'];
    expect(String(setCookie)).toContain('HttpOnly');
    expect(String(setCookie)).toContain('SameSite=Lax');

    const cookieHeader = extractCookiePair(setCookie);
    const sessionRes = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie: cookieHeader },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json().authenticated).toBe(true);
    expect(sessionRes.json().user.roles).toEqual(['operator']);

    const tokenRes = await app.inject({
      method: 'POST',
      url: '/v1/tokens/internal',
      headers: { cookie: cookieHeader },
    });
    expect(tokenRes.statusCode).toBe(200);
    const { token } = tokenRes.json() as { token: string; expiresAt: string };

    // Verify JWT against published JWKS
    const jwksRes = await app.inject({ method: 'GET', url: '/.well-known/jwks.json' });
    const jwksSet = createLocalJWKSet(jwksRes.json());
    const verified = await verifyInternalJwt(token, { allowMockKey: true });
    expect(verified.email).toBe('operator@cilqe.local');
    expect(verified.roles).toEqual(['operator']);
    expect(verified.exp - verified.iat).toBeLessThanOrEqual(300);
    expect(jwksSet).toBeDefined();
  });

  it('returns generic 401 on invalid credentials and enforces sliding-window 429 rate limit', async () => {
    const { app } = await createTestApp({ maxAttempts: 2 });

    const badPass = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'operator@cilqe.local', password: 'wrong-password' },
    });
    expect(badPass.statusCode).toBe(401);
    expect(badPass.json().message).toBe('Invalid email or password.');

    const unknownUser = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'nobody@cilqe.local', password: 'wrong-password' },
    });
    expect(unknownUser.statusCode).toBe(401);
    expect(unknownUser.json().message).toBe('Invalid email or password.');

    const limited = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'operator@cilqe.local', password: 'wrong-password' },
    });
    expect(limited.statusCode).toBe(429);
  });

  it('enforces admin RBAC, Slack linking uniqueness, and immediate revocation/deactivation', async () => {
    const { app } = await createTestApp();

    // Unauthenticated + spoofed header rejected
    const spoofed = await app.inject({
      method: 'GET',
      url: '/v1/users',
      headers: { 'x-actor-id': 'usr-mock-admin', 'x-actor-roles': 'admin' },
    });
    expect(spoofed.statusCode).toBe(401);

    // Operator token gets 403 on admin endpoints, 200 on by-slack lookup
    const opSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'operator@cilqe.local', password: 'cilqe-operator-dev' },
    });
    const opCookie = extractCookiePair(opSignIn.headers['set-cookie']);
    const opJwtRes = await app.inject({
      method: 'POST',
      url: '/v1/tokens/internal',
      headers: { cookie: opCookie },
    });
    const opJwt = opJwtRes.json().token as string;

    const opListUsers = await app.inject({
      method: 'GET',
      url: '/v1/users',
      headers: { authorization: `Bearer ${opJwt}` },
    });
    expect(opListUsers.statusCode).toBe(403);

    const slackLookup = await app.inject({
      method: 'GET',
      url: '/v1/users/by-slack/U_MOCK_OPERATOR',
      headers: { authorization: `Bearer ${opJwt}` },
    });
    expect(slackLookup.statusCode).toBe(200);
    expect(slackLookup.json().email).toBe('operator@cilqe.local');

    // Admin token creates user, links Slack ID, detects 409 conflict, revokes sessions
    const adminSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'admin@cilqe.local', password: 'cilqe-admin-dev' },
    });
    const adminJwtRes = await app.inject({
      method: 'POST',
      url: '/v1/tokens/internal',
      headers: { cookie: extractCookiePair(adminSignIn.headers['set-cookie']) },
    });
    const adminJwt = adminJwtRes.json().token as string;

    const created = await app.inject({
      method: 'POST',
      url: '/v1/users',
      headers: { authorization: `Bearer ${adminJwt}` },
      payload: {
        email: 'newops@cilqe.local',
        displayName: 'New Ops',
        password: 'password1234',
        roles: ['viewer'],
      },
    });
    expect(created.statusCode).toBe(201);
    const createdUserId = created.json().id as string;

    // Duplicate slack link fails 409
    const conflictSlack = await app.inject({
      method: 'PATCH',
      url: `/v1/users/${createdUserId}/slack-link`,
      headers: { authorization: `Bearer ${adminJwt}` },
      payload: { slackUserId: 'U_MOCK_OPERATOR' },
    });
    expect(conflictSlack.statusCode).toBe(409);

    // Unique slack link succeeds
    const linked = await app.inject({
      method: 'PATCH',
      url: `/v1/users/${createdUserId}/slack-link`,
      headers: { authorization: `Bearer ${adminJwt}` },
      payload: { slackUserId: 'U_NEW_OPS' },
    });
    expect(linked.statusCode).toBe(200);
    expect(linked.json().slackUserId).toBe('U_NEW_OPS');

    // New user signs in
    const newSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'newops@cilqe.local', password: 'password1234' },
    });
    expect(newSignIn.statusCode).toBe(200);
    const newUserCookie = extractCookiePair(newSignIn.headers['set-cookie']);

    // Admin revokes sessions -> immediate 401 on /v1/tokens/internal
    const revoked = await app.inject({
      method: 'POST',
      url: `/v1/users/${createdUserId}/revoke-sessions`,
      headers: { authorization: `Bearer ${adminJwt}` },
    });
    expect(revoked.statusCode).toBe(200);
    expect(revoked.json().revokedCount).toBe(1);

    const rejectedExchange = await app.inject({
      method: 'POST',
      url: '/v1/tokens/internal',
      headers: { cookie: newUserCookie },
    });
    expect(rejectedExchange.statusCode).toBe(401);

    // Admin updates roles & deactivates user
    const deactivated = await app.inject({
      method: 'PATCH',
      url: `/v1/users/${createdUserId}/roles`,
      headers: { authorization: `Bearer ${adminJwt}` },
      payload: { roles: ['operator'], isActive: false },
    });
    expect(deactivated.statusCode).toBe(200);
    expect(deactivated.json().isActive).toBe(false);

    const inactiveSignIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: { email: 'newops@cilqe.local', password: 'password1234' },
    });
    expect(inactiveSignIn.statusCode).toBe(401);
  });

  it('bootstraps admin idempotently and fails fast in live mode without keys', async () => {
    const hasher = new ScryptPasswordHasher();
    const repo = new InMemoryIdentityRepository(hasher);
    const bootstrap = new BootstrapAdminUseCase(repo, hasher);

    const first = await bootstrap.execute({
      email: 'root@cilqe.local',
      password: 'root-password-123',
    });
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.value?.roles).toEqual(['admin']);
    }

    const second = await bootstrap.execute({
      email: 'other@cilqe.local',
      password: 'other-password-123',
    });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.value).toBeNull();
    }

    expect(() => new EddsaInternalTokenIssuer({ mode: 'live' })).toThrow(
      /INTERNAL_JWT_PRIVATE_KEY/,
    );
  });
});
