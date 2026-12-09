'use client';

import type {
  ArtworkPackageDto,
  BlankCategory,
  BlankGeometryCalibrationDto,
  BlankInkProfile,
  BlankTintMode,
  PreviewStudioBlankResponseDto,
  Role,
  StudioBlankBaseDto,
  StudioPrintZoneDto,
  TextilePattern,
} from '@cilqe/generated-types';
import { useMemo, useState, type FormEvent } from 'react';

export interface BlankBasesClientProps {
  readonly initialBases: readonly StudioBlankBaseDto[];
  readonly initialArtworks: readonly ArtworkPackageDto[];
  readonly userRoles: readonly Role[];
  readonly prefill?: {
    readonly blankFamilyKey?: string;
    readonly category?: BlankCategory;
    readonly title?: string;
    readonly view?: string;
    readonly textilePattern?: TextilePattern;
    readonly tintMode?: BlankTintMode;
    readonly colorSlug?: string;
  };
}

const CATEGORIES: readonly BlankCategory[] = [
  't-shirt',
  'hoodie',
  'mug',
  'poster',
  'tote',
  'phone-case',
  'pillow',
  'uncategorized',
];

const PATTERNS: readonly TextilePattern[] = [
  'SOLID',
  'HEATHER',
  'GARMENT_DYED',
  'PATTERNED',
  'RIGID',
];

const PREVIEW_SWATCHES: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#8D9089', label: 'Heather Grey' },
  { hex: '#25282A', label: 'Charcoal Black' },
  { hex: '#F4F3EF', label: 'Off-White' },
  { hex: '#1E293B', label: 'Navy' },
  { hex: '#2D4A3E', label: 'Forest' },
];

