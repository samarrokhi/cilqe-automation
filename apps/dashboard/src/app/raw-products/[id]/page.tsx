import type { RawProductFamilyDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { RawProductFamilyDetailClient } from './RawProductFamilyDetailClient';

export const dynamic = 'force-dynamic';

export default async function RawProductFamilyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(`/raw-products/${id}`)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect(`/login?next=${encodeURIComponent(`/raw-products/${id}`)}`);
  }

  const res = await fetch(
    `${getCatalogServiceUrl()}/v1/raw-product-families/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    },
  );

  if (res.status === 404) {
    notFound();
  }
  if (!res.ok) {
    throw new Error(`Failed to load raw product family (${res.status}).`);
  }

  const family = (await res.json()) as RawProductFamilyDto;

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <RawProductFamilyDetailClient
          initialFamily={family}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
