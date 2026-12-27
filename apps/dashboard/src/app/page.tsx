import { ArrowRight, CheckSquare, FilePlus2, Image as ImageIcon, LayoutTemplate, ShoppingBag } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getServerSession } from '@/lib/auth-bff';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2F');
  }

  const cards = [
    {
      href: '/product-templates',
      eyebrow: 'Slow Loop · Define Once',
      title: 'Product Templates',
      description:
        'Browse active Cilqe product blueprints or resume draft templates configured with copy, size guides, and photoreal blanks.',
      icon: LayoutTemplate,
    },
    {
      href: '/product-templates/new',
      eyebrow: '5-Step Wizard',
      title: 'New Product Template',
      description:
        'Pick a supplier blank, author storefront copy & size guides, and calibrate print zones from supplier PDF/image specs.',
      icon: FilePlus2,
    },
    {
      href: '/studio',
      eyebrow: 'Creative Pipeline',
      title: 'Artwork Library',
      description:
        'Upload print-ready artwork files validated against 300+ DPI print profiles and DTG transparency rules.',
      icon: ImageIcon,
    },
    {
      href: '/offers',
      eyebrow: 'Fast Loop · Merchandising',
      title: 'Offers & Bundles',
      description:
        'Stamp Offers & Bundles from active templates, render photoreal 2D + AI mockups, and apply 35%+ margin guardrails.',
      icon: ShoppingBag,
    },
    {
      href: '/reviews',
      eyebrow: 'Stage 3 · HITL Governance',
      title: 'Reviews',
      description:
        'Triage version-locked ProductDrafts with neutral-gray mockup inspection, inline SEO diffs, and Shopify draft publishing.',
      icon: CheckSquare,
    },
  ];

  return (
    <>
      <AppHeader user={session.user} />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <header className="mb-8 border-b border-border pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">Cilqe Automation</Badge>
            <Badge variant="outline">Press ⌘K to jump</Badge>
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground">
            POD &amp; Merchandising Control Plane
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Template-less supplier sourcing, 300-DPI artwork pre-flight, hybrid 2D + Gemini
            mockup studio, and margin-guarded offers connected to{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              @cilqe/generated-types
            </code>
            .
          </p>
        </header>

        <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full transition-colors hover:border-primary/70 hover:bg-accent/25">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {card.eyebrow}
                      </span>
                      <Icon className="size-4 text-primary" aria-hidden="true" />
                    </div>
                    <CardTitle className="mt-2 flex items-center justify-between text-lg text-foreground">
                      <span>{card.title}</span>
                      <ArrowRight
                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-xs leading-relaxed">
                      {card.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </section>
      </main>
    </>
  );
}
