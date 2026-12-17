import type { OfferVariantSnapshotDto, TemplateVariantSnapshotDto } from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import { ProductBundle } from '../entities/product-bundle.js';
import { ProductOffer } from '../entities/product-offer.js';
import { CilqeProductTemplate } from '../entities/product-template.js';

function makeTemplateVariant(uid: string): TemplateVariantSnapshotDto {
  return {
    externalProductUid: uid,
    title: `Black / ${uid}`,
    options: { GarmentColor: 'black', GarmentSize: uid },
    colorHex: '#111111',
    weightGrams: 180,
    dimensions: [],
    supportedCountries: ['DE', 'US'],
    notSupportedCountries: [],
  };
}

function makeVariant(uid: string, cents = 1200, currency = 'EUR'): OfferVariantSnapshotDto {
  return {
    externalProductUid: uid,
    title: `Black / ${uid}`,
    options: { GarmentColor: 'black', GarmentSize: uid },
    colorHex: '#111111',
    weightGrams: 180,
    dimensions: [],
    supportedCountries: ['DE', 'US'],
    notSupportedCountries: [],
    unitCostCents: cents,
    currency,
    priceFetchedAt: '2026-12-03T00:00:00.000Z',
  };
}

describe('Merchandising Domain Aggregates', () => {
  it('enforces non-empty variants, currency match, pruning, and price refresh on ProductOffer', () => {
    const emptyRes = ProductOffer.create({
      title: 'Empty Offer',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [],
      createdBy: 'op-1',
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.code).toBe('LAST_VARIANT_REQUIRED');

    const mismatchRes = ProductOffer.create({
      title: 'Mismatch Offer',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: {},
      variantAxes: [],
      variants: [makeVariant('sku-1', 1200, 'USD')],
      createdBy: 'op-1',
    });
    expect(mismatchRes.ok).toBe(false);
    if (!mismatchRes.ok) expect(mismatchRes.error.code).toBe('MARKET_MISMATCH');

    const created = ProductOffer.create({
      title: 'Spring Black Tee',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'de',
      currency: 'eur',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-1', 1100), makeVariant('sku-2', 1200)],
      createdBy: 'op-1',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const pruneEmpty = created.value.update({ variantUids: [] });
    expect(pruneEmpty.ok).toBe(false);
    if (!pruneEmpty.ok) expect(pruneEmpty.error.code).toBe('LAST_VARIANT_REQUIRED');

    const pruned = created.value.update({ title: 'Spring Tee v2', variantUids: ['sku-2'] });
    expect(pruned.ok).toBe(true);
    expect(created.value.variants).toHaveLength(1);
    expect(created.value.toDto().title).toBe('Spring Tee v2');

    const refreshed = created.value.refreshPrices({
      country: 'DE',
      currency: 'EUR',
      quotes: [
        {
          externalProductUid: 'sku-2',
          country: 'DE',
          currency: 'EUR',
          unitCostCents: 1350,
          priceFetchedAt: '2026-12-03T01:00:00.000Z',
        },
      ],
    });
    expect(refreshed.ok).toBe(true);
    expect(created.value.variants[0]?.unitCostCents).toBe(1350);
  });

  it('enforces market lock and allows multiple items from the same family in ProductBundle', () => {
    const bundleRes = ProductBundle.create({
      title: 'Couple Gift Box',
      country: 'DE',
      currency: 'EUR',
      createdBy: 'op-1',
    });
    expect(bundleRes.ok).toBe(true);
    if (!bundleRes.ok) return;
    const bundle = bundleRes.value;

    const item1 = bundle.addItem({
      label: 'His Tee — Dark',
      quantity: 1,
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-dark-m', 1200)],
    });
    expect(item1.ok).toBe(true);

    // Same family added again with a different label and variant subset
    const item2 = bundle.addItem({
      label: 'Her Tee — Light',
      quantity: 2,
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::abc',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-light-s', 1150)],
    });
    expect(item2.ok).toBe(true);
    expect(bundle.items).toHaveLength(2);
    expect(bundle.items[0]?.id).not.toBe(bundle.items[1]?.id);

    // Market mismatch rejected
    const wrongMarket = bundle.addItem({
      label: 'US Mug',
      quantity: 1,
      provider: 'gelato',
      catalogUid: 'mugs',
      externalFamilyKey: 'mugs::123',
      country: 'US',
      currency: 'USD',
      familyName: 'Ceramic Mug',
      familyAttributes: {},
      variantAxes: [],
      variants: [makeVariant('mug-1', 500, 'USD')],
    });
    expect(wrongMarket.ok).toBe(false);
    if (!wrongMarket.ok) expect(wrongMarket.error.code).toBe('MARKET_MISMATCH');

    const badPrune = bundle.updateItem(bundle.items[0]!.id, { variantUids: [] });
    expect(badPrune.ok).toBe(false);
    if (!badPrune.ok) expect(badPrune.error.code).toBe('LAST_VARIANT_REQUIRED');

    const removed = bundle.removeItem(bundle.items[0]!.id);
    expect(removed.ok).toBe(true);
    expect(bundle.items).toHaveLength(1);
    expect(bundle.items[0]?.position).toBe(0);
  });

  it('enforces INV-MERCH-02 margin floor, creative completeness, and auto-demote to DRAFT on Offer and Bundle', () => {
    const offerRes = ProductOffer.create({
      title: 'Studio Tee',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::studio',
      country: 'DE',
      currency: 'EUR',
      familyName: 'Organic Tee',
      familyAttributes: { GarmentCategory: 't-shirt' },
      variantAxes: ['GarmentColor', 'GarmentSize'],
      variants: [makeVariant('sku-s', 1200), makeVariant('sku-xxl', 1500)],
      createdBy: 'op-1',
    });
    expect(offerRes.ok).toBe(true);
    if (!offerRes.ok) return;
    const offer = offerRes.value;

    // Below-floor pricing saves in DRAFT with marginSummary.allVariantsMeetFloor === false
    const lowPricing = offer.setPricing({
      strategy: 'UNIFORM',
      uniformRetailPriceCents: 2000,
      variantRetailPrices: {},
      estimatedShippingCents: 400,
      channelFeeBps: 290,
      fixedChannelFeeCents: 30,
      targetMinMarginBps: 3500,
    });
    expect(lowPricing.ok).toBe(true);
    expect(offer.toDto().marginSummary?.allVariantsMeetFloor).toBe(false);

    // Transition blocked by MARGIN_BELOW_FLOOR
    const blockedMargin = offer.transitionStatus('READY_FOR_REVIEW');
    expect(blockedMargin.ok).toBe(false);
    if (!blockedMargin.ok) expect(blockedMargin.error.code).toBe('MARGIN_BELOW_FLOOR');

    // Valid pricing above 35% floor
    const goodPricing = offer.setPricing({
      strategy: 'PER_VARIANT',
      uniformRetailPriceCents: null,
      variantRetailPrices: { 'sku-s': 3600, 'sku-xxl': 4200 },
      estimatedShippingCents: 400,
      channelFeeBps: 290,
      fixedChannelFeeCents: 30,
      targetMinMarginBps: 3500,
    });
    expect(goodPricing.ok).toBe(true);
    expect(offer.toDto().marginSummary?.allVariantsMeetFloor).toBe(true);

    // Transition blocked without creative binding
    const blockedCreative = offer.transitionStatus('READY_FOR_REVIEW');
    expect(blockedCreative.ok).toBe(false);
    if (!blockedCreative.ok) {
      expect(blockedCreative.error.code).toBe('CREATIVE_BINDING_INCOMPLETE');
    }

    // Bind default placement & primary mockup -> READY_FOR_REVIEW succeeds
    const bound = offer.setCreativeBinding({
      placements: [
        {
          placement: 'default',
          printProfileId: 't-shirt-front',
          artworkPackageId: 'art-1',
          artworkContentHash: 'hash-1',
          xOffsetPx: 0,
          yOffsetPx: 0,
          scale: 1,
        },
      ],
      mockupAssetIds: ['mock-1'],
      primaryMockupAssetId: 'mock-1',
    });
    expect(bound.ok).toBe(true);

    const ready = offer.transitionStatus('READY_FOR_REVIEW');
    expect(ready.ok).toBe(true);
    expect(offer.status).toBe('READY_FOR_REVIEW');

    // Supplier base cost spike on refreshPrices auto-demotes back to DRAFT and updates marginSummary
    const hike = offer.refreshPrices({
      country: 'DE',
      currency: 'EUR',
      quotes: [
        {
          externalProductUid: 'sku-xxl',
          country: 'DE',
          currency: 'EUR',
          unitCostCents: 3000,
          priceFetchedAt: '2026-12-03T02:00:00.000Z',
        },
      ],
    });
    expect(hike.ok).toBe(true);
    expect(offer.status).toBe('DRAFT');
    expect(offer.toDto().marginSummary?.allVariantsMeetFloor).toBe(false);

    // Bundle worst-case margin & per-item creative completeness
    const bundleRes = ProductBundle.create({
      title: 'Duo Box',
      country: 'DE',
      currency: 'EUR',
      createdBy: 'op-1',
      initialItem: {
        label: 'Tee',
        quantity: 2,
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::studio',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Organic Tee',
        familyAttributes: {},
        variantAxes: [],
        variants: [makeVariant('sku-s', 1200), makeVariant('sku-xxl', 1500)],
      },
    });
    expect(bundleRes.ok).toBe(true);
    if (!bundleRes.ok) return;
    const bundle = bundleRes.value;

    bundle.setPricing({
      bundleRetailPriceCents: 8000,
      estimatedShippingCents: 500,
      channelFeeBps: 290,
      fixedChannelFeeCents: 30,
      targetMinMarginBps: 3500,
    });
    // Worst-case unit cost = 2 * 1500 = 3000; channelFee = round(8000*0.029)+30 = 262; profit = 8000-3000-500-262 = 4238 (52.97%)
    expect(bundle.toDto().marginSummary?.worstCaseUnitCostCents).toBe(3000);
    expect(bundle.toDto().marginSummary?.meetsFloor).toBe(true);

    expect(bundle.transitionStatus('READY_FOR_REVIEW').ok).toBe(false);
    bundle.setItemCreativeBinding(bundle.items[0]!.id, {
      placements: [
        {
          placement: 'default',
          printProfileId: 't-shirt-front',
          artworkPackageId: 'art-1',
          artworkContentHash: 'hash-1',
          xOffsetPx: 0,
          yOffsetPx: 0,
          scale: 1,
        },
      ],
      mockupAssetIds: ['mock-b1'],
      primaryMockupAssetId: 'mock-b1',
    });
    expect(bundle.transitionStatus('READY_FOR_REVIEW').ok).toBe(true);
    expect(bundle.status).toBe('READY_FOR_REVIEW');
  });

  it('supports DRAFT leniency and enforces calibrated photoreal blank photos on ACTIVE publish (AC-04, AC-05)', () => {
    const draftRes = CilqeProductTemplate.create({
      title: 'Heavyweight Crew Tee',
      provider: 'gelato',
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::heavy-crew',
      familyName: 'Heavyweight Tee',
      category: 't-shirt',
      wizardStep: 1,
      variants: [makeTemplateVariant('sku-m')],
      createdBy: 'op-1',
    });
    expect(draftRes.ok).toBe(true);
    if (!draftRes.ok) return;
    const tpl = draftRes.value;
    expect(tpl.status).toBe('DRAFT');

    // Cannot publish ACTIVE without printZones & calibrated photoreal studioBlankBaseIds
    const uncalibratedPublish = tpl.update({
      status: 'ACTIVE',
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 12,
          heightInches: 16,
          minDpi: 300,
          studioBlankBaseIds: [],
        },
      ],
    });
    expect(uncalibratedPublish.ok).toBe(false);
    if (!uncalibratedPublish.ok) {
      expect(uncalibratedPublish.error.code).toBe('TEMPLATE_INCOMPLETE');
    }

    // Adding calibrated studioBlankBaseId allows transition to ACTIVE
    const published = tpl.update({
      status: 'ACTIVE',
      wizardStep: 5,
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 12,
          heightInches: 16,
          minDpi: 300,
          printSpecId: 'spec-1',
          studioBlankBaseIds: ['base-front-1'],
        },
      ],
    });
    expect(published.ok).toBe(true);
    if (published.ok) {
      expect(published.value.publishedTransition).toBe(true);
    }
    expect(tpl.status).toBe('ACTIVE');
    expect(tpl.toDto().studioBlankBaseIds).toEqual(['base-front-1']);
  });

  it('publishes ACTIVE with referencePhotoIds, multiple printSpecIds, and placementNotes (Spec 008)', () => {
    const tplRes = CilqeProductTemplate.create({
      title: 'Multimodal Guided Hoodie',
      provider: 'gelato',
      catalogUid: 'hoodies',
      externalFamilyKey: 'hoodies::guided-1',
      familyName: 'Guided Hoodie',
      category: 'hoodie',
      wizardStep: 4,
      variants: [makeTemplateVariant('sku-l')],
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 12,
          heightInches: 14,
          minDpi: 300,
          printSpecIds: ['spec-front-pdf', 'spec-front-png'],
          referencePhotoIds: ['photo-front-1', 'photo-front-2'],
          placementNotes: 'Center chest above pocket',
          studioBlankBaseIds: [],
        },
        {
          placement: 'back',
          view: 'back',
          widthInches: 12,
          heightInches: 16,
          minDpi: 300,
          printSpecIds: ['spec-back-pdf'],
          referencePhotoIds: ['photo-back-1'],
          placementNotes: '3 in below hood seam',
          studioBlankBaseIds: [],
        },
      ],
      status: 'ACTIVE',
      createdBy: 'op-1',
    });
    expect(tplRes.ok).toBe(true);
    if (!tplRes.ok) return;

    const dto = tplRes.value.toDto();
    expect(dto.status).toBe('ACTIVE');
    expect(dto.referencePhotoIds).toEqual(['photo-front-1', 'photo-front-2', 'photo-back-1']);
    expect(dto.printSpecIds).toEqual(['spec-front-pdf', 'spec-front-png', 'spec-back-pdf']);
    expect(dto.printZones[0]?.printSpecId).toBe('spec-front-pdf');
    expect(dto.printZones[0]?.placementNotes).toBe('Center chest above pocket');
    expect(dto.printZones[0]?.specProvenance).toBe('SUPPLIER_GUIDE');
    expect(dto.printZones[0]?.riskTier).toBe('TIER_1_PLATEN');
  });

  it('rehydrates legacy printZones with provenance/riskTier, upgrades on visualCalibration/spec, and rejects invalid bounds (Spec 010)', () => {
    const now = '2026-12-17T00:00:00.000Z';
    // Legacy JSONB without specProvenance / riskTier / visualCalibration
    const legacyMug = CilqeProductTemplate.rehydrate({
      id: 'tpl-legacy-mug',
      title: 'Legacy 11oz Mug',
      slug: 'legacy-11oz-mug',
      status: 'DRAFT',
      wizardStep: 4,
      category: 'mug',
      provider: 'gelato',
      catalogUid: 'mugs',
      externalFamilyKey: 'mugs::11oz',
      familyName: '11oz Ceramic Mug',
      brand: null,
      printPlacementLabel: null,
      fabricSummary: null,
      familyAttributes: {},
      variantAxes: [],
      variants: [],
      details: {},
      sizeGuide: { unit: 'cm', columns: [], rows: [], diagramDataUrl: null, notes: null },
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 8.5,
          heightInches: 3.5,
          minDpi: 300,
          printSpecIds: [],
          referencePhotoIds: ['photo-1'],
          studioBlankBaseIds: [],
        },
        {
          placement: 'back',
          view: 'back',
          widthInches: 8.5,
          heightInches: 3.5,
          minDpi: 300,
          printSpecIds: ['spec-1'],
          referencePhotoIds: ['photo-2'],
          studioBlankBaseIds: [],
        },
      ],
      studioBlankBaseIds: [],
      createdBy: 'op-1',
      createdAt: now,
      updatedAt: now,
    });
    expect(legacyMug.ok).toBe(true);
    if (!legacyMug.ok) return;
    const legacyDto = legacyMug.value.toDto();
    expect(legacyDto.printZones[0]?.specProvenance).toBe('MANUAL_ESTIMATE');
    expect(legacyDto.printZones[0]?.riskTier).toBe('TIER_2_GEOMETRY');
    expect(legacyDto.printZones[0]?.visualCalibration).toBeNull();
    expect(legacyDto.printZones[1]?.specProvenance).toBe('SUPPLIER_GUIDE');

    // Structural AOP family classifies as TIER_3_STRUCTURAL and visualCalibration sets VISUAL_CALIBRATED
    const aopRes = CilqeProductTemplate.create({
      title: 'AOP Cut & Sew Tee',
      provider: 'gelato',
      catalogUid: 'apparel-aop',
      externalFamilyKey: 'aop::tee',
      familyName: 'All-Over Print Cut & Sew T-Shirt',
      category: 't-shirt',
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 14,
          heightInches: 18,
          minDpi: 300,
          referencePhotoIds: ['photo-aop'],
          studioBlankBaseIds: [],
          visualCalibration: {
            referencePhotoId: 'photo-aop',
            region: {
              xNorm: 0.2,
              yNorm: 0.15,
              widthNorm: 0.6,
              heightNorm: 0.7,
              anchorMode: 'TOP_CENTER',
            },
            updatedAt: now,
          },
        },
      ],
      createdBy: 'op-1',
    });
    expect(aopRes.ok).toBe(true);
    if (!aopRes.ok) return;
    expect(aopRes.value.toDto().printZones[0]?.riskTier).toBe('TIER_3_STRUCTURAL');
    expect(aopRes.value.toDto().printZones[0]?.specProvenance).toBe('VISUAL_CALIBRATED');

    // Attaching a supplier guide upgrades provenance to SUPPLIER_GUIDE
    const upgraded = aopRes.value.update({
      printZones: [
        {
          ...aopRes.value.toDto().printZones[0]!,
          printSpecIds: ['spec-aop-1'],
        },
      ],
    });
    expect(upgraded.ok).toBe(true);
    expect(aopRes.value.toDto().printZones[0]?.specProvenance).toBe('SUPPLIER_GUIDE');

    // Invalid out-of-bounds visualCalibration is rejected
    const invalidRes = CilqeProductTemplate.create({
      title: 'Bad Calibration',
      provider: 'gelato',
      catalogUid: 'tees',
      externalFamilyKey: 'tees::1',
      familyName: 'Tee',
      category: 't-shirt',
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 12,
          heightInches: 16,
          minDpi: 300,
          studioBlankBaseIds: [],
          visualCalibration: {
            referencePhotoId: 'photo-1',
            region: {
              xNorm: 0.85,
              yNorm: 0.2,
              widthNorm: 0.3,
              heightNorm: 0.4,
              anchorMode: 'CENTER',
            },
            updatedAt: now,
          },
        },
      ],
      createdBy: 'op-1',
    });
    expect(invalidRes.ok).toBe(false);
    if (!invalidRes.ok) {
      expect(invalidRes.error.code).toBe('INVALID_VISUAL_CALIBRATION');
    }
  });

  it('enforces sample verification upgrade, manual-edit demotion, Tier 1/2/3 eligibility & admin overrides (Spec 011)', () => {
    const mugTplRes = CilqeProductTemplate.create({
      title: 'Unguided 11oz Mug',
      provider: 'gelato',
      catalogUid: 'mugs',
      externalFamilyKey: 'mugs::11oz',
      familyName: '11oz Ceramic Mug',
      category: 'mug',
      variants: [makeTemplateVariant('mug-11')],
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 8,
          heightInches: 3.5,
          minDpi: 300,
          referencePhotoIds: ['photo-mug-1'],
          studioBlankBaseIds: [],
        },
      ],
      createdBy: 'op-1',
    });
    expect(mugTplRes.ok).toBe(true);
    if (!mugTplRes.ok) return;

    // Unverified TIER_2_GEOMETRY evaluates to SAMPLE_ONLY
    expect(mugTplRes.value.toDto().publishingEligibility).toBe('SAMPLE_ONLY');
    expect(mugTplRes.value.toDto().unverifiedPrintSpecWarnings?.length).toBeGreaterThan(0);

    // Record sample verification -> upgrades to SAMPLE_VERIFIED & LIVE_READY
    const recRes = mugTplRes.value.recordSampleVerification(
      'default',
      {
        sampleOrderRef: 'GEL-TEST-001',
        measuredWidthInches: 8.5,
        measuredHeightInches: 3.6,
        notes: 'Ruler calibrated across mug wrap.',
      },
      'op-1',
    );
    expect(recRes.ok).toBe(true);
    expect(mugTplRes.value.toDto().printZones[0]?.specProvenance).toBe('SAMPLE_VERIFIED');
    expect(mugTplRes.value.toDto().printZones[0]?.widthInches).toBe(8.5);
    expect(mugTplRes.value.toDto().publishingEligibility).toBe('LIVE_READY');
    expect(mugTplRes.value.toDto().unverifiedPrintSpecWarnings).toEqual([]);

    // Manual edit to widthInches demotes SAMPLE_VERIFIED -> MANUAL_ESTIMATE & SAMPLE_ONLY
    const manualEdit = mugTplRes.value.update({
      printZones: [
        {
          ...mugTplRes.value.toDto().printZones[0]!,
          widthInches: 9,
        },
      ],
    });
    expect(manualEdit.ok).toBe(true);
    expect(mugTplRes.value.toDto().printZones[0]?.specProvenance).toBe('MANUAL_ESTIMATE');
    expect(mugTplRes.value.toDto().printZones[0]?.latestSampleVerification).toBeNull();
    expect(mugTplRes.value.toDto().publishingEligibility).toBe('SAMPLE_ONLY');

    // AdminSpecOverride unlocks TIER_2_GEOMETRY
    const overrideRes = mugTplRes.value.recordAdminSpecOverride(
      'Verified on physical fixture jig',
      'admin-1',
    );
    expect(overrideRes.ok).toBe(true);
    expect(mugTplRes.value.toDto().publishingEligibility).toBe('LIVE_READY');
    expect(mugTplRes.value.toDto().adminSpecOverride?.approvedBy).toBe('admin-1');

    // TIER_3_STRUCTURAL unverified is BLOCKED and refuses admin override
    const aopRes = CilqeProductTemplate.create({
      title: 'All-Over Print Tee',
      provider: 'gelato',
      catalogUid: 'aop-tees',
      externalFamilyKey: 'aop::tee',
      familyName: 'All-Over Print Cut & Sew Tee',
      category: 't-shirt',
      variants: [makeTemplateVariant('aop-s')],
      printZones: [
        {
          placement: 'default',
          view: 'front',
          widthInches: 24,
          heightInches: 32,
          minDpi: 300,
          referencePhotoIds: ['photo-aop-1'],
          studioBlankBaseIds: [],
        },
      ],
      createdBy: 'op-1',
    });
    expect(aopRes.ok).toBe(true);
    if (!aopRes.ok) return;
    expect(aopRes.value.toDto().publishingEligibility).toBe('BLOCKED');

    const blockedOverride = aopRes.value.recordAdminSpecOverride('Attempt bypass', 'admin-1');
    expect(blockedOverride.ok).toBe(false);
    if (!blockedOverride.ok) {
      expect(blockedOverride.error.code).toBe('STRUCTURAL_OVERRIDE_FORBIDDEN');
    }

    // ProductOffer and ProductBundle block READY_FOR_REVIEW when publishingEligibility === BLOCKED
    const blockedOffer = ProductOffer.create({
      title: 'Blocked AOP Offer',
      provider: 'gelato',
      catalogUid: 'aop-tees',
      externalFamilyKey: 'aop::tee',
      country: 'US',
      currency: 'USD',
      familyName: 'All-Over Print Cut & Sew Tee',
      familyAttributes: {},
      variantAxes: ['Size'],
      variants: [makeVariant('aop-s', 1500, 'USD')],
      publishingEligibility: 'BLOCKED',
      unverifiedPrintSpecWarnings: ['Missing structural guide'],
      createdBy: 'op-1',
    });
    expect(blockedOffer.ok).toBe(true);
    if (!blockedOffer.ok) return;
    const offerTransition = blockedOffer.value.transitionStatus('READY_FOR_REVIEW');
    expect(offerTransition.ok).toBe(false);
    if (!offerTransition.ok) {
      expect(offerTransition.error.code).toBe('UNVERIFIED_STRUCTURAL_PRINT_SPEC');
    }

    const blockedBundle = ProductBundle.create({
      title: 'Blocked Bundle',
      country: 'US',
      currency: 'USD',
      createdBy: 'op-1',
      initialItem: {
        label: 'AOP Tee',
        quantity: 1,
        provider: 'gelato',
        catalogUid: 'aop-tees',
        externalFamilyKey: 'aop::tee',
        country: 'US',
        currency: 'USD',
        familyName: 'All-Over Print Cut & Sew Tee',
        familyAttributes: {},
        variantAxes: ['Size'],
        variants: [makeVariant('aop-s', 1500, 'USD')],
        publishingEligibility: 'BLOCKED',
        unverifiedPrintSpecWarnings: ['Missing structural guide'],
      },
    });
    expect(blockedBundle.ok).toBe(true);
    if (!blockedBundle.ok) return;
    expect(blockedBundle.value.toDto().publishingEligibility).toBe('BLOCKED');
    const bundleTransition = blockedBundle.value.transitionStatus('READY_FOR_REVIEW');
    expect(bundleTransition.ok).toBe(false);
    if (!bundleTransition.ok) {
      expect(bundleTransition.error.code).toBe('UNVERIFIED_STRUCTURAL_PRINT_SPEC');
    }
  });
});
