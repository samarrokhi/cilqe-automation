import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerSession } from '@/lib/auth-bff';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2F');
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-5xl px-6 py-12">
        <header className="mb-10 border-b border-slate-800 pb-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Cilqe Automation
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
            POD &amp; Merchandising Control Plane
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Template-less supplier sourcing, 300-DPI artwork pre-flight, hybrid 2D + Gemini
            mockup studio, and margin-guarded offers connected to{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-emerald-300">
              @cilqe/generated-types
            </code>
            .
          </p>
        </header>

        <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/raw-products"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Supply Pipeline (A)</h2>
            <p className="mt-2 text-xl font-semibold text-white">Raw POD Products</p>
            <p className="mt-2 text-xs text-slate-400">
              Browse live Gelato v3 catalogs, configure variants and market pricing on demand,
              and commit to Single Product Offers or Bundles.
            </p>
          </Link>

          <Link
            href="/studio"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Creative Pipeline (A)</h2>
            <p className="mt-2 text-xl font-semibold text-white">Creative Studio</p>
            <p className="mt-2 text-xs text-slate-400">
              Upload print-ready artwork with 300+ DPI &amp; DTG transparency validation against
              internal print profiles.
            </p>
          </Link>

          <Link
            href="/offers"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Demand Pipeline (B)</h2>
            <p className="mt-2 text-xl font-semibold text-white">Offers &amp; Bundles</p>
            <p className="mt-2 text-xs text-slate-400">
              Attach artwork, render 2D + AI lifestyle mockups, set retail pricing with 35%+ margin
              guardrails, and stage for review.
            </p>
          </Link>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-medium text-slate-400">Template-Less Architecture</h2>
            <p className="mt-2 text-base font-semibold text-emerald-300">
              Gelato Catalog v3 + Orders v4 Ready
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Direct SKU mapping with internal 300 DPI print profiles and in-house mockup rendering.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
