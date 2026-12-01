import { NextResponse } from 'next/server';
import { getIdentityServiceUrl, validateOriginParity } from '@/lib/auth-bff';

async function proxyAuth(
  request: Request,
  context: { params: Promise<{ all: string[] }> },
): Promise<Response> {
  if (!validateOriginParity(request)) {
    return NextResponse.json(
      { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request Origin does not match Host.' },
      { status: 403 },
    );
  }

  const { all } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${getIdentityServiceUrl()}/api/auth/${all.join('/')}${incomingUrl.search}`;

  const forwardHeaders = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) forwardHeaders.set('cookie', cookie);
  const contentType = request.headers.get('content-type');
  if (contentType) forwardHeaders.set('content-type', contentType);
  const userAgent = request.headers.get('user-agent');
  if (userAgent) forwardHeaders.set('user-agent', userAgent);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody ? await request.text() : undefined;

  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers: forwardHeaders,
    ...(body !== undefined ? { body } : {}),
    cache: 'no-store',
  });

  const responseText = await upstream.text();
  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get('content-type');
  if (upstreamType) {
    responseHeaders.set('content-type', upstreamType);
  }

  const setCookies = upstream.headers.getSetCookie();
  for (const cookieVal of setCookies) {
    responseHeaders.append('set-cookie', cookieVal);
  }

  return new NextResponse(responseText, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ all: string[] }> },
): Promise<Response> {
  return proxyAuth(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ all: string[] }> },
): Promise<Response> {
  return proxyAuth(request, context);
}
