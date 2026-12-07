import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerSession } from '@/lib/auth-bff';
import { RawProductsClient } from './RawProductsClient';

export const dynamic = 'force-dynamic';

export default async function RawProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ country?: string; currency?: string }>;
}) {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fraw-products');
  }

  const sp = await searchParams;
  const initialCountry = sp.country?.trim().toUpperCase() || 'DE';
  const initialCurrency = sp.currency?.trim().toUpperCase() || 'EUR';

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
            Browse live supplier catalogs with attribute filters and pagination, inspect full
            variant matrices &amp; live pricing without database writes, or manage{' '}
            <Link
              href="/offers"
              className="text-emerald-400 underline hover:text-emerald-300"
            >
              Offers &amp; Bundles
            </Link>{' '}
            and{' '}
            <Link
              href="/studio"
              className="text-emerald-400 underline hover:text-emerald-300"
            >
              Creative Studio
            </Link>
            .
          </p>
        </header>

        <div
          data-testid="legacy-wizard-banner"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200"
        >
          <span>
            Supplier browsing is now built directly into Step 1 of the guided{' '}
            <strong>Cilqe Product Template Wizard</strong> (product details, size guide &amp;
            print-zone calibration in one flow).
          </span>
          <div className="flex items-center gap-3">
            <Link
              href="/product-templates"
              className="font-semibold text-emerald-300 underline hover:text-emerald-100"
            >
              Open Product Templates &rarr;
            </Link>
            <Link
              href="/product-templates/new"
              className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
            >
              Start New Template Wizard &rarr;
            </Link>
          </div>
        </div>

        <RawProductsClient
          initialCountry={initialCountry}
          initialCurrency={initialCurrency}
        />
      </main>
    </>
  );
}
