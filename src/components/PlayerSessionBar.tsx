import { useState } from 'react';
import { Check, Gamepad2, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';


function PlayerAvatar({ name }: { name: string }) {
  return <span className="playerHead" aria-hidden="true"><i/></span>
}

export function PlayerSessionBar() {
  const {
    user,
    profile,
    guestMcUsername,
    guestPlatform,
    setGuestPlayer,
    saveProfilePreferences,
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
      <button className="playerBtn" onClick={openEditor}>
        <PlayerAvatar name={activeName}/>
        <span><b>{activeName || 'Guest'}</b><small>{activeName?(activePlatform==='bedrock'?'Bedrock':'Java')+' · Switch player':'Enter username'}</small></span>
      </button>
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
