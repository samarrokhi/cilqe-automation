import { getIdentityServiceUrl, proxyAuthenticatedUpstream } from '@/lib/auth-bff';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return proxyAuthenticatedUpstream(
    request,
    `${getIdentityServiceUrl()}/v1/users/${encodeURIComponent(id)}/slack-link`,
  );
}
