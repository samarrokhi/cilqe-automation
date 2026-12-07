import type {
  BlankCategory,
  BlankTintMode,
  PaginatedArtworkPackagesResponseDto,
  StudioBlankBaseDto,
  TextilePattern,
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
import { BlankBasesClient } from './BlankBasesClient';

export const dynamic = 'force-dynamic';

interface BlanksPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
}

export default async function StudioBlanksPage({ searchParams }: BlanksPageProps) {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fstudio%2Fblanks');
  }

  const sp = await searchParams;
  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);

  let initialBases: StudioBlankBaseDto[] = [];
  let initialArtworks: PaginatedArtworkPackagesResponseDto = {
    items: [],
    total: 0,
    limit: 50,
    offset: 0,
    hasMore: false,
  };

  if (exchanged) {
    const base = getCreativeServiceUrl();
    const headers = { authorization: `Bearer ${exchanged.token}` };
    const [basesRes, artRes] = await Promise.all([
      fetch(`${base}/v1/studio-bases`, { headers, cache: 'no-store' }).catch(() => null),
      fetch(`${base}/v1/artwork-packages?limit=50&offset=0`, {
        headers,
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (basesRes?.ok) {
      const b = (await basesRes.json()) as { items?: StudioBlankBaseDto[] };
      initialBases = b.items ?? [];
    }
    if (artRes?.ok) {
      initialArtworks = (await artRes.json()) as PaginatedArtworkPackagesResponseDto;
    }
  }

  const prefill = {
    blankFamilyKey: pickStr(sp.blankFamilyKey),
    category: (pickStr(sp.category) || 't-shirt') as BlankCategory,
    title: pickStr(sp.title),
    view: pickStr(sp.view) || 'front',
    textilePattern: (pickStr(sp.textilePattern) || 'SOLID') as TextilePattern,
    tintMode: (pickStr(sp.tintMode) || 'RECOLOR') as BlankTintMode,
    colorSlug: pickStr(sp.colorSlug),
  };

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Slow-Loop Calibration
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Blank Asset Packs &amp; Textile Calibration
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Onboard studio blank photos once per textile finish or pattern colorway, calibrate
              print-zone bounds, and verify swatch recoloring before merchandising.
            </p>
          </div>
          <Link
            href="/studio"
            className="rounded-md border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
          >
            &larr; Back to Artwork Library
          </Link>
        </header>

        <div
          data-testid="legacy-wizard-banner"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200"
        >
          <span>
            Blank photo upload and print-zone calibration now live inside Step 4 of the guided{' '}
            <strong>Cilqe Product Template Wizard</strong>.
          </span>
          <Link
            href="/product-templates"
            className="font-semibold text-emerald-300 underline hover:text-emerald-100"
          >
            Open Product Templates &rarr;
          </Link>
        </div>

        <BlankBasesClient
          initialBases={initialBases}
          initialArtworks={initialArtworks.items}
          userRoles={session.user.roles}
          prefill={prefill}
        />
      </main>
    </>
  );
}
