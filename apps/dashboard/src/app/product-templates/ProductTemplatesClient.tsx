'use client';

import type {
  CilqeProductTemplateDto,
  CilqeProductTemplateStatus,
  PaginatedProductTemplatesResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  Role,
} from '@cilqe/generated-types';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DataTable,
  type DataTableColumnConfig,
  type DataTableFacetConfig,
} from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface ProductTemplatesClientProps {
  readonly initialTemplates: PaginatedProductTemplatesResponseDto;
  readonly initialBundles: readonly ProductBundleDto[];
  readonly userRoles: readonly Role[];
}

const MARKET_PRESETS = [
  { id: 'DE-EUR', label: 'DE · EUR', country: 'DE', currency: 'EUR' },
  { id: 'US-USD', label: 'US · USD', country: 'US', currency: 'USD' },
  { id: 'GB-GBP', label: 'GB · GBP', country: 'GB', currency: 'GBP' },
] as const;

type StatusTab = 'ALL' | CilqeProductTemplateStatus;

function renderStatusBadge(tpl: CilqeProductTemplateDto) {
  if (tpl.status === 'ACTIVE') {
    return (
      <Badge variant="success">
        <CheckCircle2 aria-hidden="true" />
        <span>ACTIVE</span>
      </Badge>
    );
  }
  if (tpl.status === 'DRAFT') {
    return (
      <Badge variant="warning">
        <Clock aria-hidden="true" />
        <span>DRAFT &middot; Step {tpl.wizardStep}/5</span>
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <Archive aria-hidden="true" />
      <span>ARCHIVED</span>
    </Badge>
  );
}

function renderEligibilityBadge(eligibility: string) {
  if (eligibility === 'BLOCKED') {
    return (
      <Badge variant="destructive" data-testid="template-publishing-eligibility-badge">
        <ShieldAlert aria-hidden="true" />
        <span>BLOCKED</span>
      </Badge>
    );
  }
  if (eligibility === 'SAMPLE_ONLY') {
    return (
      <Badge variant="warning" data-testid="template-publishing-eligibility-badge">
        <AlertTriangle aria-hidden="true" />
        <span>SAMPLE_ONLY</span>
      </Badge>
    );
  }
  return (
    <Badge variant="success" data-testid="template-publishing-eligibility-badge">
      <ShieldCheck aria-hidden="true" />
      <span>LIVE_READY</span>
    </Badge>
  );
}

export function ProductTemplatesClient({
  initialTemplates,
  initialBundles,
  userRoles,
}: ProductTemplatesClientProps) {
  const router = useRouter();
  const canOperate = userRoles.includes('operator') || userRoles.includes('admin');
  const isAdmin = userRoles.includes('admin');

  const [templates, setTemplates] = useState<CilqeProductTemplateDto[]>([
    ...initialTemplates.items,
  ]);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [categoryFilters, setCategoryFilters] = useState<string[]>([]);
  const [eligibilityFilters, setEligibilityFilters] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Stamp modal state (Offer or Bundle)
  const [stampModal, setStampModal] = useState<{
    mode: 'offer' | 'bundle';
    template: CilqeProductTemplateDto;
  } | null>(null);
  const [marketId, setMarketId] = useState<string>('DE-EUR');
  const [offerTitle, setOfferTitle] = useState('');
  const [bundleMode, setBundleMode] = useState<'existing' | 'new'>(
    initialBundles.length > 0 ? 'existing' : 'new',
  );
  const [bundleId, setBundleId] = useState(initialBundles[0]?.id ?? '');
  const [newBundleTitle, setNewBundleTitle] = useState('');
  const [bundleItemQty, setBundleItemQty] = useState(1);
  const [stamping, setStamping] = useState(false);

  const selectedMarket = useMemo(
    () => MARKET_PRESETS.find((m) => m.id === marketId) ?? MARKET_PRESETS[0],
    [marketId],
  );

  const matchingBundlesForMarket = useMemo(
    () =>
      initialBundles.filter(
        (b) => b.country === selectedMarket.country && b.currency === selectedMarket.currency,
      ),
    [initialBundles, selectedMarket],
  );

  const categoryOptions = useMemo(() => {
    const unique = [...new Set(templates.map((t) => t.category))].sort();
    return unique.map((c) => ({ value: c, label: c.toUpperCase() }));
  }, [templates]);

  const counts = useMemo(() => {
    const tally = { ALL: templates.length, ACTIVE: 0, DRAFT: 0, ARCHIVED: 0 };
    for (const t of templates) {
      tally[t.status] = (tally[t.status] ?? 0) + 1;
    }
    return tally;
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (statusTab !== 'ALL' && tpl.status !== statusTab) return false;
      if (categoryFilters.length > 0 && !categoryFilters.includes(tpl.category)) return false;
      const elig = tpl.publishingEligibility ?? 'LIVE_READY';
      if (eligibilityFilters.length > 0 && !eligibilityFilters.includes(elig)) return false;
      if (!q) return true;
      const hay =
        `${tpl.title} ${tpl.slug ?? ''} ${tpl.familyName} ${tpl.brand ?? ''} ${tpl.category}`.toLowerCase();
      return hay.includes(q);
    });
  }, [templates, statusTab, categoryFilters, eligibilityFilters, search]);

  function openStampModal(mode: 'offer' | 'bundle', template: CilqeProductTemplateDto) {
    setError(null);
    setStampModal({ mode, template });
    setOfferTitle(`${template.title} (DE)`);
    setNewBundleTitle(`${template.title} Bundle`);
    if (matchingBundlesForMarket.length > 0) {
      setBundleMode('existing');
      setBundleId(matchingBundlesForMarket[0]!.id);
    } else {
      setBundleMode('new');
    }
  }

  async function handleConfirmStamp(e: FormEvent) {
    e.preventDefault();
    if (!stampModal) return;

    setStamping(true);
    setError(null);
    try {
      const payload =
        stampModal.mode === 'offer'
          ? {
              mode: 'offer',
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              title: offerTitle.trim() || `${stampModal.template.title} (${selectedMarket.country})`,
            }
          : {
              mode: 'bundle',
              country: selectedMarket.country,
              currency: selectedMarket.currency,
              ...(bundleMode === 'existing' && bundleId
                ? { bundleId }
                : {
                    newBundleTitle:
                      newBundleTitle.trim() ||
                      `${stampModal.template.title} Bundle (${selectedMarket.country})`,
                  }),
              label: stampModal.template.title,
              quantity: Math.max(1, Math.floor(bundleItemQty || 1)),
            };

      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(stampModal.template.id)}/stamp`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json().catch(() => ({}))) as
        | ProductOfferDto
        | ProductBundleDto
        | { message?: string };
      if (!res.ok) {
        const msg =
          ('message' in data && data.message) ||
          'Failed to stamp Product Template with live supplier pricing.';
        setError(msg);
        toast.error(msg);
        return;
      }

      setStampModal(null);
      if (stampModal.mode === 'offer') {
        router.push(`/offers/${(data as ProductOfferDto).id}`);
      } else {
        router.push(`/bundles/${(data as ProductBundleDto).id}`);
      }
    } finally {
      setStamping(false);
    }
  }

  async function handleDelete(tpl: CilqeProductTemplateDto) {
    setBusyId(tpl.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/merchandising/product-templates/${encodeURIComponent(tpl.id)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const msg = `Failed to delete template "${tpl.title}".`;
        setError(msg);
        toast.error(msg);
        return;
      }
      setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
      toast.success(`Deleted template "${tpl.title}".`);
    } finally {
      setBusyId(null);
    }
  }

  const facets: DataTableFacetConfig[] = [
    {
      id: 'category',
      title: 'Category',
      options: categoryOptions,
      selected: categoryFilters,
      onChange: setCategoryFilters,
    },
    {
      id: 'eligibility',
      title: 'Eligibility',
      options: [
        { value: 'LIVE_READY', label: 'Live Ready' },
        { value: 'SAMPLE_ONLY', label: 'Sample Only' },
        { value: 'BLOCKED', label: 'Blocked' },
      ],
      selected: eligibilityFilters,
      onChange: setEligibilityFilters,
    },
  ];

  const columns = useMemo<DataTableColumnConfig<CilqeProductTemplateDto>[]>(
    () => [
      {
        id: 'title',
        label: 'Template',
        accessorFn: (tpl) => tpl.title,
        enableHiding: false,
        cell: (tpl) => (
          <div className="min-w-48">
            <Link
              href={`/product-templates/${encodeURIComponent(tpl.id)}`}
              className="font-semibold text-foreground hover:text-primary hover:underline"
            >
              {tpl.title}
            </Link>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {tpl.brand ? `${tpl.brand} · ` : ''}
              {tpl.familyName}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        label: 'Status',
        accessorFn: (tpl) => tpl.status,
        cell: (tpl) => renderStatusBadge(tpl),
      },
      {
        id: 'eligibility',
        label: 'Eligibility',
        accessorFn: (tpl) => tpl.publishingEligibility ?? 'LIVE_READY',
        cell: (tpl) => renderEligibilityBadge(tpl.publishingEligibility ?? 'LIVE_READY'),
      },
      {
        id: 'category',
        label: 'Category',
        accessorFn: (tpl) => tpl.category,
        cell: (tpl) => (
          <Badge variant="outline" className="uppercase">
            {tpl.category}
          </Badge>
        ),
      },
      {
        id: 'variants',
        label: 'Variants',
        accessorFn: (tpl) => tpl.variants.length,
        cell: (tpl) => {
          const uniqueSwatches = [
            ...new Set(tpl.variants.map((v) => v.colorHex).filter((hex): hex is string => Boolean(hex))),
          ];
          return (
            <div className="space-y-1">
              <span className="font-mono text-xs text-foreground">{tpl.variants.length} SKU(s)</span>
              {uniqueSwatches.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {uniqueSwatches.slice(0, 6).map((hex) => (
                    <span
                      key={hex}
                      title={hex}
                      className="size-3 rounded-full border border-border"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  {uniqueSwatches.length > 6 ? (
                    <span className="text-[10px] text-muted-foreground">
                      +{uniqueSwatches.length - 6}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'printZones',
        label: 'Print Zones & Blanks',
        accessorFn: (tpl) => tpl.printZones.length,
        cell: (tpl) => (
          <div className="space-y-1 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">
              {tpl.studioBlankBaseIds.length} blank base(s)
            </span>
            {tpl.printZones.length > 0 ? (
              <p className="truncate max-w-52">
                {tpl.printZones
                  .map((pz) => `${pz.placement}: ${pz.widthInches}×${pz.heightInches}"`)
                  .join(' · ')}
              </p>
            ) : (
              <p>No print zones yet</p>
            )}
          </div>
        ),
      },
      {
        id: 'actions',
        label: 'Actions',
        enableSorting: false,
        enableHiding: false,
        cell: (tpl) => {
          const isBusy = busyId === tpl.id;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {tpl.status === 'DRAFT' ? (
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/product-templates/${encodeURIComponent(tpl.id)}`}>
                    Resume Wizard (Step {tpl.wizardStep}/5) &rarr;
                  </Link>
                </Button>
              ) : (
                <>
                  {canOperate ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => openStampModal('offer', tpl)}
                      >
                        Create Offer &rarr;
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openStampModal('bundle', tpl)}
                      >
                        Add to Bundle
                      </Button>
                    </>
                  ) : null}
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/product-templates/${encodeURIComponent(tpl.id)}`}>Edit</Link>
                  </Button>
                </>
              )}

              {isAdmin ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => void handleDelete(tpl)}
                  className="border-destructive/45 text-foreground hover:bg-destructive/15"
                >
                  <Trash2 className="size-3 text-destructive" aria-hidden="true" />
                  Delete
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [busyId, canOperate, isAdmin],
  );

  const viewSwitcher = (
    <div
      role="group"
      aria-label="Template view mode"
      className="inline-flex items-center rounded-md border border-border bg-muted/50 p-0.5"
    >
      <Button
        type="button"
        variant={viewMode === 'table' ? 'default' : 'ghost'}
        size="sm"
        data-testid="templates-view-table"
        aria-pressed={viewMode === 'table'}
        onClick={() => setViewMode('table')}
        className="h-7 gap-1 px-2"
      >
        <List className="size-3.5" aria-hidden="true" />
        <span>Table</span>
      </Button>
      <Button
        type="button"
        variant={viewMode === 'cards' ? 'default' : 'ghost'}
        size="sm"
        data-testid="templates-view-cards"
        aria-pressed={viewMode === 'cards'}
        onClick={() => setViewMode('cards')}
        className="h-7 gap-1 px-2"
      >
        <LayoutGrid className="size-3.5" aria-hidden="true" />
        <span>Cards</span>
      </Button>
    </div>
  );

  const searchInput = (
    <div className="relative w-full sm:w-64">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        aria-label="Search product templates"
        placeholder="Search product templates..."
        className="pl-8"
      />
    </div>
  );

  const emptyState = (
    <div className="space-y-2 py-4 text-center">
      <p className="text-sm font-medium text-foreground">
        {templates.length === 0
          ? 'No Cilqe Product Templates defined yet.'
          : 'No templates matched the active filter.'}
      </p>
      <p className="text-xs text-muted-foreground">
        Use the 5-step wizard to select a supplier blank, add storefront copy &amp; size guide,
        and calibrate photoreal print zones.
      </p>
      {canOperate ? (
        <Button asChild size="sm" className="mt-2">
          <Link href="/product-templates/new">
            Create Your First Cilqe Product Template &rarr;
          </Link>
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      {error ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/45 bg-destructive/10 px-4 py-2.5 text-xs text-foreground"
        >
          <XCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1">
          {(['ALL', 'ACTIVE', 'DRAFT', 'ARCHIVED'] as const).map((tab) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusTab(tab)}
                className={cn(
                  'min-h-7 rounded-md px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {tab === 'ALL' ? 'All' : tab} ({counts[tab]})
              </button>
            );
          })}
        </div>
      </div>

      {viewMode === 'table' ? (
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(tpl) => tpl.id}
          facets={facets}
          toolbarLeft={searchInput}
          toolbarRight={viewSwitcher}
          emptyState={emptyState}
          rowTestId="product-template-card"
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {searchInput}
            {viewSwitcher}
          </div>
          {filtered.length === 0 ? (
            <Card className="border-dashed p-10">{emptyState}</Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((tpl) => {
                const uniqueSwatches = [
                  ...new Set(
                    tpl.variants.map((v) => v.colorHex).filter((hex): hex is string => Boolean(hex)),
                  ),
                ];
                const isBusy = busyId === tpl.id;
                const eligibility = tpl.publishingEligibility ?? 'LIVE_READY';

                return (
                  <Card
                    key={tpl.id}
                    data-testid="product-template-card"
                    className="flex flex-col justify-between transition-colors hover:border-primary/60"
                  >
                    <CardContent className="flex h-full flex-col justify-between space-y-4 p-5">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderStatusBadge(tpl)}
                            {renderEligibilityBadge(eligibility)}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <Badge variant="outline" className="uppercase">
                              {tpl.category}
                            </Badge>
                            <Badge variant="secondary">
                              {tpl.studioBlankBaseIds.length} blank base(s)
                            </Badge>
                          </div>
                        </div>

                        <div>
                          <h2 className="text-base font-semibold text-foreground">{tpl.title}</h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {tpl.brand ? `${tpl.brand} · ` : ''}
                            {tpl.familyName}
                          </p>
                        </div>

                        <div className="space-y-1.5 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-foreground">
                              {tpl.variants.length} curated SKU(s)
                            </span>
                            {uniqueSwatches.slice(0, 10).map((hex) => (
                              <span
                                key={hex}
                                title={hex}
                                className="size-3.5 rounded-full border border-border"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                            {uniqueSwatches.length > 10 ? (
                              <span className="text-[10px]">+{uniqueSwatches.length - 10}</span>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            {tpl.printZones.length > 0 ? (
                              tpl.printZones.map((pz) => (
                                <span
                                  key={pz.placement}
                                  className="rounded border border-border bg-muted/50 px-2 py-0.5 text-foreground"
                                >
                                  {pz.placement}: {pz.widthInches}&times;{pz.heightInches}&Prime; @{' '}
                                  {pz.minDpi} DPI
                                </span>
                              ))
                            ) : (
                              <span>No print zones calibrated yet</span>
                            )}
                          </div>

                          <p className="text-[11px]">
                            {tpl.sizeGuide.rows.length > 0
                              ? `Size Guide: ${tpl.sizeGuide.rows.length} measurement row(s) (${tpl.sizeGuide.unit})`
                              : 'No size guide rows added'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        {tpl.status === 'DRAFT' ? (
                          <Button asChild size="sm" variant="secondary">
                            <Link href={`/product-templates/${encodeURIComponent(tpl.id)}`}>
                              Resume Wizard (Step {tpl.wizardStep}/5) &rarr;
                            </Link>
                          </Button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canOperate ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => openStampModal('offer', tpl)}
                                >
                                  Create Offer &rarr;
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openStampModal('bundle', tpl)}
                                >
                                  Add to Bundle
                                </Button>
                              </>
                            ) : null}
                            <Button asChild size="sm" variant="ghost">
                              <Link href={`/product-templates/${encodeURIComponent(tpl.id)}`}>
                                Edit
                              </Link>
                            </Button>
                          </div>
                        )}

                        {isAdmin ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleDelete(tpl)}
                            className="border-destructive/45 text-foreground hover:bg-destructive/15"
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Accessible Stamp Offer / Bundle Dialog */}
      <Dialog open={stampModal !== null} onOpenChange={(open) => !open && setStampModal(null)}>
        <DialogContent className="max-w-md">
          {stampModal ? (
            <form onSubmit={(e) => void handleConfirmStamp(e)} className="space-y-4">
              <DialogHeader className="pr-6">
                <DialogTitle>
                  {stampModal.mode === 'offer'
                    ? 'Create Offer from Template'
                    : 'Add Template to Bundle'}
                </DialogTitle>
                <DialogDescription>
                  {stampModal.template.title} &bull; fetches live Gelato costs for selected market
                </DialogDescription>
              </DialogHeader>

              {stampModal.template.publishingEligibility === 'BLOCKED' ||
              stampModal.template.publishingEligibility === 'SAMPLE_ONLY' ||
              (stampModal.template.unverifiedPrintSpecWarnings?.length ?? 0) > 0 ? (
                <div
                  data-testid="stamp-modal-eligibility-warning"
                  className={cn(
                    'rounded-lg border p-3 text-[11px] text-foreground',
                    stampModal.template.publishingEligibility === 'BLOCKED'
                      ? 'border-destructive/50 bg-destructive/15'
                      : 'border-warning/50 bg-warning/15',
                  )}
                >
                  <p className="font-semibold">
                    Inherited Print Spec Gate:{' '}
                    {stampModal.template.publishingEligibility ?? 'LIVE_READY'}
                  </p>
                  {stampModal.template.publishingEligibility === 'BLOCKED' ? (
                    <p className="mt-1">
                      Review submission (<code>READY_FOR_REVIEW</code>) is blocked until a supplier
                      guide or sample verification is recorded on this template.
                    </p>
                  ) : stampModal.template.publishingEligibility === 'SAMPLE_ONLY' ? (
                    <p className="mt-1">
                      Restricted to Sample Only (dry-run review) until verified or overridden by an
                      admin.
                    </p>
                  ) : (
                    <p className="mt-1">{stampModal.template.unverifiedPrintSpecWarnings?.[0]}</p>
                  )}
                </div>
              ) : null}

              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="stamp-market-select">Target Market</Label>
                  <select
                    id="stamp-market-select"
                    value={marketId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMarketId(nextId);
                      const next = MARKET_PRESETS.find((m) => m.id === nextId) ?? MARKET_PRESETS[0];
                      setOfferTitle(`${stampModal.template.title} (${next.country})`);
                    }}
                    className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {MARKET_PRESETS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                {stampModal.mode === 'offer' ? (
                  <div className="space-y-1">
                    <Label htmlFor="stamp-offer-title">Offer Title</Label>
                    <Input
                      id="stamp-offer-title"
                      type="text"
                      required
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex gap-4 text-xs text-foreground">
                      <label className="inline-flex min-h-7 items-center gap-1.5">
                        <input
                          type="radio"
                          checked={bundleMode === 'existing'}
                          disabled={matchingBundlesForMarket.length === 0}
                          onChange={() => setBundleMode('existing')}
                        />
                        <span>Existing ({matchingBundlesForMarket.length})</span>
                      </label>
                      <label className="inline-flex min-h-7 items-center gap-1.5">
                        <input
                          type="radio"
                          checked={bundleMode === 'new'}
                          onChange={() => setBundleMode('new')}
                        />
                        <span>New Bundle</span>
                      </label>
                    </div>

                    {bundleMode === 'existing' && matchingBundlesForMarket.length > 0 ? (
                      <div className="space-y-1">
                        <Label htmlFor="stamp-bundle-select">
                          Bundle ({selectedMarket.country}/{selectedMarket.currency})
                        </Label>
                        <select
                          id="stamp-bundle-select"
                          value={bundleId}
                          onChange={(e) => setBundleId(e.target.value)}
                          className="h-[var(--ui-control-h,2rem)] w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {matchingBundlesForMarket.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Label htmlFor="stamp-new-bundle-title">New Bundle Title</Label>
                        <Input
                          id="stamp-new-bundle-title"
                          type="text"
                          required
                          value={newBundleTitle}
                          onChange={(e) => setNewBundleTitle(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <Label htmlFor="stamp-item-qty">Item Quantity</Label>
                      <Input
                        id="stamp-item-qty"
                        type="number"
                        min={1}
                        value={bundleItemQty}
                        onChange={(e) => setBundleItemQty(Math.max(1, Number(e.target.value) || 1))}
                        className="w-24"
                      />
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setStampModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={stamping}>
                  {stamping ? 'Fetching Live Costs...' : 'Confirm & Create →'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
