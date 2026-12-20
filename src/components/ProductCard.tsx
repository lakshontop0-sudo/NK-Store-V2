import { Info, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { convertInrToRegional, formatMoney, getEffectiveInr, type Product } from '../types/store.ts';
import { StoreImage } from './StoreImage.tsx';

interface Props {
  product: Product;
}

function getTierBorder(product: Product): string {
  if (product.category === 'ranks') {
    switch (product.id) {
      case 'rank-parrot':
        return 'border-emerald-500/45 hover:border-emerald-400';
      case 'rank-cryptic':
        return 'border-sky-500/45 hover:border-sky-400';
      case 'rank-coconut':
        return 'border-amber-500/50 hover:border-amber-400';
      case 'rank-crab':
        return 'border-rose-500/50 hover:border-rose-400';
      case 'rank-exotic':
        return 'border-[#d9a94e]/75 hover:border-[#ecc472]';
      default:
        return 'border-[#d9a94e]/35 hover:border-[#d9a94e]';
    }
  }
  return 'border-white/12 hover:border-[#d9a94e]/55';
}

export function ProductCard({ product }: Props) {
  const { region, pkrRate, addToCart, navigate } = useStore();
  const baseRegional = convertInrToRegional(product.priceInr, region, pkrRate);
  const finalInr = getEffectiveInr(product.priceInr, product.discountPercent);
  const finalRegional = convertInrToRegional(finalInr, region, pkrRate);
  const hasDiscount = (product.discountPercent || 0) > 0;
  const displayTitle =
    product.category === 'ranks' && product.coinsReward
      ? `${product.name} Rank (+${product.coinsReward.toLocaleString()} Coins)`
      : product.name;

  return (
    <article
      className={`group flex flex-col border bg-[#14151b] transition-transform duration-200 hover:-translate-y-0.5 ${getTierBorder(product)}`}
    >
      <button
        type="button"
        onClick={() => navigate('product', { productId: product.id })}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0e0f13] text-left"
      >
        <StoreImage
          src={product.imageUrl}
          alt={displayTitle}
          label={product.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#14151b]/75 via-transparent to-transparent" />
      </button>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9e9a92]">
          {product.category === 'ranks' ? 'RANK' : product.category === 'kits' ? 'KIT' : product.category}
          {product.subcategory ? ` · ${product.subcategory}` : ''}
          {product.durationLabel ? ` · ${product.durationLabel}` : ''}
        </p>

        <button
          type="button"
          onClick={() => navigate('product', { productId: product.id })}
          className="mt-1.5 text-left font-[var(--font-display)] text-base sm:text-lg font-bold text-[#f5f3ee] group-hover:text-[#ecc472] transition-colors"
        >
          {displayTitle}
        </button>

        {product.category === 'ranks' ? (
          <p className="mt-1.5 text-xs text-[#c7c3ba]">
            {product.protectionLevel} · {product.shardsReward?.toLocaleString() || 0} Shards included
          </p>
        ) : (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#9e9a92]">
            {product.description}
          </p>
        )}

        <div className="mt-4 tabular-nums">
          <span className="font-mono text-lg font-bold text-[#ecc472]">
            {formatMoney(finalRegional, region)}
          </span>
          {hasDiscount && (
            <span className="ml-2 font-mono text-xs text-[#7e7a72] line-through">
              {formatMoney(baseRegional, region)}
            </span>
          )}
        </div>

        <div className="mt-auto flex items-center gap-2 pt-4">
          <button
            type="button"
            onClick={() => navigate('product', { productId: product.id })}
            aria-label={`View details for ${product.name}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center border border-sky-500/45 bg-[#101824] text-sky-400 hover:bg-sky-500 hover:text-white transition-colors"
          >
            <Info className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => addToCart(product, 1)}
            disabled={!product.active}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 bg-[#d9a94e] px-4 text-xs font-bold uppercase tracking-wider text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Add to cart
          </button>
        </div>
      </div>
    </article>
  );
}
