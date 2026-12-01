'use client';

import type {
  BlankCategory,
  BlankTemplateDto,
  BlankTemplateRevisionDto,
  BlankTemplateStatus,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

const CATEGORIES: readonly BlankCategory[] = [
  'mug',
  't-shirt',
  'hoodie',
  'poster',
  'tote',
  'phone-case',
  'pillow',
  'uncategorized',
];

const STATUSES: readonly BlankTemplateStatus[] = [
  'DRAFT',
  'ACTIVE',
  'NEEDS_REVIEW',
  'ARCHIVED',
];

export interface TemplateDetailClientProps {
  readonly initialTemplate: BlankTemplateDto;
  readonly initialRevisions: BlankTemplateRevisionDto[];
  readonly userRoles: readonly Role[];
}

export function TemplateDetailClient({
  initialTemplate,
  initialRevisions,
  userRoles,
}: TemplateDetailClientProps) {
  const canEdit = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [template, setTemplate] = useState<BlankTemplateDto>(initialTemplate);
  const [revisions, setRevisions] = useState<BlankTemplateRevisionDto[]>(initialRevisions);

  const firstVariant = template.variants[0];
  const firstArea = firstVariant?.printAreas[0];

  const [name, setName] = useState(template.name);
  const [category, setCategory] = useState<BlankCategory>(template.category);
  const [status, setStatus] = useState<BlankTemplateStatus>(template.status);
  const [bleedMarginPx, setBleedMarginPx] = useState(firstArea?.bleedMarginPx ?? 0);
  const [safeMarginPx, setSafeMarginPx] = useState(firstArea?.safeMarginPx ?? 0);
  const [xOffsetPx, setXOffsetPx] = useState(firstArea?.xOffsetPx ?? 0);
  const [yOffsetPx, setYOffsetPx] = useState(firstArea?.yOffsetPx ?? 0);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshRevisions() {
    const revRes = await fetch(
      `/api/catalog/blank-templates/${encodeURIComponent(template.id)}/revisions`,
      { cache: 'no-store' },
    );
    if (revRes.ok) {
      const payload = (await revRes.json()) as { items?: BlankTemplateRevisionDto[] };
      if (payload.items) setRevisions(payload.items);
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);

    try {
      const placementOverrides =
        firstVariant && firstArea
          ? [
              {
                externalVariantId: firstVariant.externalVariantId,
                placeholderName: firstArea.placeholderName,
                xOffsetPx: Number(xOffsetPx),
                yOffsetPx: Number(yOffsetPx),
                bleedMarginPx: Number(bleedMarginPx),
                safeMarginPx: Number(safeMarginPx),
              },
            ]
          : undefined;

      const res = await fetch(
        `/api/catalog/blank-templates/${encodeURIComponent(template.id)}`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            name,
            category,
            status,
            ...(placementOverrides ? { placementOverrides } : {}),
          }),
        },
      );

      const body = (await res.json().catch(() => ({}))) as BlankTemplateDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to update blank template.');
        return;
      }

      setTemplate(body);
      setName(body.name);
      setCategory(body.category);
      setStatus(body.status);
      setNotice(`Saved template v${body.version} (${body.status}).`);
      await refreshRevisions();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/templates" className="text-xs text-emerald-400 hover:underline">
            &larr; Back to Blank Templates
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">{template.name}</h1>
          <p className="mt-1 text-xs text-slate-400">
            Provider: <code>{template.provider}</code> &bull; External ID:{' '}
            <code>{template.externalTemplateId}</code> &bull; Version:{' '}
            <span data-testid="template-version">v{template.version}</span> &bull; Status:{' '}
            <span data-testid="template-status" className="font-semibold text-emerald-300">
              {template.status}
            </span>
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {notice}
        </div>
      )}

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-base font-semibold text-white">Preview Asset &amp; Metadata</h2>
          {template.previewAsset ? (
            <dl className="mt-3 space-y-2 text-xs">
              <div>
                <dt className="text-slate-400">Mirrored S3 Key</dt>
                <dd className="font-mono text-emerald-300">{template.previewAsset.storageKey}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Content Hash</dt>
                <dd className="font-mono text-slate-200">{template.previewAsset.contentHash}</dd>
              </div>
              <div>
                <dt className="text-slate-400">MIME Type</dt>
                <dd className="text-slate-200">{template.previewAsset.mimeType}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-xs text-amber-300">
              No mirrored preview asset stored (vendor preview URL missing or unavailable).
            </p>
          )}
        </div>

        {canEdit && (
          <form
            onSubmit={handleSave}
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-white">
              Category, Placement Overrides &amp; Activation
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="tpl-name" className="block text-xs text-slate-400">
                  Name
                </label>
                <input
                  id="tpl-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="tpl-category" className="block text-xs text-slate-400">
                  Category
                </label>
                <select
                  id="tpl-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BlankCategory)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tpl-status" className="block text-xs text-slate-400">
                  Status
                </label>
                <select
                  id="tpl-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BlankTemplateStatus)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s} disabled={s === 'ARCHIVED' && !isAdmin}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tpl-bleed" className="block text-xs text-slate-400">
                  Bleed Margin (px)
                </label>
                <input
                  id="tpl-bleed"
                  type="number"
                  min={0}
                  value={bleedMarginPx}
                  onChange={(e) => setBleedMarginPx(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="tpl-safe" className="block text-xs text-slate-400">
                  Safe Margin (px)
                </label>
                <input
                  id="tpl-safe"
                  type="number"
                  min={0}
                  value={safeMarginPx}
                  onChange={(e) => setSafeMarginPx(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="tpl-x" className="block text-xs text-slate-400">
                  X Offset (px)
                </label>
                <input
                  id="tpl-x"
                  type="number"
                  min={0}
                  value={xOffsetPx}
                  onChange={(e) => setXOffsetPx(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <label htmlFor="tpl-y" className="block text-xs text-slate-400">
                  Y Offset (px)
                </label>
                <input
                  id="tpl-y"
                  type="number"
                  min={0}
                  value={yOffsetPx}
                  onChange={(e) => setYOffsetPx(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-base font-semibold text-white">
          Variants, Multi-Market Pricing &amp; Print Areas ({template.variants.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-4">Variant</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Market Prices</th>
                <th className="py-2">Print Areas (300+ DPI)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {template.variants.map((v) => (
                <tr key={v.id}>
                  <td className="py-3 pr-4 align-top">
                    <div className="font-medium text-white">{v.title}</div>
                    <div className="font-mono text-slate-400">{v.externalProductUid}</div>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span
                      className={
                        v.status === 'ACTIVE' ? 'text-emerald-300' : 'text-rose-300'
                      }
                    >
                      {v.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 align-top space-y-1">
                    {v.prices.map((p) => (
                      <div key={`${p.country}-${p.currency}`} className="text-slate-200">
                        {p.country}/{p.currency}: {(p.unitCostCents / 100).toFixed(2)}
                      </div>
                    ))}
                  </td>
                  <td className="py-3 align-top space-y-1">
                    {v.printAreas.map((a) => (
                      <div key={a.placeholderName} className="text-slate-200">
                        <code>{a.placeholderName}</code> ({a.name}): {a.widthInches}&Prime; &times;{' '}
                        {a.heightInches}&Prime; @ {a.minDpi} DPI (bleed {a.bleedMarginPx}px, safe{' '}
                        {a.safeMarginPx}px)
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-base font-semibold text-white">
          Revision History Timeline ({revisions.length})
        </h2>
        <div className="mt-4 space-y-3" data-testid="revision-timeline">
          {revisions.map((rev) => (
            <div
              key={rev.id}
              data-testid={`revision-v${rev.version}`}
              className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">v{rev.version}</span>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-emerald-300">
                    {rev.changeSource}
                  </span>
                  {rev.breakingPrintChange && (
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-300">
                      BREAKING PRINT CHANGE
                    </span>
                  )}
                </div>
                <span className="text-slate-400">
                  Actor: <code>{rev.actorId ?? 'system'}</code> &bull; Hash:{' '}
                  <code>{rev.contentHash.slice(0, 12)}</code>
                </span>
              </div>
              {rev.diffSummary.statusChange && (
                <p className="mt-1.5 text-slate-300">
                  Status: {rev.diffSummary.statusChange.from} &rarr;{' '}
                  {rev.diffSummary.statusChange.to}
                </p>
              )}
              {rev.diffSummary.placementOverrideChanges.length > 0 && (
                <p className="mt-1 text-slate-300">
                  Placement overrides updated:{' '}
                  {rev.diffSummary.placementOverrideChanges
                    .map((c) => `${c.externalVariantId}:${c.placeholderName}`)
                    .join(', ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
