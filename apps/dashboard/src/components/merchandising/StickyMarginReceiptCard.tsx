'use client';

import { AlertTriangle, CheckCircle2, Receipt, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { formatMoney } from '@/lib/merchandising-ui-helpers';
import { cn } from '@/lib/utils';

export interface WorstCaseReceiptMetrics {
  readonly title: string;
  readonly retailPriceCents: number;
  readonly unitCostCents: number;
  readonly estimatedShippingCents: number;
  readonly channelFeeCents: number;
  readonly netProfitCents: number;
  readonly grossMarginBps: number;
  readonly meetsFloor: boolean;
}

export interface StickyMarginReceiptCardProps {
  readonly currency: string;
  readonly strategy: 'UNIFORM' | 'PER_VARIANT';
  readonly worstCaseVariant: WorstCaseReceiptMetrics | null;
  readonly minMarginBps: number;
  readonly maxMarginBps: number;
  readonly targetMinMarginBps: number;
  readonly belowFloorCount: number;
  readonly totalVariants: number;
  readonly channelFeeBps: number;
  readonly fixedChannelFeeCents: number;
  readonly canOperate: boolean;
  readonly onApplyTargetMarginPreset: (targetMarginBps: number) => void;
  readonly className?: string;
}

const MARGIN_PRESETS = [
  { bps: 3500, label: '35% Floor', testId: 'margin-preset-35' },
  { bps: 4500, label: '45% Target', testId: 'margin-preset-45' },
  { bps: 5500, label: '55% Premium', testId: 'margin-preset-55' },
] as const;

export function StickyMarginReceiptCard({
  currency,
  strategy,
  worstCaseVariant,
  minMarginBps,
  maxMarginBps,
  targetMinMarginBps,
  belowFloorCount,
  totalVariants,
  channelFeeBps,
  fixedChannelFeeCents,
  canOperate,
  onApplyTargetMarginPreset,
  className,
}: StickyMarginReceiptCardProps) {
  const allMeetFloor = belowFloorCount === 0 && totalVariants > 0;
  const retailCents = worstCaseVariant?.retailPriceCents ?? 0;

  return (
    <Card
      data-testid="sticky-margin-receipt"
      className={cn(
        'border-border bg-card shadow-sm',
        allMeetFloor ? 'border-success/40' : 'border-destructive/45',
        className,
      )}
    >
      <CardHeader className="gap-2 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="size-4 text-primary" aria-hidden="true" />
            <CardTitle className="text-sm font-semibold text-foreground">
              Unit Economics Receipt
            </CardTitle>
          </div>
          {allMeetFloor ? (
            <Badge variant="success">
              <CheckCircle2 aria-hidden="true" />
              <span>Pass &ge; {(targetMinMarginBps / 100).toFixed(1)}%</span>
            </Badge>
          ) : (
            <Badge variant="destructive">
              <AlertTriangle aria-hidden="true" />
              <span>{belowFloorCount} Below Floor</span>
            </Badge>
          )}
        </div>
        <CardDescription className="text-[11px]">
          {worstCaseVariant
            ? `Worst-case SKU (${strategy === 'UNIFORM' ? 'Uniform' : 'Per-Variant'}): ${worstCaseVariant.title}`
            : 'Configure variants and pricing to compute live contribution margin.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3.5 text-xs">
        {worstCaseVariant ? (
          <>
            <dl className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="font-sans text-muted-foreground">Retail Price</dt>
                <dd className="font-semibold text-foreground">
                  {formatMoney(worstCaseVariant.retailPriceCents, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-sans text-muted-foreground">&minus; Base Manufacturing Cost</dt>
                <dd className="text-muted-foreground">
                  {formatMoney(worstCaseVariant.unitCostCents, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-sans text-muted-foreground">&minus; Estimated Shipping</dt>
                <dd className="text-muted-foreground">
                  {formatMoney(worstCaseVariant.estimatedShippingCents, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-sans text-muted-foreground">
                  &minus; Channel Fees ({(channelFeeBps / 100).toFixed(2)}% +{' '}
                  {formatMoney(fixedChannelFeeCents, currency)})
                </dt>
                <dd className="text-muted-foreground">
                  {formatMoney(worstCaseVariant.channelFeeCents, currency)}
                </dd>
              </div>
            </dl>

            <Separator />

            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  Net Contribution Profit
                </p>
                <p
                  data-testid="receipt-net-profit"
                  className={cn(
                    'mt-0.5 font-mono text-lg font-bold',
                    worstCaseVariant.netProfitCents >= 0 ? 'text-foreground' : 'text-destructive',
                  )}
                >
                  {formatMoney(worstCaseVariant.netProfitCents, currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-medium text-muted-foreground">Gross Margin</p>
                <p
                  data-testid="receipt-margin-pct"
                  className="mt-0.5 font-mono text-lg font-bold text-foreground"
                >
                  {(worstCaseVariant.grossMarginBps / 100).toFixed(1)}%
                </p>
                <p
                  data-testid="receipt-margin-bps"
                  className="font-mono text-[10px] text-muted-foreground"
                >
                  {worstCaseVariant.grossMarginBps} bps
                </p>
              </div>
            </div>

            {minMarginBps !== maxMarginBps ? (
              <p className="text-[10px] text-muted-foreground">
                Range across {totalVariants} SKUs:{' '}
                <strong className="font-mono text-foreground">
                  {(minMarginBps / 100).toFixed(1)}% &ndash; {(maxMarginBps / 100).toFixed(1)}%
                </strong>
              </p>
            ) : null}

            {/* Stacked Cost Breakdown Bar */}
            {retailCents > 0 ? (
              <div className="space-y-1.5">
                <div
                  className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`Cost breakdown for ${worstCaseVariant.title}: base cost, shipping, fees, and ${(worstCaseVariant.grossMarginBps / 100).toFixed(1)}% margin`}
                >
                  <div
                    className="bg-slate-400"
                    style={{
                      width: `${Math.min(100, (worstCaseVariant.unitCostCents / retailCents) * 100)}%`,
                    }}
                  />
                  <div
                    className="bg-info"
                    style={{
                      width: `${Math.min(100, (worstCaseVariant.estimatedShippingCents / retailCents) * 100)}%`,
                    }}
                  />
                  <div
                    className="bg-warning"
                    style={{
                      width: `${Math.min(100, (worstCaseVariant.channelFeeCents / retailCents) * 100)}%`,
                    }}
                  />
                  {worstCaseVariant.netProfitCents > 0 ? (
                    <div
                      className={worstCaseVariant.meetsFloor ? 'bg-success' : 'bg-destructive'}
                      style={{
                        width: `${Math.min(100, (worstCaseVariant.netProfitCents / retailCents) * 100)}%`,
                      }}
                    />
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-slate-400" aria-hidden="true" />
                    Base
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-info" aria-hidden="true" />
                    Shipping
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-warning" aria-hidden="true" />
                    Fees
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        worstCaseVariant.meetsFloor ? 'bg-success' : 'bg-destructive',
                      )}
                      aria-hidden="true"
                    />
                    Profit
                  </span>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {canOperate ? (
          <>
            <Separator />
            <div className="space-y-1.5">
              <p className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Sparkles className="size-3 text-primary" aria-hidden="true" />
                Target Margin Presets (INV-MERCH-02)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {MARGIN_PRESETS.map((preset) => (
                  <Button
                    key={preset.bps}
                    type="button"
                    variant={preset.bps === 3500 ? 'outline' : 'secondary'}
                    size="sm"
                    data-testid={preset.testId}
                    onClick={() => onApplyTargetMarginPreset(preset.bps)}
                    className="h-8 text-[11px]"
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
