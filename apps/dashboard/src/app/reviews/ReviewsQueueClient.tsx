'use client';

import type {
  PaginatedReviewsResponseDto,
  PublishJobDto,
  PublishReceiptDto,
  RejectionReasonCode,
  ReviewDetailDto,
  ReviewItemDto,
  ReviewMetricsSummaryDto,
} from '@cilqe/generated-types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDiff,
  GitCommitHorizontal,
  History,
  Image as ImageIcon,
  Lock,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMoon,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageComparison } from '@/components/ui/image-comparison';
import { ImageZoom } from '@/components/ui/image-zoom';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@/components/ui/resizable';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

const REJECTION_REASONS: ReadonlyArray<{
  code: RejectionReasonCode;
  label: string;
  group: string;
}> = [
  { code: 'LOW_DPI_OR_BLURRY', label: 'Low DPI / Blurry', group: 'Print & Artwork' },
  { code: 'MISALIGNED_PRINT_ZONE', label: 'Misaligned Print Zone', group: 'Print & Artwork' },
  { code: 'COLOR_OR_MOCKUP_DEFECT', label: 'Color / Mockup Defect', group: 'Print & Artwork' },
  { code: 'UNSAFE_MARGIN', label: 'Unsafe Margin', group: 'Print & Artwork' },
  { code: 'PRINT_SPEC_UNVERIFIED', label: 'Print Spec Unverified', group: 'Governance' },
  { code: 'IP_OR_TRADEMARK_RISK', label: 'IP / Trademark Risk', group: 'Governance' },
  { code: 'COPY_OR_BRAND_VOICE', label: 'Copy / Brand Voice', group: 'Storefront Copy' },
  { code: 'MISSING_SIZE_GUIDE', label: 'Missing Size Guide', group: 'Storefront Copy' },
  { code: 'OTHER', label: 'Other', group: 'General' },
];

type StatusFilter = 'ALL' | 'PENDING_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED';
type EligibilityFilter = 'ALL' | 'BLOCKED' | 'SAMPLE_ONLY' | 'LIVE_READY';

function renderStatusBadge(status: string) {
  if (status === 'APPROVED') {
    return (
      <Badge variant="success">
        <CheckCircle2 aria-hidden="true" />
        <span>APPROVED</span>
      </Badge>
    );
  }
  if (status === 'REJECTED') {
    return (
      <Badge variant="destructive">
        <XCircle aria-hidden="true" />
        <span>REJECTED</span>
      </Badge>
    );
  }
  if (status === 'CHANGES_REQUESTED') {
    return (
      <Badge variant="warning">
        <AlertTriangle aria-hidden="true" />
        <span>CHANGES</span>
      </Badge>
    );
  }
  return (
    <Badge variant="info">
      <Clock aria-hidden="true" />
      <span>{status}</span>
    </Badge>
  );
}

function renderEligibilityBadge(elig: string) {
  if (elig === 'BLOCKED') {
    return (
      <Badge variant="destructive">
        <ShieldAlert aria-hidden="true" />
        <span>BLOCKED</span>
      </Badge>
    );
  }
  if (elig === 'SAMPLE_ONLY') {
    return (
      <Badge variant="warning">
        <AlertTriangle aria-hidden="true" />
        <span>SAMPLE_ONLY</span>
      </Badge>
    );
  }
  return (
    <Badge variant="success">
      <ShieldCheck aria-hidden="true" />
      <span>LIVE_READY</span>
    </Badge>
  );
}

function eligibilityRank(elig: string): number {
  if (elig === 'BLOCKED') return 0;
  if (elig === 'SAMPLE_ONLY') return 1;
  return 2;
}

function seoLengthStatus(len: number, min: number, max: number): {
  label: string;
  variant: 'success' | 'warning' | 'destructive';
} {
  if (len === 0) return { label: 'Empty', variant: 'destructive' };
  if (len >= min && len <= max) return { label: `${len}/${min}–${max} OK`, variant: 'success' };
  return { label: `${len}/${min}–${max}`, variant: 'warning' };
}

