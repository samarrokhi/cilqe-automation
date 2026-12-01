'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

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
    <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 shadow-xl">
      <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
        Cilqe Automation
      </p>
      <h1 className="mt-2 text-2xl font-bold text-white">Operator Sign In</h1>
      <p className="mt-1 text-sm text-slate-400">
        Internal access only. Contact an administrator to provision your account.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="block text-xs font-medium text-slate-300">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="operator@cilqe.local"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-medium text-slate-300">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      {(googleEnabled || slackEnabled) && (
        <div className="mt-6 border-t border-slate-800 pt-5 space-y-2.5">
          {googleEnabled && (
            <a
              href={`/api/auth/sign-in/social?provider=google&callbackURL=${encodeURIComponent(nextPath)}`}
              className="block w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-center text-sm font-medium text-slate-200 transition hover:border-slate-500"
            >
              Continue with Google
            </a>
          )}
          {slackEnabled && (
            <a
              href={`/api/auth/sign-in/social?provider=slack&callbackURL=${encodeURIComponent(nextPath)}`}
              className="block w-full rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-center text-sm font-medium text-slate-200 transition hover:border-slate-500"
            >
              Continue with Slack
            </a>
          )}
        </div>
      )}
    </div>
  );
}
