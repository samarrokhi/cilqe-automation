import { getCatalogServiceUrl, proxyAuthenticatedUpstream } from '@/lib/auth-bff';

async function proxyCatalog(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${getCatalogServiceUrl()}/v1/${path.join('/')}${incomingUrl.search}`;
  return proxyAuthenticatedUpstream(request, targetUrl);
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
