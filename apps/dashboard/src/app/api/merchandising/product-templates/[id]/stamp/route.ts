import type {
  CilqeProductTemplateDto,
  OfferVariantSnapshotDto,
} from '@cilqe/generated-types';
import { NextResponse } from 'next/server';
import { getMerchandisingServiceUrl } from '@/lib/auth-bff';
import {
  authorizeBffMutation,
  fetchChunkedLivePrices,
} from '@/lib/live-price-refresh';

interface StampTemplateBody {
  readonly mode?: 'offer' | 'bundle';
  readonly country?: string;
  readonly currency?: string;
  readonly title?: string;
  readonly bundleId?: string;
  readonly newBundleTitle?: string;
  readonly label?: string;
  readonly quantity?: number;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await authorizeBffMutation(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: StampTemplateBody;
  try {
    body = (await request.json()) as StampTemplateBody;
  } catch {
    return NextResponse.json(
      { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
      { status: 400 },
    );
  }

  const mode = body.mode === 'bundle' ? 'bundle' : 'offer';
  const country = (body.country ?? 'DE').trim().toUpperCase();
  const currency = (body.currency ?? 'EUR').trim().toUpperCase();

  const tplRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/product-templates/${encodeURIComponent(id)}`,
    {
      headers: { authorization: `Bearer ${auth.token}` },
      cache: 'no-store',
    },
  );
  if (!tplRes.ok) {
    const errText = await tplRes.text();
    return new NextResponse(errText, {
      status: tplRes.status,
      headers: {
        'content-type': tplRes.headers.get('content-type') ?? 'application/json',
      },
    });
  }

  const template = (await tplRes.json()) as CilqeProductTemplateDto;
  if (template.variants.length === 0) {
    return NextResponse.json(
      {
        code: 'NO_TEMPLATE_VARIANTS',
        message: 'Product template has no curated supplier variants selected.',
      },
      { status: 422 },
    );
  }

  const priceResult = await fetchChunkedLivePrices({
    token: auth.token,
    provider: template.provider,
    productUids: template.variants.map((v) => v.externalProductUid),
    country,
    currency,
  });
  if (!priceResult.ok) {
    return new NextResponse(priceResult.body, {
      status: priceResult.status,
      headers: { 'content-type': 'application/json' },
    });
  }

  const quoteByUid = new Map(
    priceResult.quotes.map((q) => [q.externalProductUid, q]),
  );
  const pricedVariants: OfferVariantSnapshotDto[] = [];
  for (const v of template.variants) {
    const quote = quoteByUid.get(v.externalProductUid);
    if (!quote) continue;
    pricedVariants.push({
      externalProductUid: v.externalProductUid,
      title: v.title,
      options: { ...v.options },
      colorHex: v.colorHex,
      weightGrams: v.weightGrams,
      dimensions: v.dimensions.map((d) => ({ ...d })),
      supportedCountries: [...v.supportedCountries],
      notSupportedCountries: [...v.notSupportedCountries],
      unitCostCents: quote.unitCostCents,
      currency: quote.currency,
      priceFetchedAt: quote.priceFetchedAt,
    });
  }

  if (pricedVariants.length === 0) {
    return NextResponse.json(
      {
        code: 'NO_PRICED_VARIANTS',
        message: `No live supplier base prices available in ${country}/${currency} for this template.`,
      },
      { status: 422 },
    );
  }

  const upstreamPath = mode === 'bundle' ? 'add-to-bundle' : 'create-offer';
  const upstreamBody =
    mode === 'bundle'
      ? {
          ...(body.bundleId?.trim() ? { bundleId: body.bundleId.trim() } : {}),
          ...(body.newBundleTitle?.trim()
            ? { newBundleTitle: body.newBundleTitle.trim() }
            : {}),
          ...(body.label?.trim() ? { label: body.label.trim() } : {}),
          ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
          country,
          currency,
          variants: pricedVariants,
        }
      : {
          ...(body.title?.trim() ? { title: body.title.trim() } : {}),
          country,
          currency,
          variants: pricedVariants,
        };

  const stampRes = await fetch(
    `${getMerchandisingServiceUrl()}/v1/product-templates/${encodeURIComponent(id)}/${upstreamPath}`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${auth.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(upstreamBody),
      cache: 'no-store',
    },
  );

  const responseText = await stampRes.text();
  return new NextResponse(responseText, {
    status: stampRes.status,
    headers: {
      'content-type': stampRes.headers.get('content-type') ?? 'application/json',
    },
  });
}
