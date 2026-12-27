import {
  getCommerceServiceUrl,
  proxyAuthenticatedUpstream,
} from '@/lib/auth-bff';

async function proxyCommerce(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${getCommerceServiceUrl()}/v1/${path.join('/')}${incomingUrl.search}`;
  return proxyAuthenticatedUpstream(request, targetUrl);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyCommerce(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyCommerce(request, context);
}
