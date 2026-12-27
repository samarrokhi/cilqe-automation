'use client';

import type {
  PrintPlacement,
  ProductReferencePhotoDto,
  VerifyPrintZoneSampleResponseDto,
} from '@cilqe/generated-types';
import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ImageComparison } from '@/components/ui/image-comparison';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

  const primaryBasePhoto = referencePhotos[0] ?? null;
  const selectedSamplePhoto =
    referencePhotos.find((p) => p.id === samplePhotoReferenceId) ?? null;
  const showComparison =
    Boolean(selectedSamplePhoto) &&
    Boolean(primaryBasePhoto) &&
    selectedSamplePhoto?.id !== primaryBasePhoto?.id;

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
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-testid="sample-verification-modal"
        className="cilqe-scroll max-h-[90vh] max-w-xl overflow-y-auto"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>
            Log Physical Sample Verification &mdash; {placementLabel(placement)}
          </DialogTitle>
          <DialogDescription>
            Record empirical ruler measurements from a printed calibration grid sample order to
            upgrade provenance to <code>SAMPLE_VERIFIED</code>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 text-xs">
          {error ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/45 bg-destructive/10 px-3 py-2 text-foreground"
            >
              <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="sample-order-ref">Sample Order Reference</Label>
              <Input
                id="sample-order-ref"
                type="text"
                data-testid="sample-order-ref-input"
                value={sampleOrderRef}
                onChange={(e) => setSampleOrderRef(e.target.value)}
                placeholder="e.g. GEL-SAMPLE-1042"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sample-photo-select">Sample Photo (optional)</Label>
              <select
                id="sample-photo-select"
                value={samplePhotoReferenceId}
                onChange={(e) => setSamplePhotoReferenceId(e.target.value)}
                className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">None linked</option>
                {referencePhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showComparison && primaryBasePhoto && selectedSamplePhoto ? (
            <div data-testid="sample-before-after-comparison" className="space-y-1.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Before / After Drift Comparison (Neutral Mid-Gray)
              </p>
              <ImageComparison
                beforeSrc={`/api/creative/reference-photos/${encodeURIComponent(primaryBasePhoto.id)}/image`}
                afterSrc={`/api/creative/reference-photos/${encodeURIComponent(selectedSamplePhoto.id)}/image`}
                beforeLabel="Base Photo"
                afterLabel="Sample Photo"
                canvasBackdrop="dark"
              />
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="sample-width">Measured Width (in) *</Label>
              <Input
                id="sample-width"
                type="number"
                step="0.05"
                min="0.1"
                required
                data-testid="sample-width-input"
                value={measuredWidthInches}
                onChange={(e) => setMeasuredWidthInches(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sample-height">Measured Height (in) *</Label>
              <Input
                id="sample-height"
                type="number"
                step="0.05"
                min="0.1"
                required
                data-testid="sample-height-input"
                value={measuredHeightInches}
                onChange={(e) => setMeasuredHeightInches(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="sample-top-offset">Top / Collar Drop (in)</Label>
              <Input
                id="sample-top-offset"
                type="number"
                step="0.05"
                min="0"
                value={topOffsetInches}
                onChange={(e) => setTopOffsetInches(e.target.value)}
                placeholder="e.g. 2.75"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sample-drift">Horizontal Drift (mm)</Label>
              <Input
                id="sample-drift"
                type="number"
                step="0.5"
                value={horizontalDriftMm}
                onChange={(e) => setHorizontalDriftMm(e.target.value)}
                placeholder="e.g. -2"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sample-bleed">Bleed Observed (mm)</Label>
              <Input
                id="sample-bleed"
                type="number"
                step="0.5"
                min="0"
                value={bleedObservedMm}
                onChange={(e) => setBleedObservedMm(e.target.value)}
                placeholder="e.g. 3"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="sample-notes">Measurement &amp; Alignment Notes</Label>
            <Textarea
              id="sample-notes"
              rows={2}
              data-testid="sample-notes-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Crosshair centered cleanly; trimmed 3mm off outer bleed ring."
            />
          </div>

          <DialogFooter className="border-t border-border pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              data-testid="submit-sample-verification-btn"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save Sample Verification'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
