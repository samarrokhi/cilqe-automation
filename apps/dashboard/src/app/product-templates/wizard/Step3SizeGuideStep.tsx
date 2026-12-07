'use client';

import type {
  BlankCategory,
  ProductSizeGuideDto,
  SizeGuideUnit,
  TemplateVariantSnapshotDto,
} from '@cilqe/generated-types';
import { useState } from 'react';
import {
  convertSizeGuideUnit,
  extractDistinctSizes,
  parseDelimitedSizeGuide,
  seedSizeGuide,
} from './wizard-helpers';

export interface Step3SizeGuideStepProps {
  readonly category: BlankCategory;
  readonly variants: readonly TemplateVariantSnapshotDto[];
  readonly sizeGuide: ProductSizeGuideDto;
  readonly onChangeSizeGuide: (guide: ProductSizeGuideDto) => void;
}

export function Step3SizeGuideStep({
  category,
  variants,
  sizeGuide,
  onChangeSizeGuide,
}: Step3SizeGuideStepProps) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [newRowLabel, setNewRowLabel] = useState('');

  const isApparel = category === 't-shirt' || category === 'hoodie';
  const hasAnyMeasurement = sizeGuide.rows.some((r) =>
    sizeGuide.columns.some((col) => (r.values[col] ?? '').trim().length > 0),
  );

  function handleToggleUnit(nextUnit: SizeGuideUnit) {
    onChangeSizeGuide(convertSizeGuideUnit(sizeGuide, nextUnit));
  }

  function handleSyncSizes() {
    const sizes = extractDistinctSizes(variants);
    const cols = sizes.length > 0 ? sizes : sizeGuide.columns;
    if (sizeGuide.rows.length === 0) {
      onChangeSizeGuide(seedSizeGuide(category, cols, variants));
      return;
    }
    onChangeSizeGuide({
      ...sizeGuide,
      columns: cols,
      rows: sizeGuide.rows.map((row) => {
        const nextValues: Record<string, string> = {};
        for (const c of cols) {
          nextValues[c] = row.values[c] ?? '';
        }
        return { label: row.label, values: nextValues };
      }),
    });
  }

  function handleCellChange(rowIndex: number, col: string, val: string) {
    const nextRows = sizeGuide.rows.map((r, idx) =>
      idx === rowIndex
        ? { ...r, values: { ...r.values, [col]: val } }
        : r,
    );
    onChangeSizeGuide({ ...sizeGuide, rows: nextRows });
  }

  function handleRowLabelChange(rowIndex: number, label: string) {
    const nextRows = sizeGuide.rows.map((r, idx) =>
      idx === rowIndex ? { ...r, label } : r,
    );
    onChangeSizeGuide({ ...sizeGuide, rows: nextRows });
  }

  function handleAddRow() {
    const label = newRowLabel.trim() || `Measurement ${sizeGuide.rows.length + 1}`;
    const values: Record<string, string> = {};
    for (const c of sizeGuide.columns) values[c] = '';
    onChangeSizeGuide({
      ...sizeGuide,
      rows: [...sizeGuide.rows, { label, values }],
    });
    setNewRowLabel('');
  }

  function handleApplyPaste() {
    setPasteError(null);
    const parsed = parseDelimitedSizeGuide(pasteText, sizeGuide.columns);
    if (!parsed) {
      setPasteError('Paste at least 1 CSV/TSV row with measurement labels and size values.');
      return;
    }
    onChangeSizeGuide({
      ...sizeGuide,
      columns: parsed.columns,
      rows: parsed.rows,
    });
    setPasteOpen(false);
    setPasteText('');
  }

  function handleDiagramUpload(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeSizeGuide({ ...sizeGuide, diagramDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">3. Size Guide Table</h2>
          <p className="text-xs text-slate-400">
            Columns auto-sync to your curated Step 1 sizes. Enter values once and toggle{' '}
            <code>cm</code> / <code>in</code> anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            data-testid="size-guide-unit-toggle"
            className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => handleToggleUnit('cm')}
              className={`rounded-md px-3 py-1 font-semibold transition ${
                sizeGuide.unit === 'cm'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              cm
            </button>
            <button
              type="button"
              onClick={() => handleToggleUnit('in')}
              className={`rounded-md px-3 py-1 font-semibold transition ${
                sizeGuide.unit === 'in'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              in
            </button>
          </div>

          <button
            type="button"
            onClick={handleSyncSizes}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:border-emerald-500/60"
          >
            Sync Sizes
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen((prev) => !prev)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:border-emerald-500/60"
          >
            Paste CSV / Table
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode((prev) => !prev)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:border-emerald-500/60"
          >
            {previewMode ? 'Edit Grid' : 'Storefront Preview'}
          </button>
        </div>
      </div>

      {isApparel && !hasAnyMeasurement ? (
        <div
          data-testid="size-guide-soft-warning"
          className="rounded-lg border border-amber-600/50 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200"
        >
          Recommended: enter garment measurements for <strong>{category}</strong> shoppers (you can
          still publish without a size guide, or paste values later).
        </div>
      ) : null}

      {pasteOpen ? (
        <div className="space-y-2 rounded-lg border border-slate-700 bg-slate-950/80 p-4">
          <label className="block text-xs font-medium text-slate-300">
            Paste CSV or Tab-Separated Table (Header row with sizes + measurement rows)
            <textarea
              rows={4}
              data-testid="size-guide-csv-input"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Measurement,S,M,L,XL\nChest Width,48,52,56,60\nBody Length,69,72,75,78'}
              className="mt-1.5 w-full rounded border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white"
            />
          </label>
          {pasteError ? <p className="text-xs text-rose-300">{pasteError}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyPaste}
              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Apply Pasted Table
            </button>
          </div>
        </div>
      ) : null}

      {/* Editable Grid vs Storefront Preview */}
      <div className="overflow-x-auto rounded-lg border border-slate-800">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-slate-950 text-slate-300">
            <tr>
              <th className="border-b border-slate-800 px-3 py-2 font-semibold">
                Measurement ({sizeGuide.unit})
              </th>
              {sizeGuide.columns.map((col) => (
                <th key={col} className="border-b border-slate-800 px-3 py-2 font-semibold">
                  {col}
                </th>
              ))}
              {!previewMode ? <th className="border-b border-slate-800 px-2 py-2" /> : null}
            </tr>
          </thead>
          <tbody>
            {sizeGuide.rows.map((row, rowIdx) => (
              <tr key={rowIdx} className="border-b border-slate-800/70 bg-slate-900/40">
                <td className="px-3 py-2 font-medium text-white">
                  {previewMode ? (
                    row.label
                  ) : (
                    <input
                      type="text"
                      value={row.label}
                      onChange={(e) => handleRowLabelChange(rowIdx, e.target.value)}
                      className="w-36 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                    />
                  )}
                </td>
                {sizeGuide.columns.map((col) => (
                  <td key={col} className="px-3 py-2 text-slate-200">
                    {previewMode ? (
                      row.values[col] ? `${row.values[col]} ${sizeGuide.unit}` : '—'
                    ) : (
                      <input
                        type="text"
                        aria-label={`${row.label} ${col}`}
                        value={row.values[col] ?? ''}
                        onChange={(e) => handleCellChange(rowIdx, col, e.target.value)}
                        placeholder="—"
                        className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      />
                    )}
                  </td>
                ))}
                {!previewMode ? (
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSizeGuide({
                          ...sizeGuide,
                          rows: sizeGuide.rows.filter((_, idx) => idx !== rowIdx),
                        })
                      }
                      className="text-[11px] text-rose-400 hover:text-rose-300"
                    >
                      Remove
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!previewMode ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newRowLabel}
            onChange={(e) => setNewRowLabel(e.target.value)}
            placeholder="e.g., Shoulder Width"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={handleAddRow}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:border-emerald-500/60"
          >
            + Add Measurement Row
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
        <label className="text-xs text-slate-300">
          Optional Measurement Diagram (PNG / JPEG)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleDiagramUpload(e.target.files?.[0] ?? null)}
            className="mt-1.5 block w-full text-xs text-slate-300 file:mr-3 file:rounded file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-emerald-300"
          />
          {sizeGuide.diagramDataUrl ? (
            <img
              src={sizeGuide.diagramDataUrl}
              alt="Size guide diagram"
              className="mt-2 h-24 rounded border border-slate-800 object-contain"
            />
          ) : null}
        </label>

        <label className="text-xs text-slate-300">
          Fit &amp; Tolerance Notes
          <textarea
            rows={2}
            value={sizeGuide.notes ?? ''}
            onChange={(e) =>
              onChangeSizeGuide({ ...sizeGuide, notes: e.target.value || null })
            }
            placeholder="e.g., Measurements may vary by ±2 cm due to garment dyeing."
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </label>
      </div>
    </div>
  );
}
