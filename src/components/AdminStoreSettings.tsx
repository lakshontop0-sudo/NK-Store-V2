import {useState,useEffect} from 'react';
import {api} from '../lib/phase2Api.ts';
import {gameModeLabel} from '../types/store.ts';
export function AdminStoreSettings({notify,refreshCatalog}:{notify:(s:string,t?:'success'|'error'|'info')=>void;refreshCatalog:()=>Promise<void>}){
 const [rate,setRate]=useState(''),[test,setTest]=useState(true),[busy,setBusy]=useState(false);
 useEffect(()=>{api<{pkrRate:number,testMode:boolean}>('/admin/settings').then(d=>{setRate(String(d.pkrRate));setTest(d.testMode);}).catch(e=>notify(e.message,'error'));},[notify]);
 return <form className="space-y-4 border border-white/10 bg-[#121319] p-5" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await api('/admin/settings','PUT',{pkrRate:Number(rate)});await refreshCatalog();notify('Exchange rate saved.','success');}catch(e){notify((e as Error).message,'error');}finally{setBusy(false);}}}>
 <h2 className="font-semibold">Currency settings</h2><p className="text-sm text-amber-300">{test?'Test mode: real payment details hidden.':'Live payment mode: manual verification required.'}</p>
 <label className="block text-sm">PKR per ₹1 (fixed store rate, not a live forex feed)<input type="number" required min=".01" max="100" step=".01" value={rate} onChange={e=>setRate(e.target.value)} className="ml-3 border border-white/15 bg-[#0e0f13] p-2"/></label><button disabled={busy} className="bg-[#d9a94e] text-[#08080a] px-4 py-2 font-semibold">Save rate</button></form>
}
export function AdminCustomers({notify}:{notify:(s:string,t?:'success'|'error'|'info')=>void}){
 const [rows,setRows]=useState<any[]>([]),[search,setSearch]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{api<any[]>('/admin/customers').then(setRows).catch(e=>notify(e.message,'error')).finally(()=>setLoading(false));},[notify]);
 return <section className="space-y-3 border border-white/10 bg-[#121319] p-5"><h2 className="font-semibold">Recent customer accounts</h2><input placeholder="Search name or email" value={search} onChange={e=>setSearch(e.target.value)} className="w-full border border-white/15 bg-[#0e0f13] p-2"/>
 {loading?<p>Loading…</p>:rows.filter(r=>(r.email+' '+r.displayName).toLowerCase().includes(search.toLowerCase())).map(r=><div key={r.uid} className="border border-white/10 p-3 text-sm break-all"><strong>{r.displayName}</strong><p>{r.email}</p><p className="text-xs text-[#9e9a92]">{r.region} · {gameModeLabel(r.gameMode)} · {r.orders} orders</p></div>)}{!loading&&!rows.length&&<p>No registered players.</p>}</section>
}
