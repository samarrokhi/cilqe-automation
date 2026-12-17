'use client';

import type {
  PrintPlacement,
  ProductReferencePhotoDto,
  VerifyPrintZoneSampleResponseDto,
} from '@cilqe/generated-types';
import { useEffect, useState } from 'react';
import { placementLabel } from './wizard-helpers';

export interface SampleVerificationModalProps {
  readonly isOpen: boolean;
  readonly templateId: string | null;
  readonly placement: PrintPlacement;
  readonly defaultWidthInches: number;
  readonly defaultHeightInches: number;
  readonly referencePhotos: readonly ProductReferencePhotoDto[];
  readonly onEnsureTemplateSaved: () => Promise<string | null>;
  readonly onClose: () => void;
  readonly onVerified: (response: VerifyPrintZoneSampleResponseDto) => void;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function SampleVerificationModal({
  isOpen,
  templateId,
  placement,
  defaultWidthInches,
  defaultHeightInches,
  referencePhotos,
  onEnsureTemplateSaved,
  onClose,
  onVerified,
}: SampleVerificationModalProps) {
  const [sampleOrderRef, setSampleOrderRef] = useState('');
  const [measuredWidthInches, setMeasuredWidthInches] = useState(() => String(defaultWidthInches));
  const [measuredHeightInches, setMeasuredHeightInches] = useState(() =>
    String(defaultHeightInches),
  );
  const [topOffsetInches, setTopOffsetInches] = useState('');
  const [horizontalDriftMm, setHorizontalDriftMm] = useState('');
  const [bleedObservedMm, setBleedObservedMm] = useState('');
  const [samplePhotoReferenceId, setSamplePhotoReferenceId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMeasuredWidthInches(String(defaultWidthInches));
    setMeasuredHeightInches(String(defaultHeightInches));
    setError(null);
  }, [isOpen, placement, defaultWidthInches, defaultHeightInches]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(measuredWidthInches);
    const h = Number(measuredHeightInches);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
      setError('Measured width and height must both be positive numbers in inches.');
      return;
    }
    if (!sampleOrderRef.trim() && !notes.trim()) {
      setError('Enter either a Sample Order Reference or empirical measurement notes.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const targetTemplateId = templateId ?? (await onEnsureTemplateSaved());
      if (!targetTemplateId) {
        setError('Save the template draft first before recording sample measurements.');
        return;
      }

      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(targetTemplateId)}/zones/${encodeURIComponent(placement)}/verify-sample`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': `sample-verify-${crypto.randomUUID()}`,
          },
          body: JSON.stringify({
            sampleOrderRef: sampleOrderRef.trim() || null,
            measuredWidthInches: w,
            measuredHeightInches: h,
            topOffsetInches: parseOptionalNumber(topOffsetInches),
            horizontalDriftMm: parseOptionalNumber(horizontalDriftMm),
            bleedObservedMm: parseOptionalNumber(bleedObservedMm),
            samplePhotoReferenceId: samplePhotoReferenceId.trim() || null,
            notes: notes.trim() || null,
          }),
        },
      );

      const data = (await res.json().catch(() => ({}))) as VerifyPrintZoneSampleResponseDto & {
        message?: string;
      };
      if (!res.ok) {
        setError(data.message ?? 'Failed to record sample verification.');
        return;
      }

      onVerified(data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-verification-title"
      data-testid="sample-verification-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 id="sample-verification-title" className="text-sm font-semibold text-white">
              Log Physical Sample Verification — {placementLabel(placement)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Record empirical ruler measurements from a printed calibration grid sample order to
              upgrade provenance to <code>SAMPLE_VERIFIED</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            &times;
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3 text-xs">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-700 bg-rose-950/40 px-3 py-2 text-rose-200"
            >
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-slate-300">
              Sample Order Reference
              <input
                type="text"
                data-testid="sample-order-ref-input"
                value={sampleOrderRef}
                onChange={(e) => setSampleOrderRef(e.target.value)}
                placeholder="e.g. GEL-SAMPLE-1042"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="text-slate-300">
              Sample Photo (optional)
              <select
                value={samplePhotoReferenceId}
                onChange={(e) => setSamplePhotoReferenceId(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              >
                <option value="">None linked</option>
                {referencePhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-slate-300">
              Measured Width (in) *
              <input
                type="number"
                step="0.05"
                min="0.1"
                required
                data-testid="sample-width-input"
                value={measuredWidthInches}
                onChange={(e) => setMeasuredWidthInches(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="text-slate-300">
              Measured Height (in) *
              <input
                type="number"
                step="0.05"
                min="0.1"
                required
                data-testid="sample-height-input"
                value={measuredHeightInches}
                onChange={(e) => setMeasuredHeightInches(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-slate-300">
              Top / Collar Drop (in)
              <input
                type="number"
                step="0.05"
                min="0"
                value={topOffsetInches}
                onChange={(e) => setTopOffsetInches(e.target.value)}
                placeholder="e.g. 2.75"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="text-slate-300">
              Horizontal Drift (mm)
              <input
                type="number"
                step="0.5"
                value={horizontalDriftMm}
                onChange={(e) => setHorizontalDriftMm(e.target.value)}
                placeholder="e.g. -2"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="text-slate-300">
              Bleed Observed (mm)
              <input
                type="number"
                step="0.5"
                min="0"
                value={bleedObservedMm}
                onChange={(e) => setBleedObservedMm(e.target.value)}
                placeholder="e.g. 3"
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
              />
            </label>
          </div>

          <label className="block text-slate-300">
            Measurement &amp; Alignment Notes
            <textarea
              rows={2}
              data-testid="sample-notes-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Crosshair centered cleanly; trimmed 3mm off outer bleed ring."
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 font-medium text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="submit-sample-verification-btn"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Sample Verification'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
