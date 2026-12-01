import { getIdentityServiceUrl, proxyAuthenticatedUpstream } from '@/lib/auth-bff';

export async function GET(request: Request): Promise<Response> {
  return proxyAuthenticatedUpstream(request, `${getIdentityServiceUrl()}/v1/users`);
}

export async function POST(request: Request): Promise<Response> {
  return proxyAuthenticatedUpstream(request, `${getIdentityServiceUrl()}/v1/users`);
}