export function ReviewsQueueClient({
  initialReviewId,
  canOperate,
}: {
  readonly initialReviewId: string | null;
  readonly canOperate: boolean;
}) {
  const [reviews, setReviews] = useState<ReviewItemDto[]>([]);
  const [metrics, setMetrics] = useState<ReviewMetricsSummaryDto | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialReviewId);
  const [detail, setDetail] = useState<ReviewDetailDto | null>(null);
  const [receipt, setReceipt] = useState<PublishReceiptDto | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Queue filters & exception-first triage
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [eligibilityFilter, setEligibilityFilter] = useState<EligibilityFilter>('ALL');
  const [exceptionsFirst, setExceptionsFirst] = useState(true);

  // Responsive single-mount layout avoids duplicate DOM IDs across breakpoints
  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Mockup viewport state (independent calibrated neutral mid-gray)
  const [canvasBackdrop, setCanvasBackdrop] = useState<'dark' | 'light'>('dark');
  const [compareMode, setCompareMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'visual' | 'copy' | 'audit'>('visual');

  // Decision & inline edit state
  const [rejectMode, setRejectMode] = useState<'REJECT' | 'REQUEST_CHANGES' | null>(null);
  const [reasonQuery, setReasonQuery] = useState('');
  const [selectedReasons, setSelectedReasons] = useState<RejectionReasonCode[]>([]);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSeoTitle, setEditSeoTitle] = useState('');
  const [editMeta, setEditMeta] = useState('');
  const [editHandle, setEditHandle] = useState('');

  const openedAtRef = useRef<number>(Date.now());

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reviews.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (eligibilityFilter !== 'ALL' && item.publishingEligibility !== eligibilityFilter) {
        return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.reviewId.toLowerCase().includes(q) ||
          item.offerId.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (!exceptionsFirst) return list;

    return [...list].sort((a, b) => {
      const rankDiff =
        eligibilityRank(a.publishingEligibility) - eligibilityRank(b.publishingEligibility);
      if (rankDiff !== 0) return rankDiff;
      const priorityDiff = b.triagePriority - a.triagePriority;
      if (priorityDiff !== 0) return priorityDiff;
      return a.minMarginBps - b.minMarginBps;
    });
  }, [reviews, searchQuery, statusFilter, eligibilityFilter, exceptionsFirst]);

  const filteredReasons = useMemo(() => {
    const q = reasonQuery.trim().toLowerCase();
    if (!q) return REJECTION_REASONS;
    return REJECTION_REASONS.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q),
    );
  }, [reasonQuery]);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const [revRes, metRes] = await Promise.all([
        fetch('/api/hitl/reviews'),
        fetch('/api/hitl/reviews/metrics'),
      ]);
      if (!revRes.ok) throw new Error(`Failed to load reviews (${revRes.status}).`);
      const data = (await revRes.json()) as PaginatedReviewsResponseDto;
      setReviews(data.items);
      if (metRes.ok) {
        setMetrics((await metRes.json()) as ReviewMetricsSummaryDto);
      }
      setSelectedId((prev) => prev ?? data.items[0]?.reviewId ?? null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load reviews.';
      setError(msg);
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDetail = useCallback(async (reviewId: string) => {
    setLoadingDetail(true);
    setError(null);
    setReceipt(null);
    setRejectMode(null);
    setReasonQuery('');
    setEditMode(false);
    setCompareMode(false);
    openedAtRef.current = Date.now();
    try {
      const res = await fetch(`/api/hitl/reviews/${encodeURIComponent(reviewId)}`);
      if (!res.ok) throw new Error(`Failed to load review detail (${res.status}).`);
      const loaded = (await res.json()) as ReviewDetailDto;
      setDetail(loaded);
      setEditTitle(loaded.draft.title);
      setEditSeoTitle(loaded.draft.listingCopy.seoTitle);
      setEditMeta(loaded.draft.listingCopy.metaDescription);
      setEditHandle(loaded.draft.listingCopy.handle);

      const recRes = await fetch(
        `/api/commerce/publish-receipts?productDraftId=${encodeURIComponent(loaded.draft.id)}&limit=1`,
      );
      if (recRes.ok) {
        const recData = (await recRes.json()) as { items?: PublishReceiptDto[] };
        setReceipt(recData.items?.[0] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review detail.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  // j / k keyboard navigation across filtered queue items
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable ||
        document.querySelector('[role="dialog"]')
      ) {
        return;
      }
      if (filteredReviews.length === 0) return;
      const idx = filteredReviews.findIndex((r) => r.reviewId === selectedId);
      if (e.key === 'j') {
        const next = filteredReviews[Math.min(filteredReviews.length - 1, idx + 1)];
        if (next) setSelectedId(next.reviewId);
      } else if (e.key === 'k') {
        const prev = filteredReviews[Math.max(0, idx <= 0 ? 0 : idx - 1)];
        if (prev) setSelectedId(prev.reviewId);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredReviews, selectedId]);

  async function submitDecision(decision: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES') {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const dwellMs = Math.max(0, Date.now() - openedAtRef.current);
      const res = await fetch(
        `/api/hitl/reviews/${encodeURIComponent(detail.review.reviewId)}/decisions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expectedVersion: detail.review.currentVersion,
            expectedContentHash: detail.review.currentContentHash,
            decision,
            reasonCodes: decision === 'APPROVE' ? [] : selectedReasons,
            notes: decisionNotes.trim() || null,
            dwellMs,
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(body.message || body.error || `Decision failed (${res.status}).`);
      }
      const updated = (await res.json()) as ReviewDetailDto;
      setDetail(updated);
      setRejectMode(null);
      setSelectedReasons([]);
      setReasonQuery('');
      setDecisionNotes('');
      const msg = `Recorded ${decision} for v${updated.review.currentVersion}.`;
      setNotice(msg);
      toast.success(msg);
      await loadList();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to submit decision.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleEditAndApprove() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const dwellMs = Math.max(0, Date.now() - openedAtRef.current);
      const res = await fetch(
        `/api/hitl/reviews/${encodeURIComponent(detail.review.reviewId)}/edit-and-approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expectedVersion: detail.review.currentVersion,
            expectedContentHash: detail.review.currentContentHash,
            title: editTitle.trim(),
            listingCopy: {
              ...detail.draft.listingCopy,
              seoTitle: editSeoTitle.trim(),
              metaDescription: editMeta.trim(),
              handle: editHandle.trim(),
            },
            notes: decisionNotes.trim() || 'Inline edit & approve',
            dwellMs,
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(body.message || body.error || `Edit & approve failed (${res.status}).`);
      }
      const updated = (await res.json()) as ReviewDetailDto;
      setDetail(updated);
      setEditTitle(updated.draft.title);
      setEditSeoTitle(updated.draft.listingCopy.seoTitle);
      setEditMeta(updated.draft.listingCopy.metaDescription);
      setEditHandle(updated.draft.listingCopy.handle);
      setEditMode(false);
      const msg = `Edited & approved atomically at v${updated.review.currentVersion}.`;
      setNotice(msg);
      toast.success(msg);
      await loadList();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Edit & approve failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishToShopify() {
    if (!detail) return;
    const approvedDecision = detail.decisions.find(
      (d) =>
        d.decision === 'APPROVE' &&
        d.version === detail.draft.version &&
        d.contentHash === detail.draft.contentHash,
    );
    if (!approvedDecision) {
      const msg = 'Approve the current draft version before publishing to Shopify.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/commerce/shopify/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `cilqe:shopify:publish-offer:${detail.draft.offerId}:v${detail.draft.version}`,
        },
        body: JSON.stringify({
          draft: detail.draft,
          approvedDecision,
          targetStatus: 'DRAFT',
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(body.message || body.error || `Publish failed (${res.status}).`);
      }
      const job = (await res.json()) as PublishJobDto;
      if (job.receiptId) {
        const rRes = await fetch(
          `/api/commerce/publish-receipts/${encodeURIComponent(job.receiptId)}`,
        );
        if (rRes.ok) {
          setReceipt((await rRes.json()) as PublishReceiptDto);
        }
      }
      const msg = `Shopify ${job.dryRun ? 'dry-run ' : ''}publish ${job.status} (${job.targetStatus}).`;
      setNotice(msg);
      toast.success(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publish failed.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  const hasCurrentApproval = Boolean(
    detail?.decisions.some(
      (d) =>
        d.decision === 'APPROVE' &&
        d.version === detail.draft.version &&
        d.contentHash === detail.draft.contentHash,
    ),
  );

  const mockups = detail?.draft.creativeBinding.mockupAssetIds ?? [];
  const hasCopyDiff =
    detail !== null &&
    (editTitle !== detail.draft.title ||
      editSeoTitle !== detail.draft.listingCopy.seoTitle ||
      editHandle !== detail.draft.listingCopy.handle ||
      editMeta !== detail.draft.listingCopy.metaDescription);

  const seoTitleStatus = seoLengthStatus(
    (editMode ? editSeoTitle : (detail?.draft.listingCopy.seoTitle ?? '')).length,
    45,
    65,
  );
  const metaStatus = seoLengthStatus(
    (editMode ? editMeta : (detail?.draft.listingCopy.metaDescription ?? '')).length,
    120,
    155,
  );

  const isStaleVersion =
    detail !== null && detail.review.currentVersion !== detail.draft.version;

  const queuePane = (
    <div className="flex h-full min-h-0 flex-col gap-2.5 pr-1">
      <div className="flex items-center justify-between px-0.5 text-[11px] font-medium text-muted-foreground">
        <span>
          Queue ({filteredReviews.length}
          {filteredReviews.length !== reviews.length ? ` of ${reviews.length}` : ''})
        </span>
        <span className="font-mono text-[10px]">j / k navigate</span>
      </div>

      <ScrollArea className="h-[calc(100vh-20rem)] min-h-[280px] pr-2 lg:h-[calc(100vh-19rem)]">
        <div className="space-y-2 pb-4">
          {filteredReviews.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-card/50 p-6 text-center text-xs text-muted-foreground">
              No review items match the active filters.
            </div>
          ) : (
            filteredReviews.map((item) => {
              const active = item.reviewId === selectedId;
              return (
                <button
                  key={item.reviewId}
                  type="button"
                  data-testid="review-queue-item"
                  data-review-id={item.reviewId}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setSelectedId(item.reviewId)}
                  className={cn(
                    'min-h-[56px] w-full rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-accent/60 text-accent-foreground shadow-xs'
                      : 'border-border bg-card text-card-foreground hover:border-primary/50 hover:bg-accent/25',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug text-foreground">
                      {item.title}
                    </span>
                    {renderStatusBadge(item.status)}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {renderEligibilityBadge(item.publishingEligibility)}
                    <Badge variant="outline" className="font-mono text-[10px]">
                      v{item.currentVersion}
                    </Badge>
                    <Badge
                      variant={item.minMarginBps < 3500 ? 'destructive' : 'outline'}
                      className="text-[10px]"
                    >
                      Min {(item.minMarginBps / 100).toFixed(1)}%
                    </Badge>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );

  const workspacePane = (
    <div className="min-w-0 space-y-4 pl-1">
      {loadingDetail || !detail ? (
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-3.5 w-48" />
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="aspect-square w-full" />
            <Skeleton className="aspect-square w-full" />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="gap-2 pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle as="h2" className="text-lg font-bold text-foreground">
                      {detail.draft.title}
                    </CardTitle>
                    {renderEligibilityBadge(detail.draft.publishingEligibility)}
                  </div>
                  <p className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <Lock className="size-3" aria-hidden="true" />
                    <span data-testid="review-version-lock">
                      v{detail.review.currentVersion}
                    </span>
                    <span>&bull;</span>
                    <span>sha256:{detail.review.currentContentHash.slice(0, 12)}...</span>
                    <span>&bull;</span>
                    <span>
                      Min Margin:{' '}
                      {(detail.review.minMarginBps / 100).toFixed(1)}%
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {renderStatusBadge(detail.review.status)}
                </div>
              </div>

              {isStaleVersion && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/15 px-3 py-2 text-xs text-foreground"
                >
                  <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden="true" />
                  <span>
                    Source modified &mdash; review lock v{detail.review.currentVersion} differs from
                    draft v{detail.draft.version}. Reload before approving.
                  </span>
                </div>
              )}
            </CardHeader>

            <CardContent className="space-y-4">
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as 'visual' | 'copy' | 'audit')}
              >
                <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
                  <TabsTrigger value="visual">
                    <ImageIcon className="size-3.5" aria-hidden="true" />
                    Visual &amp; Mockups ({mockups.length})
                  </TabsTrigger>
                  <TabsTrigger value="copy">
                    <FileDiff className="size-3.5" aria-hidden="true" />
                    Copy &amp; SEO Diff
                  </TabsTrigger>
                  <TabsTrigger value="audit">
                    <History className="size-3.5" aria-hidden="true" />
                    Audit &amp; Receipt ({detail.decisions.length})
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="visual" className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <SunMoon className="size-3.5 text-primary" aria-hidden="true" />
                      <span>
                        Color-Accurate Viewport:{' '}
                        <strong className="font-mono text-foreground">
                          {canvasBackdrop === 'dark' ? '#374151' : '#E5E7EB'}
                        </strong>{' '}
                        (isolated from UI theme)
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant={canvasBackdrop === 'dark' ? 'default' : 'outline'}
                        size="sm"
                        data-testid="canvas-backdrop-dark"
                        aria-pressed={canvasBackdrop === 'dark'}
                        onClick={() => setCanvasBackdrop('dark')}
                      >
                        Dark Neutral
                      </Button>
                      <Button
                        type="button"
                        variant={canvasBackdrop === 'light' ? 'default' : 'outline'}
                        size="sm"
                        data-testid="canvas-backdrop-light"
                        aria-pressed={canvasBackdrop === 'light'}
                        onClick={() => setCanvasBackdrop('light')}
                      >
                        Light Neutral
                      </Button>
                      {mockups.length >= 2 && (
                        <Button
                          type="button"
                          variant={compareMode ? 'default' : 'outline'}
                          size="sm"
                          data-testid="toggle-compare-angles"
                          aria-pressed={compareMode}
                          onClick={() => setCompareMode((v) => !v)}
                        >
                          {compareMode ? 'Grid View' : 'Compare Angles'}
                        </Button>
                      )}
                    </div>
                  </div>

                  {mockups.length === 0 ? (
                    <div
                      data-testid="mockup-canvas-viewport"
                      data-canvas={canvasBackdrop}
                      className="cilqe-mockup-canvas flex min-h-56 items-center justify-center rounded-lg border border-border p-6 text-xs text-white"
                    >
                      No mockup assets attached to this ProductDraft.
                    </div>
                  ) : compareMode && mockups.length >= 2 ? (
                    <div
                      data-testid="mockup-canvas-viewport"
                      data-canvas={canvasBackdrop}
                      className="cilqe-mockup-canvas rounded-lg border border-border p-3"
                    >
                      <ImageComparison
                        beforeSrc={`/api/creative/mockups/${encodeURIComponent(mockups[0]!)}/image`}
                        afterSrc={`/api/creative/mockups/${encodeURIComponent(mockups[1]!)}/image`}
                        beforeLabel="Mockup 1"
                        afterLabel="Mockup 2"
                        canvasBackdrop={canvasBackdrop}
                      />
                    </div>
                  ) : (
                    <div
                      data-testid="mockup-canvas-viewport"
                      data-canvas={canvasBackdrop}
                      className="cilqe-mockup-canvas grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2"
                    >
                      {mockups.slice(0, 4).map((mockupId, idx) => (
                        <ImageZoom
                          key={mockupId}
                          src={`/api/creative/mockups/${encodeURIComponent(mockupId)}/image`}
                          alt={`Mockup ${idx + 1} (${mockupId})`}
                          title={`${detail.draft.title} — Mockup ${idx + 1}`}
                          canvasBackdrop={canvasBackdrop}
                          className="aspect-square border-slate-500/40 bg-transparent p-2"
                        />
                      ))}
                    </div>
                  )}

                  {detail.draft.unverifiedPrintSpecWarnings.length > 0 && (
                    <div className="rounded-md border border-warning/50 bg-warning/15 p-3 text-xs text-foreground">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="size-3.5 text-warning" aria-hidden="true" />
                        Print-Spec Provenance Warnings
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px]">
                        {detail.draft.unverifiedPrintSpecWarnings.map((w) => (
                          <li key={w}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="copy" className="space-y-3 pt-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">Storefront Listing Copy</h3>
                      <Badge variant={seoTitleStatus.variant}>
                        SEO Title: {seoTitleStatus.label}
                      </Badge>
                      <Badge variant={metaStatus.variant}>Meta: {metaStatus.label}</Badge>
                    </div>
                    {canOperate && (
                      <Button
                        type="button"
                        variant={editMode ? 'secondary' : 'outline'}
                        size="sm"
                        data-testid="toggle-edit-approve"
                        onClick={() => setEditMode((v) => !v)}
                      >
                        {editMode ? 'Cancel Edit' : 'Edit & Approve'}
                      </Button>
                    )}
                  </div>

                  {editMode ? (
                    <div className="space-y-3 rounded-lg border border-primary/45 bg-muted/40 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-info/45 bg-info/15 px-3 py-2 text-[11px] text-foreground">
                        <span className="flex items-center gap-1.5 font-medium">
                          <GitCommitHorizontal className="size-3.5" aria-hidden="true" />
                          Atomic Version Bump: v{detail.review.currentVersion} &rarr; v
                          {detail.review.currentVersion + 1} (invalidates prior approval)
                        </span>
                        {hasCopyDiff && <Badge variant="warning">Unsaved diff</Badge>}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="edit-title">Product Title</Label>
                          <Input
                            id="edit-title"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Title"
                          />
                          {editTitle !== detail.draft.title && (
                            <p className="text-[10px] text-muted-foreground">
                              Original: <span className="line-through">{detail.draft.title}</span>
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="edit-handle">URL Handle</Label>
                          <Input
                            id="edit-handle"
                            value={editHandle}
                            onChange={(e) => setEditHandle(e.target.value.toLowerCase())}
                            placeholder="handle"
                            className="font-mono"
                          />
                          {editHandle !== detail.draft.listingCopy.handle && (
                            <p className="font-mono text-[10px] text-muted-foreground">
                              Original:{' '}
                              <span className="line-through">
                                /{detail.draft.listingCopy.handle}
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor="edit-seo-title">SEO Title (45–65 chars)</Label>
                          <Input
                            id="edit-seo-title"
                            value={editSeoTitle}
                            onChange={(e) => setEditSeoTitle(e.target.value)}
                            placeholder="SEO Title"
                          />
                          {editSeoTitle !== detail.draft.listingCopy.seoTitle && (
                            <p className="text-[10px] text-muted-foreground">
                              Original:{' '}
                              <span className="line-through">
                                {detail.draft.listingCopy.seoTitle}
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor="edit-meta">Meta Description (120–155 chars)</Label>
                          <Textarea
                            id="edit-meta"
                            rows={2}
                            value={editMeta}
                            onChange={(e) => setEditMeta(e.target.value)}
                            placeholder="Meta description"
                          />
                          {editMeta !== detail.draft.listingCopy.metaDescription && (
                            <p className="text-[10px] text-muted-foreground">
                              Original:{' '}
                              <span className="line-through">
                                {detail.draft.listingCopy.metaDescription}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          disabled={busy || !editTitle.trim()}
                          onClick={() => void handleEditAndApprove()}
                        >
                          <Sparkles className="size-3.5" aria-hidden="true" />
                          Save (Bump Version) &amp; Approve
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setEditTitle(detail.draft.title);
                            setEditSeoTitle(detail.draft.listingCopy.seoTitle);
                            setEditMeta(detail.draft.listingCopy.metaDescription);
                            setEditHandle(detail.draft.listingCopy.handle);
                          }}
                        >
                          Reset Draft Edits
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <dl className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3.5 sm:grid-cols-2">
                      <div>
                        <dt className="text-[11px] font-medium text-muted-foreground">SEO Title</dt>
                        <dd className="mt-0.5 text-foreground">
                          {detail.draft.listingCopy.seoTitle}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] font-medium text-muted-foreground">Handle</dt>
                        <dd className="mt-0.5 font-mono text-foreground">
                          /{detail.draft.listingCopy.handle}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[11px] font-medium text-muted-foreground">
                          Meta Description
                        </dt>
                        <dd className="mt-0.5 text-foreground">
                          {detail.draft.listingCopy.metaDescription}
                        </dd>
                      </div>
                    </dl>
                  )}

                  {detail.draft.seoWarnings.length > 0 && (
                    <ul className="list-disc space-y-1 rounded-lg border border-warning/45 bg-warning/15 py-2 pr-3 pl-6 text-[11px] text-foreground">
                      {detail.draft.seoWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </TabsContent>

                <TabsContent value="audit" className="space-y-3 pt-1 text-xs">
                  {receipt && (
                    <div className="rounded-lg border border-success/45 bg-success/15 p-3.5 text-foreground">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                        Published to Shopify ({receipt.status} &bull;{' '}
                        {receipt.dryRun ? 'dry-run' : receipt.providerMode})
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {receipt.shopifyProductId} &bull; {receipt.variantCount} variants &bull;{' '}
                        {receipt.uploadedMediaCount} media
                      </p>
                      <a
                        href={receipt.shopifyAdminUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
                      >
                        Open in Shopify Admin
                        <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    </div>
                  )}

                  {detail.decisions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
                      No decisions recorded yet for this review item.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {detail.decisions.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-lg border border-border bg-muted/30 p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {renderStatusBadge(d.decision === 'APPROVE' ? 'APPROVED' : d.decision)}
                              <Badge variant="outline" className="font-mono text-[10px]">
                                v{d.version}
                              </Badge>
                              <Badge variant="secondary" className="text-[10px]">
                                {d.source}
                              </Badge>
                            </div>
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {d.decidedAt.slice(0, 19).replace('T', ' ')}
                              {typeof d.dwellMs === 'number'
                                ? ` · ${(d.dwellMs / 1000).toFixed(1)}s`
                                : ''}
                            </span>
                          </div>
                          {d.reasonCodes.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {d.reasonCodes.map((code) => (
                                <Badge key={code} variant="destructive" className="text-[10px]">
                                  {code}
                                </Badge>
                              ))}
                            </div>
                          )}
                          {d.notes && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">{d.notes}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>

              {/* Structured Searchable Rejection Reason Picker */}
              {rejectMode && (
                <>
                  <Separator />
                  <div
                    data-testid="rejection-reason-panel"
                    className="space-y-3 rounded-lg border border-destructive/45 bg-destructive/10 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        Select reason code(s) for {rejectMode}:
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {selectedReasons.length} selected
                      </Badge>
                    </div>

                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        value={reasonQuery}
                        onChange={(e) => setReasonQuery(e.target.value)}
                        aria-label="Filter rejection reasons"
                        placeholder="Search reason codes..."
                        className="pl-8"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {filteredReasons.map((r) => {
                        const checked = selectedReasons.includes(r.code);
                        return (
                          <button
                            key={r.code}
                            type="button"
                            aria-pressed={checked}
                            data-testid={`reason-chip-${r.code}`}
                            onClick={() =>
                              setSelectedReasons((prev) =>
                                checked ? prev.filter((c) => c !== r.code) : [...prev, r.code],
                              )
                            }
                            className={cn(
                              'min-h-7 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                              checked
                                ? 'border-destructive bg-destructive text-destructive-foreground'
                                : 'border-border bg-card text-foreground hover:bg-accent',
                            )}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="reviewer-notes">Reviewer notes</Label>
                      <Textarea
                        id="reviewer-notes"
                        rows={2}
                        value={decisionNotes}
                        onChange={(e) => setDecisionNotes(e.target.value)}
                        placeholder="Explain what needs correction..."
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={busy || selectedReasons.length === 0}
                        onClick={() => void submitDecision(rejectMode)}
                      >
                        Confirm {rejectMode}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setRejectMode(null);
                          setReasonQuery('');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Sticky Decision Bar (WCAG 2.4.11 safe with pb-32 on main) */}
          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/95 px-4 py-3 shadow-xl backdrop-blur">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!canOperate || busy}
                onClick={() => setRejectMode('REJECT')}
                className="border-destructive/50 text-foreground hover:bg-destructive/15"
              >
                <XCircle className="size-3.5 text-destructive" aria-hidden="true" />
                Reject
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!canOperate || busy}
                onClick={() => setRejectMode('REQUEST_CHANGES')}
                className="border-warning/50 text-foreground hover:bg-warning/15"
              >
                <AlertTriangle className="size-3.5 text-warning" aria-hidden="true" />
                Request Changes
              </Button>
              <Button
                type="button"
                size="lg"
                disabled={!canOperate || busy || isStaleVersion}
                onClick={() => void submitDecision('APPROVE')}
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Approve v{detail.review.currentVersion}
              </Button>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={
                !canOperate ||
                busy ||
                !hasCurrentApproval ||
                isStaleVersion ||
                detail.draft.publishingEligibility === 'BLOCKED'
              }
              onClick={() => void handlePublishToShopify()}
              className="border border-border"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Publish to Shopify (Draft)
            </Button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <main className="mx-auto max-w-7xl scroll-pb-32 px-4 py-6 pb-32 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
            Stage 3 &bull; HITL Governance
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Reviews &amp; Shopify Publish Queue
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {metrics && (
            <div
              className={cn(
                'flex flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-xs',
                metrics.rubberStampAlert
                  ? 'border-warning/60 bg-warning/15 text-foreground'
                  : 'border-border bg-card text-muted-foreground',
              )}
            >
              <span>
                Decisions: <strong className="text-foreground">{metrics.totalDecisions}</strong>
              </span>
              <span>&bull;</span>
              <span>
                Approval:{' '}
                <strong className="text-foreground">
                  {(metrics.approvalRate * 100).toFixed(0)}%
                </strong>
              </span>
              {metrics.medianDwellMs !== null && (
                <>
                  <span>&bull;</span>
                  <span>
                    Median dwell:{' '}
                    <strong className="text-foreground">
                      {(metrics.medianDwellMs / 1000).toFixed(1)}s
                    </strong>
                  </span>
                </>
              )}
              {metrics.rubberStampAlert && (
                <Badge variant="warning">
                  <AlertTriangle aria-hidden="true" />
                  <span>Rubber-stamp alert</span>
                </Badge>
              )}
            </div>
          )}
          <Button asChild size="lg">
            <Link href="/reviews/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New Product Draft
            </Link>
          </Button>
        </div>
      </div>

      {/* Exception-First Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card/70 p-2.5">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter reviews"
            placeholder="Search draft title, review ID, or offer ID..."
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor="review-status-filter">
            Filter by status
          </label>
          <select
            id="review-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-[var(--ui-control-h,2rem)] min-h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="CHANGES_REQUESTED">Changes Requested</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <label className="sr-only" htmlFor="review-eligibility-filter">
            Filter by eligibility
          </label>
          <select
            id="review-eligibility-filter"
            value={eligibilityFilter}
            onChange={(e) => setEligibilityFilter(e.target.value as EligibilityFilter)}
            className="h-[var(--ui-control-h,2rem)] min-h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="ALL">All Eligibility</option>
            <option value="BLOCKED">Blocked</option>
            <option value="SAMPLE_ONLY">Sample Only</option>
            <option value="LIVE_READY">Live Ready</option>
          </select>

          <Button
            type="button"
            variant={exceptionsFirst ? 'default' : 'outline'}
            size="sm"
            aria-pressed={exceptionsFirst}
            onClick={() => setExceptionsFirst((v) => !v)}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Exceptions First
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/45 bg-destructive/10 p-3 text-xs text-foreground"
        >
          <XCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-success/45 bg-success/10 p-3 text-xs text-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loadingList ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
          <div className="lg:col-span-8">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      ) : reviews.length === 0 ? (
        <Card className="border-dashed bg-card/50 p-10 text-center">
          <CardTitle className="text-sm font-semibold text-foreground">
            No staged ProductDrafts yet.
          </CardTitle>
          <CardDescription className="mt-1">
            Open a ready Offer and click &ldquo;Prepare Shopify Listing&rdquo; to stage your first
            review item.
          </CardDescription>
        </Card>
      ) : isDesktop ? (
        <ResizablePanelGroup orientation="horizontal" className="min-h-[620px] items-stretch">
          <ResizablePanel defaultSize="33" minSize="22" maxSize="50">
            {queuePane}
          </ResizablePanel>
          <ResizableHandle withHandle className="mx-1.5" />
          <ResizablePanel defaultSize="67" minSize="45">
            {workspacePane}
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="space-y-6">
          {queuePane}
          {workspacePane}
        </div>
      )}
    </main>
  );
}
