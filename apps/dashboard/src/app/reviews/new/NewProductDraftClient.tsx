'use client';

import type {
  CilqeProductTemplateDto,
  CreateProductDraftRequest,
  ProductDraftDto,
  ProductOfferDto,
  ProductSizeGuideDto,
} from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

function slugifyHandle(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return cleaned || 'cilqe-product';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatCents(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

export function NewProductDraftClient({
  initialOfferId,
  canOperate,
}: {
  readonly initialOfferId: string;
  readonly canOperate: boolean;
}) {
  const router = useRouter();
  const [offerId, setOfferId] = useState(initialOfferId);
  const [offer, setOffer] = useState<ProductOfferDto | null>(null);
  const [loading, setLoading] = useState(Boolean(initialOfferId));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [handle, setHandle] = useState('');
  const [descriptionHtml, setDescriptionHtml] = useState('');
  const [bulletsText, setBulletsText] = useState('');
  const [fitSummary, setFitSummary] = useState('');
  const [careText, setCareText] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [collectionsText, setCollectionsText] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('CLQ');
  const [vendor, setVendor] = useState('Cilqe');
  const [productType, setProductType] = useState('');
  const [sizeGuide, setSizeGuide] = useState<ProductSizeGuideDto | null>(null);

  useEffect(() => {
    if (!initialOfferId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/merchandising/offers/${encodeURIComponent(initialOfferId)}`);
        if (!res.ok) {
          throw new Error(`Failed to load offer (${res.status}).`);
        }
        const loadedOffer = (await res.json()) as ProductOfferDto;
        if (cancelled) return;
        setOffer(loadedOffer);
        setTitle(loadedOffer.title);
        setHandle(slugifyHandle(loadedOffer.title));
        setSeoTitle(`${loadedOffer.title} | Cilqe`.slice(0, 70));
        setVendor(loadedOffer.brand ?? 'Cilqe');
        setProductType(loadedOffer.familyName);

        let loadedTemplate: CilqeProductTemplateDto | null = null;
        if (loadedOffer.productTemplateId) {
          const tplRes = await fetch(
            `/api/merchandising/product-templates/${encodeURIComponent(loadedOffer.productTemplateId)}`,
          );
          if (tplRes.ok) {
            loadedTemplate = (await tplRes.json()) as CilqeProductTemplateDto;
          }
        }

        const details = loadedTemplate?.details;
        const baseDesc =
          details?.description?.trim() ||
          `${loadedOffer.title} crafted on demand with 300+ DPI print quality.`;
        setDescriptionHtml(`<p>${escapeHtml(baseDesc)}</p>`);
        setMetaDescription(baseDesc.slice(0, 155));
        setBulletsText((details?.bulletHighlights ?? []).join('\n'));
        setFitSummary(details?.fitSummary ?? '');
        setCareText((details?.careInstructions ?? []).join('\n'));
        setTagsText((details?.tags ?? []).join(', '));
        setSkuPrefix((details?.skuPrefix ?? 'CLQ').trim() || 'CLQ');
        setSizeGuide(loadedTemplate?.sizeGuide ?? null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load offer.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [initialOfferId]);

  const handleValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle);
  const seoTitleLen = seoTitle.trim().length;
  const metaLen = metaDescription.trim().length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!offer || !offer.pricing || !offer.marginSummary || !offer.creativeBinding) {
      setError('Offer must have pricing, marginSummary, and creativeBinding before staging.');
      return;
    }
    if (!handleValid) {
      setError('Handle must be lowercase kebab-case (letters, numbers, hyphens).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload: CreateProductDraftRequest = {
        offerId: offer.id,
        productTemplateId: offer.productTemplateId ?? null,
        title: title.trim(),
        listingCopy: {
          seoTitle: seoTitle.trim(),
          metaDescription: metaDescription.trim(),
          handle: handle.trim(),
          descriptionHtml: descriptionHtml.trim(),
          bulletHighlights: bulletsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          fitSummary: fitSummary.trim() || null,
          careInstructions: careText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          tags: tagsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          collections: collectionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          productType: productType.trim() || null,
          vendor: vendor.trim() || 'Cilqe',
          sizeGuide,
        },
        country: offer.country,
        currency: offer.currency,
        familyName: offer.familyName,
        brand: offer.brand,
        variants: offer.variants as CreateProductDraftRequest['variants'],
        pricing: offer.pricing,
        marginSummary: offer.marginSummary,
        creativeBinding: offer.creativeBinding,
        publishingEligibility: offer.publishingEligibility ?? 'LIVE_READY',
        unverifiedPrintSpecWarnings: offer.unverifiedPrintSpecWarnings ?? [],
        skuPrefix: skuPrefix.trim() || 'CLQ',
      };

      const res = await fetch('/api/hitl/product-drafts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `cilqe:hitl:draft:${offer.id}:${Date.now()}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(body.message || body.error || `Failed to create draft (${res.status}).`);
      }
      const created = (await res.json()) as ProductDraftDto;
      router.push(`/reviews?reviewId=${encodeURIComponent(created.reviewId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ProductDraft.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Stage 3 &bull; Listing Assembly
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Prepare Shopify Listing</h1>
          <p className="mt-1 text-xs text-slate-400">
            Merge offer pricing, variants, and template copy/size guide into a version-locked{' '}
            <code>ProductDraft</code> for HITL review.
          </p>
        </div>
        <Link
          href="/reviews"
          className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
        >
          Back to Reviews Queue
        </Link>
      </div>

      {!initialOfferId ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <label htmlFor="offer-id-input" className="block text-xs font-medium text-slate-300">
            Offer ID
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="offer-id-input"
              value={offerId}
              onChange={(e) => setOfferId(e.target.value)}
              placeholder="e.g. off_..."
              className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
            <button
              type="button"
              onClick={() => router.push(`/reviews/new?offerId=${encodeURIComponent(offerId.trim())}`)}
              disabled={!offerId.trim()}
              className="rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
            >
              Load Offer
            </button>
          </div>
        </div>
      ) : loading ? (
        <p className="text-sm text-slate-400">Loading offer and template snapshot...</p>
      ) : error && !offer ? (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
          {error}
        </div>
      ) : offer ? (
        <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <h2 className="text-sm font-semibold text-white">Storefront Copy &amp; SEO</h2>

              <div>
                <label className="block text-xs font-medium text-slate-300">Product Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-medium text-slate-300">SEO Title</label>
                    <span
                      className={
                        seoTitleLen >= 45 && seoTitleLen <= 65
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }
                    >
                      {seoTitleLen}/65 (ideal 45–65)
                    </span>
                  </div>
                  <input
                    required
                    maxLength={70}
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">URL Handle</label>
                  <input
                    required
                    maxLength={120}
                    value={handle}
                    onChange={(e) => setHandle(e.target.value.toLowerCase())}
                    className={`mt-1 w-full rounded-md border bg-slate-950 px-3 py-2 text-sm text-white ${
                      handleValid ? 'border-slate-700' : 'border-rose-500'
                    }`}
                  />
                  {!handleValid && (
                    <p className="mt-1 text-[11px] text-rose-300">
                      Lowercase letters, numbers, and hyphens only.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label className="font-medium text-slate-300">Meta Description</label>
                  <span
                    className={
                      metaLen >= 120 && metaLen <= 155 ? 'text-emerald-400' : 'text-amber-400'
                    }
                  >
                    {metaLen}/155 (ideal 120–155)
                  </span>
                </div>
                <textarea
                  required
                  rows={2}
                  maxLength={160}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Description HTML
                </label>
                <textarea
                  required
                  rows={4}
                  value={descriptionHtml}
                  onChange={(e) => setDescriptionHtml(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Bullet Highlights (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={bulletsText}
                    onChange={(e) => setBulletsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Care Instructions (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={careText}
                    onChange={(e) => setCareText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">SKU Prefix</label>
                  <input
                    required
                    maxLength={40}
                    value={skuPrefix}
                    onChange={(e) => setSkuPrefix(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Tags (comma)</label>
                  <input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Collections (comma)
                  </label>
                  <input
                    value={collectionsText}
                    onChange={(e) => setCollectionsText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5 text-xs">
              <h2 className="text-sm font-semibold text-white">Snapshot Summary</h2>
              <div className="flex justify-between text-slate-300">
                <span>Eligibility</span>
                <span className="font-semibold text-emerald-300">
                  {offer.publishingEligibility ?? 'LIVE_READY'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Variants</span>
                <span>{offer.variants.length}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Mockups</span>
                <span>{offer.creativeBinding?.mockupAssetIds.length ?? 0}</span>
              </div>
              {offer.marginSummary && (
                <>
                  <div className="flex justify-between text-slate-300">
                    <span>Min Margin</span>
                    <span
                      className={
                        offer.marginSummary.allVariantsMeetFloor
                          ? 'font-semibold text-emerald-400'
                          : 'font-semibold text-rose-400'
                      }
                    >
                      {(offer.marginSummary.minMarginBps / 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Min Net Profit</span>
                    <span>
                      {formatCents(offer.marginSummary.minNetProfitCents, offer.currency)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-slate-300">
                <span>Size Guide</span>
                <span>
                  {sizeGuide ? `${sizeGuide.rows.length} rows (${sizeGuide.unit})` : 'None'}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting || !canOperate || !handleValid}
                className="mt-3 w-full rounded-md bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? 'Staging ProductDraft...' : 'Stage for HITL Review'}
              </button>
              {!canOperate && (
                <p className="text-[11px] text-amber-300">
                  Operator or admin role required to stage drafts.
                </p>
              )}
            </section>
          </aside>
        </form>
      ) : null}
    </main>
  );
}
