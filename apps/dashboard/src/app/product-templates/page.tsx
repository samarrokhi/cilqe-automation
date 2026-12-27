import type {
  PaginatedProductBundlesResponseDto,
  PaginatedProductTemplatesResponseDto,
} from '@cilqe/generated-types';
import { Plus } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui/button';
import {
  exchangeSessionForInternalJwt,
  getMerchandisingServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { ProductTemplatesClient } from './ProductTemplatesClient';

export const dynamic = 'force-dynamic';

export default async function ProductTemplatesPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fproduct-templates');
  }

  let initialTemplates: PaginatedProductTemplatesResponseDto = {
    items: [],
    total: 0,
    limit: 48,
    offset: 0,
    hasMore: false,
  };
  let initialBundles: PaginatedProductBundlesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (exchanged) {
    const base = getMerchandisingServiceUrl();
    const headers = { authorization: `Bearer ${exchanged.token}` };
    const [tplRes, bundlesRes] = await Promise.all([
      fetch(`${base}/v1/product-templates?limit=48&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
      fetch(`${base}/v1/bundles?limit=50&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (tplRes?.ok) {
      initialTemplates = (await tplRes.json()) as PaginatedProductTemplatesResponseDto;
    }
    if (bundlesRes?.ok) {
      initialBundles = (await bundlesRes.json()) as PaginatedProductBundlesResponseDto;
    }
  }

  const canOperate =
    session.user.roles.includes('operator') || session.user.roles.includes('admin');

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Slow Loop &bull; Product Definition
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
              Cilqe Product Templates
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Define each sellable product once: supplier blank &amp; variants, storefront copy,
              size guide table, and photoreal print-zone calibration.
            </p>
          </div>
          {canOperate ? (
            <Button asChild size="lg">
              <Link href="/product-templates/new">
                <Plus className="size-3.5" aria-hidden="true" />
                + New Product Template
              </Link>
            </Button>
          ) : null}
        </header>

        <ProductTemplatesClient
          initialTemplates={initialTemplates}
          initialBundles={initialBundles.items}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
