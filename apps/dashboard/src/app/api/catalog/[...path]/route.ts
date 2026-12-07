import { NextResponse } from 'next/server';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  proxyAuthenticatedUpstream,
  validateOriginParity,
} from '@/lib/auth-bff';
import {
  buildBffCacheKey,
  fetchWithBffCache,
  getCatalogBffCachePolicy,
} from '@/lib/bff-catalog-cache';

async function proxyCatalog(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const joinedPath = path.join('/');
  const targetUrl = `${getCatalogServiceUrl()}/v1/${joinedPath}${incomingUrl.search}`;

  const forceRefresh = request.headers.get('x-cilqe-refresh') === '1';
  const policy = forceRefresh ? null : getCatalogBffCachePolicy(request.method, path);
  if (!policy) {
    const upstreamRes = await proxyAuthenticatedUpstream(request, targetUrl);
    upstreamRes.headers.set('x-cilqe-bff-cache', 'BYPASS');
    return upstreamRes;
  }

  if (!validateOriginParity(request)) {
    return NextResponse.json(
      {
        code: 'CSRF_ORIGIN_MISMATCH',
        message: 'Request Origin does not match Host.',
      },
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

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const rawBody = hasBody ? await request.text() : undefined;
  const cacheKey = buildBffCacheKey(
    request.method,
    joinedPath,
    incomingUrl.search,
    rawBody,
  );

  const forwardHeaders = new Headers();
  forwardHeaders.set('authorization', `Bearer ${exchanged.token}`);
  const contentType = request.headers.get('content-type');
  if (contentType) {
    forwardHeaders.set('content-type', contentType);
  }

  const { entry, cacheStatus } = await fetchWithBffCache(
    cacheKey,
    policy.ttlMs,
    async () => {
      const upstream = await fetch(targetUrl, {
        method: request.method,
        headers: forwardHeaders,
        ...(rawBody !== undefined ? { body: rawBody } : {}),
        cache: 'no-store',
      });
      return {
        status: upstream.status,
        contentType: upstream.headers.get('content-type') ?? 'application/json',
        body: await upstream.text(),
      };
    },
  );

  return new NextResponse(entry.body, {
    status: entry.status,
    headers: {
      'content-type': entry.contentType,
      'x-cilqe-bff-cache': cacheStatus,
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyCatalog(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyCatalog(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyCatalog(request, context);
}
