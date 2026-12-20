import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, X } from 'lucide-react';
import type { Order } from '../types/store.ts';
import { STORE_IMAGES } from '../data/catalog.ts';
import { StoreImage } from './StoreImage.tsx';

interface Props {
  order: Order | null;
  onClose: () => void;
}

export function PurchaseCelebration({ order, onClose }: Props) {
  useEffect(() => {
    if (!order || order.status !== 'Delivered') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const palette = ['#d9a94e', '#ecc472', '#f5f3ee', '#b8832c'];
    const burst = () => {
      void confetti({
        particleCount: 55,
        spread: 75,
        origin: { y: 0.6 },
        colors: palette,
      });
    };
    burst();
    const t1 = setTimeout(() => {
      void confetti({ particleCount: 40, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors: palette });
      void confetti({ particleCount: 40, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors: palette });
    }, 350);
    const t2 = setTimeout(burst, 850);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [order]);

  if (!order || order.status !== 'Delivered') return null;

  const firstItem = order.items[0];
  const coinsTotal = order.items.reduce((s, i) => s + (i.coinsReward || 0) * i.quantity, 0);
  const shardsTotal = order.items.reduce((s, i) => s + (i.shardsReward || 0) * i.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
    >
      <div className="relative w-full max-w-lg bg-[#111218] border border-[#d9a94e]/45 overflow-hidden animate-nk-fade-up">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center bg-black/60 text-[#f5f3ee] hover:bg-[#d9a94e] hover:text-[#08080a] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative h-48 w-full">
          <StoreImage
            src={firstItem?.imageUrl || STORE_IMAGES.rankExotic}
            alt={firstItem?.name || 'Delivered order'}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#111218] via-[#111218]/40 to-transparent" />
        </div>

        <div className="px-6 pb-7 pt-2 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-[#ecc472]" />
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e] mb-1">
            Order Delivered · {order.orderCode}
          </p>
          <h2 id="celebration-title" className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#f5f3ee] text-balance">
            Congratulations, {order.minecraftUsername}!
          </h2>
          <p className="mt-2 text-sm text-[#b4b0a7]">
            Your {firstItem ? firstItem.name : 'NK SMP package'} has been verified and delivered to your {order.platform === 'bedrock' ? 'Bedrock' : 'Java'} account.
          </p>

          {(coinsTotal > 0 || shardsTotal > 0) && (
            <div className="mt-5 flex items-center justify-center gap-6 border-y border-white/10 py-3 text-sm tabular-nums">
              {coinsTotal > 0 && (
                <div>
                  <span className="text-[#b4b0a7]">Coins: </span>
                  <span className="font-semibold text-[#ecc472]">+{coinsTotal.toLocaleString()}</span>
                </div>
              )}
              {shardsTotal > 0 && (
                <div>
                  <span className="text-[#b4b0a7]">Shards: </span>
                  <span className="font-semibold text-[#ecc472]">+{shardsTotal.toLocaleString()}</span>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-6 w-full py-3 bg-[#d9a94e] text-[#08080a] font-semibold text-sm hover:bg-[#ecc472] transition-colors"
          >
            Continue to NK STORE
          </button>
        </div>
      </div>
    </div>
  );
}
