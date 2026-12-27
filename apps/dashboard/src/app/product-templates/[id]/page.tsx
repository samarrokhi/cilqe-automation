import type {
  CilqeProductTemplateDto,
  PaginatedArtworkPackagesResponseDto,
  PaginatedProductBundlesResponseDto,
  PrintSpecDocumentDto,
  ProductReferencePhotoDto,
  StudioBlankBaseDto,
} from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCreativeServiceUrl,
  getMerchandisingServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { ProductTemplateWizardClient } from '../wizard/ProductTemplateWizardClient';

export const dynamic = 'force-dynamic';

export default async function EditProductTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(`/product-templates/${id}`)}`);
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (!exchanged) {
    redirect('/product-templates');
  }

  const headers = { authorization: `Bearer ${exchanged.token}` };
  const merchBase = getMerchandisingServiceUrl();
  const creativeBase = getCreativeServiceUrl();

  const tplRes = await fetch(
    `${merchBase}/v1/product-templates/${encodeURIComponent(id)}`,
    { headers, cache: 'no-store' },
  ).catch(() => null);

  if (!tplRes?.ok) {
    redirect('/product-templates');
  }

  const template = (await tplRes.json()) as CilqeProductTemplateDto;

  const specIds = [
    ...new Set([
      ...(template.printSpecIds ?? []),
      ...template.printZones.flatMap((pz) => [
        ...(pz.printSpecIds ?? []),
        ...(pz.printSpecId ? [pz.printSpecId] : []),
      ]),
    ]),
  ];

  const [basesRes, refRes, specsRes, artRes, bundlesRes] = await Promise.all([
    fetch(
      `${creativeBase}/v1/studio-bases?blankFamilyKey=${encodeURIComponent(template.externalFamilyKey)}`,
      { headers, cache: 'no-store' },
    ).catch(() => null),
    fetch(
      `${creativeBase}/v1/reference-photos?blankFamilyKey=${encodeURIComponent(template.externalFamilyKey)}`,
      { headers, cache: 'no-store' },
    ).catch(() => null),
    specIds.length > 0
      ? fetch(`${creativeBase}/v1/print-specs?ids=${encodeURIComponent(specIds.join(','))}`, {
          headers,
          cache: 'no-store',
        }).catch(() => null)
      : Promise.resolve(null),
    fetch(`${creativeBase}/v1/artwork-packages?limit=50&offset=0`, {
      headers,
      cache: 'no-store',
    }).catch(() => null),
    fetch(`${merchBase}/v1/bundles?limit=50&offset=0`, {
      headers,
      cache: 'no-store',
    }).catch(() => null),
  ]);

  let initialBases: StudioBlankBaseDto[] = [];
  if (basesRes?.ok) {
    const b = (await basesRes.json()) as { items?: StudioBlankBaseDto[] };
    initialBases = b.items ?? [];
  }
  let initialReferencePhotos: ProductReferencePhotoDto[] = [];
  if (refRes?.ok) {
    const r = (await refRes.json()) as { items?: ProductReferencePhotoDto[] };
    initialReferencePhotos = r.items ?? [];
  }
  let initialPrintSpecs: PrintSpecDocumentDto[] = [];
  if (specsRes?.ok) {
    const s = (await specsRes.json()) as { items?: PrintSpecDocumentDto[] };
    initialPrintSpecs = s.items ?? [];
  }
  let initialArtworks: PaginatedArtworkPackagesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };
  if (artRes?.ok) {
    initialArtworks = (await artRes.json()) as PaginatedArtworkPackagesResponseDto;
  }
  let initialBundles: PaginatedProductBundlesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };
  if (bundlesRes?.ok) {
    initialBundles = (await bundlesRes.json()) as PaginatedProductBundlesResponseDto;
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <ProductTemplateWizardClient
          initialTemplate={template}
          initialBases={initialBases}
          initialReferencePhotos={initialReferencePhotos}
          initialPrintSpecs={initialPrintSpecs}
          initialArtworks={initialArtworks.items}
          initialBundles={initialBundles.items}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
