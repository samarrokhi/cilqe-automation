import type {
  PaginatedProductBundlesResponseDto,
  PaginatedProductOffersResponseDto,
} from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getMerchandisingServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { OffersAndBundlesClient } from './OffersAndBundlesClient';

export const dynamic = 'force-dynamic';

export default async function OffersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Foffers');
  }

  const sp = await searchParams;
  const initialTab = sp.tab === 'bundles' ? 'bundles' : 'offers';

  let initialOffers: PaginatedProductOffersResponseDto = {
    items: [],
    total: 0,
    limit: 24,
    offset: 0,
    hasMore: false,
  };
  let initialBundles: PaginatedProductBundlesResponseDto = {
    items: [],
    total: 0,
    limit: 24,
    offset: 0,
    hasMore: false,
  };

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (exchanged) {
    const [offersRes, bundlesRes] = await Promise.all([
      fetch(`${getMerchandisingServiceUrl()}/v1/offers?limit=24&offset=0`, {
        headers: { authorization: `Bearer ${exchanged.token}` },
        cache: 'no-store',
      }).catch(() => null),
      fetch(`${getMerchandisingServiceUrl()}/v1/bundles?limit=24&offset=0`, {
        headers: { authorization: `Bearer ${exchanged.token}` },
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (offersRes?.ok) {
      initialOffers = (await offersRes.json()) as PaginatedProductOffersResponseDto;
    }
    if (bundlesRes?.ok) {
      initialBundles = (await bundlesRes.json()) as PaginatedProductBundlesResponseDto;
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6 border-b border-border pb-5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Demand Pipeline (B)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Offers &amp; Bundles
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage curated Single Product Offers and market-locked Product Bundles configured from
            live supplier products.
          </p>
        </header>

        <OffersAndBundlesClient
          initialTab={initialTab}
          initialOffers={initialOffers}
          initialBundles={initialBundles}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
