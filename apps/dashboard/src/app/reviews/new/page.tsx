import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerSession } from '@/lib/auth-bff';
import { NewProductDraftClient } from './NewProductDraftClient';

export const dynamic = 'force-dynamic';

export default async function NewProductDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ offerId?: string }>;
}) {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Freviews%2Fnew');
  }
  const params = await searchParams;
  const canOperate =
    session.user.roles.includes('operator') || session.user.roles.includes('admin');

  return (
    <>
      <AppHeader user={session.user} />
      <NewProductDraftClient initialOfferId={params.offerId ?? ''} canOperate={canOperate} />
    </>
  );
}
