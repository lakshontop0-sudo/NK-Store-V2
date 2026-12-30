import { playCelebrationSound, unlockCelebrationAudio } from '../lib/celebrationSound.ts';
import { isPaymentApproved } from '../types/orderFlow.ts';
import { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { CheckCircle2, X, Volume2, Sparkles } from 'lucide-react';
import { formatMoney, gameModeLabel, type Order } from '../types/store.ts';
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
    const t2 = setTimeout(() => {
      burst();
      void confetti({ particleCount: 36, spread: 105, startVelocity: 35, origin:{y:.46}, colors:['#ffe7a0','#d9a94e','#ffffff'], shapes:['star'], scalar:1.2 });
    }, 550);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
    >
      <div className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-[#111218] border border-[#d9a94e]/65 shadow-[0_0_50px_#d9a94e25] animate-nk-fade-up">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close celebration"
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center bg-black/60 text-[#f5f3ee] hover:bg-[#d9a94e] hover:text-[#08080a] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative h-40 sm:h-48 w-full overflow-hidden">
          <StoreImage src={firstItem?.imageUrl||STORE_IMAGES.rankExotic} alt={firstItem?.name||'Order rewards'} className="h-full w-full object-cover opacity-25"/>
          <div className="absolute inset-0 bg-gradient-to-t from-[#111218] via-[#111218]/30 to-transparent"/>
          <div className="nk-reward-scene" aria-hidden="true">
            <div className="nk-reward-rays"/>
            <div className="nk-chest">
              <div className="nk-chest-glow"/>
              <div className="nk-chest-lid"/>
              <div className="nk-chest-base"><span className="nk-chest-clasp"/></div>
            </div>
            <Sparkles className="nk-reward-star h-6 w-6 text-[#ffe7a0]"/>
            <Sparkles className="nk-reward-star nk-reward-star-right h-5 w-5 text-[#ecc472]"/>
          </div>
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

          {order.gameMode&&<p className="mt-3 text-sm font-semibold text-[#ecc472]">Game mode: {gameModeLabel(order.gameMode)}</p>}
          <div className="nk-reward-reveal mt-4 border border-[#d9a94e]/30 bg-[#17171e] p-3 text-left">
            <div className="flex justify-between items-center gap-3 border-b border-white/10 pb-2 text-xs">
              <span className="font-semibold text-[#ecc472]">{delivered?'Order contents':'Selected rewards'}</span>
              <span className="text-[#f5f3ee] font-mono">{formatMoney(order.finalRegional,order.region)}</span>
            </div>
            <ul className="max-h-28 overflow-y-auto divide-y divide-white/5">
              {order.items.map((item,index)=><li key={item.productId+index} className="flex gap-3 items-center py-2 text-sm"><div className="h-9 w-9 shrink-0 overflow-hidden border border-[#d9a94e]/20"><StoreImage src={item.imageUrl} alt="" className="h-full w-full object-cover"/></div><span className="flex-1 break-words min-w-0">{item.name}</span><span className="text-[#ecc472] font-mono">×{item.quantity}</span></li>)}
            </ul>
          </div>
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
            className="mt-4 w-full py-3 bg-[#d9a94e] text-[#08080a] font-semibold text-sm hover:bg-[#ecc472] transition-colors"
          >
            {placed?'View my order':'Continue to NK STORE'}
          </button>
        </div>
      </div>
    </div>
  );
}
