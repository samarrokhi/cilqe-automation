import type {
  PaginatedRawProductFamiliesResponseDto,
  RawProductFamilyDto,
} from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { RawProductsClient } from './RawProductsClient';

export const dynamic = 'force-dynamic';

export default async function RawProductsPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fraw-products');
  }

  let initialFamilies: RawProductFamilyDto[] = [];
  let initialTotal = 0;
  let initialHasMore = false;
  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (exchanged) {
    const res = await fetch(
      `${getCatalogServiceUrl()}/v1/raw-product-families?limit=12&offset=0`,
      {
        method: 'GET',
        headers: { authorization: `Bearer ${exchanged.token}` },
        cache: 'no-store',
      },
    );
    if (res.ok) {
      const payload =
        (await res.json()) as Partial<PaginatedRawProductFamiliesResponseDto>;
      initialFamilies = payload.items ?? [];
      initialTotal = payload.total ?? initialFamilies.length;
      initialHasMore = Boolean(payload.hasMore);
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 border-b border-slate-800 pb-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Supply Pipeline (A)
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Raw POD Products</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse live supplier catalogs with attribute filters and pagination, select
            product families into your House Blanks shortlist for artwork curation, or
            manage{' '}
            <Link
              href="/templates"
              className="text-emerald-400 underline hover:text-emerald-300"
            >
              Defined Blank Templates
            </Link>
            .
          </p>
        </header>

        <RawProductsClient
          initialFamilies={initialFamilies}
          initialTotal={initialTotal}
          initialHasMore={initialHasMore}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
