import { describe, expect, it, vi } from 'vitest';
import { ProviderAdapterError } from '../../../../domain/ports/provider-template.adapter.js';
import { GelatoTemplateAdapter } from '../gelato-template.adapter.js';

describe('GelatoTemplateAdapter & GelatoTemplateMapper', () => {
  it('maps sanitized 11oz mug fixture converting mm to inches, preserving placeholderName, and rounding price cents', async () => {
    const adapter = new GelatoTemplateAdapter({ mode: 'mock' });
    const tpl = await adapter.fetchTemplate('gelato-tpl-mug-11oz');

    expect(tpl.provider).toBe('gelato');
    expect(tpl.externalTemplateId).toBe('gelato-tpl-mug-11oz');
    expect(tpl.inferredCategory).toBe('mug');
    expect(tpl.variants).toHaveLength(1);
    expect(tpl.variants[0]?.printAreas[0]).toEqual({
      placeholderName: 'ImageFront',
      name: 'wraparound',
      widthInches: 8.5,
      heightInches: 3.5,
      minDpi: 300,
      xOffsetPx: 0,
      yOffsetPx: 0,
      bleedMarginPx: 0,
      safeMarginPx: 0,
    });

    const prices = await adapter.fetchUnitPrices(
      [tpl.variants[0]!.externalProductUid],
      'US',
      'USD',
    );
    expect(prices.mug_product_msku_11oz_white?.unitCostCents).toBe(495);
  });

  it('deduplicates price lookups across 4 variants sharing 2 productUids and infers uncategorized fallback', async () => {
    const fetchSpy = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('/v3/products/uid-a/prices')) {
        return new Response(
          JSON.stringify([{ country: 'US', currency: 'USD', quantity: 1, price: 12.49 }]),
          { status: 200 },
        );
      }
      if (url.includes('/v3/products/uid-b/prices')) {
        return new Response(
          JSON.stringify([{ country: 'US', currency: 'USD', quantity: 1, price: 10.95 }]),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const liveAdapter = new GelatoTemplateAdapter({
      mode: 'sandbox',
      apiKey: 'test-gelato-key',
      fetchFn: fetchSpy as unknown as typeof fetch,
    });

    const prices = await liveAdapter.fetchUnitPrices(
      ['uid-a', 'uid-a', 'uid-b', 'uid-b'],
      'US',
      'USD',
    );
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(prices['uid-a']?.unitCostCents).toBe(1249);
    expect(prices['uid-b']?.unitCostCents).toBe(1095);

    const mockAdapter = new GelatoTemplateAdapter({ mode: 'mock' });
    const unknown = await mockAdapter.fetchTemplate('gelato-tpl-unknown');
    expect(unknown.inferredCategory).toBe('uncategorized');
  });

  it('rejects empty imagePlaceholders and classifies 404 non-retryable vs 429 retryable', async () => {
    const adapter = new GelatoTemplateAdapter({ mode: 'mock' });

    await expect(adapter.fetchTemplate('gelato-tpl-invalid')).rejects.toMatchObject({
      code: 'INVALID_PROVIDER_PAYLOAD',
      retryable: false,
    });

    await expect(adapter.fetchTemplate('gelato-tpl-missing-404')).rejects.toMatchObject({
      code: 'PROVIDER_TEMPLATE_NOT_FOUND',
      retryable: false,
      statusCode: 404,
    });

    await expect(adapter.fetchTemplate('gelato-tpl-rate-limit-429')).rejects.toMatchObject({
      code: 'PROVIDER_RATE_LIMITED',
      retryable: true,
      statusCode: 429,
    });

    expect(
      () => new GelatoTemplateAdapter({ mode: 'sandbox', apiKey: '' }),
    ).toThrow(ProviderAdapterError);
  });
});
