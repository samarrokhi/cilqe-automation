import Fastify from 'fastify';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import {
  AuthError,
  MOCK_TEST_KEYS,
  createFastifyAuthGuard,
  issueMockInternalJwt,
  requireRoles,
  verifyInternalJwt,
} from '../index.js';

describe('@cilqe/auth', () => {
  it('verifies a valid EdDSA internal JWT and enforces TTL <= 300s', async () => {
    const { token } = await issueMockInternalJwt({
      sub: 'usr-op-1',
      email: 'op@cilqe.local',
      displayName: 'Ops Lead',
      roles: ['operator'],
      slackUserId: 'U12345',
      ttlSeconds: 120,
    });

    const claims = await verifyInternalJwt(token, {
      publicKeyPem: MOCK_TEST_KEYS.publicKeyPem,
    });

    expect(claims.sub).toBe('usr-op-1');
    expect(claims.email).toBe('op@cilqe.local');
    expect(claims.displayName).toBe('Ops Lead');
    expect(claims.roles).toEqual(['operator']);
    expect(claims.slackUserId).toBe('U12345');
  });

  it('rejects tampered, expired, wrong-alg, and over-TTL JWTs', async () => {
    const valid = await issueMockInternalJwt({ ttlSeconds: 120 });
    const parts = valid.token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.tampered_sig`;
    await expect(
      verifyInternalJwt(tampered, { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem }),
    ).rejects.toThrow(AuthError);

    const expired = await issueMockInternalJwt({
      iatSeconds: Math.floor(Date.now() / 1000) - 400,
      ttlSeconds: 60,
    });
    await expect(
      verifyInternalJwt(expired.token, { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem }),
    ).rejects.toThrow(AuthError);

    const overTtl = await issueMockInternalJwt({ ttlSeconds: 600 });
    await expect(
      verifyInternalJwt(overTtl.token, { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem }),
    ).rejects.toThrow(/TTL exceeds maximum/);

    const hs256Token = await new SignJWT({ email: 'a@b.c', roles: ['admin'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('cilqe-identity')
      .setAudience('cilqe-internal')
      .setSubject('usr-1')
      .setJti('jti-1')
      .setIssuedAt()
      .setExpirationTime('120s')
      .sign(new TextEncoder().encode('super-secret-symmetric-key-32-bytes!'));

    await expect(
      verifyInternalJwt(hs256Token, { publicKeyPem: MOCK_TEST_KEYS.publicKeyPem }),
    ).rejects.toThrow(AuthError);
  });

  it('enforces roles with requireRoles', async () => {
    const { claims } = await issueMockInternalJwt({ roles: ['viewer'] });
    expect(() => requireRoles(claims, ['viewer', 'operator'])).not.toThrow();
    expect(() => requireRoles(claims, ['operator', 'admin'])).toThrow(AuthError);
  });

  it('enforces Fastify auth guard, rejects spoofed X-Actor-Id headers, and populates request.actor', async () => {
    const app = Fastify({ logger: false });

    app.get(
      '/protected',
      {
        preHandler: createFastifyAuthGuard({
          allowedRoles: ['operator', 'admin'],
          allowMockKey: true,
        }),
      },
      async (req) => ({ actor: req.actor }),
    );

    app.get(
      '/optional',
      {
        preHandler: createFastifyAuthGuard({
          optional: true,
          allowMockKey: true,
        }),
      },
      async (req) => ({ actor: req.actor ?? null }),
    );

    // Spoofed headers without Bearer JWT must fail with 401
    const spoofed = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: {
        'x-actor-id': 'admin',
        'x-actor-roles': 'admin',
      },
    });
    expect(spoofed.statusCode).toBe(401);

    // Viewer lacks operator/admin role -> 403
    const viewer = await issueMockInternalJwt({ sub: 'u-view', roles: ['viewer'] });
    const forbidden = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: {
        authorization: `Bearer ${viewer.token}`,
      },
    });
    expect(forbidden.statusCode).toBe(403);

    // Operator succeeds -> 200 with verified actor
    const operator = await issueMockInternalJwt({
      sub: 'u-op',
      email: 'operator@cilqe.local',
      roles: ['operator'],
    });
    const allowed = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'x-actor-id': 'spoofed-other-user',
      },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json().actor.sub).toBe('u-op');
    expect(allowed.json().actor.email).toBe('operator@cilqe.local');

    // Optional route without auth -> 200 with null actor
    const opt = await app.inject({ method: 'GET', url: '/optional' });
    expect(opt.statusCode).toBe(200);
    expect(opt.json().actor).toBeNull();
  });
});
