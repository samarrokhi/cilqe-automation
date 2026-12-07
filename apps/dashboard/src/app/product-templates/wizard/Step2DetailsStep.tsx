'use client';

import type { BlankCategory, ProductTemplateDetailsDto } from '@cilqe/generated-types';
import { useState } from 'react';
import { slugifyClient } from './wizard-helpers';

export interface Step2DetailsStepProps {
  readonly title: string;
  readonly slug: string | null;
  readonly category: BlankCategory;
  readonly details: ProductTemplateDetailsDto;
  readonly onChangeTitle: (title: string) => void;
  readonly onChangeSlug: (slug: string | null) => void;
  readonly onChangeCategory: (category: BlankCategory) => void;
  readonly onChangeDetails: (details: ProductTemplateDetailsDto) => void;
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

const CARE_PRESETS = [
  'Machine wash cold (30°C)',
  'Wash inside out with similar colors',
  'Do not tumble dry',
  'Do not bleach',
  'Iron inside out on low heat',
  'Do not dry clean',
] as const;

export function Step2DetailsStep({
  title,
  slug,
  category,
  details,
  onChangeTitle,
  onChangeSlug,
  onChangeCategory,
  onChangeDetails,
}: Step2DetailsStepProps) {
  const [newBullet, setNewBullet] = useState('');
  const bullets = details.bulletHighlights ?? [];
  const careList = details.careInstructions ?? [];
  const tagsRaw = (details.tags ?? []).join(', ');

  function addBullet() {
    const trimmed = newBullet.trim();
    if (!trimmed) return;
    onChangeDetails({
      ...details,
      bulletHighlights: [...bullets, trimmed],
    });
    setNewBullet('');
  }

  function removeBullet(idx: number) {
    onChangeDetails({
      ...details,
      bulletHighlights: bullets.filter((_, i) => i !== idx),
    });
  }

  function toggleCare(instruction: string) {
    const exists = careList.includes(instruction);
    onChangeDetails({
      ...details,
      careInstructions: exists
        ? careList.filter((item) => item !== instruction)
        : [...careList, instruction],
    });
  }

  return (
    <div className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
      <div>
        <h2 className="text-base font-semibold text-white">2. Cilqe Product Details</h2>
        <p className="text-xs text-slate-400">
          Turn supplier names into clean storefront copy, bullet highlights, and care notes shared
          across Offers and Bundles.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs text-slate-300">
          Cilqe Product Title *
          <input
            type="text"
            required
            data-testid="wizard-title-input"
            value={title}
            onChange={(e) => {
              const val = e.target.value;
              onChangeTitle(val);
              if (!slug || slug === slugifyClient(title)) {
                onChangeSlug(slugifyClient(val));
              }
            }}
            placeholder="e.g., Heavyweight Organic Crew Tee"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
          />
        </label>

        <label className="text-xs text-slate-300">
          URL Slug
          <input
            type="text"
            value={slug ?? ''}
            onChange={(e) => onChangeSlug(slugifyClient(e.target.value) || null)}
            placeholder="heavyweight-organic-crew-tee"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
          />
        </label>

        <label className="text-xs text-slate-300">
          Category
          <select
            value={category}
            onChange={(e) => onChangeCategory(e.target.value as BlankCategory)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-slate-300">
            Internal SKU Prefix
            <input
              type="text"
              value={details.skuPrefix ?? ''}
              onChange={(e) =>
                onChangeDetails({ ...details, skuPrefix: e.target.value.toUpperCase() })
              }
              placeholder="CLQ-TEE"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
            />
          </label>

          <label className="text-xs text-slate-300">
            Fit &amp; Cut
            <input
              type="text"
              value={details.fitSummary ?? ''}
              onChange={(e) => onChangeDetails({ ...details, fitSummary: e.target.value })}
              placeholder="Relaxed Unisex"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </label>
        </div>
      </div>

      <label className="block text-xs text-slate-300">
        Storefront Description
        <textarea
          rows={3}
          value={details.description ?? ''}
          onChange={(e) => onChangeDetails({ ...details, description: e.target.value })}
          placeholder="Describe fabric hand-feel, sustainability certifications, and print quality..."
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
        />
      </label>

      {/* Bullet Highlights */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-slate-300">Bullet Highlights</span>
        <ul className="space-y-1.5">
          {bullets.map((bullet, idx) => (
            <li
              key={`${idx}-${bullet}`}
              className="flex items-center gap-2 rounded border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-200"
            >
              <span className="flex-1">{bullet}</span>
              <button
                type="button"
                onClick={() => removeBullet(idx)}
                className="text-[11px] text-rose-400 hover:text-rose-300"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input
            type="text"
            value={newBullet}
            onChange={(e) => setNewBullet(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addBullet();
              }
            }}
            placeholder="e.g., 220 GSM 100% organic ring-spun cotton"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
          />
          <button
            type="button"
            onClick={addBullet}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:border-emerald-500/60"
          >
            + Add Bullet
          </button>
        </div>
      </div>

      {/* Care Chips */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-slate-300">Care Instructions</span>
        <div className="flex flex-wrap gap-2">
          {CARE_PRESETS.map((instruction) => {
            const active = careList.includes(instruction);
            return (
              <button
                key={instruction}
                type="button"
                onClick={() => toggleCare(instruction)}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-950/40 text-emerald-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {instruction}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block text-xs text-slate-300">
        Collection Tags (comma-separated)
        <input
          type="text"
          value={tagsRaw}
          onChange={(e) =>
            onChangeDetails({
              ...details,
              tags: e.target.value
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean),
            })
          }
          placeholder="organic, essentials, streetwear"
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
        />
      </label>
    </div>
  );
}
