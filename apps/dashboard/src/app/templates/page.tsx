import type { BlankTemplateDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getCatalogServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { TemplatesClient } from './TemplatesClient';

export const dynamic = 'force-dynamic';

export default async function TemplatesPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Ftemplates');
  }

  let initialTemplates: BlankTemplateDto[] = [];
  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  if (exchanged) {
    const res = await fetch(`${getCatalogServiceUrl()}/v1/blank-templates`, {
      method: 'GET',
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    });
    if (res.ok) {
      const payload = (await res.json()) as { items?: BlankTemplateDto[] };
      initialTemplates = payload.items ?? [];
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 border-b border-slate-800 pb-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Supply Pipeline (A)
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Blank POD Templates</h1>
          <p className="mt-1 text-sm text-slate-400">
            Dedicated view for defined Gelato templates, 300+ DPI print areas, and activation.
            Looking to browse or ingest raw catalog SKUs?{' '}
            <Link href="/raw-products" className="text-emerald-400 underline hover:text-emerald-300">
              Go to Raw Products
            </Link>
            .
          </p>
        </header>

        <TemplatesClient
          initialTemplates={initialTemplates}
          userRoles={session.user.roles}
        />
      </main>
    </>
  );
}
