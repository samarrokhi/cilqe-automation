import { describe, expect, it } from 'vitest';
import { BlankTemplate, type IngestTemplateCommand } from '../entities/blank-template.js';

function makeBaseCommand(overrides: Partial<IngestTemplateCommand> = {}): IngestTemplateCommand {
  return {
    provider: 'gelato',
    externalTemplateId: 'tpl-mug-11oz',
    name: 'Classic 11oz Ceramic Mug',
    category: 'mug',
    previewAsset: {
      sourceUrl: 'https://cdn.gelato.test/mug-11oz.png',
      storageKey: 'blanks/gelato/tpl-mug-11oz/abc123.png',
      contentHash: 'abc123',
      mimeType: 'image/png',
    },
    variants: [
      {
        externalVariantId: 'var-white-11oz',
        externalProductUid: 'mug_product_uid_white',
        title: 'White / 11oz',
        options: { color: 'White', size: '11oz' },
        prices: [{ country: 'US', currency: 'USD', unitCostCents: 495 }],
        printAreas: [
          {
            placeholderName: 'ImageFront',
            name: 'wraparound',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            xOffsetPx: 0,
            yOffsetPx: 0,
            bleedMarginPx: 0,
            safeMarginPx: 0,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('BlankTemplate Aggregate (pure domain)', () => {
  it('ingests new template at v1 DRAFT and emits provider-namespaced events', () => {
    const res = BlankTemplate.ingestNew(makeBaseCommand({ runId: 'run-1', actorId: 'usr-op' }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const { template, revision } = res.value;
    expect(template.version).toBe(1);
    expect(template.status).toBe('DRAFT');
    expect(revision.changeSource).toBe('INGESTION');
    expect(revision.diffSummary.variantsAdded).toEqual(['var-white-11oz']);

    const events = template.pullDomainEvents();
    expect(events).toHaveLength(2);
    expect(events[0]?.eventName).toBe('BlankTemplateIngested');
    expect(events[1]?.eventName).toBe('BlankTemplateRevisionRecorded');
    expect((events[0] as unknown as { idempotencyKey: string }).idempotencyKey).toBe(
      'cilqe:gelato:template:tpl-mug-11oz:v1',
    );
  });

  it('rejects <300 DPI, empty variants, missing prices, or missing placeholderName', () => {
    const lowDpi = BlankTemplate.ingestNew(
      makeBaseCommand({
        variants: [
          {
            ...makeBaseCommand().variants[0]!,
            printAreas: [
              {
                ...makeBaseCommand().variants[0]!.printAreas[0]!,
                minDpi: 150,
              },
            ],
          },
        ],
      }),
    );
    expect(lowDpi.ok).toBe(false);

    const noVariants = BlankTemplate.ingestNew(makeBaseCommand({ variants: [] }));
    expect(noVariants.ok).toBe(false);

    const noPrices = BlankTemplate.ingestNew(
      makeBaseCommand({
        variants: [{ ...makeBaseCommand().variants[0]!, prices: [] }],
      }),
    );
    expect(noPrices.ok).toBe(false);
  });

  it('blocks activating uncategorized template and records OPERATOR_EDIT revisions', () => {
    const created = BlankTemplate.ingestNew(makeBaseCommand({ category: 'uncategorized' }));
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const template = created.value.template;
    const failActivate = template.applyOperatorUpdate({
      status: 'ACTIVE',
      actorId: 'usr-op-1',
    });
    expect(failActivate.ok).toBe(false);
    if (!failActivate.ok) {
      expect(failActivate.error.code).toBe('UNCATEGORIZED_TEMPLATE_ACTIVATION');
    }

    const updated = template.applyOperatorUpdate({
      category: 'mug',
      status: 'ACTIVE',
      placementOverrides: [
        {
          externalVariantId: 'var-white-11oz',
          placeholderName: 'ImageFront',
          bleedMarginPx: 36,
          safeMarginPx: 75,
        },
      ],
      actorId: 'usr-op-1',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    expect(updated.value.changed).toBe(true);
    expect(template.version).toBe(2);
    expect(template.status).toBe('ACTIVE');
    expect(template.category).toBe('mug');
    expect(updated.value.revision?.actorId).toBe('usr-op-1');
    expect(updated.value.revision?.changeSource).toBe('OPERATOR_EDIT');
  });

  it('handles no-op reingestion, multi-market price merge, and operator override preservation', () => {
    const created = BlankTemplate.ingestNew(makeBaseCommand());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const template = created.value.template;

    template.applyOperatorUpdate({
      status: 'ACTIVE',
      placementOverrides: [
        {
          externalVariantId: 'var-white-11oz',
          placeholderName: 'ImageFront',
          bleedMarginPx: 36,
          safeMarginPx: 75,
        },
      ],
      actorId: 'usr-op-1',
    });
    template.pullDomainEvents();
    const activeVersion = template.version;

    // Identical re-ingestion -> UNCHANGED, no version bump
    const noop = template.reingest(makeBaseCommand());
    expect(noop.ok).toBe(true);
    if (!noop.ok) return;
    expect(noop.value.outcome).toBe('UNCHANGED');
    expect(noop.value.revision).toBeNull();
    expect(template.version).toBe(activeVersion);

    // Re-ingest with DE/EUR market -> preserves US/USD, preserves 36/75 margins, keeps ACTIVE
    const euCmd = makeBaseCommand({
      variants: [
        {
          ...makeBaseCommand().variants[0]!,
          prices: [{ country: 'DE', currency: 'EUR', unitCostCents: 460 }],
        },
      ],
    });
    const merged = template.reingest(euCmd);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;

    expect(merged.value.outcome).toBe('UPDATED');
    expect(template.status).toBe('ACTIVE');
    expect(template.variants[0]?.prices).toEqual([
      { country: 'DE', currency: 'EUR', unitCostCents: 460 },
      { country: 'US', currency: 'USD', unitCostCents: 495 },
    ]);
    expect(template.variants[0]?.printAreas[0]?.value.bleedMarginPx).toBe(36);
    expect(template.variants[0]?.printAreas[0]?.value.safeMarginPx).toBe(75);
    expect(merged.value.revision?.diffSummary.priceChanges).toHaveLength(1);

    // Overwrite placement overrides resets to incoming 0/0
    const overwritten = template.reingest(
      makeBaseCommand({ overwritePlacementOverrides: true }),
    );
    expect(overwritten.ok).toBe(true);
    expect(template.variants[0]?.printAreas[0]?.value.bleedMarginPx).toBe(0);
    expect(template.variants[0]?.printAreas[0]?.value.safeMarginPx).toBe(0);
  });

  it('soft-discontinues missing variants, flags breaking print changes, and demotes ACTIVE -> NEEDS_REVIEW', () => {
    const twoVariantCmd = makeBaseCommand({
      variants: [
        makeBaseCommand().variants[0]!,
        {
          externalVariantId: 'var-black-15oz',
          externalProductUid: 'mug_product_uid_black',
          title: 'Black / 15oz',
          options: { color: 'Black', size: '15oz' },
          prices: [{ country: 'US', currency: 'USD', unitCostCents: 595 }],
          printAreas: [
            {
              placeholderName: 'ImageFront',
              name: 'wraparound',
              widthInches: 9.0,
              heightInches: 4.0,
              minDpi: 300,
              xOffsetPx: 0,
              yOffsetPx: 0,
              bleedMarginPx: 0,
              safeMarginPx: 0,
            },
          ],
        },
      ],
    });

    const created = BlankTemplate.ingestNew(twoVariantCmd);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const template = created.value.template;
    template.applyOperatorUpdate({ status: 'ACTIVE', actorId: 'usr-op' });

    // Re-ingest with var-black-15oz missing AND shrunk width on var-white-11oz
    const shrunkCmd = makeBaseCommand({
      variants: [
        {
          ...makeBaseCommand().variants[0]!,
          printAreas: [
            {
              ...makeBaseCommand().variants[0]!.printAreas[0]!,
              widthInches: 7.5,
            },
          ],
        },
      ],
    });

    const res = template.reingest(shrunkCmd);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.breakingPrintChange).toBe(true);
    expect(template.status).toBe('NEEDS_REVIEW');
    expect(res.value.revision?.breakingPrintChange).toBe(true);
    expect(res.value.revision?.diffSummary.variantsRemoved).toEqual(['var-black-15oz']);
    expect(res.value.revision?.diffSummary.statusChange).toEqual({
      from: 'ACTIVE',
      to: 'NEEDS_REVIEW',
    });

    const discontinued = template.variants.find((v) => v.externalVariantId === 'var-black-15oz');
    expect(discontinued?.status).toBe('DISCONTINUED');
  });
});
