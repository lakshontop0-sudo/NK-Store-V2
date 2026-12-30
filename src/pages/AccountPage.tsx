import { api } from '../lib/phase2Api.ts';
import { useEffect, useState } from 'react';
import { LogOut, KeyRound, Coins, Gem } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GameModeSelect } from '../components/GameModeSelect.tsx';
import type { GameMode, PlatformType, RegionCode } from '../types/store.ts';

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
  const [gameMode,setGameMode]=useState<GameMode|''>(profile?.gameMode||'');
  const [region, setRegion] = useState<RegionCode>(profile?.region || 'IN');
  const [saving, setSaving] = useState(false);
  const [currentPassword,setCurrentPassword]=useState(''),[newPassword,setNewPassword]=useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setMcUsername(profile.minecraftUsername || '');
      setPlatform(profile.platform || 'java');
      setRegion(profile.region || 'IN');
      setGameMode(profile.gameMode || '');
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">My Account</h1>
        <p className="mt-2 text-sm text-[#9e9a92]">
          Register or sign in to save your Minecraft username and manage orders.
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
        ...(gameMode?{gameMode}:{}),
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

      <p className="mt-6 text-sm text-[#9e9a92]">In-game balances are not synced yet. Check your coins and shards on NK SMP.</p>

      {/* Profile Settings */}
      <form onSubmit={handleSave} className="mt-8 border border-white/10 bg-[#121319] p-6 sm:p-8 space-y-5">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">
          Minecraft Delivery Profile (unverified)
        </h2>
        <p className="text-xs text-[#9e9a92]">
          Never enter your Minecraft server password. NK STORE stores your in-game username, edition and preferred game mode for delivery.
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
          <GameModeSelect value={gameMode} onChange={setGameMode} label="Preferred game mode"/>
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


        </div>
      </form>
      <form className="mt-5 space-y-3 border border-white/10 bg-[#121319] p-5" onSubmit={async e=>{e.preventDefault();try{await api('/player/password','POST',{currentPassword,newPassword});setCurrentPassword('');setNewPassword('');notify('Password updated.','success');}catch(e){notify((e as Error).message,'error');}}}>
        <h2 className="font-semibold">Change password</h2>
        <input type="password" required placeholder="Current password" autoComplete="current-password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} className="w-full border border-white/15 bg-[#0e0f13] p-3"/>
        <input type="password" required minLength={12} maxLength={128} placeholder="New password (12+ characters)" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} className="w-full border border-white/15 bg-[#0e0f13] p-3"/>
        <button className="bg-[#d9a94e] px-4 py-2 text-[#08080a] font-semibold">Update password</button>
      </form>
    </div>
  );
}
