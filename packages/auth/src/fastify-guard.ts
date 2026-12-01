import type { FastifyReply, FastifyRequest } from 'fastify';
import { requireRoles, verifyInternalJwt, type VerifyInternalJwtOptions } from './jwt.js';
import { AuthError, type OperatorClaims, type Role } from './types.js';

declare module 'fastify' {
  interface FastifyRequest {
    actor?: OperatorClaims;
  }
}

export interface FastifyAuthGuardOptions extends VerifyInternalJwtOptions {
  readonly allowedRoles?: readonly Role[];
  readonly optional?: boolean;
}

function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) return null;
  return match[1].trim();
}

export function createFastifyAuthGuard(options: FastifyAuthGuardOptions = {}) {
  const allowedRoles = options.allowedRoles ?? [];
  const optional = options.optional ?? false;

  return async function fastifyAuthGuard(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    // INV-AUTH-01: Never trust raw X-Actor-Id or X-Actor-Roles headers; verify Authorization Bearer JWT only.
    const rawHeader = request.headers.authorization;
    const token = extractBearerToken(typeof rawHeader === 'string' ? rawHeader : undefined);

    if (!token) {
      if (optional) return;
      await reply.status(401).send({
        code: 'UNAUTHORIZED',
        message: 'Missing or malformed Authorization Bearer token.',
      });
      return;
    }

    try {
      const claims = await verifyInternalJwt(token, options);
      if (allowedRoles.length > 0) {
        requireRoles(claims, allowedRoles);
      }
      request.actor = claims;
    } catch (err) {
      if (err instanceof AuthError) {
        await reply.status(err.statusCode).send({
          code: err.code,
          message: err.message,
        });
        return;
      }
      await reply.status(401).send({
        code: 'UNAUTHORIZED',
        message: 'Failed to authenticate internal JWT.',
      });
    }
  };
}
