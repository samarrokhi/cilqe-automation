import type { BlankTemplateDto } from '@cilqe/generated-types';

const SAMPLE_PREVIEW: BlankTemplateDto = {
  id: 'tpl-bootstrap-preview',
  name: 'Classic 11oz White Ceramic Mug',
  category: 'mug',
  gelatoProductUid: 'mug_11oz_ceramic_white_wrap',
  printAreas: [
    {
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
  baseCostCents: 495,
  currency: 'USD',
  createdAt: '2026-12-01T00:00:00.000Z',
};

export default function HomePage() {
  const area = SAMPLE_PREVIEW.printAreas[0];

  return (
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

      <section className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-medium text-slate-400">Supply Pipeline (A)</h2>
          <p className="mt-2 text-xl font-semibold text-white">Blank Templates &amp; HITL</p>
          <p className="mt-2 text-xs text-slate-400">
            Configure Gelato blanks, validate 300+ DPI print areas, inspect mockups, and sync
            approved products to Shopify.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-medium text-slate-400">Demand Pipeline (B)</h2>
          <p className="mt-2 text-xl font-semibold text-white">Merchandising &amp; Channels</p>
          <p className="mt-2 text-xs text-slate-400">
            Calendar-driven bundles, campaign asset reviews, and omnichannel publishing (Website,
            LinkedIn, Instagram).
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-medium text-slate-400">Contract Smoke Preview</h2>
          <p className="mt-2 text-base font-semibold text-emerald-300">{SAMPLE_PREVIEW.name}</p>
          <p className="mt-1 text-xs text-slate-400">
            UID: <code>{SAMPLE_PREVIEW.gelatoProductUid}</code>
          </p>
          {area && (
            <p className="mt-1 text-xs text-slate-400">
              Area: {area.name} ({area.widthInches}&Prime; &times; {area.heightInches}&Prime; @{' '}
              {area.minDpi} DPI)
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
