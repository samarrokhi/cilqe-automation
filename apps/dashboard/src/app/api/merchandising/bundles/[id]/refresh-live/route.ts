import type {
  CatalogVariantPriceQuoteDto,
  ProductBundleDto,
  ProviderId,
} from '@cilqe/generated-types';
import { NextResponse } from 'next/server';
import { getMerchandisingServiceUrl } from '@/lib/auth-bff';
import {
  authorizeBffMutation,
  fetchChunkedLivePrices,
} from '@/lib/live-price-refresh';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await authorizeBffMutation(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const bundleRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/bundles/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      headers: { authorization: `Bearer ${auth.token}` },
      cache: 'no-store',
    },
  );
  if (!bundleRes.ok) {
    return new NextResponse(await bundleRes.text(), {
      status: bundleRes.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  const bundle = (await bundleRes.json()) as ProductBundleDto;
  const uidsByProvider = new Map<ProviderId, Set<string>>();
  for (const item of bundle.items) {
    const set = uidsByProvider.get(item.provider) ?? new Set<string>();
    for (const v of item.variants) {
      set.add(v.externalProductUid);
    }
    uidsByProvider.set(item.provider, set);
  }

  const allQuotes: CatalogVariantPriceQuoteDto[] = [];
  const allMissing: string[] = [];

  for (const [provider, uidSet] of uidsByProvider.entries()) {
    if (uidSet.size === 0) continue;
    const priceResult = await fetchChunkedLivePrices({
      token: auth.token,
      provider,
      productUids: [...uidSet],
      country: bundle.country,
      currency: bundle.currency,
    });
    if (!priceResult.ok) {
      return new NextResponse(priceResult.body, {
        status: priceResult.status,
        headers: { 'content-type': 'application/json' },
      });
    }
    allQuotes.push(...priceResult.quotes);
    allMissing.push(...priceResult.missingProductUids);
  }

  if (allQuotes.length === 0) {
    return NextResponse.json({
      bundle,
      refreshedCount: 0,
      missingProductUids: allMissing,
    });
  }

  const updateRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/bundles/${encodeURIComponent(id)}/refresh-prices`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${auth.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        country: bundle.country,
        currency: bundle.currency,
        quotes: allQuotes,
      }),
      cache: 'no-store',
    },
  );

  if (!updateRes.ok) {
    return new NextResponse(await updateRes.text(), {
      status: updateRes.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  const updatedBundle = (await updateRes.json()) as ProductBundleDto;
  return NextResponse.json({
    bundle: updatedBundle,
    refreshedCount: allQuotes.length,
    missingProductUids: allMissing,
  });
}
