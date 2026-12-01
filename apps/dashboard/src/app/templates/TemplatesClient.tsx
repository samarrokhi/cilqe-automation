'use client';

import type {
  BlankTemplateDto,
  BlankTemplateStatus,
  IngestionRunDto,
  ProviderId,
  Role,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

export interface TemplatesClientProps {
  readonly initialTemplates: BlankTemplateDto[];
  readonly userRoles: readonly Role[];
}

const STATUS_TABS: ReadonlyArray<'ALL' | BlankTemplateStatus> = [
  'ALL',
  'DRAFT',
  'ACTIVE',
  'NEEDS_REVIEW',
  'ARCHIVED',
];

function statusBadgeClass(status: BlankTemplateStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
    case 'NEEDS_REVIEW':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-300';
    case 'ARCHIVED':
      return 'border-slate-600 bg-slate-800 text-slate-400';
    default:
      return 'border-sky-500/40 bg-sky-500/10 text-sky-300';
  }
}

export function TemplatesClient({ initialTemplates, userRoles }: TemplatesClientProps) {
  const canMutate = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [templates, setTemplates] = useState<BlankTemplateDto[]>(initialTemplates);
  const [statusFilter, setStatusFilter] = useState<'ALL' | BlankTemplateStatus>('ALL');
  const [provider, setProvider] = useState<ProviderId>('gelato');
  const [templateIdsInput, setTemplateIdsInput] = useState('gelato-tpl-mug-11oz');
  const [country, setCountry] = useState('US');
  const [currency, setCurrency] = useState('USD');
  const [overwriteOverrides, setOverwriteOverrides] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<IngestionRunDto | null>(null);

  async function refreshTemplates() {
    const res = await fetch('/api/catalog/blank-templates', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: BlankTemplateDto[] };
    if (data.items) {
      setTemplates(data.items);
    }
  }

  useEffect(() => {
    if (!activeRun || (activeRun.status !== 'PENDING' && activeRun.status !== 'RUNNING')) {
      return;
    }

    const timer = setInterval(async () => {
      const res = await fetch(`/api/catalog/ingestion-runs/${encodeURIComponent(activeRun.runId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const updated = (await res.json()) as IngestionRunDto;
      setActiveRun(updated);
      if (updated.status !== 'PENDING' && updated.status !== 'RUNNING') {
        await refreshTemplates();
      }
    }, 300);

    return () => clearInterval(timer);
  }, [activeRun]);

  async function handleIngestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const templateIds = templateIdsInput
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const response = await fetch(`/api/catalog/providers/${provider}/ingest-templates`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
        body: JSON.stringify({
          templateIds,
          country: country.trim().toUpperCase(),
          currency: currency.trim().toUpperCase(),
          overwritePlacementOverrides: overwriteOverrides,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as IngestionRunDto & {
        message?: string;
      };
      if (!response.ok) {
        setError(body.message ?? 'Failed to start template ingestion.');
        return;
      }

      setActiveRun(body);
      if (body.status !== 'PENDING' && body.status !== 'RUNNING') {
        await refreshTemplates();
      }
    } finally {
      setSubmitting(false);
    }
  }

  const visibleTemplates =
    statusFilter === 'ALL'
      ? templates
      : templates.filter((t) => t.status === statusFilter);

  return (
    <div className="space-y-8">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {canMutate && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-semibold text-white">Ingest Provider Templates</h2>
          <p className="mt-1 text-xs text-slate-400">
            Fetch template structure, print areas, and market pricing from an external POD provider.
          </p>

          <form onSubmit={handleIngestSubmit} className="mt-4 grid gap-4 md:grid-cols-6">
            <div>
              <label htmlFor="ingest-provider" className="block text-xs text-slate-400">
                Provider
              </label>
              <select
                id="ingest-provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value as ProviderId)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="gelato">Gelato</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="ingest-template-ids" className="block text-xs text-slate-400">
                Template IDs (comma or space separated)
              </label>
              <input
                id="ingest-template-ids"
                type="text"
                required
                value={templateIdsInput}
                onChange={(e) => setTemplateIdsInput(e.target.value)}
                placeholder="gelato-tpl-mug-11oz, gelato-tpl-tee-unisex"
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label htmlFor="ingest-country" className="block text-xs text-slate-400">
                Country
              </label>
              <input
                id="ingest-country"
                type="text"
                maxLength={2}
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white uppercase"
              />
            </div>

            <div>
              <label htmlFor="ingest-currency" className="block text-xs text-slate-400">
                Currency
              </label>
              <input
                id="ingest-currency"
                type="text"
                maxLength={3}
                required
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white uppercase"
              />
            </div>

            <div className="md:col-span-6 flex flex-wrap items-center justify-between gap-4">
              {isAdmin ? (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={overwriteOverrides}
                    onChange={(e) => setOverwriteOverrides(e.target.checked)}
                  />
                  Overwrite existing placement overrides (admin only)
                </label>
              ) : (
                <span className="text-xs text-slate-500">
                  Existing operator placement overrides are preserved on re-ingestion.
                </span>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? 'Starting Ingestion...' : 'Ingest Templates'}
              </button>
            </div>
          </form>

          {activeRun && (
            <div
              data-testid="ingestion-run-panel"
              className="mt-5 rounded-lg border border-slate-700 bg-slate-950 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Run <code>{activeRun.runId}</code> ({activeRun.country}/{activeRun.currency})
                </span>
                <span
                  data-testid="ingestion-run-status"
                  className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300"
                >
                  {activeRun.status}
                </span>
              </div>

              {activeRun.items.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-xs">
                  {activeRun.items.map((item) => (
                    <li
                      key={item.externalTemplateId}
                      data-testid={`run-item-${item.externalTemplateId}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-900/70 px-3 py-1.5"
                    >
                      <span className="font-mono text-slate-200">{item.externalTemplateId}</span>
                      <span className="text-slate-300">
                        {item.outcome}
                        {item.version ? ` (v${item.version})` : ''}
                        {item.errorCode ? ` — ${item.errorCode}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-white">
            Registered Blank Templates ({visibleTemplates.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md border px-3 py-1 text-xs font-medium transition ${
                  statusFilter === tab
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {visibleTemplates.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            No blank templates found for the selected filter.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleTemplates.map((tpl) => {
              const firstVariant = tpl.variants[0];
              const firstPrice = firstVariant?.prices[0];
              return (
                <Link
                  key={tpl.id}
                  href={`/templates/${encodeURIComponent(tpl.id)}`}
                  data-testid={`template-card-${tpl.externalTemplateId}`}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-emerald-500/60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {tpl.provider} &bull; {tpl.category} &bull; v{tpl.version}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-white">{tpl.name}</h3>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadgeClass(tpl.status)}`}
                    >
                      {tpl.status}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                    <span>Ext ID: {tpl.externalTemplateId}</span>
                    <span>Variants: {tpl.variants.length}</span>
                    {firstPrice && (
                      <span>
                        From {(firstPrice.unitCostCents / 100).toFixed(2)} {firstPrice.currency} (
                        {firstPrice.country})
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
