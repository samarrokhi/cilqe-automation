import type { BlankTemplateDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerSession } from '@/lib/auth-bff';

export const dynamic = 'force-dynamic';

const SAMPLE_PREVIEW: BlankTemplateDto = {
  id: 'tpl-bootstrap-preview',
  provider: 'gelato',
  externalTemplateId: 'gelato-tpl-mug-11oz',
  version: 1,
  contentHash: 'bootstrap-preview-hash',
  name: 'Classic 11oz White Ceramic Mug',
  category: 'mug',
  status: 'ACTIVE',
  previewAsset: {
    sourceUrl: 'https://s3.gelato.mock/previews/gelato-tpl-mug-11oz.png',
    storageKey: 'blanks/gelato/gelato-tpl-mug-11oz/bootstrap.png',
    contentHash: 'bootstrap',
    mimeType: 'image/png',
  },
  variants: [
    {
      id: 'var-bootstrap-11oz',
      externalVariantId: 'gelato-var-mug-white-11oz',
      externalProductUid: 'mug_11oz_ceramic_white_wrap',
      status: 'ACTIVE',
      title: 'White / 11oz',
      options: { color: 'White', size: '11oz' },
      prices: [{ country: 'US', currency: 'USD', unitCostCents: 495 }],
      printAreas: [
        {
          placeholderName: 'ImageFront',
          name: 'wraparound',
          widthInches: 8.5,
          heightInches: 3.5,
          minDpi: 300,
          xOffsetPx: 0,
          yOffsetPx: 0,
          bleedMarginPx: 36,
          safeMarginPx: 75,
        },
      ],
    },
  ],
  lastSyncedAt: '2026-12-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2F');
  }

  const firstVariant = SAMPLE_PREVIEW.variants[0];
  const area = firstVariant?.printAreas[0];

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
            Contract-driven dashboard shell connected to{' '}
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
            href="/templates"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Supply Pipeline (A)</h2>
            <p className="mt-2 text-xl font-semibold text-white">Defined Templates</p>
            <p className="mt-2 text-xs text-slate-400">
              Dedicated view for created Gelato blank templates, 300+ DPI print areas, revisions,
              and activation.
            </p>
          </Link>

          <Link
            href="/offers"
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
          >
            <h2 className="text-sm font-medium text-slate-400">Demand Pipeline (B)</h2>
            <p className="mt-2 text-xl font-semibold text-white">Offers &amp; Bundles</p>
            <p className="mt-2 text-xs text-slate-400">
              Manage curated Single Product Offers and market-locked Product Bundles, refresh live
              base costs, and adjust bundle line items.
            </p>
          </Link>

          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <h2 className="text-sm font-medium text-slate-400">Contract Smoke Preview</h2>
            <p className="mt-2 text-base font-semibold text-emerald-300">{SAMPLE_PREVIEW.name}</p>
            {firstVariant && (
              <p className="mt-1 text-xs text-slate-400">
                UID: <code>{firstVariant.externalProductUid}</code>
              </p>
            )}
            {area && (
              <p className="mt-1 text-xs text-slate-400">
                Area: {area.name} ({area.widthInches}&Prime; &times; {area.heightInches}&Prime; @{' '}
                {area.minDpi} DPI)
              </p>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
