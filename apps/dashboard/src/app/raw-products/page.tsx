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
              href="/templates"
              className="text-emerald-400 underline hover:text-emerald-300"
            >
              Defined Blank Templates
            </Link>
            .
          </p>
        </header>

        <RawProductsClient
          initialCountry={initialCountry}
          initialCurrency={initialCurrency}
        />
      </main>
    </>
  );
}
