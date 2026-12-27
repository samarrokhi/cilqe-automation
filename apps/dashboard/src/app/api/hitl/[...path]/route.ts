import {
  getStagingHitlServiceUrl,
  proxyAuthenticatedUpstream,
} from '@/lib/auth-bff';

async function proxyHitl(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${getStagingHitlServiceUrl()}/v1/${path.join('/')}${incomingUrl.search}`;
  return proxyAuthenticatedUpstream(request, targetUrl);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyHitl(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyHitl(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyHitl(request, context);
}
