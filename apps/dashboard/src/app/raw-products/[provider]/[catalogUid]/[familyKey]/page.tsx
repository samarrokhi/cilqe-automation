import type {
  CatalogFamilyVariantsResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { LiveProductDetailClient } from './LiveProductDetailClient';

export const dynamic = 'force-dynamic';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default async function LiveProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ provider: string; catalogUid: string; familyKey: string }>;
  searchParams: Promise<{ country?: string; currency?: string }>;
}) {
  const rawParams = await params;
  const provider = safeDecode(rawParams.provider).trim().toLowerCase() as ProviderId;
  const catalogUid = safeDecode(rawParams.catalogUid);
  const familyKey = safeDecode(rawParams.familyKey);
  const sp = await searchParams;
  const initialCountry = sp.country?.trim().toUpperCase() || 'DE';
  const initialCurrency = sp.currency?.trim().toUpperCase() || 'EUR';

  const currentPath = `/raw-products/${encodeURIComponent(provider)}/${encodeURIComponent(catalogUid)}/${encodeURIComponent(familyKey)}`;

  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(currentPath)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect(`/login?next=${encodeURIComponent(currentPath)}`);
  }

  let initialFamily: CatalogFamilyVariantsResponseDto | null = null;
  let initialLoadError: string | null = null;

  const res = await fetch(
    `${getCatalogServiceUrl()}/v1/providers/${encodeURIComponent(provider)}/catalogs/${encodeURIComponent(catalogUid)}/family-variants`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${exchanged.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        familyKey,
        familyAttributes: {},
      }),
      cache: 'no-store',
    },
  );

  if (res.ok) {
    initialFamily = (await res.json()) as CatalogFamilyVariantsResponseDto;
  } else if (res.status === 404) {
    // Allow client to retry once with sessionStorage familyAttributes if cold family-key lookup missed
    initialLoadError = 'FAMILY_NOT_RESOLVED_YET';
  } else {
    initialLoadError = `Failed to load live product family (${res.status}).`;
  }

  if (!initialFamily && initialLoadError !== 'FAMILY_NOT_RESOLVED_YET') {
    notFound();
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <LiveProductDetailClient
          provider={provider}
          catalogUid={catalogUid}
          familyKey={familyKey}
          initialFamily={initialFamily}
          initialCountry={initialCountry}
          initialCurrency={initialCurrency}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
