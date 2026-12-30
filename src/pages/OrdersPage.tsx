import { unlockCelebrationAudio } from '../lib/celebrationSound.ts';
import { isPaymentApproved } from '../types/orderFlow.ts';
import { useCallback, useEffect, useState, useRef } from 'react';
import { PackageCheck, Printer, Sparkles, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  cancelUnpaidOrder,
  fetchPlayerOrders,
  fetchPublicPaymentInfo,
  formatDate,
  markCelebrationShown,
  submitPaymentProof, simulateTestPayment,
} from '../lib/storeService.ts';
import { formatMoney, gameModeLabel, type Order, type PaymentConfig } from '../types/store.ts';

function statusColor(status: Order['status']): string {
  switch (status) {
    case 'Delivered':
      return 'text-emerald-400';
    case 'Payment Approved':
    case 'Queued for Delivery':
    case 'Processing':
      return 'text-[#ecc472]';
    case 'Payment Rejected':
    case 'Failed':
    case 'Cancelled':
      return 'text-rose-400';
    case 'Refunded':
      return 'text-sky-400';
    default:
      return 'text-[#d8d4cb]';
  }
}

export function OrdersPage() {
  const { user, openAuthModal, setCelebrationOrder, notify, navigate } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [paymentRef, setPaymentRef] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [qrConfig, setQrConfig] = useState<PaymentConfig | null>(null);
  const [busy, setBusy] = useState(false);

  const seenCelebrations=useRef(new Set<string>());
  const loadOrders = useCallback(async (silent=false) => {
    if (!user) return;
    if(!silent)setLoading(true);
    try {
      const list = await fetchPlayerOrders(user.uid);
      setOrders(list);
      setActiveOrderId(current=>current||list[0]?.id||null);
      const undismissed = list.find(o=>o.id&&o.status==='Delivered'&&!o.celebrationShown&&!seenCelebrations.current.has(o.id+':delivery')) || list.find(o=>o.id&&isPaymentApproved(o.status)&&!o.paymentCelebrationShown&&!seenCelebrations.current.has(o.id+':payment'));
      if(undismissed?.id&&document.visibilityState==='visible'){
        const stage=undismissed.status==='Delivered'?'delivery':'payment';
        seenCelebrations.current.add(undismissed.id+':'+stage);
        setCelebrationOrder(undismissed);
        void markCelebrationShown(undismissed.id,stage).catch(()=>{});
      }
    } catch(e){if(!silent)notify((e as Error).message,'error');} finally {
      if(!silent)setLoading(false);
    }
  }, [user, setCelebrationOrder,notify]);

  useEffect(() => {
    void loadOrders();
    const timer=setInterval(()=>{if(document.visibilityState==='visible')void loadOrders(true);},12000);
    return ()=>clearInterval(timer);
  }, [loadOrders]);

  const activeOrder = orders.find((o) => o.id === activeOrderId) || null;

  useEffect(()=>{setQrConfig(null);setProofUrl('');setPaymentRef('');},[activeOrderId]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">My Orders</h1>
        <p className="mt-2 text-sm text-[#9e9a92]">Sign in to view your orders, receipts, and delivery progress.</p>
        <button
          type="button"
          onClick={openAuthModal}
          className="mt-6 h-11 bg-[#d9a94e] px-7 text-sm font-semibold text-[#08080a]"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleUploadProof = async (file: File | null) => {
    if (!file) return;
    if (file.size > 256 * 1024) {
      notify('File must be 256 KB or smaller.', 'error');
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/v2/player/proofs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setProofUrl(data.url);
      notify('Screenshot uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder?.id || paymentRef.trim().length < 4) return;
    setBusy(true);
    try {
      await submitPaymentProof(activeOrder.id, paymentRef, proofUrl);
      setPaymentRef('');
      setProofUrl('');
      notify('Payment reference submitted for verification.', 'success');
      await loadOrders();
    } catch(e){notify((e as Error).message,'error');} finally {
      setBusy(false);
    }
  };

  const handleCancel = async (orderId: string) => {
    setBusy(true);
    try {
      await cancelUnpaidOrder(orderId);
      notify('Unpaid order cancelled.', 'info');
      await loadOrders();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">Player Portal</p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">My Orders & Receipts</h1>
        </div>
        <button
          type="button"
          onClick={() => {void unlockCelebrationAudio();void loadOrders();}}
          className="h-10 border border-white/15 px-4 text-xs font-medium text-[#f5f3ee] hover:border-[#d9a94e]"
        >
          Refresh Status
        </button>
      </div>

      {loading ? (
        <div className="mt-8 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 border border-white/10 nk-skeleton" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 border border-white/10 bg-[#14151b] p-12 text-center">
          <PackageCheck className="mx-auto h-10 w-10 text-[#7e7a72] mb-3" />
          <p className="text-base font-medium text-[#f5f3ee]">No orders yet</p>
          <p className="mt-1 text-xs text-[#9e9a92]">Your NK SMP purchases and receipts will appear here.</p>
          <button
            type="button"
            onClick={() => navigate('ranks')}
            className="mt-5 bg-[#d9a94e] px-5 py-2.5 text-xs font-semibold text-[#08080a]"
          >
            Explore Store
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            {orders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => setActiveOrderId(order.id || null)}
                className={`w-full border p-4 text-left transition-colors ${
                  activeOrderId === order.id
                    ? 'border-[#d9a94e] bg-[#181922]'
                    : 'border-white/10 bg-[#121319] hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#ecc472]">{order.testMode?'TEST · ':''}{order.orderCode}</span>
                  <span className="text-xs text-[#9e9a92]">{formatDate(order.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#f5f3ee]">
                  {order.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className={statusColor(order.status)}>{order.status} · {gameModeLabel(order.gameMode)}</span>
                  <span className="font-mono tabular-nums text-[#f5f3ee]">
                    {formatMoney(order.finalRegional, order.region)}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {!activeOrder ? (
              <div className="border border-white/10 bg-[#121319] p-10 text-center text-sm text-[#9e9a92]">
                Select an order from the list to view receipt details or submit payment reference.
              </div>
            ) : (
              <div className="border border-[#d9a94e]/25 bg-[#121319] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <p className="font-mono text-xs text-[#d9a94e]">{activeOrder.orderCode}</p>
                    <h2 className="mt-1 font-[var(--font-display)] text-xl font-bold text-[#f5f3ee]">
                      Receipt & Order Status
                    </h2>
                    <p className="mt-1 text-xs text-[#9e9a92]">
                      {activeOrder.minecraftUsername} · {activeOrder.platform} · {gameModeLabel(activeOrder.gameMode)} · {activeOrder.region === 'IN' ? 'India (INR)' : 'Pakistan (PKR)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {(activeOrder.status === 'Delivered'||isPaymentApproved(activeOrder.status)) && (
                      <button
                        type="button"
                        onClick={() => {void unlockCelebrationAudio();setCelebrationOrder(activeOrder);}}
                        className="inline-flex h-9 items-center gap-1.5 bg-[#d9a94e] px-3 text-xs font-semibold text-[#08080a]"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Replay Celebration
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-9 items-center gap-1.5 border border-white/15 px-3 text-xs text-[#f5f3ee] hover:border-[#d9a94e]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-[#9e9a92]">Order Status</p>
                    <p className={`mt-0.5 font-semibold ${statusColor(activeOrder.status)}`}>{activeOrder.status}</p>
                  </div>
                  <div>
                    <p className="text-[#9e9a92]">Reference ID</p>
                    <p className="mt-0.5 font-mono text-[#f5f3ee]">{activeOrder.paymentRef || 'Not submitted'}</p>
                  </div>
                  <div>
                    <p className="text-[#9e9a92]">Final Amount</p>
                    <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#ecc472]">
                      {formatMoney(activeOrder.finalRegional, activeOrder.region)}
                    </p>
                  </div>
                </div>

                <ul className="divide-y divide-white/10 border-y border-white/10 text-sm">
                  {activeOrder.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between py-2.5">
                      <span className="text-[#d8d4cb]">{item.name} ×{item.quantity}</span>
                      <span className="font-mono tabular-nums text-[#f5f3ee]">{formatMoney(item.finalUnitInr*item.quantity*(activeOrder.region==='PK'?(activeOrder.finalInr?activeOrder.finalRegional/activeOrder.finalInr:1):1),activeOrder.region)}</span>
                    </li>
                  ))}
                </ul>

                {activeOrder.adminNotes && (
                  <div className="border border-white/10 bg-[#0e0f13] p-3 text-xs text-[#c7c3ba]">
                    <span className="font-semibold text-[#f5f3ee]">Staff Note: </span>
                    {activeOrder.adminNotes}
                  </div>
                )}

                {activeOrder.testMode&&(activeOrder.status==='Pending Payment'||activeOrder.status==='Payment Rejected')&&<div className="border border-amber-400/30 p-4 space-y-2"><p className="text-sm text-amber-300">Test order — no payment needed. Simulate a payment to send it for admin approval.</p><button disabled={busy} type="button" onClick={async()=>{if(!activeOrder.id)return;void unlockCelebrationAudio();setBusy(true);try{await simulateTestPayment(activeOrder.id);notify('Test payment submitted.','success');await loadOrders();}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}}} className="bg-[#d9a94e] text-[#08080a] px-4 py-3 font-semibold">Simulate test payment</button></div>}
                {(activeOrder.status === 'Pending Payment'||activeOrder.status === 'Payment Rejected') && (
                  <form onSubmit={handleSubmitRef} className="space-y-4 border-t border-white/10 pt-4">
                    <p className="text-xs text-[#ecc472]">
                      {activeOrder.testMode?'TEST ONLY – use a dummy reference and dummy screenshot. Do not send money.':'Complete your payment using the saved order details and submit your reference below.'}
                    </p>
                    {activeOrder.paymentMethod && !activeOrder.testMode && <div className="border border-white/10 p-3 text-sm space-y-1 break-all">{activeOrder.paymentMethod.qrImage&&<img src={activeOrder.paymentMethod.qrImage} className="w-48 h-48 object-contain bg-white" alt="Saved payment QR"/>}{Object.entries({Method:activeOrder.paymentMethod.label,'Account holder':activeOrder.paymentMethod.accountTitle,'UPI / Wallet':activeOrder.paymentMethod.handle,Bank:activeOrder.paymentMethod.bankName,'Account number':activeOrder.paymentMethod.accountNumber,IFSC:activeOrder.paymentMethod.ifsc,IBAN:activeOrder.paymentMethod.iban,Branch:activeOrder.paymentMethod.branch,Instructions:activeOrder.paymentMethod.instructions}).map(([label,value])=>value?<p key={label}>{label}: {value}</p>:null)}</div>}
                    <input
                      type="text"
                      required
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="Transaction Reference / UTR / TID"
                      className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex h-10 cursor-pointer items-center gap-2 border border-white/15 px-3 text-xs text-[#d8d4cb] hover:border-[#d9a94e]">
                        <Upload className="h-3.5 w-3.5 text-[#d9a94e]" />
                        {proofUrl ? 'Proof Attached' : 'Upload Proof'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void handleUploadProof(e.target.files?.[0] || null)}
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy}
                        className="h-10 bg-[#d9a94e] px-5 text-xs font-semibold text-[#08080a] disabled:opacity-50"
                      >
                        Submit Reference
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => activeOrder.id && void handleCancel(activeOrder.id)}
                        className="h-10 border border-rose-500/40 px-4 text-xs text-rose-400"
                      >
                        Cancel Order
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
