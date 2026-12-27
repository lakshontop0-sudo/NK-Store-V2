import { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext.tsx';
import { PAYMENT_LABELS, type RegionalPaymentMethod } from '../types/payment.ts';
import { convertInrToRegional, formatMoney, getEffectiveInr } from '../types/store.ts';

export function CheckoutPage() {
  const { cart, region, setRegion, pkrRate, subtotalInr, discountInr, finalInr, navigate } = useStore();
  const [methods,setMethods] = useState<RegionalPaymentMethod[]>([]);
  const [selectedId,setSelectedId] = useState('');
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    setMethods([]); setSelectedId(''); setError(''); setLoading(true);
    fetch('/api/payment-methods/'+region,{signal:controller.signal,cache:'no-store'})
      .then(async response=>{const data=await response.json(); if(!response.ok)throw new Error(data.error || 'Payment methods unavailable.'); return data;})
      .then(data=>{if(!controller.signal.aborted) setMethods(data.methods.filter((m:RegionalPaymentMethod)=>m.region===region&&m.enabled));})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[region,revision]);
  const visible = methods.filter(m=>m.region===region&&m.enabled);
  const selected = visible.find(m=>m.id===selectedId) || visible[0];
  const money = (inr:number)=>formatMoney(convertInrToRegional(inr,region,pkrRate),region);
  const detail = (label:string,value:string) => value ? <p className="break-all"><strong className="text-[#f5f3ee]">{label}: </strong>{value}</p>:null;
  return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
    <div className="border-b border-white/10 pb-5"><h1 className="font-[var(--font-display)] text-3xl font-bold">Checkout</h1><p className="mt-2 text-sm text-amber-300">Development preview — real payments, orders and Minecraft delivery are disabled. Do not send money.</p></div>
    <div className="mt-8 grid gap-6 lg:grid-cols-5">
      <section className="space-y-5 border border-white/10 bg-[#121319] p-6 lg:col-span-3">
        <h2 className="text-lg font-semibold">Payment region</h2>
        <div className="grid grid-cols-2 gap-2">{(['IN','PK'] as const).map(r=><button key={r} type="button" onClick={()=>setRegion(r)} className={'border px-3 py-3 text-sm '+(r===region?'border-[#d9a94e] text-[#ecc472] bg-[#d9a94e]/10':'border-white/15 text-[#b4b0a7]')}>{r==='IN'?'India · INR':'Pakistan · PKR'}</button>)}</div>
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Payment method</h2><button type="button" onClick={()=>setRevision(n=>n+1)} className="text-xs text-[#ecc472]">Refresh methods</button></div>
        {loading ? <p className="text-sm">Loading payment methods…</p> : error ? <p role="alert" className="text-sm text-rose-400">{error}</p> : !visible.length ? <p className="text-sm text-[#b4b0a7]">No enabled payment methods are configured for this region.</p> :
          <><div className="grid gap-2 sm:grid-cols-2">{visible.map(m=><button key={m.id} type="button" onClick={()=>setSelectedId(m.id)} className={'p-3 text-left border '+(selected?.id===m.id?'border-[#d9a94e] bg-[#d9a94e]/10':'border-white/15')}><span className="font-semibold">{m.label}</span><span className="block text-xs text-[#b4b0a7]">{PAYMENT_LABELS[m.kind]}</span></button>)}</div>
            {selected&&<div className="border border-white/10 bg-[#0e0f13] p-4 space-y-3 text-sm text-[#b4b0a7]">
              {selected.qrImage&&<img alt="Configured test payment QR" src={selected.qrImage} className="mx-auto h-48 w-48 bg-white object-contain p-3"/>}
              {detail('Account holder',selected.accountTitle)}{detail(selected.kind==='upi'?'UPI ID':'Wallet number',selected.handle)}
              {detail('Bank name',selected.bankName)}{detail('Account number',selected.accountNumber)}{detail('IFSC',selected.ifsc)}{detail('IBAN',selected.iban)}{detail('Branch',selected.branch)}{detail('Instructions',selected.instructions)}
            </div>}</>}
      </section>
      <section className="border border-white/10 bg-[#14151b] p-6 h-fit lg:col-span-2">
        <h2 className="text-lg font-semibold">Order summary</h2>
        {cart.length ? <ul className="mt-3 divide-y divide-white/10">{cart.map(item=><li key={item.productId} className="flex justify-between gap-3 py-3 text-sm"><span>{item.name} ×{item.quantity}</span><span className="font-mono">{money(getEffectiveInr(item.priceInr,item.discountPercent)*item.quantity)}</span></li>)}</ul> : <p className="my-4 text-sm text-[#b4b0a7]">Your cart is empty.</p>}
        <div className="border-t border-white/10 pt-3 space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{money(subtotalInr)}</span></div>{discountInr>0&&<div className="flex justify-between text-emerald-400"><span>Discount</span><span>−{money(discountInr)}</span></div>}<div className="flex justify-between font-bold text-lg text-[#ecc472]"><span>Preview total</span><span>{money(finalInr)}</span></div></div>
        <button disabled className="mt-5 w-full border border-white/10 bg-white/5 p-3 text-sm text-[#9e9a92]">Live checkout disabled</button>
        <button onClick={()=>navigate('ranks')} className="mt-3 w-full border border-[#d9a94e]/50 p-3 text-sm text-[#ecc472]">Continue shopping</button>
      </section>
    </div>
  </div>;
}
