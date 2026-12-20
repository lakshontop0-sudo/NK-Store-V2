import { useState } from 'react';
import { X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';

export function AnnouncementBar() {
  const { coupons, notify } = useStore();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const promo = coupons.find((c) => c.active);
  const code = promo?.code || 'NK10';
  const label = promo
    ? promo.discountType === 'percent'
      ? `${promo.discountValue}% off`
      : `₹${promo.discountValue} off`
    : '10% off';

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`Coupon ${code} copied to clipboard.`, 'success');
    } catch {
      notify(`Use coupon ${code} at checkout.`, 'info');
    }
  };

  return (
    <div className="relative bg-[#d9a94e] text-[#08080a]">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-10 py-1.5 text-center text-xs font-semibold leading-tight">
        <button
          type="button"
          onClick={() => void copyCode()}
          className="hover:underline"
        >
          NK SMP STORE IS LIVE! Use Code <span className="font-mono font-bold">{code}</span> for {label}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center text-[#08080a]/75 hover:text-[#08080a]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
