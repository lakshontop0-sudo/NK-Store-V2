import { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Globe,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { AppView } from '../types/store.ts';

const PRIMARY_NAV: { id: AppView; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'ranks', label: 'Ranks' },
  { id: 'kits', label: 'Kits' },
  { id: 'keys', label: 'Keys' },
  { id: 'offers', label: 'Offers' },
];

const MORE_NAV: { id: AppView; label: string }[] = [
  { id: 'shards', label: 'Shards' },
  { id: 'coins', label: 'Coins' },
  { id: 'money', label: 'Money' },
  { id: 'orders', label: 'My Orders' },
  { id: 'account', label: 'My Account' },
  { id: 'support', label: 'Support' },
  { id: 'admin', label: 'Admin Panel' },
];

const ALL_MOBILE_NAV: { id: AppView; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'ranks', label: 'Ranks' },
  { id: 'kits', label: 'Kits' },
  { id: 'keys', label: 'Keys' },
  { id: 'shards', label: 'Shards' },
  { id: 'coins', label: 'Coins' },
  { id: 'money', label: 'Money' },
  { id: 'offers', label: 'Offers' },
  { id: 'orders', label: 'My Orders' },
  { id: 'account', label: 'My Account' },
  { id: 'support', label: 'Support' },
  { id: 'admin', label: 'Admin Panel' },
];

export function Navbar() {
  const {
    view,
    navigate,
    region,
    setRegion,
    cartCount,
    setCartOpen,
    user,
    adminRole,
    openAuthModal,
    searchQuery,
    setSearchQuery,
  } = useStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNav = (id: AppView) => {
    navigate(id);
    setMenuOpen(false);
    setMoreOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate('ranks');
    }
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#d9a94e]/15 bg-[#08080a]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-[var(--font-display)] text-lg font-bold tracking-[0.12em] text-[#f5f3ee] hover:text-[#ecc472] transition-colors whitespace-nowrap shrink-0"
        >
          NK STORE
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#b4b0a7]" aria-label="Primary navigation">
          {PRIMARY_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                view === item.id ? 'text-[#ecc472]' : 'hover:text-[#f5f3ee]'
              }`}
            >
              {item.label}
              {view === item.id && (
                <span className="absolute inset-x-0 -bottom-1 h-[2px] bg-[#d9a94e]" />
              )}
            </button>
          ))}

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 py-1 whitespace-nowrap shrink-0 transition-colors ${
                MORE_NAV.some((m) => m.id === view) ? 'text-[#ecc472]' : 'hover:text-[#f5f3ee]'
              }`}
            >
              More
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {moreOpen && (
              <div className="absolute left-0 top-full mt-3 w-48 border border-[#d9a94e]/25 bg-[#121319] py-2 shadow-2xl">
                {MORE_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`block w-full px-4 py-2.5 text-left text-sm transition-colors ${
                      view === item.id
                        ? 'bg-[#d9a94e]/15 text-[#ecc472]'
                        : 'text-[#d8d4cb] hover:bg-white/5 hover:text-[#f5f3ee]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Compact action utilities */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search store"
            className="flex h-10 w-10 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee] transition-colors"
          >
            <Search className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setRegion(region === 'IN' ? 'PK' : 'IN')}
            aria-label="Switch payment region"
            title="Switch India (INR) / Pakistan (PKR)"
            className="hidden sm:inline-flex h-10 items-center gap-1.5 border border-white/10 bg-[#14151b] px-3 text-xs font-medium text-[#f5f3ee] hover:border-[#d9a94e]/45 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5 text-[#d9a94e]" />
            <span>{region === 'IN' ? 'IN · INR' : 'PK · PKR'}</span>
          </button>

          {adminRole && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`hidden md:inline-flex h-10 items-center gap-1.5 border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                view === 'admin'
                  ? 'border-[#d9a94e] bg-[#d9a94e]/15 text-[#ecc472]'
                  : 'border-[#d9a94e]/35 text-[#d9a94e] hover:bg-[#d9a94e]/10'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </button>
          )}

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open shopping cart (${cartCount} items)`}
            className="relative flex h-10 items-center gap-1.5 border border-white/10 bg-[#14151b] px-3 text-xs font-medium text-[#f5f3ee] hover:border-[#d9a94e]/50 transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="h-4 w-4 text-[#d9a94e]" />
            <span className="tabular-nums">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => (user ? handleNav('account') : openAuthModal())}
            className="hidden sm:inline-flex h-10 items-center gap-1.5 bg-[#d9a94e] px-4 text-xs font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors whitespace-nowrap shrink-0"
          >
            <User className="h-3.5 w-3.5" />
            <span>{user ? 'Account' : 'Sign In'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="flex h-10 w-10 items-center justify-center border border-white/10 text-[#f5f3ee] lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-white/10 bg-[#0e0f13] px-4 py-3 sm:px-6 lg:px-8">
          <form onSubmit={handleSearchSubmit} className="mx-auto flex max-w-2xl items-center gap-3">
            <Search className="h-4 w-4 text-[#d9a94e] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ranks, kits, crate keys, shards, coins, or money..."
              autoFocus
              className="w-full bg-transparent text-sm text-[#f5f3ee] placeholder:text-[#7e7a72] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#b4b0a7] hover:text-[#f5f3ee]"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              className="bg-[#d9a94e] px-4 py-1.5 text-xs font-semibold text-[#08080a] whitespace-nowrap shrink-0"
            >
              Search
            </button>
          </form>
        </div>
      )}

      {/* Responsive Mobile Drawer */}
      {menuOpen && (
        <div className="border-t border-[#d9a94e]/20 bg-[#0e0f13] px-4 py-4 lg:hidden">
          <div className="mb-3 flex items-center justify-between gap-2 pb-3 border-b border-white/10">
            <button
              type="button"
              onClick={() => setRegion(region === 'IN' ? 'PK' : 'IN')}
              className="flex h-11 flex-1 items-center justify-center gap-2 border border-white/15 bg-[#14151b] text-xs font-medium text-[#f5f3ee]"
            >
              <Globe className="h-4 w-4 text-[#d9a94e]" />
              {region === 'IN' ? 'Region: India (INR)' : 'Region: Pakistan (PKR)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                if (user) navigate('account');
                else openAuthModal();
              }}
              className="flex h-11 flex-1 items-center justify-center gap-2 bg-[#d9a94e] text-xs font-semibold text-[#08080a]"
            >
              <User className="h-4 w-4" />
              {user ? 'My Account' : 'Sign In'}
            </button>
          </div>

          <nav className="grid grid-cols-2 gap-1" aria-label="Mobile navigation">
            {ALL_MOBILE_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex h-11 items-center px-3 text-sm font-medium transition-colors ${
                  view === item.id
                    ? 'bg-[#d9a94e]/15 text-[#ecc472]'
                    : 'text-[#d8d4cb] hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
