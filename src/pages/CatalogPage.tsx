import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { convertInrToRegional, formatMoney, getEffectiveInr, type ProductCategory } from '../types/store.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { PlayerSessionBar } from '../components/PlayerSessionBar.tsx';
import { CategorySelector } from '../components/CategorySelector.tsx';

interface Props {
  category: ProductCategory | 'offers';
}

const CATEGORY_COPY: Record<ProductCategory | 'offers', { title: string; subtitle: string }> = {
  ranks: {
    title: 'Server Ranks',
    subtitle: 'Unlock armoured tiers on NK SMP. Higher ranks include benefits of lower tiers. Coins & Shards rewards are per rank grant (not cumulative). Proposed prices editable by Super Admin.',
  },
  kits: {
    title: 'Supply Kits',
    subtitle: 'Official PARROT, CRYPTIC, COCONUT, and CRAB kits. Item lists and enchantments are configurable by administrators.',
  },
  keys: {
    title: 'Crate Keys',
    subtitle: 'Choose between Matrix, Special, and Cherry crate key categories in single or bulk bundles.',
  },
  shards: {
    title: 'Shards',
    subtitle: 'Separate NK SMP currency spent on eligible cosmetics and rewards. Additional bundles can be created by administrators.',
  },
  coins: {
    title: 'Coins',
    subtitle: 'Standalone Coins currency category with starter packages editable in the Admin Console.',
  },
  money: {
    title: 'In-Game Money',
    subtitle: 'NK SMP economy packages — distinct from Coins and Shards.',
  },
  offers: {
    title: 'Active Offers & Coupons',
    subtitle: 'Apply eligible coupon codes during cart or checkout. All coupons are validated against region and minimum order requirements.',
  },
};

