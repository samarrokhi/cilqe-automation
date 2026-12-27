import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerSession } from '@/lib/auth-bff';
import { ReviewsQueueClient } from './ReviewsQueueClient';

export const dynamic = 'force-dynamic';

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ reviewId?: string }>;
}) {
  const cookieStore = await cookies();
  const session = await getServerSession(cookieStore.toString());
  if (!session.authenticated || !session.user) {
    redirect('/login?next=%2Freviews');
  }
  const params = await searchParams;
  const canOperate =
    session.user.roles.includes('operator') || session.user.roles.includes('admin');

  return (
    <>
      <AppHeader user={session.user} />
      <ReviewsQueueClient
        initialReviewId={params.reviewId ?? null}
        canOperate={canOperate}
      />
    </>
  );
}
