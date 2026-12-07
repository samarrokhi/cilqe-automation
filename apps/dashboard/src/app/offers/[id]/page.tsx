import type { CilqeProductTemplateDto, ProductOfferDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getMerchandisingServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { OfferDetailClient } from './OfferDetailClient';

export const dynamic = 'force-dynamic';

export default async function OfferDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(`/offers/${id}`)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect(`/login?next=${encodeURIComponent(`/offers/${id}`)}`);
  }

  const res = await fetch(
    `${getMerchandisingServiceUrl()}/v1/offers/${encodeURIComponent(id)}`,
    {
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    },
  );
  if (res.status === 404) {
    notFound();
  }
  if (!res.ok) {
    throw new Error(`Failed to load offer (${res.status}).`);
  }

  const offer = (await res.json()) as ProductOfferDto;

  let initialTemplate: CilqeProductTemplateDto | null = null;
  if (offer.productTemplateId) {
    const tplRes = await fetch(
      `${getMerchandisingServiceUrl()}/v1/product-templates/${encodeURIComponent(offer.productTemplateId)}`,
      {
        headers: { authorization: `Bearer ${exchanged.token}` },
        cache: 'no-store',
      },
    ).catch(() => null);
    if (tplRes?.ok) {
      initialTemplate = (await tplRes.json()) as CilqeProductTemplateDto;
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <OfferDetailClient
          initialOffer={offer}
          initialTemplate={initialTemplate}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
