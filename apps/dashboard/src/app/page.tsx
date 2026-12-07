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
            href="/product-templates"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Slow Loop &bull; Define Once</h2>
            <p className="mt-2 text-xl font-semibold text-white">Product Templates</p>
            <p className="mt-2 text-xs text-slate-400">
              Browse active Cilqe product blueprints or resume draft templates configured with copy,
              size guides, and photoreal blanks.
            </p>
          </Link>

          <Link
            href="/product-templates/new"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">5-Step Wizard</h2>
            <p className="mt-2 text-xl font-semibold text-white">New Product Template</p>
            <p className="mt-2 text-xs text-slate-400">
              Pick a supplier blank, author storefront copy &amp; size guides, and calibrate print
              zones from supplier PDF/image specs.
            </p>
          </Link>

          <Link
            href="/studio"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Creative Pipeline</h2>
            <p className="mt-2 text-xl font-semibold text-white">Artwork Library</p>
            <p className="mt-2 text-xs text-slate-400">
              Upload print-ready artwork files validated against 300+ DPI print profiles and DTG
              transparency rules.
            </p>
          </Link>

          <Link
            href="/offers"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Fast Loop &bull; Merchandising</h2>
            <p className="mt-2 text-xl font-semibold text-white">Offers &amp; Bundles</p>
            <p className="mt-2 text-xs text-slate-400">
              Stamp Offers &amp; Bundles from active templates, render photoreal 2D + AI mockups,
              and apply 35%+ margin guardrails.
            </p>
          </Link>
        </section>
      </main>
    </>
  );
}
