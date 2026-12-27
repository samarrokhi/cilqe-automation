import type { InternalTokenResponse, UserProfileDto } from '@cilqe/generated-types';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'cilqe_session';

export function getIdentityServiceUrl(): string {
  return process.env.IDENTITY_SERVICE_URL ?? 'http://127.0.0.1:3002';
}

export function getCatalogServiceUrl(): string {
  return process.env.CATALOG_SERVICE_URL ?? 'http://127.0.0.1:3001';
}

export function getMerchandisingServiceUrl(): string {
  return process.env.MERCHANDISING_SERVICE_URL ?? 'http://127.0.0.1:3003';
}

export function getCreativeServiceUrl(): string {
  return process.env.CREATIVE_SERVICE_URL ?? 'http://127.0.0.1:3004';
}

export function getStagingHitlServiceUrl(): string {
  return process.env.STAGING_HITL_SERVICE_URL ?? 'http://127.0.0.1:3005';
}

export function getCommerceServiceUrl(): string {
  return process.env.COMMERCE_SERVICE_URL ?? 'http://127.0.0.1:3006';
}

export function sanitizeNextPath(rawNext: string | null | undefined): string {
  if (!rawNext) return '/';
  if (!rawNext.startsWith('/') || rawNext.startsWith('//') || rawNext.includes('\\')) {
    return '/';
  }
  return rawNext;
}

export function validateOriginParity(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }

  const targetHost = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!targetHost) {
    return false;
  }

  try {
    const parsed = new URL(origin);
    return parsed.host === targetHost;
  } catch {
    return false;
  }
}

export interface ServerSessionResult {
  readonly authenticated: boolean;
  readonly user: UserProfileDto | null;
}

export async function getServerSession(cookieHeader: string): Promise<ServerSessionResult> {
  if (!cookieHeader) {
    return { authenticated: false, user: null };
  }

  try {
    const response = await fetch(`${getIdentityServiceUrl()}/api/auth/get-session`, {
      method: 'GET',
      headers: { cookie: cookieHeader },
      cache: 'no-store',
    });
    if (!response.ok) {
      return { authenticated: false, user: null };
    }
    const data = (await response.json()) as {
      authenticated?: boolean;
      user?: UserProfileDto | null;
    };
    if (!data.authenticated || !data.user) {
      return { authenticated: false, user: null };
    }
    return { authenticated: true, user: data.user };
  } catch {
    return { authenticated: false, user: null };
  }
}

export async function exchangeSessionForInternalJwt(
  cookieHeader: string,
): Promise<InternalTokenResponse | null> {
  if (!cookieHeader) return null;

  try {
    const response = await fetch(`${getIdentityServiceUrl()}/v1/tokens/internal`, {
      method: 'POST',
      headers: { cookie: cookieHeader },
      cache: 'no-store',
    });
    if (!response.ok) return null;
    return (await response.json()) as InternalTokenResponse;
  } catch {
    return null;
  }
}

export async function proxyAuthenticatedUpstream(
  request: Request,
  targetUrl: string,
): Promise<Response> {
  if (!validateOriginParity(request)) {
    return NextResponse.json(
      { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request Origin does not match Host.' },
      { status: 403 },
    );
  }

  const cookieHeader = request.headers.get('cookie') ?? '';
  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    return NextResponse.json(
      { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      { status: 401 },
    );
  }

  const forwardHeaders = new Headers();
  forwardHeaders.set('authorization', `Bearer ${exchanged.token}`);
  const contentType = request.headers.get('content-type');
  if (contentType) {
    forwardHeaders.set('content-type', contentType);
  }
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) {
    forwardHeaders.set('idempotency-key', idempotencyKey);
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody ? await request.arrayBuffer() : undefined;

  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers: forwardHeaders,
    ...(body !== undefined ? { body } : {}),
    cache: 'no-store',
  });

  const isNullBodyStatus = upstream.status === 204 || upstream.status === 304;
  if (isNullBodyStatus) {
    return new NextResponse(null, { status: upstream.status });
  }

  const responseHeaders = new Headers();
  responseHeaders.set(
    'content-type',
    upstream.headers.get('content-type') ?? 'application/json',
  );
  const etag = upstream.headers.get('etag');
  if (etag) responseHeaders.set('etag', etag);
  const cacheControl = upstream.headers.get('cache-control');
  if (cacheControl) responseHeaders.set('cache-control', cacheControl);

  const responseBody = await upstream.arrayBuffer();
  return new NextResponse(responseBody, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
