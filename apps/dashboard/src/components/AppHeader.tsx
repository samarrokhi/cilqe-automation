'use client';

import type { UserProfileDto } from '@cilqe/generated-types';
import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { OperatorCommandPalette } from '@/components/OperatorCommandPalette';
import { ThemePicker } from '@/components/theme/ThemePicker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AppHeaderProps {
  readonly user: UserProfileDto;
}

const NAV_LINKS: ReadonlyArray<{ href: string; label: string; exact?: boolean }> = [
  { href: '/', label: 'Overview', exact: true },
  { href: '/product-templates', label: 'Product Templates' },
  { href: '/studio', label: 'Artwork Library' },
  { href: '/offers', label: 'Offers & Bundles' },
  { href: '/reviews', label: 'Reviews' },
];

export function AppHeader({ user }: AppHeaderProps) {
  const pathname = usePathname();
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

  const links = isAdmin
    ? [...NAV_LINKS, { href: '/admin/users', label: 'Admin Users' }]
    : NAV_LINKS;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/85 backdrop-blur supports-[backdrop-filter]:bg-card/75">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6"
      >
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="inline-flex min-h-7 items-center text-xs font-bold tracking-wider text-primary uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            Cilqe Control Plane
          </Link>
          <div className="flex flex-wrap items-center gap-1 text-xs sm:text-sm">
            {links.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-7 items-center rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OperatorCommandPalette isAdmin={isAdmin} />
          <ThemePicker />

          <span
            className="hidden text-xs text-muted-foreground lg:inline"
            data-testid="header-user-email"
          >
            {user.email}
          </span>
          <div className="flex items-center gap-1" data-testid="header-user-roles">
            {user.roles.map((role) => (
              <Badge key={role} variant="success" className="text-[10px]">
                {role}
              </Badge>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className="gap-1.5"
          >
            <LogOut className="size-3.5" />
            <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
          </Button>
        </div>
      </nav>
    </header>
  );
}
