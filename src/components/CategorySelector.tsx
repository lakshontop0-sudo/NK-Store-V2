import { useState } from 'react';
import {
  ChevronDown,
  Coins,
  Crown,
  Gem,
  KeyRound,
  Menu,
  Package,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { AppView } from '../types/store.ts';

interface CatItem {
  id: AppView;
  label: string;
  subtitle: string;
  icon: typeof Crown;
}

const CATEGORIES: CatItem[] = [
  { id: 'ranks', label: 'Ranks', subtitle: 'PARROT · CRYPTIC · COCONUT · CRAB · EXOTIC', icon: Crown },
  { id: 'kits', label: 'Kits', subtitle: 'PARROT · CRYPTIC · COCONUT · CRAB Kits', icon: Package },
  { id: 'keys', label: 'Keys', subtitle: 'Matrix · Special · Cherry Crates', icon: KeyRound },
  { id: 'shards', label: 'Shards', subtitle: '50 & 100 Shards packs', icon: Gem },
  { id: 'coins', label: 'Coins', subtitle: 'Standalone Coins packages', icon: Coins },
  { id: 'money', label: 'In-Game Money', subtitle: '1M · 5M · 10M Economy bundles', icon: Wallet },
  { id: 'offers', label: 'Offers & Coupons', subtitle: 'Active seasonal discounts', icon: Tag },
];

export function CategorySelector({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const { view, navigate } = useStore();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border border-[#d9a94e]/25 bg-[#121319]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-14 w-full items-center justify-between px-5 text-left transition-colors hover:bg-[#181922]"
      >
        <span className="inline-flex items-center gap-3 text-sm font-bold uppercase tracking-[0.14em] text-[#f5f3ee]">
          {open ? <X className="h-4.5 w-4.5 text-[#d9a94e]" /> : <Menu className="h-4.5 w-4.5 text-[#d9a94e]" />}
          Select a Category
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#d9a94e] transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="divide-y divide-white/5 border-t border-white/10">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = view === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  navigate(cat.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors ${
                  active ? 'bg-[#d9a94e]/15' : 'hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#d9a94e]/30 bg-[#0e0f13] text-[#ecc472]">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${active ? 'text-[#ecc472]' : 'text-[#f5f3ee]'}`}>
                    {cat.label}
                  </span>
                  <span className="block truncate text-xs text-[#9e9a92]">{cat.subtitle}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
