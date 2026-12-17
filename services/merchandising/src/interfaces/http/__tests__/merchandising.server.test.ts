import { issueMockInternalJwt } from '@cilqe/auth';
import type {
  CilqeProductTemplateDto,
  OfferVariantSnapshotDto,
  PaginatedProductTemplatesResponseDto,
  ProductBundleDto,
  ProductOfferDto,
  ProductTemplateSampleVerified,
  SampleVerificationsListResponseDto,
  TemplateVariantSnapshotDto,
  VerifyPrintZoneSampleResponseDto,
} from '@cilqe/generated-types';
import { describe, expect, it } from 'vitest';
import {
  InMemoryProductBundleRepository,
  InMemoryProductOfferRepository,
} from '../../../infrastructure/persistence/in-memory-merchandising.repositories.js';
import { buildServer } from '../server.js';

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

describe('merchandising HTTP API & RBAC', () => {
  it('supports Single Product Offers and Product Bundles CRUD, invariants, price refresh, and RBAC', async () => {
    const app = buildServer({
      offerRepository: new InMemoryProductOfferRepository(),
      bundleRepository: new InMemoryProductBundleRepository(),
      auth: { allowMockKey: true },
    });

    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({ status: 'ok', service: 'merchandising' });

    // Viewer cannot create an Offer
    const forbiddenOffer = await app.inject({
      method: 'POST',
      url: '/v1/offers',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        title: 'Organic Tee Offer',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::abc',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Organic Tee',
        familyAttributes: { GarmentCategory: 't-shirt' },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [makeVariant('sku-s', 1100), makeVariant('sku-m', 1200)],
      },
    });
    expect(forbiddenOffer.statusCode).toBe(403);

    // Operator creates an Offer
    const createOfferRes = await app.inject({
      method: 'POST',
      url: '/v1/offers',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Organic Tee Offer',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::abc',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Organic Tee',
        familyAttributes: { GarmentCategory: 't-shirt' },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [makeVariant('sku-s', 1100), makeVariant('sku-m', 1200)],
      },
    });
    expect(createOfferRes.statusCode).toBe(201);
    const offer = createOfferRes.json() as ProductOfferDto;
    expect(offer.variants).toHaveLength(2);

    // Viewer can read offers
    const listOffersRes = await app.inject({
      method: 'GET',
      url: '/v1/offers?country=DE&currency=EUR',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(listOffersRes.statusCode).toBe(200);
    expect((listOffersRes.json() as { total: number }).total).toBe(1);

    // Prune last variant fails with 400
    const badPrune = await app.inject({
      method: 'PATCH',
      url: `/v1/offers/${offer.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { variantUids: [] },
    });
    expect(badPrune.statusCode).toBe(400);

    // Rename & prune to 1 variant
    const patchOfferRes = await app.inject({
      method: 'PATCH',
      url: `/v1/offers/${offer.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { title: 'Organic Tee M Only', variantUids: ['sku-m'] },
    });
    expect(patchOfferRes.statusCode).toBe(200);
    expect((patchOfferRes.json() as ProductOfferDto).variants).toHaveLength(1);

    // Refresh prices
    const refreshOfferRes = await app.inject({
      method: 'POST',
      url: `/v1/offers/${offer.id}/refresh-prices`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        quotes: [
          {
            externalProductUid: 'sku-m',
            country: 'DE',
            currency: 'EUR',
            unitCostCents: 1395,
            priceFetchedAt: '2026-12-03T02:00:00.000Z',
          },
        ],
      },
    });
    expect(refreshOfferRes.statusCode).toBe(200);
    expect(
      (refreshOfferRes.json() as ProductOfferDto).variants[0]?.unitCostCents,
    ).toBe(1395);

    // Bundles CRUD + multiple items from same family + market mismatch
    const createBundleRes = await app.inject({
      method: 'POST',
      url: '/v1/bundles',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Starter Merch Pack',
        country: 'DE',
        currency: 'EUR',
        initialItem: {
          label: 'His Tee',
          quantity: 1,
          provider: 'gelato',
          catalogUid: 't-shirts',
          externalFamilyKey: 't-shirts::abc',
          country: 'DE',
          currency: 'EUR',
          familyName: 'Organic Tee',
          familyAttributes: { GarmentCategory: 't-shirt' },
          variantAxes: ['GarmentColor', 'GarmentSize'],
          variants: [makeVariant('sku-m', 1200)],
        },
      },
    });
    expect(createBundleRes.statusCode).toBe(201);
    const bundle = createBundleRes.json() as ProductBundleDto;
    expect(bundle.items).toHaveLength(1);

    // Add second item from SAME family
    const addSecondRes = await app.inject({
      method: 'POST',
      url: `/v1/bundles/${bundle.id}/items`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        label: 'Her Tee',
        quantity: 2,
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::abc',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Organic Tee',
        familyAttributes: { GarmentCategory: 't-shirt' },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [makeVariant('sku-s', 1100)],
      },
    });
    expect(addSecondRes.statusCode).toBe(201);
    const updatedBundle = addSecondRes.json() as ProductBundleDto;
    expect(updatedBundle.items).toHaveLength(2);

    // Market mismatch rejected with 400
    const mismatchRes = await app.inject({
      method: 'POST',
      url: `/v1/bundles/${bundle.id}/items`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        label: 'US Mug',
        quantity: 1,
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: 'mugs::1',
        country: 'US',
        currency: 'USD',
        familyName: 'Mug',
        familyAttributes: {},
        variantAxes: [],
        variants: [makeVariant('mug-1', 500, 'USD')],
      },
    });
    expect(mismatchRes.statusCode).toBe(400);
    expect((mismatchRes.json() as { code: string }).code).toBe('MARKET_MISMATCH');

    // Update bundle item quantity and label
    const item0 = updatedBundle.items[0]!;
    const patchItemRes = await app.inject({
      method: 'PATCH',
      url: `/v1/bundles/${bundle.id}/items/${item0.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { label: 'His Tee Updated', quantity: 3 },
    });
    expect(patchItemRes.statusCode).toBe(200);
    expect(
      (patchItemRes.json() as ProductBundleDto).items[0]?.quantity,
    ).toBe(3);

    // Refresh bundle prices
    const refreshBundleRes = await app.inject({
      method: 'POST',
      url: `/v1/bundles/${bundle.id}/refresh-prices`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        quotes: [
          {
            externalProductUid: 'sku-m',
            country: 'DE',
            currency: 'EUR',
            unitCostCents: 1400,
            priceFetchedAt: '2026-12-03T02:00:00.000Z',
          },
        ],
      },
    });
    expect(refreshBundleRes.statusCode).toBe(200);
    expect(
      (refreshBundleRes.json() as ProductBundleDto).items[0]?.variants[0]?.unitCostCents,
    ).toBe(1400);

    // Remove item & delete bundle/offer
    const removeItemRes = await app.inject({
      method: 'DELETE',
      url: `/v1/bundles/${bundle.id}/items/${item0.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(removeItemRes.statusCode).toBe(200);
    expect((removeItemRes.json() as ProductBundleDto).items).toHaveLength(1);

    const delBundleRes = await app.inject({
      method: 'DELETE',
      url: `/v1/bundles/${bundle.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(delBundleRes.statusCode).toBe(204);

    const delOfferRes = await app.inject({
      method: 'DELETE',
      url: `/v1/offers/${offer.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(delOfferRes.statusCode).toBe(204);
  });

  it('supports Stage 2 retail pricing, 422 margin/creative guards, auto-demote, and RBAC', async () => {
    const app = buildServer({
      offerRepository: new InMemoryProductOfferRepository(),
      bundleRepository: new InMemoryProductBundleRepository(),
      auth: { allowMockKey: true },
    });

    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const createRes = await app.inject({
      method: 'POST',
      url: '/v1/offers',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Heavy Tee Offer',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::heavy',
        country: 'DE',
        currency: 'EUR',
        familyName: 'Heavy Tee',
        familyAttributes: { GarmentCategory: 't-shirt' },
        variantAxes: ['GarmentColor', 'GarmentSize'],
        variants: [makeVariant('sku-m', 1200)],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const offer = createRes.json() as ProductOfferDto;
    expect(offer.status).toBe('DRAFT');

    // Viewer cannot mutate pricing
    const viewerPricing = await app.inject({
      method: 'PUT',
      url: `/v1/offers/${offer.id}/pricing`,
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        strategy: 'UNIFORM',
        uniformRetailPriceCents: 3500,
        variantRetailPrices: {},
        estimatedShippingCents: 400,
        channelFeeBps: 290,
        fixedChannelFeeCents: 30,
        targetMinMarginBps: 3500,
      },
    });
    expect(viewerPricing.statusCode).toBe(403);

    // Below-floor pricing returns 200 with meetsFloor: false, then status transition returns 422
    const lowPricingRes = await app.inject({
      method: 'PUT',
      url: `/v1/offers/${offer.id}/pricing`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        strategy: 'UNIFORM',
        uniformRetailPriceCents: 1900,
        variantRetailPrices: {},
        estimatedShippingCents: 400,
        channelFeeBps: 290,
        fixedChannelFeeCents: 30,
        targetMinMarginBps: 3500,
      },
    });
    expect(lowPricingRes.statusCode).toBe(200);
    expect((lowPricingRes.json() as ProductOfferDto).marginSummary?.allVariantsMeetFloor).toBe(
      false,
    );

    const lowStatusRes = await app.inject({
      method: 'POST',
      url: `/v1/offers/${offer.id}/status`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'READY_FOR_REVIEW' },
    });
    expect(lowStatusRes.statusCode).toBe(422);

    // Valid pricing + incomplete creative returns 422 CREATIVE_BINDING_INCOMPLETE
    await app.inject({
      method: 'PUT',
      url: `/v1/offers/${offer.id}/pricing`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        strategy: 'UNIFORM',
        uniformRetailPriceCents: 3600,
        variantRetailPrices: {},
        estimatedShippingCents: 400,
        channelFeeBps: 290,
        fixedChannelFeeCents: 30,
        targetMinMarginBps: 3500,
      },
    });

    const missingCreativeStatus = await app.inject({
      method: 'POST',
      url: `/v1/offers/${offer.id}/status`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'READY_FOR_REVIEW' },
    });
    expect(missingCreativeStatus.statusCode).toBe(422);
    expect((missingCreativeStatus.json() as { code: string }).code).toBe(
      'CREATIVE_BINDING_INCOMPLETE',
    );

    // Bind creative + mark READY_FOR_REVIEW
    const bindRes = await app.inject({
      method: 'PUT',
      url: `/v1/offers/${offer.id}/creative`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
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
      },
    });
    expect(bindRes.statusCode).toBe(200);

    const readyRes = await app.inject({
      method: 'POST',
      url: `/v1/offers/${offer.id}/status`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'READY_FOR_REVIEW' },
    });
    expect(readyRes.statusCode).toBe(200);
    expect((readyRes.json() as ProductOfferDto).status).toBe('READY_FOR_REVIEW');

    // Refreshing base price auto-demotes back to DRAFT
    const refreshRes = await app.inject({
      method: 'POST',
      url: `/v1/offers/${offer.id}/refresh-prices`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        quotes: [
          {
            externalProductUid: 'sku-m',
            country: 'DE',
            currency: 'EUR',
            unitCostCents: 1300,
            priceFetchedAt: '2026-12-03T03:00:00.000Z',
          },
        ],
      },
    });
    expect(refreshRes.statusCode).toBe(200);
    expect((refreshRes.json() as ProductOfferDto).status).toBe('DRAFT');
  });

  it('manages CilqeProductTemplate lifecycle, enforces photoreal publish gate, stamps multi-market Offers & Bundles, and enforces RBAC (AC-04..06, AC-11)', async () => {
    const app = buildServer({
      offerRepository: new InMemoryProductOfferRepository(),
      bundleRepository: new InMemoryProductBundleRepository(),
      auth: { allowMockKey: true },
    });
    const viewer = await issueMockInternalJwt({ roles: ['viewer'], sub: 'viewer-1' });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });
    const admin = await issueMockInternalJwt({ roles: ['admin'], sub: 'admin-1' });

    const tplVariant: TemplateVariantSnapshotDto = {
      externalProductUid: 'sku-tee-m',
      title: 'Black / M',
      options: { GarmentColor: 'Black', GarmentSize: 'M' },
      colorHex: '#25282A',
      weightGrams: 185,
      dimensions: [],
      supportedCountries: ['DE', 'US'],
      notSupportedCountries: [],
    };

    // Viewer cannot create templates
    const viewerCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: {
        title: 'Organic Crew Tee',
        provider: 'gelato',
        catalogUid: 't-shirts',
        externalFamilyKey: 't-shirts::organic',
        familyName: 'Organic Tee',
      },
    });
    expect(viewerCreate.statusCode).toBe(403);

    // Operator creates market-agnostic DRAFT with Idempotency-Key
    const draftPayload = {
      title: 'Cilqe Heavyweight Crew Tee',
      category: 't-shirt' as const,
      wizardStep: 2,
      provider: 'gelato' as const,
      catalogUid: 't-shirts',
      externalFamilyKey: 't-shirts::heavy-crew',
      familyName: 'Heavyweight Tee',
      variants: [tplVariant],
      details: {
        description: 'Premium organic cotton tee.',
        bulletHighlights: ['220 GSM organic cotton'],
      },
    };
    const createRes = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'tpl-idem-1',
      },
      payload: draftPayload,
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json() as CilqeProductTemplateDto;
    expect(created.status).toBe('DRAFT');
    expect(created.wizardStep).toBe(2);

    // Idempotent replay -> 200
    const replayRes = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'tpl-idem-1',
      },
      payload: draftPayload,
    });
    expect(replayRes.statusCode).toBe(200);
    expect((replayRes.json() as CilqeProductTemplateDto).id).toBe(created.id);

    // Stamping DRAFT template into Offer -> 409 TEMPLATE_NOT_ACTIVE
    const draftStamp = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${created.id}/create-offer`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        variants: [makeVariant('sku-tee-m', 1200, 'EUR')],
      },
    });
    expect(draftStamp.statusCode).toBe(409);
    expect((draftStamp.json() as { code: string }).code).toBe('TEMPLATE_NOT_ACTIVE');

    // Publishing without calibrated studioBlankBaseIds -> 422 TEMPLATE_INCOMPLETE
    const failPublish = await app.inject({
      method: 'PATCH',
      url: `/v1/product-templates/${created.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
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
      },
    });
    expect(failPublish.statusCode).toBe(422);
    expect((failPublish.json() as { code: string }).code).toBe('TEMPLATE_INCOMPLETE');

    // Save Size Guide + Calibrated Print Zone and publish ACTIVE
    const publishRes = await app.inject({
      method: 'PATCH',
      url: `/v1/product-templates/${created.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        status: 'ACTIVE',
        wizardStep: 5,
        sizeGuide: {
          unit: 'cm',
          columns: ['M'],
          rows: [{ label: 'Chest Width', values: { M: '52' } }],
        },
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 12,
            heightInches: 16,
            minDpi: 300,
            printSpecId: 'spec-1',
            studioBlankBaseIds: ['base-1'],
          },
        ],
      },
    });
    expect(publishRes.statusCode).toBe(200);
    const activeTpl = publishRes.json() as CilqeProductTemplateDto;
    expect(activeTpl.status).toBe('ACTIVE');

    // Viewer lists active templates
    const listRes = await app.inject({
      method: 'GET',
      url: '/v1/product-templates?status=ACTIVE',
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect((listRes.json() as PaginatedProductTemplatesResponseDto).total).toBe(1);

    // Stamp Offer in DE/EUR and Bundle in US/USD from the same market-agnostic template
    const offerRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${created.id}/create-offer`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        country: 'DE',
        currency: 'EUR',
        variants: [makeVariant('sku-tee-m', 1150, 'EUR')],
      },
    });
    expect(offerRes.statusCode).toBe(201);
    const stampedOffer = offerRes.json() as ProductOfferDto;
    expect(stampedOffer.productTemplateId).toBe(created.id);
    expect(stampedOffer.country).toBe('DE');

    const bundleRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${created.id}/add-to-bundle`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        newBundleTitle: 'US Drop Bundle',
        quantity: 2,
        country: 'US',
        currency: 'USD',
        variants: [makeVariant('sku-tee-m', 1290, 'USD')],
      },
    });
    expect(bundleRes.statusCode).toBe(201);
    const stampedBundle = bundleRes.json() as ProductBundleDto;
    expect(stampedBundle.items[0]?.productTemplateId).toBe(created.id);
    expect(stampedBundle.country).toBe('US');

    // Delete RBAC: operator -> 403, admin -> 204
    const opDel = await app.inject({
      method: 'DELETE',
      url: `/v1/product-templates/${created.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
    });
    expect(opDel.statusCode).toBe(403);

    const adminDel = await app.inject({
      method: 'DELETE',
      url: `/v1/product-templates/${created.id}`,
      headers: { authorization: `Bearer ${admin.token}` },
    });
    expect(adminDel.statusCode).toBe(204);
  });

  it('persists print-zone provenance, riskTier, and visualCalibration and rejects out-of-bounds calibration (Spec 010)', async () => {
    const app = buildServer({
      offerRepository: new InMemoryProductOfferRepository(),
      bundleRepository: new InMemoryProductBundleRepository(),
      auth: { allowMockKey: true },
    });
    const operator = await issueMockInternalJwt({ roles: ['operator'], sub: 'op-1' });

    const invalidCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Invalid Calibration Mug',
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: 'mugs::11oz',
        familyName: '11oz Ceramic Mug',
        category: 'mug',
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            studioBlankBaseIds: [],
            visualCalibration: {
              referencePhotoId: 'photo-mug-1',
              region: {
                xNorm: 0.85,
                yNorm: 0.1,
                widthNorm: 0.3,
                heightNorm: 0.5,
                anchorMode: 'CENTER',
              },
              updatedAt: '2026-12-17T00:00:00.000Z',
            },
          },
        ],
      },
    });
    expect(invalidCreate.statusCode).toBe(400);
    expect((invalidCreate.json() as { code: string }).code).toBe('INVALID_VISUAL_CALIBRATION');

    const validCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Calibrated 11oz Mug',
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: 'mugs::11oz',
        familyName: '11oz Ceramic Mug',
        category: 'mug',
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 8.5,
            heightInches: 3.5,
            minDpi: 300,
            referencePhotoIds: ['photo-mug-1'],
            studioBlankBaseIds: [],
            visualCalibration: {
              referencePhotoId: 'photo-mug-1',
              region: {
                xNorm: 0.25,
                yNorm: 0.25,
                widthNorm: 0.5,
                heightNorm: 0.5,
                anchorMode: 'CENTER',
              },
              exclusionZones: [
                { kind: 'HANDLE', xNorm: 0.78, yNorm: 0.25, widthNorm: 0.18, heightNorm: 0.5 },
              ],
              updatedAt: '2026-12-17T00:00:00.000Z',
            },
          },
        ],
      },
    });
    expect(validCreate.statusCode).toBe(201);
    const createdDto = validCreate.json() as CilqeProductTemplateDto;
    expect(createdDto.printZones[0]?.specProvenance).toBe('VISUAL_CALIBRATED');
    expect(createdDto.printZones[0]?.riskTier).toBe('TIER_2_GEOMETRY');
    expect(createdDto.printZones[0]?.visualCalibration?.region.anchorMode).toBe('CENTER');

    const updatedRes = await app.inject({
      method: 'PATCH',
      url: `/v1/product-templates/${createdDto.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        printZones: [
          {
            ...createdDto.printZones[0]!,
            printSpecIds: ['spec-mug-1'],
          },
        ],
      },
    });
    expect(updatedRes.statusCode).toBe(200);
    const updatedDto = updatedRes.json() as CilqeProductTemplateDto;
    expect(updatedDto.printZones[0]?.specProvenance).toBe('SUPPLIER_GUIDE');
  });

  it('supports sample verification ledger (AC-04), manual-edit demotion (AC-05), Tier 1/2/3 publish gates (AC-06), and admin overrides (AC-07)', async () => {
    const emittedEvents: ProductTemplateSampleVerified[] = [];
    const app = buildServer({
      offerRepository: new InMemoryProductOfferRepository(),
      bundleRepository: new InMemoryProductBundleRepository(),
      onSampleVerified: (event) => {
        emittedEvents.push(event);
      },
    });
    const admin = await issueMockInternalJwt({ sub: 'admin-011', roles: ['admin'] });
    const operator = await issueMockInternalJwt({ sub: 'op-011', roles: ['operator'] });
    const viewer = await issueMockInternalJwt({ sub: 'viewer-011', roles: ['viewer'] });

    const variantSnap: TemplateVariantSnapshotDto = {
      externalProductUid: 'var-011',
      title: 'Standard Variant',
      options: { Size: 'M' },
      colorHex: '#111111',
      weightGrams: 220,
      dimensions: [],
      supportedCountries: ['US'],
      notSupportedCountries: [],
    };
    const offerVariant = makeVariant('var-011', 1200, 'USD');

    // 1. Unverified Mug template (TIER_2_GEOMETRY)
    const mugCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Spec 011 Ceramic Mug',
        status: 'ACTIVE',
        provider: 'gelato',
        catalogUid: 'mugs',
        externalFamilyKey: 'mugs::11oz',
        familyName: '11oz Ceramic Mug',
        category: 'mug',
        variants: [variantSnap],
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
      },
    });
    expect(mugCreate.statusCode).toBe(201);
    const mugTpl = mugCreate.json() as CilqeProductTemplateDto;
    expect(mugTpl.publishingEligibility).toBe('SAMPLE_ONLY');

    // Validation requires notes or sampleOrderRef -> 422
    const invalidSampleRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/default/verify-sample`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        measuredWidthInches: 8.5,
        measuredHeightInches: 3.5,
      },
    });
    expect(invalidSampleRes.statusCode).toBe(422);

    // AC-04: Valid sample verification -> 201, upgrades provenance & eligibility, emits AsyncAPI event, replays 200
    const verifyPayload = {
      sampleOrderRef: 'GEL-TEST-001',
      measuredWidthInches: 8.5,
      measuredHeightInches: 3.5,
      topOffsetInches: 0.25,
      notes: 'Measured printed calibration grid on 11oz sample mug.',
    };
    const verifyRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/default/verify-sample`,
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'sample-idem-1',
      },
      payload: verifyPayload,
    });
    expect(verifyRes.statusCode).toBe(201);
    const verifyBody = verifyRes.json() as VerifyPrintZoneSampleResponseDto;
    expect(verifyBody.template.printZones[0]?.specProvenance).toBe('SAMPLE_VERIFIED');
    expect(verifyBody.template.printZones[0]?.widthInches).toBe(8.5);
    expect(verifyBody.template.publishingEligibility).toBe('LIVE_READY');
    expect(verifyBody.verification.sampleOrderRef).toBe('GEL-TEST-001');
    expect(emittedEvents).toHaveLength(1);
    expect(emittedEvents[0]?.productTemplateId).toBe(mugTpl.id);
    expect(emittedEvents[0]?.publishingEligibility).toBe('LIVE_READY');

    // Idempotent replay -> 200 without duplicate event
    const verifyReplayRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/default/verify-sample`,
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'sample-idem-1',
      },
      payload: verifyPayload,
    });
    expect(verifyReplayRes.statusCode).toBe(200);
    expect(emittedEvents).toHaveLength(1);

    // Idempotency conflict -> 409
    const verifyConflictRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/default/verify-sample`,
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'sample-idem-1',
      },
      payload: {
        ...verifyPayload,
        measuredWidthInches: 8.75,
      },
    });
    expect(verifyConflictRes.statusCode).toBe(409);

    // Ledger readable by viewer -> 200
    const listVerifRes = await app.inject({
      method: 'GET',
      url: `/v1/product-templates/${mugTpl.id}/sample-verifications`,
      headers: { authorization: `Bearer ${viewer.token}` },
    });
    expect(listVerifRes.statusCode).toBe(200);
    const verifList = (listVerifRes.json() as SampleVerificationsListResponseDto).items;
    expect(verifList).toHaveLength(1);
    expect(verifList[0]?.id).toBe(verifyBody.verification.id);

    // AC-05: Manual edit to widthInches demotes SAMPLE_VERIFIED -> MANUAL_ESTIMATE & SAMPLE_ONLY
    const manualPatchRes = await app.inject({
      method: 'PATCH',
      url: `/v1/product-templates/${mugTpl.id}`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        printZones: [
          {
            ...verifyBody.template.printZones[0]!,
            widthInches: 9,
          },
        ],
      },
    });
    expect(manualPatchRes.statusCode).toBe(200);
    const demotedMug = manualPatchRes.json() as CilqeProductTemplateDto;
    expect(demotedMug.printZones[0]?.specProvenance).toBe('MANUAL_ESTIMATE');
    expect(demotedMug.publishingEligibility).toBe('SAMPLE_ONLY');

    // Adversarial RBAC & validation edge cases for Spec 011 routes
    const viewerVerifyRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/default/verify-sample`,
      headers: {
        authorization: `Bearer ${viewer.token}`,
        'idempotency-key': 'sample-viewer-blocked',
      },
      payload: verifyPayload,
    });
    expect(viewerVerifyRes.statusCode).toBe(403);

    const invalidZoneVerifyRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/zones/invalid_zone/verify-sample`,
      headers: {
        authorization: `Bearer ${operator.token}`,
        'idempotency-key': 'sample-invalid-zone',
      },
      payload: verifyPayload,
    });
    expect(invalidZoneVerifyRes.statusCode).toBe(400);
    expect((invalidZoneVerifyRes.json() as { code: string }).code).toBe('INVALID_PLACEMENT');

    const viewerOverrideRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/spec-override`,
      headers: { authorization: `Bearer ${viewer.token}` },
      payload: { reason: 'Viewer attempt' },
    });
    expect(viewerOverrideRes.statusCode).toBe(403);

    // AC-07: Admin override RBAC (operator -> 403, admin -> 200 on TIER_2_GEOMETRY)
    const opOverrideRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/spec-override`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { reason: 'Operator attempt' },
    });
    expect(opOverrideRes.statusCode).toBe(403);

    const adminOverrideRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${mugTpl.id}/spec-override`,
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { reason: 'Approved after QA ruler check on white 11oz wrap.' },
    });
    expect(adminOverrideRes.statusCode).toBe(200);
    const overriddenMug = adminOverrideRes.json() as CilqeProductTemplateDto;
    expect(overriddenMug.publishingEligibility).toBe('LIVE_READY');
    expect(overriddenMug.adminSpecOverride?.approvedBy).toBe('admin-011');

    // AC-06: Tier 1 Tee (unverified LIVE_READY + warning) & Tier 3 AOP (BLOCKED)
    const teeCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Unguided Tier 1 Tee',
        status: 'ACTIVE',
        provider: 'gelato',
        catalogUid: 'tees',
        externalFamilyKey: 'tees::basic',
        familyName: 'Classic Cotton Tee',
        category: 't-shirt',
        variants: [variantSnap],
        printZones: [
          {
            placement: 'default',
            view: 'front',
            widthInches: 12,
            heightInches: 16,
            minDpi: 300,
            referencePhotoIds: ['photo-tee-1'],
            studioBlankBaseIds: [],
          },
        ],
      },
    });
    expect(teeCreate.statusCode).toBe(201);
    const teeTpl = teeCreate.json() as CilqeProductTemplateDto;
    expect(teeTpl.publishingEligibility).toBe('LIVE_READY');
    expect(teeTpl.unverifiedPrintSpecWarnings?.length).toBeGreaterThan(0);

    const teeOfferRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${teeTpl.id}/create-offer`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { country: 'US', currency: 'USD', variants: [offerVariant] },
    });
    expect(teeOfferRes.statusCode).toBe(201);
    const teeOffer = teeOfferRes.json() as ProductOfferDto;
    expect(teeOffer.publishingEligibility).toBe('LIVE_READY');
    expect(teeOffer.unverifiedPrintSpecWarnings?.length).toBeGreaterThan(0);

    const aopCreate = await app.inject({
      method: 'POST',
      url: '/v1/product-templates',
      headers: { authorization: `Bearer ${operator.token}` },
      payload: {
        title: 'Unguided AOP Cut & Sew Tee',
        status: 'ACTIVE',
        provider: 'gelato',
        catalogUid: 'aop-tees',
        externalFamilyKey: 'aop::tee',
        familyName: 'All-Over Print Cut & Sew Tee',
        category: 't-shirt',
        variants: [variantSnap],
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
      },
    });
    expect(aopCreate.statusCode).toBe(201);
    const aopTpl = aopCreate.json() as CilqeProductTemplateDto;
    expect(aopTpl.publishingEligibility).toBe('BLOCKED');

    // Admin override on TIER_3_STRUCTURAL must fail with 422
    const structuralOverrideRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${aopTpl.id}/spec-override`,
      headers: { authorization: `Bearer ${admin.token}` },
      payload: { reason: 'Should be rejected for AOP' },
    });
    expect(structuralOverrideRes.statusCode).toBe(422);

    // Stamp Offer and Bundle from BLOCKED template -> READY_FOR_REVIEW rejected with 422 UNVERIFIED_STRUCTURAL_PRINT_SPEC
    const aopOfferRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${aopTpl.id}/create-offer`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { country: 'US', currency: 'USD', variants: [offerVariant] },
    });
    expect(aopOfferRes.statusCode).toBe(201);
    const aopOffer = aopOfferRes.json() as ProductOfferDto;
    expect(aopOffer.publishingEligibility).toBe('BLOCKED');

    const aopOfferTransition = await app.inject({
      method: 'POST',
      url: `/v1/offers/${aopOffer.id}/status`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'READY_FOR_REVIEW' },
    });
    expect(aopOfferTransition.statusCode).toBe(422);
    expect((aopOfferTransition.json() as { code: string }).code).toBe(
      'UNVERIFIED_STRUCTURAL_PRINT_SPEC',
    );

    const aopBundleRes = await app.inject({
      method: 'POST',
      url: `/v1/product-templates/${aopTpl.id}/add-to-bundle`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { country: 'US', currency: 'USD', variants: [offerVariant] },
    });
    expect(aopBundleRes.statusCode).toBe(201);
    const aopBundle = aopBundleRes.json() as ProductBundleDto;
    expect(aopBundle.publishingEligibility).toBe('BLOCKED');

    const aopBundleTransition = await app.inject({
      method: 'POST',
      url: `/v1/bundles/${aopBundle.id}/status`,
      headers: { authorization: `Bearer ${operator.token}` },
      payload: { status: 'READY_FOR_REVIEW' },
    });
    expect(aopBundleTransition.statusCode).toBe(422);
    expect((aopBundleTransition.json() as { code: string }).code).toBe(
      'UNVERIFIED_STRUCTURAL_PRINT_SPEC',
    );
  });
});
