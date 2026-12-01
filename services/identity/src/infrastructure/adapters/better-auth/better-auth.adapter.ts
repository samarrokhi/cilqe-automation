import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../persistence/schema.js';

export const SESSION_COOKIE_NAME = 'cilqe_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface OAuthProviderAvailability {
  readonly google: boolean;
  readonly slack: boolean;
}

export interface BetterAuthConfigOptions {
  readonly allowPublicSignup?: boolean;
  readonly baseUrl?: string;
  readonly secret?: string;
  readonly env?: NodeJS.ProcessEnv;
}

export function resolveOAuthProviderAvailability(
  env: NodeJS.ProcessEnv = process.env,
): OAuthProviderAvailability {
  const google =
    env.AUTH_GOOGLE_ENABLED === 'true' &&
    Boolean(env.GOOGLE_CLIENT_ID) &&
    Boolean(env.GOOGLE_CLIENT_SECRET);
  const slack =
    env.AUTH_SLACK_ENABLED === 'true' &&
    Boolean(env.SLACK_CLIENT_ID) &&
    Boolean(env.SLACK_CLIENT_SECRET);

  return { google, slack };
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (key.length > 0) {
      try {
        cookies[key] = decodeURIComponent(rawVal);
      } catch {
        cookies[key] = rawVal;
      }
    }
  }
  return cookies;
}

export function extractSessionTokenFromCookie(cookieHeader: string | undefined): string | undefined {
  const cookies = parseCookieHeader(cookieHeader);
  const token = cookies[SESSION_COOKIE_NAME];
  return token && token.length > 0 ? token : undefined;
}

function resolveCookieSecure(override?: boolean): boolean {
  if (override !== undefined) return override;
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export function buildSessionSetCookieHeader(
  token: string,
  options: { maxAgeSeconds?: number; isProduction?: boolean } = {},
): string {
  const maxAge = options.maxAgeSeconds ?? SESSION_MAX_AGE_SECONDS;
  const isSecure = resolveCookieSecure(options.isProduction);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(isProduction?: boolean): string {
  const isSecure = resolveCookieSecure(isProduction);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function createBetterAuthInstance(
  db: NodePgDatabase<typeof schema>,
  options: BetterAuthConfigOptions = {},
) {
  const env = options.env ?? process.env;
  const allowPublicSignup = options.allowPublicSignup ?? env.ALLOW_PUBLIC_SIGNUP === 'true';
  const availability = resolveOAuthProviderAvailability(env);

  const socialProviders: Record<
    string,
    { clientId: string; clientSecret: string; disableImplicitSignUp: boolean }
  > = {};

  if (availability.google && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      disableImplicitSignUp: !allowPublicSignup,
    };
  }

  if (availability.slack && env.SLACK_CLIENT_ID && env.SLACK_CLIENT_SECRET) {
    socialProviders.slack = {
      clientId: env.SLACK_CLIENT_ID,
      clientSecret: env.SLACK_CLIENT_SECRET,
      disableImplicitSignUp: !allowPublicSignup,
    };
  }

  return betterAuth({
    baseURL: options.baseUrl ?? env.BETTER_AUTH_URL ?? 'http://127.0.0.1:3002',
    secret: options.secret ?? env.BETTER_AUTH_SECRET ?? 'cilqe-dev-better-auth-secret-32chars',
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema,
      usePlural: true,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !allowPublicSignup,
    },
    ...(Object.keys(socialProviders).length > 0 ? { socialProviders } : {}),
  });
}

export type BetterAuthInstance = ReturnType<typeof createBetterAuthInstance>;
