import type { BlankTemplateDto, BlankTemplateRevisionDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { TemplateDetailClient } from './TemplateDetailClient';

export const dynamic = 'force-dynamic';

export default async function TemplateDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(`/templates/${id}`)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect(`/login?next=${encodeURIComponent(`/templates/${id}`)}`);
  }

  const catalogUrl = getCatalogServiceUrl();
  const [tplRes, revRes] = await Promise.all([
    fetch(`${catalogUrl}/v1/blank-templates/${encodeURIComponent(id)}`, {
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    }),
    fetch(`${catalogUrl}/v1/blank-templates/${encodeURIComponent(id)}/revisions`, {
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    }),
  ]);

  if (tplRes.status === 404) {
    notFound();
  }
  if (!tplRes.ok) {
    throw new Error(`Failed to load template ${id}: ${tplRes.status}`);
  }

  const template = (await tplRes.json()) as BlankTemplateDto;
  const revisionsPayload = revRes.ok
    ? ((await revRes.json()) as { items?: BlankTemplateRevisionDto[] })
    : { items: [] };

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <TemplateDetailClient
          initialTemplate={template}
          initialRevisions={revisionsPayload.items ?? []}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
