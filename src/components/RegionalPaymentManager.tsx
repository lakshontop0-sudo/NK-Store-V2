import { useCallback, useEffect, useState } from 'react';
import { PAYMENT_KINDS, PAYMENT_LABELS, emptyPaymentDraft, type PaymentDraft, type RegionalPaymentMethod } from '../types/payment.ts';
import type { AdminRole, RegionCode } from '../types/store.ts';

type Props = { token: string; role: AdminRole; notify: (text: string, tone?: 'success' | 'error' | 'info') => void };
const fieldClass = 'mt-1 w-full border border-white/15 bg-[#0e0f13] p-2.5 text-sm text-[#f5f3ee]';
async function adminRequest(token: string, path: string, options: RequestInit = {}) {
  const response = await fetch('/api/admin/payment-methods/' + path, {
    ...options, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, cache: 'no-store',
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}

function RegionEditor({ region, token, notify }: Props & { region: RegionCode }) {
  const [methods, setMethods] = useState<RegionalPaymentMethod[]>([]);
  const [draft, setDraft] = useState<PaymentDraft>(emptyPaymentDraft(region));
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setLoading(true);
    try { const data = await adminRequest(token, region); setMethods(data.methods); setError(''); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [token, region]);
  useEffect(() => { void refresh(); }, [refresh]);
  const reset = () => { setDraft(emptyPaymentDraft(region)); setEditing(null); };
  const edit = (method: RegionalPaymentMethod) => {
    const { id, region: _region, ...fields } = method;
    setEditing(id); setDraft(fields);
  };
  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      await adminRequest(token, region + (editing ? '/' + editing : ''), {
        method: editing ? 'PUT' : 'POST', body: JSON.stringify(draft),
      });
      notify('Payment method saved.', 'success'); reset(); await refresh();
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  async function remove(method: RegionalPaymentMethod) {
    if (!window.confirm('Delete ' + method.label + '? It will no longer appear to players.')) return;
    setSaving(true);
    try {
      await adminRequest(token, region + '/' + method.id, { method: 'DELETE' });
      if (editing === method.id) reset();
      notify('Payment method deleted.', 'success'); await refresh();
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  function field(key: keyof Pick<PaymentDraft, 'label'|'accountTitle'|'handle'|'bankName'|'accountNumber'|'ifsc'|'iban'|'branch'>, label: string, maxLength: number) {
    return <label className="block text-xs text-[#b4b0a7]">{label}
      <input className={fieldClass} maxLength={maxLength} value={draft[key]} onChange={e => setDraft(old => ({...old, [key]: e.target.value}))}/>
    </label>;
  }
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 256*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) {
      notify('Choose a PNG, JPEG or WebP QR image up to 256 KB.', 'error'); return;
    }
    const reader = new FileReader();
    reader.onload = () => setDraft(old => ({ ...old, qrImage: String(reader.result) }));
    reader.onerror = () => notify('Unable to read QR image.', 'error');
    reader.readAsDataURL(file);
  }
  return <div className="grid gap-6 lg:grid-cols-2">
    <section className="border border-white/10 bg-[#121319] p-5 space-y-4">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Configured methods</h2><button type="button" onClick={reset} className="border border-[#d9a94e] px-3 py-2 text-xs text-[#ecc472]">+ Add method</button></div>
      <p className="text-xs text-[#9e9a92]">Methods are shown to eligible players. Test mode hides account details until live payments are enabled in Render.</p>
      {loading ? <p>Loading…</p> : error ? <p role="alert" className="text-sm text-rose-400">{error}</p> :
        methods.length === 0 ? <p className="text-sm text-[#9e9a92]">No payment methods yet.</p> :
        methods.map(m => <div key={m.id} className="flex flex-wrap justify-between gap-3 border border-white/10 p-3">
          <div><p className="font-semibold">{m.label}</p><p className="text-xs text-[#b4b0a7]">{PAYMENT_LABELS[m.kind]} · {m.enabled ? 'Enabled' : 'Disabled'}</p></div>
          <div className="flex gap-3 text-xs"><button disabled={saving} onClick={() => edit(m)} className="text-[#ecc472]">Edit</button><button disabled={saving} onClick={() => void remove(m)} className="text-rose-400">Delete</button></div>
        </div>)}
    </section>
    <form onSubmit={save} className="border border-white/10 bg-[#121319] p-5 space-y-4">
      <h2 className="text-lg font-semibold">{editing ? 'Edit payment method' : 'Add payment method'}</h2>
      <label className="block text-xs text-[#b4b0a7]">Method type<select className={fieldClass} value={draft.kind} onChange={e => {
        const kind = e.target.value as PaymentDraft['kind']; setDraft(old => ({ ...old, kind, label: PAYMENT_LABELS[kind] }));
      }}>{PAYMENT_KINDS[region].map(k => <option value={k} key={k}>{PAYMENT_LABELS[k]}</option>)}</select></label>
      {field('label','Display name',60)}{field('accountTitle','Account holder name',100)}
      {draft.kind === 'bank' ? <>{field('bankName','Bank name',100)}{field('accountNumber','Account number',64)}{region==='IN'?field('ifsc','IFSC code',11):field('iban','IBAN (if applicable)',34)}{field('branch','Branch (optional)',120)}</> :
        draft.kind !== 'qr' && field('handle', draft.kind === 'upi' ? 'UPI ID' : 'Wallet / account number',120)}
      <label className="block text-xs text-[#b4b0a7]">QR image (PNG, JPEG, WebP; maximum 256 KB)<input type="file" accept="image/png,image/jpeg,image/webp" className={fieldClass} onChange={e=>void upload(e.target.files?.[0])}/></label>
      {draft.qrImage && <div className="flex gap-3 items-center"><img src={draft.qrImage} alt="QR preview" className="h-24 w-24 object-contain bg-white p-1"/><button type="button" onClick={()=>setDraft(old=>({...old,qrImage:''}))} className="text-sm text-rose-400">Remove QR</button></div>}
      <label className="block text-xs text-[#b4b0a7]">Payment instructions<textarea className={fieldClass} maxLength={1000} rows={3} value={draft.instructions} onChange={e=>setDraft(old=>({...old,instructions:e.target.value}))}/></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft(old=>({...old,enabled:e.target.checked}))}/>Enable payment method</label>
      <button disabled={saving || loading || Boolean(error)} type="submit" className="w-full bg-[#d9a94e] py-3 text-sm font-bold text-[#08080a] disabled:opacity-50">{saving?'Saving…':'Save payment method'}</button>
    </form>
  </div>;
}
export function RegionalPaymentManager(props: Props) {
  const allowed: RegionCode[] = props.role === 'super_admin' ? ['IN','PK'] : props.role === 'india_owner' ? ['IN'] : ['PK'];
  const [selected,setSelected] = useState<RegionCode>(allowed[0]);
  const region = allowed.includes(selected) ? selected : allowed[0];
  return <div className="space-y-5"><div className="flex gap-2">{allowed.map(r=><button type="button" key={r} onClick={()=>setSelected(r)} className={'px-5 py-2.5 text-sm border '+(region===r?'bg-[#d9a94e] text-black border-[#d9a94e]':'border-white/15')}>{r==='IN'?'India · INR':'Pakistan · PKR'}</button>)}</div><RegionEditor key={region} region={region} {...props}/></div>;
}