export function CatalogPage({ category }: Props) {
  const { products, coupons, catalogLoading, searchQuery, setSearchQuery, region, pkrRate, navigate, notify } = useStore();
  const [keyFilter, setKeyFilter] = useState<'ALL' | 'Matrix' | 'Special' | 'Cherry'>('ALL');
  const [showAllSearch, setShowAllSearch] = useState(false);

  useEffect(() => {
    setShowAllSearch(false);
    setKeyFilter('ALL');
  }, [category]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.active)
      .filter((p) => {
        if (q && showAllSearch) return true;
        if (category === 'offers') return (p.discountPercent || 0) > 0;
        return p.category === category;
      })
      .filter((p) => {
        if (category === 'keys' && keyFilter !== 'ALL' && !(q && showAllSearch)) {
          return (p.subcategory || '').toLowerCase() === keyFilter.toLowerCase();
        }
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.subcategory || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [products, category, keyFilter, searchQuery, showAllSearch]);

  const copy = CATEGORY_COPY[category];
  const activeCoupons = coupons.filter((c) => c.active);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Quick Player Session & Category Switcher */}
      <div className="mb-8 space-y-3">
        <PlayerSessionBar />
        <CategorySelector />
      </div>

      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">NK STORE Catalogue</p>
        <h1 className="mt-1 font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-[#f5f3ee]">
          {copy.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9e9a92]">
          {copy.subtitle}
        </p>

        {/* Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          {category === 'keys' && (
            <div className="inline-flex flex-wrap gap-1 border border-white/10 bg-[#121319] p-1">
              {(['ALL', 'Matrix', 'Special', 'Cherry'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setKeyFilter(tab)}
                  className={`px-4 py-2 text-xs font-medium transition-colors ${
                    keyFilter === tab
                      ? 'bg-[#d9a94e] text-[#08080a]'
                      : 'text-[#b4b0a7] hover:text-[#f5f3ee]'
                  }`}
                >
                  {tab === 'ALL' ? 'All Keys' : tab}
                </button>
              ))}
            </div>
          )}

          {searchQuery && (
            <div className="flex items-center gap-3 text-xs text-[#b4b0a7]">
              <span>Filtering by: <strong className="text-[#ecc472]">"{searchQuery}"</strong></span>
              <button
                type="button"
                onClick={() => setShowAllSearch((v) => !v)}
                className="underline hover:text-[#f5f3ee]"
              >
                {showAllSearch ? `Only ${category}` : 'Search all categories'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setShowAllSearch(false);
                }}
                className="text-rose-400 hover:underline"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Coupons Section on Offers page */}
      {category === 'offers' && (
        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {activeCoupons.map((coupon) => (
            <div key={coupon.id} className="flex flex-col border border-[#d9a94e]/25 bg-[#14151b] p-6">
              <p className="text-xs uppercase tracking-wider text-[#d9a94e]">
                {coupon.discountType === 'percent' ? `${coupon.discountValue}% Off` : `₹${coupon.discountValue} Off`} · {coupon.regionRestriction === 'ALL' ? 'IN & PK' : coupon.regionRestriction}
              </p>
              <h2 className="mt-2 font-[var(--font-display)] text-lg font-bold text-[#f5f3ee]">
                {coupon.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#9e9a92]">
                {coupon.description || 'Eligible discount code verified at checkout.'}
              </p>
              <p className="mt-3 text-xs text-[#b4b0a7]">
                Min order: ₹{coupon.minOrderInr || 0} {coupon.expiresAt ? `· Valid until ${coupon.expiresAt}` : ''}
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(coupon.code);
                    notify(`Copied code ${coupon.code}`, 'success');
                  } catch {
                    notify(`Code: ${coupon.code}`, 'info');
                  }
                }}
                className="mt-5 h-10 w-full border border-[#d9a94e]/45 bg-[#0e0f13] font-mono text-xs font-semibold text-[#ecc472] hover:bg-[#d9a94e] hover:text-[#08080a] transition-colors"
              >
                Copy {coupon.code}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Product Grid */}
      {catalogLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 border border-white/10 nk-skeleton" />
          ))}
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="mt-10 border border-white/10 bg-[#14151b] p-12 text-center">
          <p className="text-base font-medium text-[#f5f3ee]">
            {category === 'offers' ? 'No discounted items right now — check the coupon codes above.' : 'No matching products found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              navigate('ranks');
            }}
            className="mt-4 bg-[#d9a94e] px-5 py-2.5 text-xs font-semibold text-[#08080a]"
          >
            Browse Ranks
          </button>
        </div>
      )}

      {/* Full Rank Comparison on Ranks page */}
      {category === 'ranks' && !searchQuery && (
        <section className="mt-14 border-t border-white/10 pt-10">
          <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">
            Full Rank Comparison
          </h2>
          <p className="mt-1 text-xs text-[#9e9a92]">
            Chat-colour access is not granted automatically. Rewards listed are per rank purchased.
          </p>
          <div className="mt-6 overflow-x-auto border border-white/10 bg-[#121319]">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-[#9e9a92]">
                <tr>
                  <th className="px-4 py-3.5">Rank</th>
                  <th className="px-4 py-3.5">Armour Type</th>
                  <th className="px-4 py-3.5">Protection</th>
                  <th className="px-4 py-3.5">Duration</th>
                  <th className="px-4 py-3.5 text-right">Coins</th>
                  <th className="px-4 py-3.5 text-right">Shards</th>
                  <th className="px-4 py-3.5 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {products
                  .filter((p) => p.category === 'ranks' && p.active)
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                  .map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3.5 font-[var(--font-display)] font-semibold text-[#f5f3ee]">{r.name}</td>
                      <td className="px-4 py-3.5 text-[#c7c3ba]">{r.armourType}</td>
                      <td className="px-4 py-3.5 text-[#c7c3ba]">{r.protectionLevel}</td>
                      <td className="px-4 py-3.5 text-[#c7c3ba]">{r.durationLabel}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#ecc472]">{r.coinsReward?.toLocaleString()}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#d8d4cb]">{r.shardsReward?.toLocaleString()}</td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#f5f3ee]">
                        {formatMoney(convertInrToRegional(getEffectiveInr(r.priceInr, r.discountPercent), region, pkrRate), region)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
