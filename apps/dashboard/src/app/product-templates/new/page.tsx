import type {
  PaginatedArtworkPackagesResponseDto,
  PaginatedProductBundlesResponseDto,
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

export default async function NewProductTemplatePage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fproduct-templates%2Fnew');
  }

  let initialBases: StudioBlankBaseDto[] = [];
  let initialReferencePhotos: ProductReferencePhotoDto[] = [];
  let initialArtworks: PaginatedArtworkPackagesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };
  let initialBundles: PaginatedProductBundlesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (exchanged) {
    const creativeBase = getCreativeServiceUrl();
    const merchBase = getMerchandisingServiceUrl();
    const headers = { authorization: `Bearer ${exchanged.token}` };
    const [basesRes, refRes, artRes, bundlesRes] = await Promise.all([
      fetch(`${creativeBase}/v1/studio-bases`, { headers, cache: 'no-store' }).catch(() => null),
      fetch(`${creativeBase}/v1/reference-photos`, { headers, cache: 'no-store' }).catch(
        () => null,
      ),
      fetch(`${creativeBase}/v1/artwork-packages?limit=50&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
      fetch(`${merchBase}/v1/bundles?limit=50&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (basesRes?.ok) {
      const b = (await basesRes.json()) as { items?: StudioBlankBaseDto[] };
      initialBases = b.items ?? [];
    }
    if (refRes?.ok) {
      const r = (await refRes.json()) as { items?: ProductReferencePhotoDto[] };
      initialReferencePhotos = r.items ?? [];
    }
    if (artRes?.ok) {
      initialArtworks = (await artRes.json()) as PaginatedArtworkPackagesResponseDto;
    }
    if (bundlesRes?.ok) {
      initialBundles = (await bundlesRes.json()) as PaginatedProductBundlesResponseDto;
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <ProductTemplateWizardClient
          initialTemplate={null}
          initialBases={initialBases}
          initialReferencePhotos={initialReferencePhotos}
          initialPrintSpecs={[]}
          initialArtworks={initialArtworks.items}
          initialBundles={initialBundles.items}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
