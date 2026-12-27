import { playCelebrationSound, unlockCelebrationAudio } from '../lib/celebrationSound.ts';
import { isPaymentApproved } from '../types/orderFlow.ts';
import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, X, Volume2 } from 'lucide-react';
import type { Order } from '../types/store.ts';
import { STORE_IMAGES } from '../data/catalog.ts';
import { StoreImage } from './StoreImage.tsx';

interface Props {
  order: Order | null;
  onClose: () => void;
}

export function PurchaseCelebration({ order, onClose }: Props) {
  const [soundPlayed,setSoundPlayed]=useState(false);
  useEffect(() => {
    if (!order || !['Pending Payment','Delivered'].includes(order.status)&&!isPaymentApproved(order.status)) return;
    setSoundPlayed(playCelebrationSound());
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const palette = ['#d9a94e', '#ecc472', '#f5f3ee', '#b8832c'];
    const burst = () => {
      void confetti({
        particleCount: 100,
        spread: 75,
        origin: { y: 0.6 },
        colors: palette,
      });
    };
    burst();
    const t1 = setTimeout(() => {
      void confetti({ particleCount: 65, angle: 60, spread: 60, origin: { x: 0.1, y: 0.65 }, colors: palette });
      void confetti({ particleCount: 65, angle: 120, spread: 60, origin: { x: 0.9, y: 0.65 }, colors: palette });
    }, 350);
    const t2 = setTimeout(burst, 850);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [order]);

  if (!order || !['Pending Payment','Delivered'].includes(order.status)&&!isPaymentApproved(order.status)) return null;
  const placed=order.status==='Pending Payment',delivered=order.status==='Delivered',test=order.testMode===true;
  const heading=placed?'Order placed!':delivered?'Congratulations, '+order.minecraftUsername+'!':'Payment approved!';
  const label=(test?'TEST · ':'')+(placed?'Order placed':delivered?'Delivery recorded':'Payment approved');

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
            {label} · {order.orderCode}
          </p>
          <h2 id="celebration-title" className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#f5f3ee] text-balance">
            {heading}
          </h2>
          <p className="mt-2 text-sm text-[#b4b0a7]">
            {test?(placed?'Your test order is ready for simulated payment. No money or Minecraft rewards are involved.':delivered?'Test delivery completed. No Minecraft items were granted.':'Test payment approved. No real money was collected.'):(placed?'Your order is saved. Complete payment and submit your proof in My Orders.':delivered?'Staff recorded fulfillment of your order.':'Your payment has been verified. Your order is awaiting manual delivery.')}
          </p>

          {delivered&&!test&&(coinsTotal > 0 || shardsTotal > 0) && (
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

          <button type="button" onClick={async()=>{if(await unlockCelebrationAudio())setSoundPlayed(playCelebrationSound());}} className="mt-4 inline-flex items-center gap-2 text-sm text-[#ecc472]"><Volume2 className="h-4 w-4"/>{soundPlayed?'Replay party sound':'Play party sound'}</button>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 w-full py-3 bg-[#d9a94e] text-[#08080a] font-semibold text-sm hover:bg-[#ecc472] transition-colors"
          >
            {placed?'View my order':'Continue to NK STORE'}
          </button>
        </div>
      </div>
    </div>
  );
}
