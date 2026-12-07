'use client';

import type { UserProfileDto } from '@cilqe/generated-types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export interface AppHeaderProps {
  readonly user: UserProfileDto;
}

export function AppHeader({ user }: AppHeaderProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const isAdmin = user.roles.includes('admin');

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <nav className="border-b border-slate-800 bg-slate-900/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-sm font-bold tracking-wider text-emerald-400 uppercase">
            Cilqe Control Plane
          </Link>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/" className="text-slate-300 transition hover:text-white">
              Overview
            </Link>
            <Link href="/product-templates" className="text-slate-300 transition hover:text-white">
              Product Templates
            </Link>
            <Link href="/studio" className="text-slate-300 transition hover:text-white">
              Artwork Library
            </Link>
            <Link href="/offers" className="text-slate-300 transition hover:text-white">
              Offers &amp; Bundles
            </Link>
            {isAdmin && (
              <Link href="/admin/users" className="text-slate-300 transition hover:text-white">
                Admin Users
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-300" data-testid="header-user-email">
            {user.email}
          </span>
          <div className="flex items-center gap-1.5" data-testid="header-user-roles">
            {user.roles.map((role) => (
              <span
                key={role}
                className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300"
              >
                {role}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="rounded-md border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-700 disabled:opacity-50"
          >
            {signingOut ? 'Signing out...' : 'Sign Out'}
          </button>
        </div>
      </div>
    </nav>
  );
}
