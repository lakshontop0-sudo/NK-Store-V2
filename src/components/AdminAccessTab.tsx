import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import type { AdminRole } from '../types/store.ts';

export interface StaffAccount {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  createdBy: string;
  lastLoginAt?: string;
  isEnvAccount?: boolean;
}

interface Props {
  token: string;
  currentStaff: StaffAccount;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  onSessionExpired: () => void;
}

const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin (Full Access)',
  india_owner: 'India Owner (IN only)',
  pakistan_owner: 'Pakistan Owner (PK only)',
};

function generateStrongPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const buf = new Uint32Array(14);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}

export function AdminAccessTab({ token, currentStaff, notify, onSessionExpired }: Props) {
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AdminRole>('india_owner');
  const [submitting, setSubmitting] = useState(false);

  // One-time credential card shown only right after creation or password reset
  const [createdSlip, setCreatedSlip] = useState<{
    username: string;
    password: string;
    role: AdminRole;
    label: string;
  } | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Inline password reset state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const loadAccounts = useCallback(async () => {
    if (currentStaff.role !== 'super_admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const resp = await fetch('/api/admin/staff', { headers: { Authorization: `Bearer ${token}` } });
      if (resp.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not load staff accounts.');
      setAccounts(Array.isArray(data.staff) ? (data.staff as StaffAccount[]) : []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load staff list.', 'error');
    } finally {
      setLoading(false);
    }
  }, [currentStaff.role, token, notify, onSessionExpired]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  if (currentStaff.role !== 'super_admin') {
    return (
      <div className="border border-white/10 bg-[#121319] p-6 text-sm text-[#9e9a92]">
        Only a <strong className="text-[#f5f3ee]">Super Admin</strong> can create, modify, or revoke Admin Panel logins.
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const resp = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          username: username.trim().toLowerCase(),
          displayName: displayName.trim(),
          password,
          role,
        }),
      });
      if (resp.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not create staff access.');
      setCreatedSlip({
        username: data.staff.username,
        password,
        role: data.staff.role,
        label: 'New staff login created',
      });
      setCopiedSlip(false);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setShowPassword(false);
      notify(`Created Admin Panel login for @${data.staff.username}.`, 'success');
      await loadAccounts();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Creation failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (
    targetId: string,
    patch: { active?: boolean; role?: AdminRole; newPassword?: string },
    successMsg: string,
    usernameForSlip?: string
  ) => {
    try {
      const resp = await fetch(`/api/admin/staff/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (resp.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Update failed.');
      if (patch.newPassword && usernameForSlip) {
        setCreatedSlip({
          username: usernameForSlip,
          password: patch.newPassword,
          role: data.staff.role,
          label: 'Password reset complete (old sessions signed out)',
        });
        setCopiedSlip(false);
        setResetTargetId(null);
        setResetPassword('');
      }
      notify(successMsg, 'success');
      await loadAccounts();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleDelete = async (target: StaffAccount) => {
    try {
      const resp = await fetch(`/api/admin/staff/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 401) {
        onSessionExpired();
        return;
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not delete staff access.');
      notify(`Removed Admin Panel access for @${target.username}.`, 'info');
      await loadAccounts();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const copySlip = async () => {
    if (!createdSlip) return;
    const text = `NK STORE Admin Panel Login\nUsername: ${createdSlip.username}\nPassword: ${createdSlip.password}\nRole: ${ROLE_LABELS[createdSlip.role]}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSlip(true);
      notify('Staff login credentials copied.', 'success');
    } catch {
      notify('Select and copy the credentials shown on screen.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-[#d9a94e]/25 bg-[#121319] p-4 text-xs leading-relaxed text-[#c7c3ba]">
        <p className="font-semibold text-[#ecc472] flex items-center gap-2">
          <Shield className="h-4 w-4" />
          Admin Panel Access Control
        </p>
        <p className="mt-1">
          Create dedicated username & password logins for new staff members. Passwords are stored securely hashed and cannot be viewed again after creation. Disabling an account or resetting its password signs that staff member out immediately.
        </p>
      </div>

      {createdSlip && (
        <div className="border border-emerald-500/45 bg-emerald-500/10 p-5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-emerald-300">{createdSlip.label}</p>
              <p className="mt-1 text-[#d8d4cb]">
                Copy and share these credentials privately with your staff member. This card is only shown once.
              </p>
              <div className="mt-3 space-y-1 font-mono text-[#f5f3ee] bg-[#0b0c10] border border-emerald-500/30 p-3">
                <p>Username: <span className="text-[#ecc472]">{createdSlip.username}</span></p>
                <p>Password: <span className="text-[#ecc472]">{createdSlip.password}</span></p>
                <p>Role: <span className="text-[#b4b0a7]">{ROLE_LABELS[createdSlip.role]}</span></p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void copySlip()}
                className="inline-flex h-9 items-center gap-1.5 bg-emerald-600 px-3.5 font-semibold text-white hover:bg-emerald-500"
              >
                {copiedSlip ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedSlip ? 'Copied' : 'Copy Login'}
              </button>
              <button
                type="button"
                onClick={() => setCreatedSlip(null)}
                className="h-9 border border-white/20 px-3 text-[#d8d4cb] hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Create New Staff Access Form */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="lg:col-span-5 space-y-3.5 border border-white/10 bg-[#121319] p-5 h-fit"
        >
          <h3 className="font-[var(--font-display)] text-base font-bold text-[#f5f3ee]">
            Create New Staff Access
          </h3>

          <div>
            <label className="mb-1 block text-xs text-[#b4b0a7]">Staff Display Name</label>
            <input
              required
              minLength={2}
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Rohan (India Mod)"
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#b4b0a7]">Login Username</label>
            <input
              required
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
              placeholder="e.g. rohan_in"
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#7e7a72]">3–32 chars: lowercase letters, numbers, ., _, -</p>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-[#b4b0a7]">Login Password</label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateStrongPassword());
                  setShowPassword(true);
                }}
                className="text-[11px] font-medium text-[#ecc472] hover:underline"
              >
                Generate strong password
              </button>
            </div>
            <div className="flex border border-white/15 bg-[#0e0f13] focus-within:border-[#d9a94e]">
              <input
                required
                minLength={8}
                maxLength={128}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="h-10 flex-1 bg-transparent px-3 font-mono text-xs text-[#f5f3ee] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="flex w-10 items-center justify-center text-[#9e9a92] hover:text-[#f5f3ee]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#b4b0a7]">Access Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            >
              <option value="india_owner">India Owner (IN only)</option>
              <option value="pakistan_owner">Pakistan Owner (PK only)</option>
              <option value="super_admin">Super Admin (Full Access)</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#d9a94e] text-xs font-bold uppercase tracking-wider text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {submitting ? 'Creating...' : 'Grant Admin Access'}
          </button>
        </form>

        {/* Active Staff Logins List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-[var(--font-display)] text-base font-bold text-[#f5f3ee]">
              Authorized Staff Logins ({accounts.length})
            </h3>
            <button
              type="button"
              onClick={() => void loadAccounts()}
              className="inline-flex h-8 items-center gap-1.5 border border-white/15 px-3 text-xs text-[#d8d4cb] hover:text-[#f5f3ee]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div key={i} className="h-24 border border-white/10 nk-skeleton" />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {accounts.map((acc) => {
                const isSelf = acc.id === currentStaff.id;
                const isResetting = resetTargetId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className={`border p-4 text-xs ${
                      acc.active ? 'border-white/10 bg-[#121319]' : 'border-rose-500/25 bg-[#161013]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#f5f3ee]">{acc.displayName}</span>
                          <span className="font-mono text-[#ecc472]">@{acc.username}</span>
                          {isSelf && (
                            <span className="border border-[#d9a94e]/40 bg-[#d9a94e]/10 px-1.5 py-0.5 text-[10px] uppercase text-[#ecc472]">
                              You
                            </span>
                          )}
                          {acc.isEnvAccount && (
                            <span className="border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-[10px] uppercase text-sky-300">
                              Env Override
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 text-[10px] uppercase ${
                              acc.active
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {acc.active ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="mt-1 text-[#b4b0a7]">{ROLE_LABELS[acc.role]}</p>
                        <p className="mt-1 text-[11px] text-[#7e7a72]">
                          Added by {acc.createdBy}
                          {acc.lastLoginAt
                            ? ` · Last login: ${new Date(acc.lastLoginAt).toLocaleString('en-IN')}`
                            : ' · Never logged in'}
                        </p>
                      </div>

                      {!acc.isEnvAccount && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Change role for ${acc.username}`}
                            value={acc.role}
                            onChange={(e) =>
                              void handleUpdate(
                                acc.id,
                                { role: e.target.value as AdminRole },
                                `Updated role for @${acc.username}.`
                              )
                            }
                            className="h-8 border border-white/15 bg-[#0e0f13] px-2 text-[11px] text-[#f5f3ee]"
                          >
                            <option value="india_owner">India Owner</option>
                            <option value="pakistan_owner">Pakistan Owner</option>
                            <option value="super_admin">Super Admin</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetId(isResetting ? null : acc.id);
                              setResetPassword('');
                            }}
                            title="Reset password"
                            className="inline-flex h-8 items-center gap-1 border border-[#d9a94e]/40 px-2.5 text-[11px] text-[#ecc472] hover:bg-[#d9a94e]/10"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdate(
                                acc.id,
                                { active: !acc.active },
                                `${acc.active ? 'Disabled' : 'Re-enabled'} @${acc.username}.`
                              )
                            }
                            className={`inline-flex h-8 items-center gap-1 border px-2.5 text-[11px] ${
                              acc.active
                                ? 'border-amber-500/40 text-amber-300 hover:bg-amber-500/10'
                                : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'
                            }`}
                          >
                            {acc.active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                            {acc.active ? 'Disable' : 'Enable'}
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(acc)}
                              aria-label={`Delete ${acc.username}`}
                              className="inline-flex h-8 items-center justify-center border border-rose-500/40 px-2 text-rose-400 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isResetting && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleUpdate(
                            acc.id,
                            { newPassword: resetPassword },
                            `Password reset for @${acc.username}.`,
                            acc.username
                          );
                        }}
                        className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-3"
                      >
                        <input
                          required
                          minLength={8}
                          maxLength={128}
                          type="text"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          placeholder="New password (min 8 chars)"
                          className="h-8 flex-1 min-w-[180px] border border-white/15 bg-[#0e0f13] px-2.5 font-mono text-xs text-[#f5f3ee]"
                        />
                        <button
                          type="button"
                          onClick={() => setResetPassword(generateStrongPassword())}
                          className="h-8 border border-white/15 px-2.5 text-[11px] text-[#ecc472]"
                        >
                          Generate
                        </button>
                        <button
                          type="submit"
                          className="h-8 bg-[#d9a94e] px-3 text-[11px] font-bold text-[#08080a]"
                        >
                          Save Password
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
