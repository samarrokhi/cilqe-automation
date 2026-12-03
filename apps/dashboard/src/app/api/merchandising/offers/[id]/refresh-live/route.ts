import type { ProductOfferDto } from '@cilqe/generated-types';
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
  const offerRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/offers/${encodeURIComponent(id)}`,
    {
      method: 'GET',
      headers: { authorization: `Bearer ${auth.token}` },
      cache: 'no-store',
    },
  );
  if (!offerRes.ok) {
    return new NextResponse(await offerRes.text(), {
      status: offerRes.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  const offer = (await offerRes.json()) as ProductOfferDto;
  const priceResult = await fetchChunkedLivePrices({
    token: auth.token,
    provider: offer.provider,
    productUids: offer.variants.map((v) => v.externalProductUid),
    country: offer.country,
    currency: offer.currency,
  });
  if (!priceResult.ok) {
    return new NextResponse(priceResult.body, {
      status: priceResult.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  if (priceResult.quotes.length === 0) {
    return NextResponse.json({
      offer,
      refreshedCount: 0,
      missingProductUids: priceResult.missingProductUids,
    });
  }

  const updateRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/offers/${encodeURIComponent(id)}/refresh-prices`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${auth.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        country: offer.country,
        currency: offer.currency,
        quotes: priceResult.quotes,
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

  const updatedOffer = (await updateRes.json()) as ProductOfferDto;
  return NextResponse.json({
    offer: updatedOffer,
    refreshedCount: priceResult.quotes.length,
    missingProductUids: priceResult.missingProductUids,
  });
}
