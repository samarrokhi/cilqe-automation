import type { CilqeProductTemplateDto, ProductBundleDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getMerchandisingServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { BundleDetailClient } from './BundleDetailClient';

export const dynamic = 'force-dynamic';

export default async function BundleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(`/bundles/${id}`)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect(`/login?next=${encodeURIComponent(`/bundles/${id}`)}`);
  }

  const res = await fetch(
    `${getMerchandisingServiceUrl()}/v1/bundles/${encodeURIComponent(id)}`,
    {
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    },
  );
  if (res.status === 404) {
    notFound();
  }
  if (!res.ok) {
    throw new Error(`Failed to load bundle (${res.status}).`);
  }

  const bundle = (await res.json()) as ProductBundleDto;

  const templateIds = [
    ...new Set(
      bundle.items
        .map((item) => item.productTemplateId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const templatesById: Record<string, CilqeProductTemplateDto> = {};
  if (templateIds.length > 0) {
    const fetched = await Promise.all(
      templateIds.map((tplId) =>
        fetch(
          `${getMerchandisingServiceUrl()}/v1/product-templates/${encodeURIComponent(tplId)}`,
          {
            headers: { authorization: `Bearer ${exchanged.token}` },
            cache: 'no-store',
          },
        )
          .then((r) => (r.ok ? (r.json() as Promise<CilqeProductTemplateDto>) : null))
          .catch(() => null),
      ),
    );
    for (const tpl of fetched) {
      if (tpl) templatesById[tpl.id] = tpl;
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <BundleDetailClient
          initialBundle={bundle}
          templatesById={templatesById}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
