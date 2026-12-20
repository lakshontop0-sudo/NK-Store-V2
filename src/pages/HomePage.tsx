import { useState } from 'react';
import { ArrowRight, Check, Copy, ShieldCheck, Globe, Server, CreditCard } from 'lucide-react';
import { SERVER_INFO, STORE_IMAGES } from '../data/catalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import { convertInrToRegional, formatMoney, getEffectiveInr } from '../types/store.ts';
import { GoldenParticles } from '../components/GoldenParticles.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { StoreImage } from '../components/StoreImage.tsx';
import { PlayerSessionBar } from '../components/PlayerSessionBar.tsx';
import { CategorySelector } from '../components/CategorySelector.tsx';

export function HomePage() {
  const { products, coupons, catalogLoading, region, pkrRate, navigate, notify } = useStore();
  const [copied, setCopied] = useState(false);

  const ranks = products
    .filter((p) => p.category === 'ranks' && p.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const featuredExtras = products
    .filter((p) => p.active && p.category !== 'ranks' && p.featured)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 3);
  const activeCoupons = coupons.filter((c) => c.active).slice(0, 3);

  const copyServerIp = async () => {
    try {
      await navigator.clipboard.writeText(`${SERVER_INFO.address}:${SERVER_INFO.port}`);
      setCopied(true);
      notify('Copied nksmp.xyz:19149', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Server address: nksmp.xyz (Port 19149)', 'info');
    }
  };

  return (
    <div>
      {/* Cinematic Minecraft Fantasy Hero */}
      <section className="relative min-h-[540px] sm:min-h-[600px] flex items-center overflow-hidden bg-[#08080a]">
        <div className="absolute inset-0">
          <StoreImage
            src={STORE_IMAGES.heroCastle}
            alt="NK SMP obsidian citadel castle bathed in golden twilight"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08080a]/95 via-[#08080a]/72 to-[#08080a]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-transparent to-[#08080a]/45" />
        </div>

        <GoldenParticles count={42} />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl animate-nk-fade-up">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#ecc472]">
              Official NK SMP Store · Java & Bedrock
            </p>
            <h1 className="mt-4 font-[var(--font-display)] text-[clamp(2.25rem,5vw,3.9rem)] font-bold leading-[1.08] tracking-[0.03em] text-[#f5f3ee] text-balance">
              YOUR NEXT ERA STARTS HERE.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#d4d0c7] sm:text-lg">
              Gear up, unlock your rank, and make your mark across NK SMP.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => navigate('ranks')}
                className="inline-flex h-12 items-center gap-2 bg-[#d9a94e] px-7 text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors whitespace-nowrap"
              >
                Shop Now
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('ranks')}
                className="inline-flex h-12 items-center border border-[#d9a94e]/55 bg-[#0e0f13]/80 px-7 text-sm font-semibold text-[#f5f3ee] hover:border-[#ecc472] hover:bg-[#181922] transition-colors whitespace-nowrap"
              >
                Explore Ranks
              </button>
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-5 text-xs text-[#c7c3ba]">
              <span>Java + Bedrock Compatible</span>
              <span aria-hidden="true" className="text-[#d9a94e]">·</span>
              <span>India (INR) & Pakistan (PKR)</span>
              <span aria-hidden="true" className="text-[#d9a94e]">·</span>
              <button
                type="button"
                onClick={copyServerIp}
                className="inline-flex items-center gap-1.5 font-mono text-[#ecc472] hover:text-[#f5f3ee] transition-colors"
              >
                <span>{SERVER_INFO.address}:{SERVER_INFO.port}</span>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Player Username Strip & Select a Category Switcher */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 space-y-4">
        <PlayerSessionBar />
        <CategorySelector />
      </section>

      {/* Official Server Ranks (exact same source & prices as the Ranks page) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">Official Tiers</p>
            <h2 className="mt-1 font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#f5f3ee]">
              Server Ranks
            </h2>
          </div>
          <div className="flex flex-wrap gap-4 text-sm text-[#b4b0a7]">
            {(['ranks', 'kits', 'keys', 'shards', 'coins', 'money'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => navigate(cat)}
                className="capitalize hover:text-[#ecc472] transition-colors whitespace-nowrap"
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {catalogLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 border border-white/10 nk-skeleton" />
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {ranks.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {featuredExtras.length > 0 && (
          <div className="mt-14">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">More Ways to Gear Up</p>
                <h2 className="mt-1 font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[#f5f3ee]">
                  Popular Kits, Keys & Economy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('kits')}
                className="text-sm font-medium text-[#ecc472] hover:underline whitespace-nowrap"
              >
                View all kits & packs →
              </button>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {catalogLoading
                ? [1, 2, 3].map((i) => <div key={i} className="h-96 border border-white/10 nk-skeleton" />)
                : featuredExtras.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          </div>
        )}
      </section>

      {/* Rank Progression */}
      <section className="border-y border-white/10 bg-[#0d0e12]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">Rank Hierarchy</p>
              <h2 className="mt-1 font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#f5f3ee]">
                Rank Progression
              </h2>
              <p className="mt-2 text-sm text-[#9e9a92]">
                Higher ranks include the benefits of lower ranks. Coins & Shards are granted per purchased rank (not cumulative). Initial proposed pricing shown.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('ranks')}
              className="text-sm font-medium text-[#ecc472] hover:underline whitespace-nowrap"
            >
              Compare all ranks →
            </button>
          </div>

          <div className="mt-8 overflow-x-auto border border-white/10 bg-[#121319]">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-[#9e9a92]">
                <tr>
                  <th className="px-5 py-4 font-medium">Rank</th>
                  <th className="px-5 py-4 font-medium">Armour</th>
                  <th className="px-5 py-4 font-medium">Protection</th>
                  <th className="px-5 py-4 font-medium">Duration</th>
                  <th className="px-5 py-4 font-medium text-right">Coins</th>
                  <th className="px-5 py-4 font-medium text-right">Shards</th>
                  <th className="px-5 py-4 font-medium text-right">Price ({region === 'PK' ? 'PKR' : 'INR'})</th>
                  <th className="px-5 py-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {ranks.map((rank) => {
                  const finalPrice = convertInrToRegional(getEffectiveInr(rank.priceInr, rank.discountPercent), region, pkrRate);
                  return (
                    <tr key={rank.id} className="hover:bg-white/[0.03] transition-colors">
                      <td className="px-5 py-4 font-[var(--font-display)] font-semibold text-[#f5f3ee]">{rank.name}</td>
                      <td className="px-5 py-4 text-[#c7c3ba]">{rank.armourType}</td>
                      <td className="px-5 py-4 text-[#c7c3ba]">{rank.protectionLevel}</td>
                      <td className="px-5 py-4 text-[#c7c3ba]">{rank.durationLabel}</td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums text-[#ecc472]">{rank.coinsReward?.toLocaleString()}</td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums text-[#d8d4cb]">{rank.shardsReward?.toLocaleString()}</td>
                      <td className="px-5 py-4 text-right font-mono tabular-nums font-semibold text-[#f5f3ee]">
                        {formatMoney(finalPrice, region)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => navigate('product', { productId: rank.id })}
                          className="text-xs font-medium text-[#d9a94e] hover:text-[#ecc472] whitespace-nowrap"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Active Offers & How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-start">
          {/* Special Offers */}
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">Promotions</p>
            <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">
              Special Offers
            </h2>
            <p className="mt-2 text-sm text-[#9e9a92]">
              Example starter coupon codes configured by default. Admins can create, edit, restrict, or disable offers at any time.
            </p>
            <div className="mt-6 space-y-4">
              {activeCoupons.map((coupon) => (
                <div
                  key={coupon.id}
                  className="flex items-center justify-between gap-4 border border-white/10 bg-[#14151b] p-5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#f5f3ee]">{coupon.title}</p>
                    <p className="mt-1 text-xs text-[#9e9a92]">
                      {coupon.minOrderInr ? `Min order ₹${coupon.minOrderInr}` : 'No minimum'} · Region: {coupon.regionRestriction === 'ALL' ? 'India & Pakistan' : coupon.regionRestriction}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(coupon.code);
                        notify(`Coupon ${coupon.code} copied.`, 'success');
                      } catch {
                        notify(`Use code ${coupon.code} at checkout.`, 'info');
                      }
                    }}
                    className="shrink-0 border border-[#d9a94e]/45 bg-[#0e0f13] px-3.5 py-2 font-mono text-xs font-semibold text-[#ecc472] hover:bg-[#d9a94e] hover:text-[#08080a] transition-colors"
                  >
                    {coupon.code}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Why NK Store & How to Purchase */}
          <div className="space-y-8">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">Why NK Store</p>
              <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">
                Built for India & Pakistan Players
              </h2>
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="border border-white/10 bg-[#14151b] p-4">
                  <Globe className="h-5 w-5 text-[#d9a94e] mb-2.5" />
                  <h3 className="text-sm font-semibold text-[#f5f3ee]">Regional Checkout</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9e9a92]">
                    Pay in INR for India or PKR for Pakistan through dedicated regional owner verification.
                  </p>
                </div>
                <div className="border border-white/10 bg-[#14151b] p-4">
                  <ShieldCheck className="h-5 w-5 text-[#d9a94e] mb-2.5" />
                  <h3 className="text-sm font-semibold text-[#f5f3ee]">Verified Delivery</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9e9a92]">
                    Every payment is verified by authorised staff and queued with duplicate-delivery protection.
                  </p>
                </div>
                <div className="border border-white/10 bg-[#14151b] p-4">
                  <Server className="h-5 w-5 text-[#d9a94e] mb-2.5" />
                  <h3 className="text-sm font-semibold text-[#f5f3ee]">Java & Bedrock</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9e9a92]">
                    Connect directly at nksmp.xyz (Port 19149) with linked account delivery.
                  </p>
                </div>
                <div className="border border-white/10 bg-[#14151b] p-4">
                  <CreditCard className="h-5 w-5 text-[#d9a94e] mb-2.5" />
                  <h3 className="text-sm font-semibold text-[#f5f3ee]">Separate Currencies</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9e9a92]">
                    Coins, Shards, and in-game Money are tracked distinctly with clear receipts.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-white/10 pt-6">
              <h3 className="text-sm font-semibold text-[#f5f3ee]">How to Purchase</h3>
              <ol className="mt-3 grid grid-cols-1 gap-2.5 text-xs text-[#b4b0a7] sm:grid-cols-2">
                <li>1. Choose your rank, kit, keys, or currency pack.</li>
                <li>2. Enter Minecraft username, platform, and region.</li>
                <li>3. Scan your regional QR code & submit reference ID.</li>
                <li>4. Receive verified delivery on NK SMP.</li>
              </ol>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
