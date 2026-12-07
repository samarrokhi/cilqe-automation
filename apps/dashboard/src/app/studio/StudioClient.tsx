'use client';

import type {
  ArtworkPackageDto,
  ArtworkPreflightCheckDto,
  PaginatedArtworkPackagesResponseDto,
  PrintProfileDto,
  Role,
} from '@cilqe/generated-types';
import { useState, type FormEvent } from 'react';

export interface StudioClientProps {
  readonly initialProfiles: readonly PrintProfileDto[];
  readonly initialArtworks: PaginatedArtworkPackagesResponseDto;
  readonly userRoles: readonly Role[];
}

export function StudioClient({
  initialProfiles,
  initialArtworks,
  userRoles,
}: StudioClientProps) {
  const canOperate =
    userRoles.includes('operator') || userRoles.includes('admin');

  const [artworks, setArtworks] = useState<ArtworkPackageDto[]>(initialArtworks.items);
  const [total, setTotal] = useState(initialArtworks.total);
  const [title, setTitle] = useState('');
  const [targetProfileId, setTargetProfileId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedChecks, setFailedChecks] = useState<ArtworkPreflightCheckDto[]>([]);

  async function reloadArtworks() {
    const res = await fetch('/api/creative/artwork-packages?limit=48&offset=0', {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as PaginatedArtworkPackagesResponseDto;
      setArtworks(data.items);
      setTotal(data.total);
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Select a PNG, JPEG, or WebP artwork file.');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    setFailedChecks([]);

    try {
      const form = new FormData();
      form.set('title', title.trim() || file.name.replace(/\.[^.]+$/, ''));
      if (targetProfileId) {
        form.set('targetProfileId', targetProfileId);
      }
      form.set('file', file);

      const res = await fetch('/api/creative/artwork-packages', {
        method: 'POST',
        headers: {
          'idempotency-key': `studio-upload-${crypto.randomUUID()}`,
        },
        body: form,
      });

      const body = (await res.json().catch(() => ({}))) as ArtworkPackageDto & {
        message?: string;
        details?: { preflightChecks?: ArtworkPreflightCheckDto[] };
      };

      if (!res.ok) {
        setError(body.message ?? 'Artwork pre-flight validation failed.');
        setFailedChecks(body.details?.preflightChecks ?? []);
        return;
      }

      setTitle('');
      setFile(null);
      setFeedback(
        `Uploaded "${body.title}" (${body.widthPx}x${body.heightPx}px) — compatible with ${body.compatibleProfileIds.length} profile(s).`,
      );
      await reloadArtworks();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(pkg: ArtworkPackageDto) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/creative/artwork-packages/${encodeURIComponent(pkg.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setError('Failed to delete artwork package.');
        return;
      }
      setFeedback(`Deleted artwork "${pkg.title}".`);
      await reloadArtworks();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="text-sm font-semibold text-white">
          Baseline Category Profiles ({initialProfiles.length})
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Baseline upload pre-flight defaults. Exact per-Offer &amp; Bundle print dimensions
          (posters, mugs, garment sizes, sleeves/labels) are derived dynamically from Gelato
          variant dimensions on each Offer and Bundle workbench, mapping directly to Gelato
          Orders API v4 <code>files[].type</code>.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {initialProfiles.map((p) => (
            <div
              key={p.id}
              className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{p.name}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-emerald-300">
                  {p.defaultFileType}
                </span>
              </div>
              <p className="mt-1 text-slate-400">
                {Math.ceil(p.widthInches * p.minDpi)} &times;{' '}
                {Math.ceil(p.heightInches * p.minDpi)} px @ {p.minDpi} DPI
                {p.requireAlpha ? ' · Alpha required' : ''}
              </p>
            </div>
          ))}
        </div>
      </section>

      {canOperate ? (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white">Upload Print-Ready Artwork</h2>
          <form onSubmit={(e) => void handleUpload(e)} className="mt-4 grid gap-4 md:grid-cols-4">
            <label className="text-xs text-slate-400">
              Artwork Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Emerald Crest"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </label>

            <label className="text-xs text-slate-400">
              Target Profile (optional)
              <select
                value={targetProfileId}
                onChange={(e) => setTargetProfileId(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                <option value="">Auto-match any compatible profile</option>
                {initialProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-400">
              Artwork File (PNG / JPEG / WebP)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
              />
            </label>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy ? 'Validating & Uploading...' : 'Upload & Pre-Flight'}
              </button>
            </div>
          </form>

          {error ? (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
            >
              <p className="font-semibold">{error}</p>
              {failedChecks.length > 0 ? (
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {failedChecks
                    .filter((c) => !c.passed)
                    .slice(0, 4)
                    .map((c) => (
                      <li key={c.profileId}>
                        <strong>{c.profileId}:</strong> {c.reasons.join(' ')}
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {feedback ? (
            <div className="mt-4 rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
              {feedback}
            </div>
          ) : null}
        </section>
      ) : (
        <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs text-slate-400">
          Read-only viewer mode: switch to an operator or admin account to upload artwork.
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold text-white">
          Validated Artwork Packages ({total})
        </h2>
        {artworks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center text-sm text-slate-400">
            No artwork packages uploaded yet.
          </div>
        ) : (
          <div
            data-testid="artwork-library-grid"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {artworks.map((pkg) => (
              <div
                key={pkg.id}
                data-testid="artwork-card"
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div>
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                    <img
                      src={`/api/creative/artwork-packages/${encodeURIComponent(pkg.id)}/thumbnail`}
                      alt={pkg.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">{pkg.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {pkg.widthPx} &times; {pkg.heightPx} px &bull;{' '}
                    {pkg.hasAlpha ? 'Transparent Alpha' : 'Opaque'} &bull;{' '}
                    {pkg.mimeType.replace('image/', '').toUpperCase()}
                  </p>
                  {pkg.opaqueBackgroundWarning ? (
                    <span className="mt-1.5 inline-block rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      Opaque Box (&gt;95% solid)
                    </span>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {pkg.compatibleProfileIds.slice(0, 4).map((pid) => (
                      <span
                        key={pid}
                        className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300"
                      >
                        {pid}
                      </span>
                    ))}
                  </div>
                </div>

                {canOperate ? (
                  <div className="mt-4 flex justify-end border-t border-slate-800 pt-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(pkg)}
                      className="rounded border border-rose-800/70 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
