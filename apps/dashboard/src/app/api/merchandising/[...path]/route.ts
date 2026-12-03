import {
  getMerchandisingServiceUrl,
  proxyAuthenticatedUpstream,
} from '@/lib/auth-bff';

async function proxyMerchandising(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const incomingUrl = new URL(request.url);
  const targetUrl = `${getMerchandisingServiceUrl()}/v1/${path.join('/')}${incomingUrl.search}`;
  return proxyAuthenticatedUpstream(request, targetUrl);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyMerchandising(request, context);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyMerchandising(request, context);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyMerchandising(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyMerchandising(request, context);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return proxyMerchandising(request, context);
}
