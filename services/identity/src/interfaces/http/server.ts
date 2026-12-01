import Fastify, { type FastifyInstance } from 'fastify';
import {
  DEFAULT_JWT_AUDIENCE,
  DEFAULT_JWT_ISSUER,
  createFastifyAuthGuard,
} from '@cilqe/auth';
import type { DomainError } from '@cilqe/domain-primitives';
import {
  validateCreateUserRequest,
  validateLinkSlackUserRequest,
  validateUpdateUserRolesRequest,
  type UserProfileDto,
} from '@cilqe/generated-types';
import { resolveProviderConfig } from '@cilqe/observability';
import { CreateOperatorUserUseCase } from '../../application/use-cases/create-operator-user.use-case.js';
import { ExchangeInternalTokenUseCase } from '../../application/use-cases/exchange-internal-token.use-case.js';
import { GetUserBySlackUseCase } from '../../application/use-cases/get-user-by-slack.use-case.js';
import { LinkSlackUserUseCase } from '../../application/use-cases/link-slack-user.use-case.js';
import { ListOperatorUsersUseCase } from '../../application/use-cases/list-operator-users.use-case.js';
import { RevokeUserSessionsUseCase } from '../../application/use-cases/revoke-user-sessions.use-case.js';
import { SignInUseCase } from '../../application/use-cases/sign-in.use-case.js';
import { UpdateOperatorRolesUseCase } from '../../application/use-cases/update-operator-roles.use-case.js';
import type { OperatorIdentityProps } from '../../domain/entities/operator-identity.js';
import type { IdentityRepository } from '../../domain/ports/identity.repository.js';
import type { PasswordHasherPort } from '../../domain/ports/password-hasher.port.js';
import type { SignInRateLimiterPort } from '../../domain/ports/rate-limiter.port.js';
import type { InternalTokenIssuerPort } from '../../domain/ports/token-issuer.port.js';
import {
  type BetterAuthInstance,
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
  extractSessionTokenFromCookie,
  resolveOAuthProviderAvailability,
} from '../../infrastructure/adapters/better-auth/better-auth.adapter.js';
import { SlidingWindowRateLimiter } from '../../infrastructure/adapters/rate-limit/sliding-window-rate-limiter.js';

export interface BuildIdentityServerDeps {
  readonly repository: IdentityRepository;
  readonly passwordHasher: PasswordHasherPort;
  readonly tokenIssuer: InternalTokenIssuerPort;
  readonly rateLimiter?: SignInRateLimiterPort;
  readonly allowPublicSignup?: boolean;
  readonly publicKeyPem?: string;
  readonly jwksUrl?: string;
  readonly allowMockKey?: boolean;
  readonly betterAuth?: BetterAuthInstance;
}

function toUserProfileDto(props: OperatorIdentityProps): UserProfileDto {
  return {
    id: props.id,
    email: props.email,
    displayName: props.displayName,
    roles: [...props.roles] as UserProfileDto['roles'],
    slackUserId: props.slackUserId,
    isActive: props.isActive,
    createdAt: props.createdAt,
    updatedAt: props.updatedAt,
  };
}

function mapDomainErrorStatus(error: DomainError): number {
  switch (error.code) {
    case 'USER_NOT_FOUND':
      return 404;
    case 'EMAIL_CONFLICT':
    case 'SLACK_USER_CONFLICT':
      return 409;
    case 'INVALID_CREDENTIALS':
    case 'UNAUTHORIZED':
      return 401;
    case 'RATE_LIMITED':
      return 429;
    default:
      return 400;
  }
}

