import { useEffect, useState } from 'react';
import { LogOut, KeyRound, Coins, Gem } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { PlatformType, RegionCode } from '../types/store.ts';

export function AccountPage() {
  const {
    user,
    profile,
    adminRole,
    openAuthModal,
    logout,
    requestPasswordReset,
    saveProfilePreferences,
    navigate,
    notify,
  } = useStore();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [mcUsername, setMcUsername] = useState(profile?.minecraftUsername || '');
  const [platform, setPlatform] = useState<PlatformType>(profile?.platform || 'java');
  const [region, setRegion] = useState<RegionCode>(profile?.region || 'IN');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setMcUsername(profile.minecraftUsername || '');
      setPlatform(profile.platform || 'java');
      setRegion(profile.region || 'IN');
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">My Account</h1>
        <p className="mt-2 text-sm text-[#9e9a92]">
          Register or sign in to link your Minecraft username, view Coins and Shards balances, and manage orders.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="mt-6 h-11 bg-[#d9a94e] px-7 text-sm font-semibold text-[#08080a]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMc = mcUsername.trim();
    if (trimmedMc && !/^[a-zA-Z0-9_. ]{3,16}$/.test(trimmedMc)) {
      notify('Minecraft username must be 3–16 valid characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveProfilePreferences({
        displayName: displayName.trim() || 'Player',
        minecraftUsername: trimmedMc,
        platform,
        region,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">Player Account</p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">
            {profile?.displayName || user.displayName || 'NK SMP Player'}
          </h1>
          <p className="mt-1 text-xs text-[#9e9a92]">
            {user.email} {adminRole ? `· Role: ${adminRole.replace('_', ' ')}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {adminRole && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="h-10 bg-[#d9a94e] px-4 text-xs font-semibold text-[#08080a]"
            >
              Open Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex h-10 items-center gap-1.5 border border-white/15 px-4 text-xs text-[#f5f3ee] hover:border-rose-400 hover:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Balances */}
      <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="border border-white/10 bg-[#14151b] p-6">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#9e9a92]">
            <Coins className="h-4 w-4 text-[#d9a94e]" />
            Coins Balance
          </div>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#ecc472]">
            {(profile?.coinsBalance || 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#7e7a72]">Separate currency from Shards & in-game Money.</p>
        </div>
        <div className="border border-white/10 bg-[#14151b] p-6">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-[#9e9a92]">
            <Gem className="h-4 w-4 text-[#d9a94e]" />
            Shards Balance
          </div>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#f5f3ee]">
            {(profile?.shardsBalance || 0).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#7e7a72]">Spendable on eligible cosmetics and rewards.</p>
        </div>
      </div>

      {/* Profile Settings */}
      <form onSubmit={handleSave} className="mt-8 border border-white/10 bg-[#121319] p-6 sm:p-8 space-y-5">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">
          Linked Minecraft Profile
        </h2>
        <p className="text-xs text-[#9e9a92]">
          Never enter your Minecraft server password. NK STORE only stores your in-game username and edition for delivery.
        </p>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Minecraft Username</label>
            <input
              type="text"
              value={mcUsername}
              onChange={(e) => setMcUsername(e.target.value)}
              placeholder="e.g. PlayerName"
              className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Edition / Platform</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as PlatformType)}
              className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            >
              <option value="java">Java Edition</option>
              <option value="bedrock">Bedrock Edition</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Preferred Region</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as RegionCode)}
              className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            >
              <option value="IN">India (INR)</option>
              <option value="PK">Pakistan (PKR)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-11 bg-[#d9a94e] px-6 text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>

          <button
            type="button"
            onClick={() => user.email && void requestPasswordReset(user.email)}
            className="inline-flex h-11 items-center gap-1.5 border border-white/15 px-4 text-xs text-[#b4b0a7] hover:text-[#f5f3ee]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Send Password Reset Email
          </button>
        </div>
      </form>
    </div>
  );
}
