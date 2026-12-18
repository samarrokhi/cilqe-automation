import { describe, expect, it, vi } from 'vitest';
import { GelatoCatalogAdapter } from '../gelato-catalog.adapter.js';
import {
  buildExternalFamilyKey,
  buildFamilyTitle,
  buildGelatoSupplierUrl,
  extractColorHex,
  extractPlacementsFromGelatoCode,
  formatPrintPlacementLabel,
  inferBlankCategory,
  inferCatalogUidFromProduct,
  mapGelatoCatalogDetailResponse,
  mapGelatoFamilyVariantsResponse,
  mapGelatoSearchResponse,
  sortSizes,
} from '../gelato-catalog.mapper.js';

describe('GelatoCatalogMapper & GelatoCatalogAdapter', () => {
  it('normalizes array and object-map attribute values and groups STTU200 variants into one family', async () => {
    const adapter = new GelatoCatalogAdapter({ mode: 'mock' });
    const catalogs = await adapter.listCatalogs();
    expect(catalogs.map((c) => c.catalogUid)).toContain('t-shirts');

    const detail = await adapter.getCatalog('t-shirts');
    const productModelAttr = detail.attributes.find(
      (a) => a.attributeUid === 'ProductModel',
    );
    expect(productModelAttr?.values).toEqual([
      { valueUid: 'apparel_product', title: 'apparel_product' },
    ]);

    const search = await adapter.searchCatalogProducts('t-shirts', {});
    expect(search.totalEstimated).toBe(4);
    expect(search.totalFamilies).toBe(2);
    expect(search.limit).toBe(12);
    expect(search.offset).toBe(0);
    expect(search.hasMore).toBe(false);
    expect(search.items).toHaveLength(4);
    expect(search.families).toHaveLength(2);
    expect(
      search.families.find((f) => f.familyTitle.toLowerCase().includes('stanley stella'))
        ?.variantCount,
    ).toBe(3);

    const pagedSearch = await adapter.searchCatalogProducts('t-shirts', {
      limit: 1,
      offset: 0,
    });
    expect(pagedSearch.totalEstimated).toBe(4);
    expect(pagedSearch.totalFamilies).toBe(2);
    expect(pagedSearch.limit).toBe(1);
    expect(pagedSearch.offset).toBe(0);
    expect(pagedSearch.hasMore).toBe(true);
    expect(pagedSearch.families).toHaveLength(1);

    const lastPageSearch = await adapter.searchCatalogProducts('t-shirts', {
      limit: 1,
      offset: 1,
    });
    expect(lastPageSearch.offset).toBe(1);
    expect(lastPageSearch.totalFamilies).toBe(2);
    expect(lastPageSearch.hasMore).toBe(false);
    expect(lastPageSearch.families).toHaveLength(1);
    expect(lastPageSearch.families[0]?.familyKey).not.toBe(
      pagedSearch.families[0]?.familyKey,
    );

    const sttuPreviewItem = search.families.find((f) =>
      f.familyTitle.toLowerCase().includes('stanley stella'),
    );
    expect(sttuPreviewItem).toBeDefined();
    const familyVariants = await adapter.getFamilyVariants('t-shirts', {
      familyKey: sttuPreviewItem!.familyKey,
      familyAttributes: sttuPreviewItem!.familyAttributes,
    });
    expect(familyVariants.totalVariants).toBe(3);
    expect(familyVariants.variants).toHaveLength(3);
    expect(familyVariants.variantAxes).toEqual(['GarmentColor', 'GarmentSize']);
    expect(familyVariants.variants[0]?.colorHex).toBe('#25282A');

    // Cold bookmark lookup with empty familyAttributes resolves from familyKey
    const coldAdapter = new GelatoCatalogAdapter({ mode: 'mock' });
    const coldVariants = await coldAdapter.getFamilyVariants('t-shirts', {
      familyKey: sttuPreviewItem!.familyKey,
      familyAttributes: {},
    });
    expect(coldVariants.totalVariants).toBe(3);
  });

  it('prefers real Color HEX Code over v2 migration placeholder and supports live fetch with User-Agent', async () => {
    expect(
      extractColorHex({
        'Color HEX Code': { value: '#25282A', measureUnit: 'code' },
        'Color HEX Code (contents should be copied to original colorHexCode once apparel v2 migration is finished)':
          { value: '#FFFFFF', measureUnit: 'code' },
      }),
    ).toBe('#25282A');

    const mappedDetail = mapGelatoCatalogDetailResponse({
      catalogUid: 'test',
      title: 'Test',
      productAttributes: [
        {
          productAttributeUid: 'ProductModel',
          title: 'ProductModel',
          values: { m1: { productAttributeValueUid: 'm1', title: 'Model 1' } },
        },
      ],
    });
    expect(mappedDetail.attributes[0]?.values).toEqual([
      { valueUid: 'm1', title: 'Model 1' },
    ]);

    const familyAttrs = {
      GarmentCategory: 't-shirt',
      ApparelManufacturer: 'stanley-stella',
    };
    const grouped = mapGelatoFamilyVariantsResponse({
      catalogUid: 't-shirts',
      familyKey: buildExternalFamilyKey('t-shirts', familyAttrs),
      familyAttributes: familyAttrs,
      products: [
        {
          productUid: 'uid-1',
          attributes: {
            ...familyAttrs,
            GarmentColor: 'black',
            GarmentSize: 's',
            ProductStatus: 'activated',
          },
        },
        {
          productUid: 'uid-2',
          attributes: {
            ...familyAttrs,
            GarmentColor: 'white',
            GarmentSize: 'm',
            ProductStatus: 'activated',
          },
        },
      ],
    });
    expect(grouped).not.toBeNull();
    expect(grouped?.variants).toHaveLength(2);

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get('User-Agent')).toBe('cilqe-automation/0.1');
      expect(headers.get('X-API-KEY')).toBe('test-key');

      const urlStr = String(url);
      if (urlStr.endsWith('/v3/catalogs')) {
        return new Response(
          JSON.stringify({ data: [{ catalogUid: 't-shirts', title: 'T-shirts' }] }),
          { status: 200 },
        );
      }
      if (urlStr.includes('/prices') && !urlStr.includes('uid-missing')) {
        return new Response(
          JSON.stringify([
            {
              country: 'DE',
              currency: 'EUR',
              quantity: 1,
              price: 24.94,
            },
          ]),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const liveAdapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: fetchMock,
    });

    const catalogs = await liveAdapter.listCatalogs();
    expect(catalogs).toEqual([{ catalogUid: 't-shirts', title: 'T-shirts' }]);

    const prices = await liveAdapter.fetchVariantPrices({
      productUids: ['uid-1', 'uid-missing'],
      country: 'DE',
      currency: 'EUR',
    });
    expect(prices.quotes).toHaveLength(1);
    expect(prices.quotes[0]?.externalProductUid).toBe('uid-1');
    expect(prices.quotes[0]?.unitCostCents).toBe(2494);
    expect(prices.missingProductUids).toEqual(['uid-missing']);

    // Second call uses TTL cache without extra fetch calls
    const callCountBeforeCache = fetchMock.mock.calls.length;
    const cachedPrices = await liveAdapter.fetchVariantPrices({
      productUids: ['uid-1', 'uid-missing'],
      country: 'DE',
      currency: 'EUR',
    });
    expect(cachedPrices.quotes).toHaveLength(1);
    expect(fetchMock.mock.calls.length).toBe(callCountBeforeCache);

    // Clean titles, print placement labels, and cached hydration
    expect(
      buildFamilyTitle('t-shirts', {
        ApparelManufacturer: 'none',
        ApparelManufacturerSKU: 'none',
        GarmentQuality: 'classic',
        GarmentCut: 'kids',
        GarmentSubcategory: 'crewneck',
        GarmentCategory: 't-shirt',
        GarmentPrint: '0-4_inlbl',
      }),
    ).toBe('Classic Kids Crewneck T-Shirt');
    expect(formatPrintPlacementLabel('0-4_inlbl')).toBe('Back Print + Inner Label');

    const adapter = new GelatoCatalogAdapter({ mode: 'mock' });
    const search = await adapter.searchCatalogProducts('t-shirts', {});
    const sttuPreview = search.families.find((f) =>
      f.familyTitle.toLowerCase().includes('stanley stella'),
    );
    expect(sttuPreview).toBeDefined();
    expect(sttuPreview?.familyTitle).not.toContain('(4-0)');
    expect(sttuPreview?.printPlacementLabel).toBe('Front Print');
    expect(sttuPreview?.supplierUrl).toBe('https://www.gelato.com/c/t-shirts');
    expect(sttuPreview?.isExactSummary).toBe(false);
    expect(buildGelatoSupplierUrl('unknown-cat')).toBe(
      'https://www.gelato.com/product-catalog',
    );
    expect(inferBlankCategory(['mugs', 'Porcelain White'])).toBe('mug');

    const mugsSearch = await adapter.searchCatalogProducts('mugs', {});
    expect(mugsSearch.families).toHaveLength(2);
    expect(mugsSearch.families.every((f) => f.inferredCategory === 'mug')).toBe(true);
    expect(mugsSearch.families.map((f) => f.familyTitle).sort()).toEqual([
      'Ceramic Black Mug',
      'Ceramic White Mug',
    ]);
    expect(mugsSearch.families[0]?.supplierUrl).toBe('https://www.gelato.com/c/mugs');

    const filteredHitsResponse = mapGelatoSearchResponse(
      't-shirts',
      {
        products: [],
        hits: {
          attributeHits: {
            ProductStatus: { activated: 78, deprecated: 22, deactivated: 15 },
          },
        },
      },
      {
        limit: 12,
        offset: 0,
        activeAttributeFilters: { ProductStatus: ['activated'] },
      },
    );
    expect(filteredHitsResponse.totalEstimated).toBe(78);

    const hydrated = await adapter.hydrateFamilyPreviews('t-shirts', {
      country: 'DE',
      currency: 'EUR',
      families: [
        {
          familyKey: sttuPreview!.familyKey,
          familyAttributes: sttuPreview!.familyAttributes,
          sampleProductUid: sttuPreview!.sampleProductUids[0]!,
        },
      ],
    });
    expect(hydrated.summaries).toHaveLength(1);
    expect(hydrated.summaries[0]?.isExactSummary).toBe(true);
    expect(hydrated.summaries[0]?.variantCount).toBe(3);
    expect(hydrated.summaries[0]?.colorOptions.length).toBeGreaterThan(0);
    expect(hydrated.summaries[0]?.sizeOptions.length).toBeGreaterThan(0);
    expect(hydrated.summaries[0]?.basePrice).toEqual({
      country: 'DE',
      currency: 'EUR',
      unitCostCents: 2494,
    });

    // Combo size canonical sorting
    expect(sortSizes(['XL', 'S M', 'XS', 'M'])).toEqual(['XS', 'S M', 'M', 'XL']);
  });

  it('deduplicates multi-batch live catalog searches across pages into distinct families', async () => {
    const batch0Products = Array.from({ length: 100 }, (_, i) => ({
      productUid: `hoodie-sku-b0-${i}`,
      attributes: {
        GarmentCategory: 'hoodie',
        ApparelManufacturerSKU: `SKU-${Math.floor(i / 40)}`, // 0..39 SKU-0, 40..79 SKU-1, 80..99 SKU-2 (20 SKUs)
        GarmentColor: i % 2 === 0 ? 'black' : 'white',
        GarmentSize: i % 3 === 0 ? 's-m' : 'l',
        ProductStatus: 'activated',
      },
    }));
    const batch1Products = Array.from({ length: 50 }, (_, i) => ({
      productUid: `hoodie-sku-b1-${i}`,
      attributes: {
        GarmentCategory: 'hoodie',
        // First 20 finish SKU-2, next 30 create SKU-3 -> 4 distinct families total
        ApparelManufacturerSKU: i < 20 ? 'SKU-2' : 'SKU-3',
        GarmentColor: 'navy',
        GarmentSize: 'm',
        ProductStatus: 'activated',
      },
    }));

    const multiBatchFetch = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { offset?: number };
      const reqOffset = body.offset ?? 0;
      const products =
        reqOffset === 0 ? batch0Products : reqOffset === 100 ? batch1Products : [];
      return new Response(
        JSON.stringify({
          products,
          hits: { attributeHits: { ProductStatus: { activated: 150 } } },
        }),
        { status: 200 },
      );
    });

    const multiAdapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: multiBatchFetch,
    });

    const page0 = await multiAdapter.searchCatalogProducts('hoodies', {
      limit: 3,
      offset: 0,
    });
    expect(page0.families).toHaveLength(3);
    expect(page0.totalEstimated).toBe(150);
    expect(page0.totalFamilies).toBe(4);
    expect(page0.hasMore).toBe(true);
    // SKU-2 was merged across batch 0 (20 SKUs) + batch 1 (20 SKUs) = 40 variants
    expect(page0.families[2]?.variantCount).toBe(40);

    const page1 = await multiAdapter.searchCatalogProducts('hoodies', {
      limit: 3,
      offset: 3,
    });
    expect(page1.families).toHaveLength(1);
    expect(page1.totalFamilies).toBe(4);
    expect(page1.hasMore).toBe(false);
    expect(page1.families[0]?.familyTitle).toContain('SKU-3');
  });

  it('paginates getFamilyVariants past Gelato 100-SKU cap and propagates retryable pricing errors', async () => {
    const familyAttrs = {
      GarmentCategory: 't-shirt',
      ApparelManufacturerSKU: 'BIG150',
    };
    const familyKey = buildExternalFamilyKey('t-shirts', familyAttrs);

    const all125Products = Array.from({ length: 125 }, (_, i) => ({
      productUid: `big-sku-${i}`,
      attributes: {
        ...familyAttrs,
        GarmentColor: i % 2 === 0 ? 'black' : 'white',
        GarmentSize: `s-${i}`,
        ProductStatus: 'activated',
      },
    }));

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      const urlStr = String(url);
      if (urlStr.includes('/products:search')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { offset?: number; limit?: number };
        const offset = body.offset ?? 0;
        const limit = body.limit ?? 100;
        return new Response(
          JSON.stringify({
            products: all125Products.slice(offset, offset + limit),
            hits: { attributeHits: { ProductStatus: { activated: 125 } } },
          }),
          { status: 200 },
        );
      }
      if (urlStr.includes('/prices') && !urlStr.includes('uid-missing')) {
        return new Response('rate limited', { status: 429 });
      }
      return new Response('not found', { status: 404 });
    });

    const adapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: fetchMock,
    });

    const result = await adapter.getFamilyVariants('t-shirts', {
      familyKey,
      familyAttributes: familyAttrs,
    });
    expect(result.totalVariants).toBe(125);
    expect(result.variants).toHaveLength(125);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await expect(
      adapter.fetchVariantPrices({
        productUids: ['big-sku-0'],
        country: 'DE',
        currency: 'EUR',
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_RATE_LIMITED', retryable: true });
  });

  it('retries transient HTTP 550 upstream responses and surfaces persistent 550 failures cleanly', async () => {
    let attempts = 0;
    const recoverFetch = vi.fn<typeof fetch>().mockImplementation(async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response('upstream busy', { status: 550 });
      }
      return new Response(
        JSON.stringify({
          products: [
            {
              productUid:
                'apparel_product_gca_t-shirt_gsc_crewneck_gcu_unisex_gqa_classic_gsi_m_gco_black_gpr_4-0',
              attributes: {
                GarmentCategory: 't-shirt',
                GarmentSubcategory: 'crewneck',
                GarmentCut: 'unisex',
                GarmentQuality: 'classic',
                GarmentColor: 'black',
                GarmentSize: 'm',
                GarmentPrint: '4-0',
                ProductStatus: 'activated',
              },
            },
          ],
          hits: { attributeHits: { ProductStatus: { activated: 1 } } },
        }),
        { status: 200 },
      );
    });

    const recoverAdapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: recoverFetch,
      maxRetries: 2,
      retryBaseDelayMs: 0,
    });

    const okResult = await recoverAdapter.searchCatalogProducts('t-shirts', {});
    expect(recoverFetch).toHaveBeenCalledTimes(2);
    expect(okResult.families).toHaveLength(1);

    const failFetch = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => new Response('upstream busy', { status: 550 }));
    const failingAdapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: failFetch,
      maxRetries: 2,
      retryBaseDelayMs: 0,
    });

    await expect(failingAdapter.searchCatalogProducts('t-shirts', {})).rejects.toMatchObject({
      code: 'PROVIDER_UPSTREAM_ERROR',
      retryable: true,
      statusCode: 550,
    });
    expect(failFetch).toHaveBeenCalledTimes(3);
  });

  it('normalizes Gelato embroidery and short-sleeve print codes and resolves productUid to full sibling family', async () => {
    expect(formatPrintPlacementLabel('4-0')).toBe('Front Print');
    expect(formatPrintPlacementLabel('4-4_inlbl')).toBe('Front & Back + Inner Label');
    expect(formatPrintPlacementLabel('chstc_emb')).toBe('Center Chest Embroidery');
    expect(formatPrintPlacementLabel('chstl_emb')).toBe('Left Chest Embroidery');
    expect(formatPrintPlacementLabel('chstlg_emb')).toBe('Large Chest Embroidery');
    expect(formatPrintPlacementLabel('shslr')).toBe('Right Sleeve');
    expect(formatPrintPlacementLabel('shsll')).toBe('Left Sleeve');
    expect(formatPrintPlacementLabel('shslr_emb')).toBe('Right Sleeve Embroidery');

    expect(extractPlacementsFromGelatoCode('shsll')).toEqual(['sleeve_left']);
    expect(extractPlacementsFromGelatoCode('shslr')).toEqual(['sleeve_right']);
    expect(extractPlacementsFromGelatoCode('bk')).toEqual(['back']);
    expect(
      inferCatalogUidFromProduct('apparel_product_gca_long-sleeve_gsc_crew', {
        GarmentCategory: 'long-sleeve',
      }),
    ).toBe('long-sleeves');

    // Mock mode resolves STTU200 single SKU fixture and expands to all 3 sibling variants
    const mockAdapter = new GelatoCatalogAdapter({ mode: 'mock' });
    const resolvedMock = await mockAdapter.resolveProductByUid({
      productUid:
        'apparel_product_gca_t-shirt_gsc_longsleeve-crew_gcu_unisex_gqa_organic_gsi_xxs_gco_black_gpr_4-0_stanley-stella_sttu200',
    });
    expect(resolvedMock.fallbackSingleVariant).toBe(false);
    expect(resolvedMock.catalogUid).toBe('t-shirts');
    expect(resolvedMock.family.totalVariants).toBe(3);

    await expect(
      mockAdapter.resolveProductByUid({ productUid: 'nonexistent-gelato-uid' }),
    ).rejects.toMatchObject({ code: 'PROVIDER_PRODUCT_NOT_FOUND', statusCode: 404 });

    // Live mode calls GET /v3/products/{uid} then expands sibling family via products:search
    const singleProduct = {
      productUid: 'live-uid-s-black',
      attributes: {
        GarmentCategory: 't-shirt',
        ApparelManufacturer: 'gildan',
        ApparelManufacturerSKU: '5000b',
        GarmentColor: 'black',
        GarmentSize: 's',
        GarmentPrint: '4-0',
        ProductStatus: 'activated',
      },
    };
    const siblingProduct = {
      productUid: 'live-uid-m-white',
      attributes: {
        ...singleProduct.attributes,
        GarmentColor: 'white',
        GarmentSize: 'm',
      },
    };
    const liveFetch = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/v3/products/live-uid-s-black')) {
        return new Response(JSON.stringify(singleProduct), { status: 200 });
      }
      if (urlStr.includes('/v3/catalogs/t-shirts/products:search')) {
        return new Response(
          JSON.stringify({
            products: [singleProduct, siblingProduct],
            hits: { attributeHits: { ProductStatus: { activated: 2 } } },
          }),
          { status: 200 },
        );
      }
      if (urlStr.endsWith('/v3/products/unindexed-uid')) {
        return new Response(
          JSON.stringify({
            productUid: 'unindexed-uid',
            attributes: {
              GarmentCategory: 'custom-cat',
              GarmentColor: 'navy',
              GarmentSize: 'l',
              ProductStatus: 'activated',
            },
          }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const liveAdapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: liveFetch,
    });
    const resolvedLive = await liveAdapter.resolveProductByUid({
      productUid: 'live-uid-s-black',
    });
    expect(resolvedLive.fallbackSingleVariant).toBe(false);
    expect(resolvedLive.family.totalVariants).toBe(2);

    const resolvedFallback = await liveAdapter.resolveProductByUid({
      productUid: 'unindexed-uid',
    });
    expect(resolvedFallback.fallbackSingleVariant).toBe(true);
    expect(resolvedFallback.family.totalVariants).toBe(1);
    expect(resolvedFallback.family.variants[0]?.externalProductUid).toBe('unindexed-uid');
  });

  it('maps bcklbl to Back Label and discovers all physical blanks with exact counts, search, sort, and print configs', async () => {
    expect(formatPrintPlacementLabel('4-0_bcklbl')).toBe('Front Print + Back Label');
    expect(extractPlacementsFromGelatoCode('4-0_bcklbl')).toEqual([
      'default',
      'neck_outer',
    ]);

    const rawCatalogProducts = [
      // Unbranded Kids (2 print configs)
      {
        productUid: 'unbranded-kids-40-s',
        attributes: {
          ApparelManufacturer: 'none',
          ApparelManufacturerSKU: 'none',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'kids',
          GarmentQuality: 'classic',
          GarmentPrint: '4-0',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
        dimensions: { Colorhexcodetmpnew: { value: '#111111', measureUnit: 'code' } },
      },
      {
        productUid: 'unbranded-kids-44-s',
        attributes: {
          ApparelManufacturer: 'none',
          ApparelManufacturerSKU: 'none',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'kids',
          GarmentQuality: 'classic',
          GarmentPrint: '4-4',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
      },
      // Unbranded Unisex (only 4-0)
      {
        productUid: 'unbranded-unisex-40-m',
        attributes: {
          ApparelManufacturer: 'none',
          ApparelManufacturerSKU: 'none',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'classic',
          GarmentPrint: '4-0',
          GarmentColor: 'white',
          GarmentSize: 'm',
          ProductStatus: 'activated',
        },
        dimensions: { Colorhexcodetmpnew: { value: '#FFFFFF', measureUnit: 'code' } },
      },
      // Gildan 64000 Unisex (2 colors, 4-0 + 4-4 + chstc_emb)
      {
        productUid: 'gildan-64000-40-black-s',
        attributes: {
          ApparelManufacturer: 'gildan',
          ApparelManufacturerSKU: '64000',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'classic',
          GarmentPrint: '4-0',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
        dimensions: { Colorhexcodetmpnew: { value: '#1F2429', measureUnit: 'code' } },
      },
      {
        productUid: 'gildan-64000-40-navy-m',
        attributes: {
          ApparelManufacturer: 'gildan',
          ApparelManufacturerSKU: '64000',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'classic',
          GarmentPrint: '4-0',
          GarmentColor: 'navy',
          GarmentSize: 'm',
          ProductStatus: 'activated',
        },
        dimensions: { Colorhexcodetmpnew: { value: '#1D2D44', measureUnit: 'code' } },
      },
      {
        productUid: 'gildan-64000-44-black-s',
        attributes: {
          ApparelManufacturer: 'gildan',
          ApparelManufacturerSKU: '64000',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'classic',
          GarmentPrint: '4-4',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
      },
      {
        productUid: 'gildan-64000-emb-black-s',
        attributes: {
          ApparelManufacturer: 'gildan',
          ApparelManufacturerSKU: '64000',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'classic',
          GarmentPrint: 'chstc_emb',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
      },
      // Bella+Canvas 3001 Unisex (3 colors, 4-0)
      {
        productUid: 'bella-3001-40-black-s',
        attributes: {
          ApparelManufacturer: 'bella-canvas',
          ApparelManufacturerSKU: '3001',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'premium',
          GarmentPrint: '4-0',
          GarmentColor: 'black',
          GarmentSize: 's',
          ProductStatus: 'activated',
        },
      },
      {
        productUid: 'bella-3001-40-white-m',
        attributes: {
          ApparelManufacturer: 'bella-canvas',
          ApparelManufacturerSKU: '3001',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'premium',
          GarmentPrint: '4-0',
          GarmentColor: 'white',
          GarmentSize: 'm',
          ProductStatus: 'activated',
        },
      },
      {
        productUid: 'bella-3001-40-red-l',
        attributes: {
          ApparelManufacturer: 'bella-canvas',
          ApparelManufacturerSKU: '3001',
          GarmentCategory: 't-shirt',
          GarmentSubcategory: 'crewneck',
          GarmentCut: 'unisex',
          GarmentQuality: 'premium',
          GarmentPrint: '4-0',
          GarmentColor: 'red',
          GarmentSize: 'l',
          ProductStatus: 'activated',
        },
      },
    ];

    const buildHits = (rows: typeof rawCatalogProducts) => {
      const attributeHits: Record<string, Record<string, number>> = {
        ProductStatus: { activated: rows.length },
      };
      for (const row of rows) {
        for (const [k, v] of Object.entries(row.attributes)) {
          if (k === 'ProductStatus') continue;
          attributeHits[k] ??= {};
          attributeHits[k]![v] = (attributeHits[k]![v] ?? 0) + 1;
        }
      }
      return attributeHits;
    };

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (url, init) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/v3/catalogs/t-shirts')) {
        return new Response(
          JSON.stringify({
            catalogUid: 't-shirts',
            title: 'T-shirts',
            productAttributes: [
              {
                productAttributeUid: 'GarmentPrint',
                title: 'GarmentPrint',
                values: [
                  { productAttributeValueUid: '4-0', title: 'Front Print' },
                  { productAttributeValueUid: '4-4', title: 'Front & Back' },
                  { productAttributeValueUid: 'chstc_emb', title: 'Center Chest Embroidery' },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (urlStr.includes('/v3/catalogs/t-shirts/products:search')) {
        const reqBody = JSON.parse(String(init?.body ?? '{}')) as {
          attributeFilters?: Record<string, string[]>;
          limit?: number;
          offset?: number;
        };
        const filters = reqBody.attributeFilters ?? {};
        const matching = rawCatalogProducts.filter((p) =>
          Object.entries(filters).every(([k, allowed]) => {
            const val = p.attributes[k as keyof typeof p.attributes];
            return Boolean(val && allowed.includes(val));
          }),
        );
        const off = reqBody.offset ?? 0;
        const lim = reqBody.limit ?? 100;
        return new Response(
          JSON.stringify({
            products: matching.slice(off, off + lim),
            hits: { attributeHits: buildHits(matching) },
          }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    });

    const adapter = new GelatoCatalogAdapter({
      mode: 'sandbox',
      apiKey: 'test-key',
      fetchFn: fetchMock,
    });

    // Discovers ALL 4 physical DTG blanks (Bella 3001, Gildan 64000, Unbranded Kids, Unbranded Unisex)
    const dtgPage1 = await adapter.searchCatalogProducts('t-shirts', {
      groupBy: 'physical_blank',
      printTechnique: 'dtg',
      limit: 2,
      offset: 0,
    });
    expect(dtgPage1.totalFamilies).toBe(4);
    expect(dtgPage1.hasMore).toBe(true);
    expect(dtgPage1.families).toHaveLength(2);
    // Default sort puts branded blanks first alphabetically
    expect(dtgPage1.families.map((f) => f.brand)).toEqual([
      'Bella Canvas 3001',
      'Gildan 64000',
    ]);
    expect(dtgPage1.families[0]?.isExactSummary).toBe(true);
    expect(dtgPage1.families[0]?.variantCount).toBe(3);
    expect(dtgPage1.families[0]?.colorOptions).toHaveLength(3);

    const dtgPage2 = await adapter.searchCatalogProducts('t-shirts', {
      groupBy: 'physical_blank',
      printTechnique: 'dtg',
      limit: 2,
      offset: 2,
    });
    expect(dtgPage2.hasMore).toBe(false);
    expect(dtgPage2.families).toHaveLength(2);
    expect(dtgPage2.families.every((f) => f.brand === null)).toBe(true);

    // Search + sortBy work across full physical-blank index
    const searched = await adapter.searchCatalogProducts('t-shirts', {
      groupBy: 'physical_blank',
      printTechnique: 'dtg',
      search: '64000',
    });
    expect(searched.totalFamilies).toBe(1);
    expect(searched.families[0]?.brand).toBe('Gildan 64000');

    const sortedByColors = await adapter.searchCatalogProducts('t-shirts', {
      groupBy: 'physical_blank',
      printTechnique: 'dtg',
      sortBy: 'most_colors',
    });
    expect(sortedByColors.families[0]?.brand).toBe('Bella Canvas 3001');
    expect(sortedByColors.families[1]?.brand).toBe('Gildan 64000');

    // Embroidery technique discovers only blanks with embroidery print codes
    const embSearch = await adapter.searchCatalogProducts('t-shirts', {
      groupBy: 'physical_blank',
      printTechnique: 'embroidery',
    });
    expect(embSearch.totalFamilies).toBe(1);
    expect(embSearch.families[0]?.brand).toBe('Gildan 64000');

    // getFamilyVariants returns availablePrintConfigs sorted with Front Print -> Front & Back -> Embroidery
    const gildanPreview = dtgPage1.families[1]!;
    const variantsResp = await adapter.getFamilyVariants('t-shirts', {
      familyKey: gildanPreview.familyKey,
      familyAttributes: gildanPreview.familyAttributes,
    });
    expect(variantsResp.availablePrintConfigs?.map((c) => c.printCode)).toEqual([
      '4-0',
      '4-4',
      'chstc_emb',
    ]);
    expect(variantsResp.availablePrintConfigs?.map((c) => c.label)).toEqual([
      'Front Print',
      'Front & Back',
      'Center Chest Embroidery',
    ]);
  });
});
