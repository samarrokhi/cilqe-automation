'use client';

import type { Role, UserProfileDto } from '@cilqe/generated-types';
import { useState, type FormEvent } from 'react';

const ALL_ROLES: readonly Role[] = ['admin', 'operator', 'viewer'];

export interface AdminUsersClientProps {
  readonly initialUsers: UserProfileDto[];
  readonly currentUserId: string;
}

export function AdminUsersClient({ initialUsers, currentUserId }: AdminUsersClientProps) {
  const [users, setUsers] = useState<UserProfileDto[]>(initialUsers);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Create form state
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role>('operator');
  const [slackUserId, setSlackUserId] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-row edit drafts
  const [roleDrafts, setRoleDrafts] = useState<Record<string, Role>>(() =>
    Object.fromEntries(initialUsers.map((u) => [u.id, u.roles[0] ?? 'viewer'])),
  );
  const [activeDrafts, setActiveDrafts] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(initialUsers.map((u) => [u.id, u.isActive])),
  );
  const [slackDrafts, setSlackDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialUsers.map((u) => [u.id, u.slackUserId ?? ''])),
  );

  async function refreshUsers() {
    const res = await fetch('/api/admin/users', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { items?: UserProfileDto[] };
    if (data.items) {
      setUsers(data.items);
      setRoleDrafts(Object.fromEntries(data.items.map((u) => [u.id, u.roles[0] ?? 'viewer'])));
      setActiveDrafts(Object.fromEntries(data.items.map((u) => [u.id, u.isActive])));
      setSlackDrafts(Object.fromEntries(data.items.map((u) => [u.id, u.slackUserId ?? ''])));
    }
  }

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setCreating(true);

    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email,
          displayName,
          password,
          roles: [selectedRole],
          slackUserId: slackUserId.trim() ? slackUserId.trim() : null,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setErrorMessage(body.message ?? 'Failed to create user.');
        return;
      }

      setEmail('');
      setDisplayName('');
      setPassword('');
      setSlackUserId('');
      setStatusMessage('Operator account created.');
      await refreshUsers();
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveRoles(userId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    const role = roleDrafts[userId] ?? 'viewer';
    const isActive = activeDrafts[userId] ?? true;

    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/roles`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roles: [role], isActive }),
    });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? 'Failed to update roles.');
      return;
    }

    setStatusMessage('Operator role and status updated.');
    await refreshUsers();
  }

  async function handleSaveSlackLink(userId: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    const raw = (slackDrafts[userId] ?? '').trim();

    const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/slack-link`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slackUserId: raw.length > 0 ? raw : null }),
    });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    if (!response.ok) {
      setErrorMessage(body.message ?? 'Failed to update Slack link.');
      return;
    }

    setStatusMessage('Slack user ID updated.');
    await refreshUsers();
  }

  async function handleRevokeSessions(userId: string) {
    setErrorMessage(null);
    setStatusMessage(null);

    const response = await fetch(
      `/api/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
      { method: 'POST' },
    );
    const body = (await response.json().catch(() => ({}))) as {
      revokedCount?: number;
      message?: string;
    };
    if (!response.ok) {
      setErrorMessage(body.message ?? 'Failed to revoke sessions.');
      return;
    }

    setStatusMessage(`Revoked ${body.revokedCount ?? 0} active session(s).`);
  }

  return (
    <div className="space-y-8">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {errorMessage}
        </div>
      )}
      {statusMessage && (
        <div
          role="status"
          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white">Provision Operator Account</h2>
        <form onSubmit={handleCreateUser} className="mt-4 grid gap-4 md:grid-cols-5">
          <div>
            <label htmlFor="create-email" className="block text-xs text-slate-400">
              Email
            </label>
            <input
              id="create-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ops@cilqe.local"
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="create-name" className="block text-xs text-slate-400">
              Display Name
            </label>
            <input
              id="create-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Jane Operator"
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="create-password" className="block text-xs text-slate-400">
              Password (min 8)
            </label>
            <input
              id="create-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
          </div>

          <div>
            <label htmlFor="create-role" className="block text-xs text-slate-400">
              Role
            </label>
            <select
              id="create-role"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as Role)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="create-slack" className="block text-xs text-slate-400">
              Slack User ID (optional)
            </label>
            <input
              id="create-slack"
              type="text"
              value={slackUserId}
              onChange={(e) => setSlackUserId(e.target.value)}
              placeholder="U0123ABC"
              className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
            />
          </div>

          <div className="md:col-span-5 flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white">Operator Directory</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Role &amp; Status</th>
                <th className="py-2 pr-4">Slack Link</th>
                <th className="py-2">Session Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((user) => {
                const isSelf = user.id === currentUserId;
                return (
                  <tr key={user.id} data-testid={`user-row-${user.email}`}>
                    <td className="py-3 pr-4 align-top">
                      <div className="font-medium text-white">{user.displayName}</div>
                      <div className="text-xs text-slate-400">{user.email}</div>
                      <div className="mt-1 text-xs">
                        <span
                          className={
                            user.isActive
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          {user.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 pr-4 align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Role for ${user.email}`}
                          value={roleDrafts[user.id] ?? 'viewer'}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [user.id]: e.target.value as Role,
                            }))
                          }
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>

                        <label className="flex items-center gap-1.5 text-xs text-slate-300">
                          <input
                            type="checkbox"
                            aria-label={`Active for ${user.email}`}
                            disabled={isSelf}
                            checked={activeDrafts[user.id] ?? true}
                            onChange={(e) =>
                              setActiveDrafts((prev) => ({
                                ...prev,
                                [user.id]: e.target.checked,
                              }))
                            }
                          />
                          Active
                        </label>

                        <button
                          type="button"
                          onClick={() => handleSaveRoles(user.id)}
                          className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-700"
                        >
                          Save Role
                        </button>
                      </div>
                    </td>

                    <td className="py-3 pr-4 align-top">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          aria-label={`Slack ID for ${user.email}`}
                          value={slackDrafts[user.id] ?? ''}
                          onChange={(e) =>
                            setSlackDrafts((prev) => ({
                              ...prev,
                              [user.id]: e.target.value,
                            }))
                          }
                          placeholder="Unlinked"
                          className="w-36 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveSlackLink(user.id)}
                          className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-100 hover:bg-slate-700"
                        >
                          Save Slack
                        </button>
                      </div>
                    </td>

                    <td className="py-3 align-top">
                      <button
                        type="button"
                        onClick={() => handleRevokeSessions(user.id)}
                        className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                      >
                        Revoke Sessions
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
