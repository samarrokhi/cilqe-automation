import type {
  CatalogVariantPriceQuoteDto,
  CatalogVariantPricesResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import { NextResponse } from 'next/server';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  validateOriginParity,
} from '@/lib/auth-bff';

export async function fetchChunkedLivePrices(input: {
  token: string;
  provider: ProviderId;
  productUids: readonly string[];
  country: string;
  currency: string;
}): Promise<
  | { ok: true; quotes: CatalogVariantPriceQuoteDto[]; missingProductUids: string[] }
  | { ok: false; status: number; body: string }
> {
  const uniqueUids = [...new Set(input.productUids.map((u) => u.trim()).filter(Boolean))];
  const quotes: CatalogVariantPriceQuoteDto[] = [];
  const missingProductUids: string[] = [];

  for (let i = 0; i < uniqueUids.length; i += 15) {
    const chunk = uniqueUids.slice(i, i + 15);
    const res = await fetch(
      `${getCatalogServiceUrl()}/v1/providers/${encodeURIComponent(input.provider)}/prices`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${input.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          productUids: chunk,
          country: input.country,
          currency: input.currency,
        }),
        cache: 'no-store',
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        body: await res.text(),
      };
    }
    const payload = (await res.json()) as CatalogVariantPricesResponseDto;
    quotes.push(...payload.quotes);
    missingProductUids.push(...payload.missingProductUids);
  }

  return { ok: true, quotes, missingProductUids };
}

export async function authorizeBffMutation(request: Request): Promise<
  | { ok: true; token: string }
  | { ok: false; response: NextResponse }
> {
  if (!validateOriginParity(request)) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'CSRF_ORIGIN_MISMATCH', message: 'Request Origin does not match Host.' },
        { status: 403 },
      ),
    };
  }
  const exchanged = await exchangeSessionForInternalJwt(
    request.headers.get('cookie') ?? '',
  );
  if (!exchanged) {
    return {
      ok: false,
      response: NextResponse.json(
        { code: 'UNAUTHORIZED', message: 'Authentication required.' },
        { status: 401 },
      ),
    };
  }
  return { ok: true, token: exchanged.token };
}
