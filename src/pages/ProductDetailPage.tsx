import { useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { convertInrToRegional, formatMoney, getEffectiveInr } from '../types/store.ts';
import { Emblem } from '../components/Pixel.tsx';
import { KitPreviewButton, previewFor } from '../components/KitPreview.tsx';

export function ProductDetailPage() {
  const { products, selectedProductId, region, pkrRate, addToCart, navigate, user, openAuthModal } = useStore();
  const [qty, setQty] = useState(1);

  const product = products.find((p) => p.id === selectedProductId) || products[0];
  if (!product) return null;

  const kitPreview=previewFor(product);
  const baseRegional = convertInrToRegional(product.priceInr, region, pkrRate);
  const unitInr = getEffectiveInr(product.priceInr, product.discountPercent);
  const unitRegional = convertInrToRegional(unitInr, region, pkrRate);
  const hasDiscount = (product.discountPercent || 0) > 0;
  const ranks = products.filter((p) => p.category === 'ranks' && p.active).sort((a, b) => a.sortOrder - b.sortOrder);

  const handleBuyNow = () => {
    addToCart(product, product.allowQuantity ? qty : 1);
    if (!user) {
      openAuthModal();
      return;
    }
    navigate('checkout');
  };

  return (
    <div className={'mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8'+(kitPreview?' kitProductDetail':'')}>
      <button
        type="button"
        onClick={() => navigate(product.category)}
        className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-[#b4b0a7] hover:text-[#ecc472] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {product.category}
      </button>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        {/* Artwork Column */}
        <div className="lg:col-span-6">
          {kitPreview&&product.category==='kits'?<div className="kitDetailArt"><KitPreviewButton preview={kitPreview} thumbnail/></div>:<div className="detailArt"><Emblem product={product} /></div>}
          {kitPreview&&<div className="kitDetailAction"><KitPreviewButton preview={kitPreview}/></div>}

          {product.category === 'keys' && (
            <div className="mt-6 border border-white/10 bg-[#121319] p-5 text-xs leading-relaxed text-[#b4b0a7]">
              <h3 className="text-sm font-semibold text-[#f5f3ee] mb-2">Key Categories Explained</h3>
              <p><strong>Matrix:</strong> Standard crate keys available in ×1, ×25, and ×50 bundles.</p>
              <p className="mt-1"><strong>Special:</strong> Enhanced crate keys available in ×1, ×20, and ×50 bundles.</p>
              <p className="mt-1"><strong>Cherry:</strong> Premium seasonal crate keys available in ×1, ×20, and ×50 bundles.</p>
            </div>
          )}
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 border border-[#d9a94e]/25 bg-[#121319] p-6 sm:p-8">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#d9a94e]">
            {product.category} {product.subcategory ? `· ${product.subcategory}` : ''}
          </p>
          <h1 className="mt-2 font-[var(--font-display)] text-3xl sm:text-4xl font-bold text-[#f5f3ee]">
            {product.name}
          </h1>

          <div className="mt-4 flex items-baseline gap-3 tabular-nums">
            <span className="font-mono text-3xl font-bold text-[#ecc472]">
              {formatMoney(unitRegional * (product.allowQuantity ? qty : 1), region)}
            </span>
            {hasDiscount && (
              <>
                <span className="font-mono text-base text-[#7e7a72] line-through">
                  {formatMoney(baseRegional * (product.allowQuantity ? qty : 1), region)}
                </span>
                <span className="text-xs font-medium text-emerald-400">
                  Save {product.discountPercent}%
                </span>
              </>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#c7c3ba]">{product.description}</p>

          {/* Rank Specs */}
          {product.category === 'ranks' && (
            <div className="mt-6 grid grid-cols-2 gap-3 border-y border-white/10 py-5 text-sm">
              <div>
                <p className="text-xs text-[#9e9a92]">Armour Type</p>
                <p className="mt-0.5 font-medium text-[#f5f3ee]">{product.armourType}</p>
              </div>
              <div>
                <p className="text-xs text-[#9e9a92]">Protection Level</p>
                <p className="mt-0.5 font-medium text-[#f5f3ee]">{product.protectionLevel}</p>
              </div>
              <div>
                <p className="text-xs text-[#9e9a92]">Duration</p>
                <p className="mt-0.5 font-medium text-[#f5f3ee]">{product.durationLabel}</p>
              </div>
              <div>
                <p className="text-xs text-[#9e9a92]">Currency Grant</p>
                <p className="mt-0.5 font-mono tabular-nums text-[#ecc472]">
                  {product.coinsReward?.toLocaleString() || 0} Coins · {product.shardsReward?.toLocaleString() || 0} Shards
                </p>
              </div>
            </div>
          )}

          {/* Confirmed Benefits */}
          {product.benefits && product.benefits.length > 0 && (
            <div className="mt-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#f5f3ee] mb-3">
                Included Details
              </h2>
              <ul className="space-y-2 text-sm text-[#c7c3ba]">
                {product.benefits.map((b, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#d9a94e]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Configurable Kit Contents */}
          {product.category === 'kits' && (
            <div className="mt-6 border border-white/10 bg-[#0e0f13] p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#f5f3ee] mb-2">
                Kit Contents
              </h2>
              {product.kitItems && product.kitItems.length > 0 ? (
                <ul className="divide-y divide-white/5 text-xs text-[#c7c3ba]">
                  {product.kitItems.map((entry, idx) => (
                    <li key={idx} className="flex justify-between py-2">
                      <span>
                        <strong>{entry.item}</strong> ×{entry.quantity} {entry.slot ? `(${entry.slot})` : ''}
                      </span>
                      <span className="text-[#ecc472]">{entry.enchantments || 'Standard'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[#9e9a92]">
                  {kitPreview ? 'Open the in-game preview to see the inventory. Exact enchantment details are not yet listed.' : 'Kit contents await owner confirmation.'}
                </p>
              )}
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            {product.allowQuantity && (
              <div className="inline-flex h-12 items-center border border-white/15 bg-[#0e0f13]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-full w-11 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono text-sm tabular-nums text-[#f5f3ee]">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(99, q + 1))}
                  aria-label="Increase quantity"
                  className="flex h-full w-11 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => addToCart(product, product.allowQuantity ? qty : 1)}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 border border-[#d9a94e]/55 bg-[#1b1d25] px-6 text-sm font-semibold text-[#f5f3ee] hover:bg-[#252834] transition-colors"
            >
              <ShoppingBag className="h-4 w-4 text-[#d9a94e]" />
              Add to Cart
            </button>

            <button
              type="button"
              onClick={handleBuyNow}
              className="inline-flex h-12 flex-1 items-center justify-center bg-[#d9a94e] px-6 text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors"
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>

      {/* Rank Comparison */}
      {product.category === 'ranks' && (
        <section className="mt-14 border-t border-white/10 pt-10">
          <h2 className="font-[var(--font-display)] text-xl font-bold text-[#f5f3ee]">Compare Ranks</h2>
          <div className="mt-4 overflow-x-auto border border-white/10 bg-[#121319]">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="border-b border-white/10 uppercase tracking-wider text-[#9e9a92]">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Armour</th>
                  <th className="px-4 py-3">Protection</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Coins</th>
                  <th className="px-4 py-3 text-right">Shards</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {ranks.map((r) => (
                  <tr
                    key={r.id}
                    className={r.id === product.id ? 'bg-[#d9a94e]/10 text-[#ecc472]' : 'text-[#c7c3ba]'}
                  >
                    <td className="px-4 py-3 font-semibold">{r.name}</td>
                    <td className="px-4 py-3">{r.armourType}</td>
                    <td className="px-4 py-3">{r.protectionLevel}</td>
                    <td className="px-4 py-3">{r.durationLabel}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.coinsReward?.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{r.shardsReward?.toLocaleString()}</td>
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
