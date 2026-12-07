import type {
  PaginatedArtworkPackagesResponseDto,
  PrintProfileDto,
} from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCreativeServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { StudioClient } from './StudioClient';

export const dynamic = 'force-dynamic';

export default async function CreativeStudioPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fstudio');
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  let initialProfiles: PrintProfileDto[] = [];
  let initialArtworks: PaginatedArtworkPackagesResponseDto = {
    items: [],
    total: 0,
    limit: 24,
    offset: 0,
    hasMore: false,
  };

  if (exchanged) {
    const base = getCreativeServiceUrl();
    const headers = { authorization: `Bearer ${exchanged.token}` };
    const [profilesRes, artworksRes] = await Promise.all([
      fetch(`${base}/v1/print-profiles`, { headers, cache: 'no-store' }).catch(() => null),
      fetch(`${base}/v1/artwork-packages?limit=48&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (profilesRes?.ok) {
      const p = (await profilesRes.json()) as { items?: PrintProfileDto[] };
      initialProfiles = p.items ?? [];
    }
    if (artworksRes?.ok) {
      initialArtworks = (await artworksRes.json()) as PaginatedArtworkPackagesResponseDto;
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Creative Pipeline (Stage 2)
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">Creative Studio &amp; Artwork Library</h1>
            <p className="mt-1 text-sm text-slate-400">
              Upload high-resolution artwork files validated against 300+ DPI print profiles and
              DTG transparency rules for Offers &amp; Bundles.
            </p>
          </div>
          <Link
            href="/studio/blanks"
            className="rounded-md border border-emerald-700/70 bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:border-emerald-500 hover:text-emerald-200"
          >
            Blank Asset Packs &rarr;
          </Link>
        </header>

        <StudioClient
          initialProfiles={initialProfiles}
          initialArtworks={initialArtworks}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
