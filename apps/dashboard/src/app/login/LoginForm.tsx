'use client';

import { AlertCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface LoginFormProps {
  readonly nextPath: string;
  readonly googleEnabled: boolean;
  readonly slackEnabled: boolean;
}

export function LoginForm({ nextPath, googleEnabled, slackEnabled }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { message?: string };
        setError(payload.message ?? 'Invalid email or password.');
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Unable to reach identity service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="w-full max-w-md shadow-xl">
      <CardHeader className="space-y-2 pb-2">
        <Badge variant="info">Cilqe Automation</Badge>
        <CardTitle as="h1" className="text-2xl font-bold text-foreground">
          Operator Sign In
        </CardTitle>
        <CardDescription className="text-sm">
          Internal access only. Contact an administrator to provision your account.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/45 bg-destructive/10 px-3.5 py-2.5 text-xs text-foreground"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@cilqe.local"
              className="h-9 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-9 text-sm"
            />
          </div>

          <Button type="submit" disabled={submitting} size="lg" className="w-full">
            {submitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>

        {(googleEnabled || slackEnabled) && (
          <div className="space-y-2.5 border-t border-border pt-5">
            {googleEnabled && (
              <Button variant="outline" size="lg" className="w-full" asChild>
                <a
                  href={`/api/auth/sign-in/social?provider=google&callbackURL=${encodeURIComponent(nextPath)}`}
                >
                  Continue with Google
                </a>
              </Button>
            )}
            {slackEnabled && (
              <Button variant="outline" size="lg" className="w-full" asChild>
                <a
                  href={`/api/auth/sign-in/social?provider=slack&callbackURL=${encodeURIComponent(nextPath)}`}
                >
                  Continue with Slack
                </a>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
