import { useState } from 'react';
import { Check, Gamepad2, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { formatMoney } from '../types/store.ts';

function PlayerAvatar({ name }: { name: string }) {
  const initial = (name || 'G').trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#d9a94e]/45 bg-[#1b1915] font-[var(--font-display)] text-base font-bold text-[#ecc472]"
    >
      {initial}
    </span>
  );
}

export function PlayerSessionBar() {
  const {
    user,
    profile,
    guestMcUsername,
    guestPlatform,
    setGuestPlayer,
    saveProfilePreferences,
    cartCount,
    finalRegional,
    region,
    setCartOpen,
    notify,
  } = useStore();

  const [modalOpen, setModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [bedrockToggle, setBedrockToggle] = useState(false);
  const [error, setError] = useState('');

  const activeName = (user ? profile?.minecraftUsername : guestMcUsername) || guestMcUsername || '';
  const activePlatform = user ? profile?.platform || guestPlatform : guestPlatform;

  const openEditor = () => {
    setNameInput(activeName);
    setBedrockToggle(activePlatform === 'bedrock');
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!/^[a-zA-Z0-9_.]{3,16}$/.test(cleaned)) {
      setError('Usernames cannot contain spaces (3–16 letters, numbers, _ or .).');
      return;
    }
    const platform = bedrockToggle ? 'bedrock' : 'java';
    setGuestPlayer(cleaned, platform);
    if (user) {
      await saveProfilePreferences({ minecraftUsername: cleaned, platform });
    } else {
      notify(`Shopping as ${cleaned} (${platform === 'bedrock' ? 'Bedrock' : 'Java'}).`, 'success');
    }
    setModalOpen(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#d9a94e]/25 bg-[#111218]/90 px-4 py-3 backdrop-blur-sm">
        <button
          type="button"
          onClick={openEditor}
          className="flex min-w-0 items-center gap-3 text-left group"
        >
          <PlayerAvatar name={activeName || 'G'} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#f5f3ee] group-hover:text-[#ecc472] transition-colors">
              {activeName ? activeName : 'Guest'}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#d9a94e]">
              {activeName ? `${activePlatform === 'bedrock' ? 'Bedrock' : 'Java'} · Tap to switch` : 'Click to enter username'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="flex items-center gap-2.5 border border-white/10 bg-[#181922] px-3.5 py-2 text-right hover:border-[#d9a94e]/50 transition-colors"
        >
          <ShoppingBag className="h-4 w-4 text-[#d9a94e]" />
          <div>
            <p className="text-xs font-semibold text-[#f5f3ee] leading-tight">
              {activeName ? `${activeName}'s Cart` : 'Your Cart'}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#ecc472]">
              {cartCount} {cartCount === 1 ? 'item' : 'items'} · {formatMoney(finalRegional, region)}
            </p>
          </div>
        </button>
      </div>

      {/* Username Entry Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Enter Minecraft username"
        >
          <form
            onSubmit={(e) => void handleSave(e)}
            className="relative w-full max-w-md border border-[#d9a94e]/35 bg-[#121319] p-6 sm:p-7 animate-nk-fade-up"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close username dialog"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5 text-[#d9a94e] mb-2">
              <Gamepad2 className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.16em]">NK SMP Player</span>
            </div>
            <h2 className="font-[var(--font-display)] text-xl font-bold text-[#f5f3ee]">
              Enter your username to continue
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#9e9a92]">
              Usernames cannot contain spaces. Never enter your Minecraft server password.
            </p>

            <div className="mt-5 flex items-center gap-3 border border-white/15 bg-[#0e0f13] px-3 py-2 focus-within:border-[#d9a94e]">
              <User className="h-4 w-4 text-[#d9a94e] shrink-0" />
              <input
                type="text"
                autoFocus
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value.replace(/\s+/g, ''))}
                placeholder="YourMinecraftName"
                maxLength={16}
                className="w-full bg-transparent text-sm text-[#f5f3ee] placeholder:text-[#7e7a72] focus:outline-none"
              />
            </div>

            {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 bg-[#d9a94e] text-sm font-bold uppercase tracking-wider text-[#08080a] hover:bg-[#ecc472] transition-colors"
            >
              <Check className="h-4 w-4" />
              Continue
            </button>

            <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-xs">
              <span className="font-medium text-[#d8d4cb]">Bedrock user?</span>
              <button
                type="button"
                onClick={() => setBedrockToggle((v) => !v)}
                className={`h-8 px-4 font-semibold transition-colors ${
                  bedrockToggle ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {bedrockToggle ? 'Yes (Bedrock)' : 'No (Java)'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
