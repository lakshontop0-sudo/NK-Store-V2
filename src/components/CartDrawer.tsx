import {preview} from '../context/StoreContext'
import { useState } from 'react';
import { AlertCircle, Info, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { convertInrToRegional, formatMoney, getEffectiveInr } from '../types/store.ts';
import { StoreImage } from './StoreImage.tsx';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    region,
    pkrRate,
    discountInr,
    finalRegional,
    couponCode,
    appliedCoupon,
    applyCoupon,
    updateCartQty,
    removeFromCart,
    navigate,
    user,
    profile,
    guestMcUsername,
    openAuthModal,
  } = useStore();

  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeAge, setAgreeAge] = useState(false);
  const [agreeAccount, setAgreeAccount] = useState(false);
  const [showAgreementWarning, setShowAgreementWarning] = useState(false);

  if (!cartOpen) return null;

  const activeMcName = (user ? profile?.minecraftUsername : guestMcUsername) || guestMcUsername || 'your account';
  const allAgreed = agreeTerms && agreeAge && agreeAccount;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const res = applyCoupon(couponInput);
    setCouponFeedback(res);
  };

  const handleCheckout = () => {
    if (!allAgreed) {
      setShowAgreementWarning(true);
      return;
    }
    setShowAgreementWarning(false);
    setCartOpen(false);
    if (!user) {
      navigate('checkout');
      openAuthModal();
      return;
    }
    navigate('checkout');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#d9a94e]/30 bg-[#0b0c10]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#111218] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#d9a94e]" />
            <div>
              <h2 className="font-[var(--font-display)] text-base font-bold tracking-wider text-[#f5f3ee]">
                Review your cart
              </h2>
              <p className="text-[11px] text-[#9e9a92]">
                Shopping as <span className="font-semibold text-[#ecc472]">{activeMcName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {cart.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <ShoppingBag className="mb-3 h-10 w-10 text-[#7e7a72]" />
              <p className="text-sm font-medium text-[#f5f3ee]">Your cart is empty</p>
              <p className="mt-1 text-xs text-[#9e9a92]">
                Explore NK SMP ranks, kits, keys, and currencies to get started.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('ranks');
                }}
                className="mt-5 bg-[#d9a94e] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#08080a] hover:bg-[#ecc472]"
              >
                Browse Ranks
              </button>
            </div>
          ) : (
            <>
              {/* Cart Items Card */}
              <div className="space-y-3 border border-white/10 bg-[#121319] p-4">
                {cart.map((item) => {
                  const unitInr = getEffectiveInr(item.priceInr, item.discountPercent);
                  const lineRegional = convertInrToRegional(unitInr * item.quantity, region, pkrRate);
                  return (
                    <div
                      key={item.productId}
                      className="flex items-center gap-3 border-b border-white/10 pb-3 last:border-b-0 last:pb-0"
                    >
                      <div className="h-14 w-16 shrink-0 overflow-hidden bg-[#0e0f13]">
                        <StoreImage src={item.imageUrl} alt={item.name} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#f5f3ee]">{item.name}</p>
                        <p className="font-mono text-xs tabular-nums text-[#ecc472]">
                          {formatMoney(lineRegional, region)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex items-center border border-white/10 bg-[#0e0f13]">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="flex h-8 w-7 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center text-xs font-medium tabular-nums text-[#f5f3ee]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="flex h-8 w-7 items-center justify-center text-[#b4b0a7] hover:text-[#f5f3ee]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setCartOpen(false);
                            navigate('product', { productId: item.productId });
                          }}
                          aria-label={`View details for ${item.name}`}
                          className="flex h-8 w-8 items-center justify-center text-sky-400 hover:bg-sky-500/15"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId)}
                          aria-label={`Remove ${item.name}`}
                          className="flex h-8 w-8 items-center justify-center text-rose-400 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="flex justify-between border-t border-white/10 pt-3 text-sm font-semibold">
                  <span className="text-[#b4b0a7]">Total Price</span>
                  <span className="font-mono tabular-nums text-[#ecc472]">
                    {formatMoney(finalRegional, region)}
                  </span>
                </div>
              </div>

              {/* Apply Coupons Card */}
              <div className="border border-white/10 bg-[#121319] p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#f5f3ee] mb-3">
                  <Tag className="h-3.5 w-3.5 text-[#d9a94e]" />
                  Apply Coupons
                </div>
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter your code here..."
                    className="h-10 flex-1 border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee] placeholder:text-[#7e7a72] focus:border-[#d9a94e] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="h-10 bg-[#d9a94e] px-4 text-xs font-bold text-[#08080a] hover:bg-[#ecc472] transition-colors whitespace-nowrap"
                  >
                    Redeem
                  </button>
                </form>
                {couponFeedback && (
                  <p className={`mt-2 text-xs ${couponFeedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {couponFeedback.message}
                  </p>
                )}
                {discountInr > 0 && appliedCoupon && (
                  <p className="mt-2 text-xs text-emerald-400">
                    Saved {formatMoney(convertInrToRegional(discountInr, region, pkrRate), region)} with{' '}
                    <span className="font-mono">{appliedCoupon.code}</span>
                  </p>
                )}
              </div>

              {/* User Agreement Card */}
              <div className="border border-white/10 bg-[#121319] p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#f5f3ee]">User Agreement</p>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#c7c3ba]">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#d9a94e]"
                  />
                  <span>
                    I agree with the{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setCartOpen(false);
                        navigate('policies', { policyId: 'terms' });
                      }}
                      className="font-semibold text-[#ecc472] hover:underline"
                    >
                      Terms and Conditions
                    </button>{' '}
                    of this purchase.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#c7c3ba]">
                  <input
                    type="checkbox"
                    checked={agreeAge}
                    onChange={(e) => setAgreeAge(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#d9a94e]"
                  />
                  <span>
                    I confirm that I am either over 16 or have guardian permission to make this purchase.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#c7c3ba]">
                  <input
                    type="checkbox"
                    checked={agreeAccount}
                    onChange={(e) => setAgreeAccount(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#d9a94e]"
                  />
                  <span>
                    I verify that the Minecraft account{' '}
                    <strong className="text-[#f5f3ee]">{activeMcName}</strong> belongs to me.
                  </span>
                </label>

                {showAgreementWarning && !allAgreed && (
                  <div className="flex items-start gap-2 border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Please tick all boxes above before continuing to checkout.</span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Finalize Footer */}
        {cart.length > 0 && (
          <div className="border-t border-white/10 bg-[#111218] p-4">
            <button
              type="button"
              onClick={handleCheckout}
              className={`h-12 w-full text-sm font-bold uppercase tracking-wider transition-colors ${
                allAgreed
                  ? 'bg-[#d9a94e] text-[#08080a] hover:bg-[#ecc472]'
                  : 'bg-[#7d6535] text-[#f5f3ee]/80 hover:bg-[#96773c]'
              }`}
            >
              {preview ? 'Checkout offline during preview' : user ? `Proceed to checkout · ${formatMoney(finalRegional, region)}` : 'Sign In & Proceed to checkout'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