export function BlankBasesClient({
  initialBases,
  initialArtworks,
  userRoles,
  prefill,
}: BlankBasesClientProps) {
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [bases, setBases] = useState<StudioBlankBaseDto[]>([...initialBases]);
  const [selectedBaseId, setSelectedBaseId] = useState<string>(
    () => initialBases.find((b) => b.tintMode !== 'SVG')?.id ?? initialBases[0]?.id ?? '',
  );

  // Upload state
  const [blankFamilyKey, setBlankFamilyKey] = useState(prefill?.blankFamilyKey ?? '');
  const [title, setTitle] = useState(prefill?.title ?? '');
  const [category, setCategory] = useState<BlankCategory>(prefill?.category ?? 't-shirt');
  const [view, setView] = useState(prefill?.view ?? 'front');
  const [textilePattern, setTextilePattern] = useState<TextilePattern>(
    prefill?.textilePattern ?? 'SOLID',
  );
  const [tintMode, setTintMode] = useState<BlankTintMode>(
    prefill?.tintMode === 'NONE' ? 'NONE' : 'RECOLOR',
  );
  const [colorSlug, setColorSlug] = useState(prefill?.colorSlug ?? '');
  const [file, setFile] = useState<File | null>(null);

  // Filter state
  const [filterQuery, setFilterQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('');

  // Calibration editor state
  const selectedBase = useMemo(
    () => bases.find((b) => b.id === selectedBaseId) ?? null,
    [bases, selectedBaseId],
  );
  const [printZone, setPrintZone] = useState<StudioPrintZoneDto>(
    selectedBase?.printZone ?? {
      xPx: 327,
      yPx: 230,
      widthPx: 345,
      heightPx: 460,
      rotationDeg: 0,
    },
  );
  const [geoCal, setGeoCal] = useState<BlankGeometryCalibrationDto>(
    selectedBase?.geometryCalibration ?? {
      centerXSlope: 0,
      centerXIntercept: 500,
      widthSlope: 0,
      widthIntercept: 560,
      refWidthPx: 560,
      drapeCurveFactor: 0.028,
      wrinkleScalePx: 3.5,
      inkProfile: 'AUTO',
    },
  );

  // Live Swatch Preview state
  const [previewColorHex, setPreviewColorHex] = useState('#25282A');
  const [previewArtworkId, setPreviewArtworkId] = useState('');
  const [previewResult, setPreviewResult] = useState<PreviewStudioBlankResponseDto | null>(
    null,
  );

  const [busy, setBusy] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function selectBase(base: StudioBlankBaseDto) {
    setSelectedBaseId(base.id);
    setPrintZone({ ...base.printZone });
    if (base.geometryCalibration) {
      setGeoCal({ ...base.geometryCalibration });
    }
    setPreviewResult(null);
  }

  async function reloadBases(preferId?: string) {
    const res = await fetch('/api/creative/studio-bases', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: StudioBlankBaseDto[] };
    const items = data.items ?? [];
    setBases(items);
    const target =
      (preferId ? items.find((b) => b.id === preferId) : null) ??
      items.find((b) => b.id === selectedBaseId) ??
      items[0];
    if (target) {
      selectBase(target);
    }
  }

  async function handleUploadBlank(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError('Select a studio blank photo on white (#FFFFFF) or transparent PNG.');
      return;
    }
    if (!blankFamilyKey.trim()) {
      setError('Enter the supplier Blank Family Key.');
      return;
    }
    if (tintMode === 'NONE' && !colorSlug.trim()) {
      setError('Color Slug is required when Tint Mode is NONE (exact colorway/pattern photo).');
      return;
    }

    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const form = new FormData();
      form.set('blankFamilyKey', blankFamilyKey.trim());
      form.set('category', category);
      form.set('view', view);
      form.set('title', title.trim() || file.name.replace(/\.[^.]+$/, ''));
      form.set('textilePattern', textilePattern);
      form.set('tintMode', tintMode);
      if (colorSlug.trim()) {
        form.set('colorSlug', colorSlug.trim());
      }
      form.set('file', file);

      const res = await fetch('/api/creative/studio-bases', {
        method: 'POST',
        headers: {
          'idempotency-key': `blank-upload-${crypto.randomUUID()}`,
        },
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as StudioBlankBaseDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Blank photo calibration failed.');
        return;
      }

      setFile(null);
      setFeedback(
        `Calibrated "${body.title}" (${body.textilePattern}, ${body.tintMode}) — v${body.calibrationVersion ?? 1}.`,
      );
      await reloadBases(body.id);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveCalibration() {
    if (!selectedBase || selectedBase.tintMode === 'SVG') return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/creative/studio-bases/${encodeURIComponent(selectedBase.id)}/calibration`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            printZone,
            ...(selectedBase.geometryCalibration ? { geometryCalibration: geoCal } : {}),
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as StudioBlankBaseDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to save blank calibration.');
        return;
      }
      setFeedback(
        `Saved calibration for "${body.title}" (v${body.calibrationVersion ?? 1}).`,
      );
      await reloadBases(body.id);
    } finally {
      setBusy(false);
    }
  }

  async function handleRenderPreview(overrideHex?: string) {
    if (!selectedBase) return;
    const hexToRender = overrideHex ?? previewColorHex;
    if (overrideHex) setPreviewColorHex(overrideHex);

    setPreviewBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/creative/studio-bases/${encodeURIComponent(selectedBase.id)}/preview`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            colorHex: hexToRender,
            ...(previewArtworkId ? { artworkPackageId: previewArtworkId } : {}),
            printZone,
            ...(selectedBase.geometryCalibration ? { geometryCalibration: geoCal } : {}),
          }),
        },
      );
      const body = (await res.json().catch(() => ({}))) as PreviewStudioBlankResponseDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? 'Failed to render live blank preview.');
        return;
      }
      setPreviewResult(body);
    } finally {
      setPreviewBusy(false);
    }
  }

  async function handleDeleteBase(base: StudioBlankBaseDto) {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/creative/studio-bases/${encodeURIComponent(base.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setError(body.message ?? 'Failed to delete studio blank base.');
        return;
      }
      setFeedback(`Deleted studio blank "${base.title}".`);
      await reloadBases();
    } finally {
      setBusy(false);
    }
  }

  const calibratedBases = useMemo(
    () =>
      bases.filter((b) => {
        if (b.tintMode === 'SVG') return false;
        if (filterCategory && b.category !== filterCategory) return false;
        if (filterQuery.trim()) {
          const q = filterQuery.trim().toLowerCase();
          return (
            b.title.toLowerCase().includes(q) ||
            (b.blankFamilyKey ?? '').toLowerCase().includes(q) ||
            (b.colorSlug ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [bases, filterCategory, filterQuery],
  );

  const svgFallbacks = useMemo(
    () =>
      bases.filter((b) => {
        if (b.tintMode !== 'SVG') return false;
        if (filterCategory && b.category !== filterCategory) return false;
        return true;
      }),
    [bases, filterCategory],
  );

  const overlayPct = useMemo(() => {
    if (!selectedBase) return null;
    const outSize = selectedBase.outputSizePx || 1000;
    return {
      left: `${(printZone.xPx / outSize) * 100}%`,
      top: `${(printZone.yPx / outSize) * 100}%`,
      width: `${(printZone.widthPx / outSize) * 100}%`,
      height: `${(printZone.heightPx / outSize) * 100}%`,
    };
  }, [selectedBase, printZone]);

  return (
    <div className="space-y-8">
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-700 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div className="rounded-lg border border-emerald-700 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </div>
      ) : null}

      {canOperate ? (
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold text-white">
            Upload &amp; Auto-Calibrate Studio Blank Photo
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Upload a clean studio flat-lay on <code>#FFFFFF</code> (min 800&times;800 px). Use{' '}
            <code>RECOLOR</code> for Solid/Heather/Garment-Dyed bases and <code>NONE</code> with
            a color slug for multi-color patterns (Camo, Tie-Dye, Raglan).
          </p>

          <form onSubmit={(e) => void handleUploadBlank(e)} className="mt-4 grid gap-4 md:grid-cols-4">
            <label className="text-xs text-slate-400">
              Blank Family Key
              <input
                type="text"
                value={blankFamilyKey}
                onChange={(e) => setBlankFamilyKey(e.target.value)}
                placeholder="e.g. stanley-stella-sttu200"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </label>

            <label className="text-xs text-slate-400">
              Title
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Classic Crew Tee — Heather Grey"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </label>

            <label className="text-xs text-slate-400">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BlankCategory)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-400">
              View
              <select
                value={view}
                onChange={(e) => setView(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                <option value="front">front</option>
                <option value="back">back</option>
              </select>
            </label>

            <label className="text-xs text-slate-400">
              Textile Pattern
              <select
                value={textilePattern}
                onChange={(e) => {
                  const next = e.target.value as TextilePattern;
                  setTextilePattern(next);
                  if (next === 'PATTERNED') setTintMode('NONE');
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs text-slate-400">
              Tint Mode
              <select
                value={tintMode}
                onChange={(e) => setTintMode(e.target.value as BlankTintMode)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              >
                <option value="RECOLOR">RECOLOR (Tint to Variant Hex)</option>
                <option value="NONE">NONE (Exact Colorway / Pattern)</option>
              </select>
            </label>

            <label className="text-xs text-slate-400">
              Color Slug {tintMode === 'NONE' ? '(Required)' : '(Optional)'}
              <input
                type="text"
                value={colorSlug}
                onChange={(e) => setColorSlug(e.target.value)}
                placeholder="e.g. woodland-camo"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
              />
            </label>

            <label className="text-xs text-slate-400">
              Blank Photo File (PNG / JPEG / WebP)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
              />
            </label>

            <div className="md:col-span-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy ? 'Calibrating Blank Pack...' : 'Upload & Auto-Calibrate'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Calibration & Live Swatch Preview Panel */}
      {selectedBase ? (
        <section
          data-testid="blank-calibration-panel"
          className="grid gap-6 rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:grid-cols-2"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">{selectedBase.title}</h2>
                <p className="text-xs text-slate-400">
                  Family: <code>{selectedBase.blankFamilyKey ?? 'category-fallback'}</code> &bull;{' '}
                  {selectedBase.view} &bull; {selectedBase.textilePattern ?? 'SOLID'} &bull;{' '}
                  {selectedBase.tintMode ?? 'SVG'} &bull; v{selectedBase.calibrationVersion ?? 1}
                </p>
              </div>
            </div>

            {selectedBase.blankFamilyKey &&
            selectedBase.textilePattern === 'HEATHER' &&
            !bases.some(
              (b) =>
                b.blankFamilyKey === selectedBase.blankFamilyKey &&
                b.view === selectedBase.view &&
                b.textilePattern === 'SOLID' &&
                b.tintMode === 'RECOLOR',
            ) ? (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                Tip: Uploading a <strong>SOLID</strong> cotton blank photo in addition to HEATHER
                gives maximum collar ribbing &amp; seam sharpness on solid colorways.
              </div>
            ) : null}

            {selectedBase.tintMode !== 'SVG' && selectedBase.outputSizePx < 1600 ? (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
                Legacy {selectedBase.outputSizePx}px blank &mdash; renders automatically upscale to
                2000&times;2000 with full-res artwork; re-uploading a &ge;1800px photo further
                sharpens fabric weave.
              </div>
            ) : null}

            <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg border border-slate-800 bg-white">
              {selectedBase.assetPackKeys ? (
                <img
                  src={`/api/creative/studio-bases/${encodeURIComponent(selectedBase.id)}/image?layer=base&v=${selectedBase.calibrationVersion ?? 1}`}
                  alt={selectedBase.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full items-center justify-center bg-slate-950 text-xs text-slate-400">
                  Category SVG Silhouette ({selectedBase.category})
                </div>
              )}
              {overlayPct ? (
                <div
                  aria-label="Print zone overlay"
                  className="pointer-events-none absolute border-2 border-dashed border-pink-500 bg-pink-500/10"
                  style={overlayPct}
                />
              ) : null}
            </div>

            {selectedBase.tintMode !== 'SVG' && canOperate ? (
              <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <p className="text-xs font-semibold text-slate-200">
                  Print Zone &amp; Geometry Calibration ({selectedBase.outputSizePx}&times;
                  {selectedBase.outputSizePx} px)
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <label className="text-[11px] text-slate-400">
                    X (px)
                    <input
                      type="number"
                      value={printZone.xPx}
                      onChange={(e) =>
                        setPrintZone((z) => ({ ...z, xPx: Number(e.target.value) || 0 }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    Y (px)
                    <input
                      type="number"
                      value={printZone.yPx}
                      onChange={(e) =>
                        setPrintZone((z) => ({ ...z, yPx: Number(e.target.value) || 0 }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    Width (px)
                    <input
                      type="number"
                      value={printZone.widthPx}
                      onChange={(e) =>
                        setPrintZone((z) => ({
                          ...z,
                          widthPx: Math.max(32, Number(e.target.value) || 32),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    Height (px)
                    <input
                      type="number"
                      value={printZone.heightPx}
                      onChange={(e) =>
                        setPrintZone((z) => ({
                          ...z,
                          heightPx: Math.max(32, Number(e.target.value) || 32),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    Wrinkle (px)
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="20"
                      value={geoCal.wrinkleScalePx}
                      onChange={(e) =>
                        setGeoCal((g) => ({
                          ...g,
                          wrinkleScalePx: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-slate-400">
                    Drape Curve (0–0.2)
                    <input
                      type="number"
                      step="0.005"
                      min="0"
                      max="0.2"
                      value={geoCal.drapeCurveFactor}
                      onChange={(e) =>
                        setGeoCal((g) => ({
                          ...g,
                          drapeCurveFactor: Math.max(
                            0,
                            Math.min(0.2, Number(e.target.value) || 0),
                          ),
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-slate-400">
                    DTG Ink Profile
                    <select
                      value={geoCal.inkProfile}
                      onChange={(e) =>
                        setGeoCal((g) => ({
                          ...g,
                          inkProfile: e.target.value as BlankInkProfile,
                        }))
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    >
                      <option value="AUTO">AUTO</option>
                      <option value="LIGHT">LIGHT</option>
                      <option value="DARK">DARK</option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveCalibration()}
                  className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  Save Calibration
                </button>
              </div>
            ) : null}
          </div>

          <div data-testid="blank-preview-panel" className="space-y-4">
            <h3 className="text-sm font-semibold text-white">Live Swatch &amp; Artwork Preview</h3>
            <div className="flex flex-wrap items-center gap-2">
              {PREVIEW_SWATCHES.map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  onClick={() => void handleRenderPreview(s.hex)}
                  disabled={previewBusy || !canOperate}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${
                    previewColorHex.toUpperCase() === s.hex
                      ? 'border-emerald-400 bg-emerald-950/60 text-white'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-slate-600"
                    style={{ backgroundColor: s.hex }}
                  />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-slate-400">
                Custom Hex
                <input
                  type="text"
                  value={previewColorHex}
                  onChange={(e) => setPreviewColorHex(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </label>

              <label className="text-xs text-slate-400 sm:col-span-2">
                Test Artwork (optional)
                <select
                  value={previewArtworkId}
                  onChange={(e) => setPreviewArtworkId(e.target.value)}
                  className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="">Built-in sample graphic</option>
                  {initialArtworks.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.widthPx}x{a.heightPx})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {canOperate ? (
              <button
                type="button"
                disabled={previewBusy}
                onClick={() => void handleRenderPreview()}
                className="rounded-md bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {previewBusy ? 'Rendering Swatch Preview...' : 'Render Live Preview'}
              </button>
            ) : null}

            <div className="flex aspect-square w-full max-w-sm items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
              {previewResult ? (
                <img
                  data-testid="blank-live-preview-img"
                  src={`data:${previewResult.mimeType};base64,${previewResult.previewBase64}`}
                  alt={`Preview ${previewColorHex}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <p className="px-6 text-center text-xs text-slate-500">
                  Click any colorway swatch or Render Live Preview to test recoloring, wrinkle
                  displacement, and print-zone alignment.
                </p>
              )}
            </div>
            {previewResult?.warning ? (
              <p className="text-xs text-amber-300">{previewResult.warning}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Calibrated Blank Asset Library */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">
            Calibrated Photo Blank Packs ({calibratedBases.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Search family or title..."
              className="rounded border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-white"
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {calibratedBases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/30 p-6 text-center text-xs text-slate-400">
            No calibrated photo blank packs yet. Upload a white-studio blank photo above to unlock
            photoreal packshots.
          </div>
        ) : (
          <div
            data-testid="blank-bases-grid"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {calibratedBases.map((b) => (
              <div
                key={b.id}
                data-testid="blank-base-card"
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  b.id === selectedBaseId
                    ? 'border-emerald-500 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-900/60'
                }`}
              >
                <div>
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-lg border border-slate-800 bg-white">
                    <img
                      src={`/api/creative/studio-bases/${encodeURIComponent(b.id)}/image?layer=base&v=${b.calibrationVersion ?? 1}`}
                      alt={b.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-white">{b.title}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Family: <code>{b.blankFamilyKey}</code>
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                      {b.category} · {b.view}
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                      {b.textilePattern}
                    </span>
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-indigo-300">
                      {b.tintMode}
                    </span>
                    {b.colorSlug ? (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                        {b.colorSlug}
                      </span>
                    ) : null}
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                      v{b.calibrationVersion ?? 1}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => selectBase(b)}
                    className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500 hover:text-white"
                  >
                    Calibrate &amp; Preview
                  </button>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteBase(b)}
                      className="rounded border border-rose-800/70 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}

        <details className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400">
          <summary className="cursor-pointer font-medium text-slate-300">
            Baseline Category SVG Fallbacks ({svgFallbacks.length})
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {svgFallbacks.map((b) => (
              <div key={b.id} className="rounded border border-slate-800 bg-slate-950/60 p-2.5">
                <p className="font-semibold text-slate-200">{b.title}</p>
                <p className="text-[11px] text-slate-500">
                  {b.category} · {b.view} · {b.printZone.widthPx}&times;{b.printZone.heightPx}px
                </p>
              </div>
            ))}
          </div>
        </details>
      </section>
    </div>
  );
}
