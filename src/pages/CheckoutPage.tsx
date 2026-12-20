import { useEffect, useState } from 'react';
import { CheckCircle2, QrCode, ShieldAlert, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { createOrder, fetchPublicPaymentInfo, submitPaymentProof } from '../lib/storeService.ts';
import {
  convertInrToRegional,
  formatMoney,
  getEffectiveInr,
  type Order,
  type PaymentConfig,
  type PlatformType,
  type RegionCode,
} from '../types/store.ts';

export function CheckoutPage() {
  const {
    user,
    profile,
    guestMcUsername,
    guestPlatform,
    cart,
    region,
    setRegion,
    pkrRate,
    subtotalInr,
    discountInr,
    finalInr,
    finalRegional,
    couponCode,
    appliedCoupon,
    applyCoupon,
    clearCart,
    navigate,
    openAuthModal,
    notify,
  } = useStore();

  const [mcUsername, setMcUsername] = useState(profile?.minecraftUsername || guestMcUsername || '');
  const [platform, setPlatform] = useState<PlatformType>(profile?.platform || guestPlatform || 'java');
  const [checkoutRegion, setCheckoutRegion] = useState<RegionCode>(region);
  const [couponInput, setCouponInput] = useState(couponCode);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [creating, setCreating] = useState(false);

  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [proofSubmitted, setProofSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const preferred = profile?.minecraftUsername || guestMcUsername;
    if (preferred && !mcUsername) {
      setMcUsername(preferred);
    }
  }, [profile, guestMcUsername, mcUsername]);

  // Load ONLY the active selected region's payment configuration
  useEffect(() => {
    let active = true;
    void fetchPublicPaymentInfo(checkoutRegion).then((cfg) => {
      if (active) setPaymentConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, [checkoutRegion]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">Sign In to Checkout</h1>
        <p className="mt-2 text-sm text-[#9e9a92]">
          Create or sign into your separate NK STORE account to place and track regional orders securely.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="mt-6 h-11 bg-[#d9a94e] px-7 text-sm font-semibold text-[#08080a]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const regionalRate = checkoutRegion === 'PK' ? paymentConfig?.exchangeRate || pkrRate : 1;
  const computedRegionalTotal = convertInrToRegional(finalInr, checkoutRegion, regionalRate);

  const handleRegionChange = (next: RegionCode) => {
    setCheckoutRegion(next);
    setRegion(next);
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = mcUsername.trim();
    if (!/^[a-zA-Z0-9_. ]{3,16}$/.test(cleanName)) {
      setError('Enter a valid Minecraft username (3–16 characters: letters, numbers, underscore, or dot).');
      return;
    }
    if (cart.length === 0) {
      setError('Your shopping cart is empty.');
      return;
    }

    setCreating(true);
    try {
      // Server-side validation check before creating order
      await fetch('/api/pricing/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          region: checkoutRegion,
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          couponCode: appliedCoupon?.code || '',
        }),
      });

      const orderItems = cart.map((i) => {
        const finalUnit = getEffectiveInr(i.priceInr, i.discountPercent);
        return {
          productId: i.productId,
          name: i.name,
          category: i.category,
          quantity: i.quantity,
          unitPriceInr: i.priceInr,
          finalUnitInr: finalUnit,
          imageUrl: i.imageUrl || '',
          coinsReward: i.coinsReward || 0,
          shardsReward: i.shardsReward || 0,
        };
      });

      const order = await createOrder({
        userId: user.uid,
        userEmail: user.email || '',
        minecraftUsername: cleanName,
        platform,
        region: checkoutRegion,
        currency: checkoutRegion === 'PK' ? 'PKR' : 'INR',
        items: orderItems,
        subtotalInr,
        discountInr,
        finalInr,
        finalRegional: computedRegionalTotal,
        couponCode: appliedCoupon?.code || '',
      });

      setCreatedOrder(order);
      clearCart();
      notify(`Order ${order.orderCode} created. Complete payment to submit for verification.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setCreating(false);
    }
  };

  const handleProofUpload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Screenshot must be 2 MB or smaller.');
      return;
    }
    setUploadingProof(true);
    setError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/uploads/payment-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Upload failed.');
      setProofUrl(data.url);
      notify('Payment screenshot uploaded.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload proof screenshot.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder?.id) return;
    if (paymentRef.trim().length < 4) {
      setError('Please enter your transaction / UTR reference number.');
      return;
    }
    setSubmittingProof(true);
    setError('');
    try {
      await submitPaymentProof(createdOrder.id, paymentRef, proofUrl);
      setProofSubmitted(true);
      setCreatedOrder({ ...createdOrder, status: 'Payment Submitted', paymentRef, paymentProofUrl: proofUrl });
      notify('Payment reference submitted for regional admin verification.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment reference.');
    } finally {
      setSubmittingProof(false);
    }
  };

  if (proofSubmitted && createdOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="border border-[#d9a94e]/35 bg-[#121319] p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#ecc472]" />
          <h1 className="mt-4 font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">
            Payment Submitted for Verification
          </h1>
          <p className="mt-2 font-mono text-sm text-[#ecc472]">Order ID: {createdOrder.orderCode}</p>
          <p className="mt-4 text-sm leading-relaxed text-[#b4b0a7]">
            Your payment reference has been recorded safely. Orders are never marked successful automatically — the authorised {createdOrder.region === 'PK' ? 'Pakistan' : 'India'} owner must verify your payment before delivery is queued.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('orders')}
              className="h-11 bg-[#d9a94e] px-6 text-sm font-semibold text-[#08080a]"
            >
              Track My Order
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="h-11 border border-white/15 px-6 text-sm text-[#f5f3ee]"
            >
              Back to Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">Regional Checkout</p>
        <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">
          {createdOrder ? `Complete Payment · ${createdOrder.orderCode}` : 'Checkout Details'}
        </h1>
      </div>

      {!createdOrder ? (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreateOrder} className="lg:col-span-7 space-y-6 border border-white/10 bg-[#121319] p-6 sm:p-8">
            <div>
              <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Minecraft Username</label>
              <input
                type="text"
                required
                value={mcUsername}
                onChange={(e) => setMcUsername(e.target.value)}
                placeholder="e.g. Steve_NK (Bedrock prefix optional)"
                className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Platform</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['java', 'bedrock'] as const).map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setPlatform(plat)}
                      className={`h-11 border text-sm font-medium capitalize transition-colors ${
                        platform === plat
                          ? 'border-[#d9a94e] bg-[#d9a94e]/15 text-[#ecc472]'
                          : 'border-white/15 bg-[#0e0f13] text-[#b4b0a7]'
                      }`}
                    >
                      {plat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">Payment Region</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['IN', 'PK'] as const).map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => handleRegionChange(reg)}
                      className={`h-11 border text-sm font-medium transition-colors ${
                        checkoutRegion === reg
                          ? 'border-[#d9a94e] bg-[#d9a94e]/15 text-[#ecc472]'
                          : 'border-white/15 bg-[#0e0f13] text-[#b4b0a7]'
                      }`}
                    >
                      {reg === 'IN' ? 'India (INR)' : 'Pakistan (PKR)'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border border-white/10 bg-[#0e0f13] p-4 text-xs text-[#b4b0a7]">
              <p className="font-semibold text-[#f5f3ee]">
                Selected Owner Channel: {checkoutRegion === 'IN' ? 'India Owner (INR)' : 'Pakistan Owner (PKR)'}
              </p>
              <p className="mt-1 leading-relaxed">
                After clicking Create Order, ONLY the official {checkoutRegion === 'IN' ? 'Indian' : 'Pakistani'} QR code and payment instructions will appear.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 text-xs text-rose-400">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={creating || cart.length === 0}
              className="h-12 w-full bg-[#d9a94e] text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-50"
            >
              {creating ? 'Creating Order...' : `Create Order · ${formatMoney(computedRegionalTotal, checkoutRegion)}`}
            </button>
          </form>

          {/* Order Summary */}
          <div className="lg:col-span-5 border border-white/10 bg-[#14151b] p-6 h-fit">
            <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">Order Summary</h2>
            {cart.length === 0 ? (
              <p className="mt-4 text-sm text-[#9e9a92]">Your cart is empty.</p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-white/10 text-sm">
                  {cart.map((item) => {
                    const lineInr = getEffectiveInr(item.priceInr, item.discountPercent) * item.quantity;
                    return (
                      <li key={item.productId} className="flex justify-between gap-3 py-3">
                        <span className="text-[#d8d4cb]">
                          {item.name} ×{item.quantity}
                        </span>
                        <span className="font-mono tabular-nums text-[#f5f3ee]">
                          {formatMoney(convertInrToRegional(lineInr, checkoutRegion, regionalRate), checkoutRegion)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Coupon code"
                    className="h-10 flex-1 border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = applyCoupon(couponInput);
                      notify(res.message, res.ok ? 'success' : 'error');
                    }}
                    className="h-10 border border-[#d9a94e]/45 px-4 text-xs font-medium text-[#ecc472]"
                  >
                    Apply
                  </button>
                </div>

                <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
                  <div className="flex justify-between text-[#b4b0a7]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(convertInrToRegional(subtotalInr, checkoutRegion, regionalRate), checkoutRegion)}
                    </span>
                  </div>
                  {discountInr > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Coupon ({appliedCoupon?.code})</span>
                      <span className="font-mono tabular-nums">
                        -{formatMoney(convertInrToRegional(discountInr, checkoutRegion, regionalRate), checkoutRegion)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-white/10 pt-2.5 text-base font-semibold text-[#f5f3ee]">
                    <span>Total Due</span>
                    <span className="font-mono tabular-nums text-[#ecc472]">
                      {formatMoney(finalRegional === computedRegionalTotal ? finalRegional : computedRegionalTotal, checkoutRegion)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Regional Payment QR & Reference Submission */
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 border border-[#d9a94e]/35 bg-[#121319] p-6 sm:p-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#d9a94e]">
              {createdOrder.region === 'IN' ? 'India Official QR · INR' : 'Pakistan Official QR · PKR'}
            </p>
            <h2 className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#f5f3ee]">
              {formatMoney(createdOrder.finalRegional, createdOrder.region)}
            </h2>
            <p className="mt-1 text-xs text-[#9e9a92]">
              Order {createdOrder.orderCode} · {createdOrder.minecraftUsername} ({createdOrder.platform})
            </p>

            <div className="mx-auto mt-6 flex aspect-square w-full max-w-[260px] flex-col items-center justify-center border border-[#d9a94e]/30 bg-white p-4 text-[#08080a]">
              {paymentConfig?.qrImageUrl ? (
                <img
                  src={paymentConfig.qrImageUrl}
                  alt={`${createdOrder.region} Owner Payment QR`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="text-center px-2">
                  <QrCode className="mx-auto h-24 w-24 text-[#14151b]" />
                  <p className="mt-3 text-xs font-semibold text-[#14151b]">
                    {createdOrder.region === 'IN' ? 'India QR Placeholder' : 'Pakistan QR Placeholder'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#555]">
                    Upload the official QR image in Admin → Payments
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 text-left border-t border-white/10 pt-5 space-y-2 text-xs text-[#c7c3ba]">
              <p><strong>Account Title:</strong> {paymentConfig?.accountTitle || 'Pending owner configuration'}</p>
              <p><strong>Handle / Number:</strong> {paymentConfig?.paymentHandle || 'Pending owner configuration'}</p>
              <p className="leading-relaxed text-[#9e9a92]">{paymentConfig?.instructions}</p>
            </div>
          </div>

          <form onSubmit={handleSubmitReference} className="lg:col-span-6 space-y-5 border border-white/10 bg-[#14151b] p-6 sm:p-8 h-fit">
            <h2 className="font-[var(--font-display)] text-xl font-bold text-[#f5f3ee]">
              Submit Payment Verification Details
            </h2>
            <p className="text-xs leading-relaxed text-[#9e9a92]">
              {paymentConfig?.referenceRequirement || 'Provide your exact transaction reference ID.'}
            </p>

            <div>
              <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">
                Transaction Reference / UTR / TID *
              </label>
              <input
                type="text"
                required
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Enter exact payment reference number"
                className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 font-mono text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#b4b0a7] mb-1.5">
                Payment Screenshot (Optional · PNG/JPG/WEBP max 2 MB)
              </label>
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center border border-dashed border-white/20 bg-[#0e0f13] text-xs text-[#9e9a92] hover:border-[#d9a94e]/55 transition-colors">
                <Upload className="h-5 w-5 text-[#d9a94e] mb-1.5" />
                <span>{uploadingProof ? 'Uploading...' : proofUrl ? 'Screenshot attached (click to replace)' : 'Tap to upload proof image'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleProofUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={submittingProof || uploadingProof}
              className="h-12 w-full bg-[#d9a94e] text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-50"
            >
              {submittingProof ? 'Submitting...' : 'Submit for Owner Verification'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
