import type { UserProfileDto } from '@cilqe/generated-types';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import {
  exchangeSessionForInternalJwt,
  getIdentityServiceUrl,
  getServerSession,
} from '@/lib/auth-bff';
import { AdminUsersClient } from './AdminUsersClient';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const session = await getServerSession(cookieHeader);

  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Fadmin%2Fusers');
  }

  if (!session.user.roles.includes('admin')) {
    return (
      <>
        <AppHeader user={session.user} />
        <main className="mx-auto max-w-3xl px-6 py-16">
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-8">
            <p className="text-xs font-semibold uppercase tracking-widest text-rose-300">
              403 Forbidden
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white">Admin Access Required</h1>
            <p className="mt-2 text-sm text-slate-300">
              Your account ({session.user.email}) does not hold the <code>admin</code> role
              required to manage operator identities.
            </p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
            >
              Return to Control Plane
            </Link>
          </div>
        </main>
      </>
    );
  }

  const exchanged = await exchangeSessionForInternalJwt(cookieHeader);
  let initialUsers: UserProfileDto[] = [];
  if (exchanged) {
    const res = await fetch(`${getIdentityServiceUrl()}/v1/users`, {
      method: 'GET',
      headers: { authorization: `Bearer ${exchanged.token}` },
      cache: 'no-store',
    });
    if (res.ok) {
      const payload = (await res.json()) as { items?: UserProfileDto[] };
      initialUsers = payload.items ?? [];
    }
  }

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <header className="mb-8 border-b border-slate-800 pb-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Identity &amp; RBAC
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Operator Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Provision operators, assign RBAC roles, link Slack member IDs, and revoke sessions.
          </p>
        </header>

        <AdminUsersClient initialUsers={initialUsers} currentUserId={session.user.id} />
      </main>
    </>
  );
}