export function buildIdentityServer(deps: BuildIdentityServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const providerConfig = resolveProviderConfig();
  const allowPublicSignup =
    deps.allowPublicSignup ?? process.env.ALLOW_PUBLIC_SIGNUP === 'true';
  const rateLimiter = deps.rateLimiter ?? new SlidingWindowRateLimiter();

  const authGuardOptions = {
    issuer: DEFAULT_JWT_ISSUER,
    audience: DEFAULT_JWT_AUDIENCE,
    allowMockKey: deps.allowMockKey ?? providerConfig.mode === 'mock',
    ...(deps.publicKeyPem !== undefined ? { publicKeyPem: deps.publicKeyPem } : {}),
    ...(deps.jwksUrl !== undefined ? { jwksUrl: deps.jwksUrl } : {}),
  };

  const adminGuard = createFastifyAuthGuard({
    ...authGuardOptions,
    allowedRoles: ['admin'],
  });
  const serviceLookupGuard = createFastifyAuthGuard({
    ...authGuardOptions,
    allowedRoles: ['operator', 'admin'],
  });

  const signInUseCase = new SignInUseCase(deps.repository, rateLimiter);
  const exchangeTokenUseCase = new ExchangeInternalTokenUseCase(
    deps.repository,
    deps.tokenIssuer,
  );
  const createUserUseCase = new CreateOperatorUserUseCase(
    deps.repository,
    deps.passwordHasher,
  );
  const listUsersUseCase = new ListOperatorUsersUseCase(deps.repository);
  const updateRolesUseCase = new UpdateOperatorRolesUseCase(deps.repository);
  const linkSlackUseCase = new LinkSlackUserUseCase(deps.repository);
  const revokeSessionsUseCase = new RevokeUserSessionsUseCase(deps.repository);
  const getBySlackUseCase = new GetUserBySlackUseCase(deps.repository);

  app.get('/health', async () => ({
    status: 'ok',
    service: 'identity',
  }));

  app.get('/.well-known/jwks.json', async () => {
    return deps.tokenIssuer.getJwks();
  });

  app.post('/v1/tokens/internal', async (request, reply) => {
    const sessionToken = extractSessionTokenFromCookie(request.headers.cookie);
    const result = await exchangeTokenUseCase.execute(sessionToken);
    if (!result.ok) {
      return reply.status(401).send({
        code: result.error.code,
        message: result.error.message,
      });
    }
    return reply.status(200).send(result.value);
  });

  app.get('/api/auth/providers', async () => {
    return resolveOAuthProviderAvailability();
  });

  app.get('/api/auth/get-session', async (request, reply) => {
    const sessionToken = extractSessionTokenFromCookie(request.headers.cookie);
    if (!sessionToken) {
      return reply.status(200).send({ authenticated: false, session: null, user: null });
    }

    const found = await deps.repository.findSessionByToken(sessionToken);
    if (!found || Date.parse(found.session.expiresAt) <= Date.now() || !found.user.isActive) {
      if (found && !found.user.isActive) {
        await deps.repository.revokeUserSessions(found.user.id);
      }
      return reply.status(200).send({ authenticated: false, session: null, user: null });
    }

    return reply.status(200).send({
      authenticated: true,
      session: {
        id: found.session.id,
        userId: found.session.userId,
        expiresAt: found.session.expiresAt,
      },
      user: toUserProfileDto(found.user.toProps()),
    });
  });

  app.post('/api/auth/sign-up/email', async (_request, reply) => {
    if (!allowPublicSignup) {
      return reply.status(403).send({
        code: 'SIGNUP_DISABLED',
        message: 'Public registration is disabled. Contact an administrator.',
      });
    }
    return reply.status(403).send({
      code: 'SIGNUP_DISABLED',
      message: 'Operator provisioning must be performed by an administrator.',
    });
  });

  app.post('/api/auth/sign-in/email', async (request, reply) => {
    const body = request.body as { email?: unknown; password?: unknown } | null | undefined;
    const email = typeof body?.email === 'string' ? body.email : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email.trim() || !password) {
      return reply.status(401).send({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const userAgentHeader = request.headers['user-agent'];
    const result = await signInUseCase.execute({
      email,
      password,
      ipAddress: request.ip,
      ...(typeof userAgentHeader === 'string' ? { userAgent: userAgentHeader } : {}),
    });

    if (!result.ok) {
      const status = mapDomainErrorStatus(result.error);
      if (status === 429 && result.error.details?.retryAfterSeconds) {
        reply.header('Retry-After', String(result.error.details.retryAfterSeconds));
      }
      return reply.status(status).send({
        code: result.error.code,
        message: result.error.message,
      });
    }

    reply.header('Set-Cookie', buildSessionSetCookieHeader(result.value.session.token));
    return reply.status(200).send({
      user: toUserProfileDto(result.value.user),
      session: {
        id: result.value.session.id,
        expiresAt: result.value.session.expiresAt,
      },
    });
  });

  app.post('/api/auth/sign-out', async (request, reply) => {
    const sessionToken = extractSessionTokenFromCookie(request.headers.cookie);
    if (sessionToken) {
      await deps.repository.deleteSessionByToken(sessionToken);
    }
    reply.header('Set-Cookie', buildClearSessionCookieHeader());
    return reply.status(200).send({ success: true });
  });

  app.all('/api/auth/*', async (request, reply) => {
    if (!allowPublicSignup && request.url.includes('/sign-up')) {
      return reply.status(403).send({
        code: 'SIGNUP_DISABLED',
        message: 'Public registration is disabled.',
      });
    }

    if (!deps.betterAuth) {
      return reply.status(404).send({
        code: 'NOT_FOUND',
        message: 'Auth endpoint not configured in current mode.',
      });
    }

    const url = new URL(request.url, `http://${request.headers.host ?? '127.0.0.1:3002'}`);
    const headers = new Headers();
    for (const [k, v] of Object.entries(request.headers)) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const webRequest = new Request(url.toString(), {
      method: request.method,
      headers,
      ...(hasBody && request.body !== undefined ? { body: JSON.stringify(request.body) } : {}),
    });

    const webResponse = await deps.betterAuth.handler(webRequest);
    reply.status(webResponse.status);
    webResponse.headers.forEach((value, key) => {
      reply.header(key, value);
    });
    const text = await webResponse.text();
    return reply.send(text);
  });

  app.get(
    '/v1/users',
    { preHandler: adminGuard },
    async () => {
      const users = await listUsersUseCase.execute();
      return { items: users.map(toUserProfileDto) };
    },
  );

  app.post(
    '/v1/users',
    { preHandler: adminGuard },
    async (request, reply) => {
      const validation = validateCreateUserRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed CreateUserRequest schema validation.',
        });
      }

      const result = await createUserUseCase.execute({
        email: validation.data.email,
        displayName: validation.data.displayName,
        password: validation.data.password,
        roles: validation.data.roles,
        slackUserId: validation.data.slackUserId ?? null,
        actorId: request.actor?.sub ?? 'admin',
      });

      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(201).send(toUserProfileDto(result.value));
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/v1/users/:id/roles',
    { preHandler: adminGuard },
    async (request, reply) => {
      const validation = validateUpdateUserRolesRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed UpdateUserRolesRequest schema validation.',
        });
      }

      const result = await updateRolesUseCase.execute({
        userId: request.params.id,
        roles: validation.data.roles,
        ...(validation.data.isActive !== undefined ? { isActive: validation.data.isActive } : {}),
        actorId: request.actor?.sub ?? 'admin',
      });

      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(200).send(toUserProfileDto(result.value));
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/v1/users/:id/slack-link',
    { preHandler: adminGuard },
    async (request, reply) => {
      const validation = validateLinkSlackUserRequest(request.body);
      if (!validation.ok || !validation.data) {
        return reply.status(400).send({
          code: 'CONTRACT_VALIDATION_ERROR',
          message: 'Request body failed LinkSlackUserRequest schema validation.',
        });
      }

      const result = await linkSlackUseCase.execute({
        userId: request.params.id,
        slackUserId: validation.data.slackUserId,
      });

      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(200).send(toUserProfileDto(result.value));
    },
  );

  app.post<{ Params: { id: string } }>(
    '/v1/users/:id/revoke-sessions',
    { preHandler: adminGuard },
    async (request, reply) => {
      const result = await revokeSessionsUseCase.execute(request.params.id);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(200).send(result.value);
    },
  );

  app.get<{ Params: { slackUserId: string } }>(
    '/v1/users/by-slack/:slackUserId',
    { preHandler: serviceLookupGuard },
    async (request, reply) => {
      const result = await getBySlackUseCase.execute(request.params.slackUserId);
      if (!result.ok) {
        return reply.status(mapDomainErrorStatus(result.error)).send({
          code: result.error.code,
          message: result.error.message,
        });
      }

      return reply.status(200).send(toUserProfileDto(result.value));
    },
  );

  return app;
}
