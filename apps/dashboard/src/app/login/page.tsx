import { sanitizeNextPath } from '@/lib/auth-bff';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage(props: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await props.searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const googleEnabled =
    process.env.AUTH_GOOGLE_ENABLED === 'true' && Boolean(process.env.GOOGLE_CLIENT_ID);
  const slackEnabled =
    process.env.AUTH_SLACK_ENABLED === 'true' && Boolean(process.env.SLACK_CLIENT_ID);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <LoginForm
        nextPath={nextPath}
        googleEnabled={googleEnabled}
        slackEnabled={slackEnabled}
      />
    </main>
  );
}
