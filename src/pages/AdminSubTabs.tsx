import { getAdminBearer } from '../lib/phase2Api.ts';
import { useCallback, useEffect, useState } from 'react';
import { Play, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  addTicketMessage,
  addTicketPrivateNote,
  adminUpdateOrder,
  deleteCoupon,
  fetchAdminPaymentConfig,
  fetchAuditLogs,
  fetchDeliveryConfigs,
  fetchDeliveryJobs,
  fetchTicketMessages,
  fetchTicketPrivateNotes,
  listAdmins,
  removeAdmin,
  saveCoupon,
  saveDeliveryConfig,
  savePolicy,
  saveRegionalPaymentConfig,
  updateDeliveryJob,
  updateTicketStatus,
  upsertAdmin,
  formatDate,
} from '../lib/storeService.ts';
import type {
  AdminRole,
  AdminUser,
  AuditLog,
  Coupon,
  DeliveryConfig,
  DeliveryJob,
  Order,
  PaymentConfig,
  PolicyPage,
  PrivateNote,
  RegionCode,
  SupportTicket,
  TicketMessage,
} from '../types/store.ts';

interface ActorProps {
  actor: { uid: string; email: string; role: AdminRole };
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

// ---------- Regional Payments Tab ----------
export function AdminPaymentsTab({ actor, notify }: ActorProps) {
  const allowedRegions: RegionCode[] =
    actor.role === 'super_admin' ? ['IN', 'PK'] : actor.role === 'india_owner' ? ['IN'] : ['PK'];
  const [region, setRegion] = useState<RegionCode>(allowedRegions[0]);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchAdminPaymentConfig(region).then(setConfig).catch(() => notify('Cannot access restricted region.', 'error'));
  }, [region, notify]);

  const handleQrUpload = async (file: File | null) => {
    if (!file || !config) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/uploads/payment-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setConfig({ ...config, qrImageUrl: data.url });
      notify('QR image uploaded. Click Save Configuration to publish.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      await saveRegionalPaymentConfig(config, actor);
      notify(`${config.region === 'IN' ? 'India' : 'Pakistan'} payment configuration saved.`, 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {allowedRegions.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRegion(r)}
            className={`h-10 px-5 text-xs font-semibold ${
              region === r ? 'bg-[#d9a94e] text-[#08080a]' : 'border border-white/15 bg-[#121319] text-[#b4b0a7]'
            }`}
          >
            {r === 'IN' ? 'India Owner Config (INR)' : 'Pakistan Owner Config (PKR)'}
          </button>
        ))}
      </div>

      {actor.role !== 'super_admin' && (
        <p className="text-xs text-[#9e9a92]">
          Regional access enforced: you can only view and manage {actor.role === 'india_owner' ? 'India (INR)' : 'Pakistan (PKR)'} payment configuration.
        </p>
      )}

      {config && (
        <form onSubmit={handleSave} className="grid grid-cols-1 gap-5 border border-white/10 bg-[#121319] p-6 lg:grid-cols-2">
          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">Account / Merchant Title</label>
            <input
              type="text"
              value={config.accountTitle || ''}
              onChange={(e) => setConfig({ ...config, accountTitle: e.target.value })}
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">UPI ID / Account Number</label>
            <input
              type="text"
              value={config.paymentHandle || ''}
              onChange={(e) => setConfig({ ...config, paymentHandle: e.target.value })}
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm font-mono text-[#f5f3ee]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">QR Image URL or Upload</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={config.qrImageUrl || ''}
                onChange={(e) => setConfig({ ...config, qrImageUrl: e.target.value })}
                placeholder="https://... or upload"
                className="h-10 flex-1 border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]"
              />
              <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 border border-[#d9a94e]/45 px-3 text-xs text-[#ecc472]">
                <Upload className="h-3.5 w-3.5" />
                QR
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleQrUpload(e.target.files?.[0] || null)} />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">INR → {config.currency} Rate</label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              value={config.exchangeRate}
              disabled={config.region === 'IN'}
              onChange={(e) => setConfig({ ...config, exchangeRate: Number(e.target.value) || 1 })}
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm font-mono text-[#f5f3ee] disabled:opacity-60"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs text-[#b4b0a7] mb-1">Checkout Instructions</label>
            <textarea
              rows={3}
              value={config.instructions}
              onChange={(e) => setConfig({ ...config, instructions: e.target.value })}
              className="w-full border border-white/15 bg-[#0e0f13] p-3 text-sm text-[#f5f3ee]"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs text-[#b4b0a7] mb-1">Reference Requirement Hint</label>
            <input
              type="text"
              value={config.referenceRequirement}
              onChange={(e) => setConfig({ ...config, referenceRequirement: e.target.value })}
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee]"
            />
          </div>
          <div className="lg:col-span-2 flex items-center justify-between pt-2">
            <button
              type="submit"
              disabled={saving}
              className="h-11 bg-[#d9a94e] px-6 text-sm font-semibold text-[#08080a] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
            {config.qrImageUrl && (
              <img src={config.qrImageUrl} alt="QR preview" className="h-16 w-16 bg-white p-1 object-contain" />
            )}
          </div>
        </form>
      )}
    </div>
  );
}

// ---------- Coupons Tab ----------
export function AdminCouponsTab({
  actor,
  notify,
  coupons,
  refreshCatalog,
}: ActorProps & { coupons: Coupon[]; refreshCatalog: () => Promise<void> }) {
  const [draft, setDraft] = useState<Coupon>({
    id: '',
    code: '',
    title: '',
    description: '',
    discountType: 'percent',
    discountValue: 10,
    minOrderInr: 0,
    maxUses: 100,
    usedCount: 0,
    perPlayerLimit: 1,
    regionRestriction: 'ALL',
    active: true,
    startAt: '2026-01-01',
    expiresAt: '2027-12-31',
  });

  if (actor.role !== 'super_admin') {
    return <p className="text-sm text-[#9e9a92]">Coupon & offer management is restricted to Super Admin.</p>;
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.code.trim()) return;
    await saveCoupon({ ...draft, id: draft.id || `coupon-${draft.code.toLowerCase()}` }, actor);
    notify(`Coupon ${draft.code.toUpperCase()} saved.`, 'success');
    setDraft({
      id: '',
      code: '',
      title: '',
      description: '',
      discountType: 'percent',
      discountValue: 10,
      minOrderInr: 0,
      maxUses: 100,
      usedCount: 0,
      perPlayerLimit: 1,
      regionRestriction: 'ALL',
      active: true,
      startAt: '2026-01-01',
      expiresAt: '2027-12-31',
    });
    await refreshCatalog();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form onSubmit={handleSave} className="lg:col-span-5 space-y-3 border border-white/10 bg-[#121319] p-5 h-fit">
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[#f5f3ee]">Create / Edit Coupon</h3>
        <input
          required
          placeholder="CODE (e.g. NK10)"
          value={draft.code}
          onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
          className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee]"
        />
        <input
          required
          placeholder="Offer Title"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee]"
        />
        <div className="grid grid-cols-2 gap-2">
          <select
            value={draft.discountType}
            onChange={(e) => setDraft({ ...draft, discountType: e.target.value as 'percent' | 'fixed' })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-2 text-xs text-[#f5f3ee]"
          >
            <option value="percent">Percent (%)</option>
            <option value="fixed">Fixed (INR)</option>
          </select>
          <input
            type="number"
            min="1"
            value={draft.discountValue}
            onChange={(e) => setDraft({ ...draft, discountValue: Number(e.target.value) })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min INR"
            value={draft.minOrderInr || 0}
            onChange={(e) => setDraft({ ...draft, minOrderInr: Number(e.target.value) })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee]"
          />
          <select
            value={draft.regionRestriction}
            onChange={(e) => setDraft({ ...draft, regionRestriction: e.target.value as 'ALL' | RegionCode })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-2 text-xs text-[#f5f3ee]"
          >
            <option value="ALL">IN & PK</option>
            <option value="IN">India Only</option>
            <option value="PK">Pakistan Only</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            value={draft.startAt || ''}
            onChange={(e) => setDraft({ ...draft, startAt: e.target.value })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-2 text-xs text-[#f5f3ee]"
          />
          <input
            type="date"
            value={draft.expiresAt || ''}
            onChange={(e) => setDraft({ ...draft, expiresAt: e.target.value })}
            className="h-10 border border-white/15 bg-[#0e0f13] px-2 text-xs text-[#f5f3ee]"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-[#c7c3ba]">
          <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
          Active
        </label>
        <button type="submit" className="h-10 w-full bg-[#d9a94e] text-xs font-semibold text-[#08080a]">
          Save Coupon
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {coupons.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#121319] p-4">
            <div>
              <p className="font-mono text-sm font-semibold text-[#ecc472]">{c.code} · {c.active ? 'Active' : 'Disabled'}</p>
              <p className="text-xs text-[#f5f3ee]">{c.title}</p>
              <p className="text-xs text-[#9e9a92]">
                {c.discountType === 'percent' ? `${c.discountValue}%` : `₹${c.discountValue}`} off · Min ₹{c.minOrderInr || 0} · Region {c.regionRestriction}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDraft(c)} className="h-8 border border-white/15 px-3 text-xs text-[#f5f3ee]">
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteCoupon(c.id, actor);
                  await refreshCatalog();
                  notify(`Deleted ${c.code}.`, 'info');
                }}
                className="h-8 border border-rose-500/40 px-2.5 text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Delivery Queue & Templates Tab ----------
export function AdminDeliveryTab({
  actor,
  notify,
  orders,
  refreshOrders,
}: ActorProps & { orders: Order[]; refreshOrders: () => Promise<void> }) {
  const [configs, setConfigs] = useState<DeliveryConfig[]>([]);
  const [jobs, setJobs] = useState<DeliveryJob[]>([]);
  const [bridgeNotice, setBridgeNotice] = useState('');

  const loadAll = useCallback(async () => {
    const [j, statusResp] = await Promise.all([
      fetchDeliveryJobs(actor.role),
      fetch('/api/delivery/status').then((r) => r.json()).catch(() => ({ notice: '' })),
    ]);
    setJobs(j);
    setBridgeNotice(statusResp.notice || '');
    if (actor.role === 'super_admin') {
      const c = await fetchDeliveryConfigs();
      setConfigs(c);
    }
  }, [actor.role]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const dispatchJob = async (job: DeliveryJob) => {
    if (!job.id) return;
    try {
      const tpl = configs.find((c) => c.category === job.category)?.commandTemplate || job.commandPreview || '# PLACEHOLDER';
      const resp = await fetch('/api/delivery/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          idempotencyKey: job.idempotencyKey,
          orderCode: job.orderCode,
          playerName: job.playerName,
          category: job.category,
          productName: job.productName,
          quantity: job.quantity,
          commandTemplate: tpl,
        }),
      });
      const data = await resp.json();
      if (data.status === 'delivered') {
        await updateDeliveryJob(job.id, {
          status: 'delivered',
          attempts: job.attempts + 1,
          lastError: '',
          commandPreview: data.commandPreview || job.commandPreview,
        });
        const parent = orders.find((o) => o.id === job.orderId);
        if (parent) {
          await adminUpdateOrder(parent, { status: 'Delivered', markDelivered: true }, actor);
          await refreshOrders();
        }
        notify(`Job ${job.orderCode} delivered!`, 'success');
      } else if (data.status === 'queued') {
        await updateDeliveryJob(job.id, {
          status: 'queued',
          attempts: job.attempts + 1,
          lastError: data.message,
          commandPreview: data.commandPreview || job.commandPreview,
        });
        notify(data.message, 'info');
      } else {
        await updateDeliveryJob(job.id, {
          status: 'failed',
          attempts: job.attempts + 1,
          lastError: data.error || 'Bridge failed.',
        });
        notify(data.error || 'Delivery failed; job remains retryable.', 'error');
      }
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Dispatch error.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="border border-[#d9a94e]/25 bg-[#121319] p-4 text-xs text-[#c7c3ba]">
        <p className="font-semibold text-[#ecc472]">Minecraft Integration · nksmp.xyz:19149</p>
        <p className="mt-1">{bridgeNotice || 'Delivery bridge status loaded.'}</p>
      </div>

      {/* Command Templates (Super Admin Only) */}
      {actor.role === 'super_admin' && (
        <div className="space-y-3">
          <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">
            Command Templates (Super Admin)
          </h3>
          <p className="text-xs text-[#9e9a92]">
            Supported placeholders: <span className="font-mono text-[#ecc472]">{'{player}'} {'{quantity}'} {'{product}'} {'{order_id}'}</span>. Never commit RCON secrets to frontend code.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {configs.map((cfg, idx) => (
              <div key={cfg.category} className="border border-white/10 bg-[#121319] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#ecc472]">{cfg.category}</span>
                  <label className="flex items-center gap-1.5 text-xs text-[#b4b0a7]">
                    <input
                      type="checkbox"
                      checked={cfg.enabled}
                      onChange={(e) => {
                        const copy = [...configs];
                        copy[idx] = { ...cfg, enabled: e.target.checked };
                        setConfigs(copy);
                      }}
                    />
                    Enabled
                  </label>
                </div>
                <input
                  type="text"
                  value={cfg.commandTemplate}
                  onChange={(e) => {
                    const copy = [...configs];
                    copy[idx] = { ...cfg, commandTemplate: e.target.value };
                    setConfigs(copy);
                  }}
                  className="h-9 w-full border border-white/15 bg-[#0e0f13] px-2.5 font-mono text-xs text-[#f5f3ee]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await saveDeliveryConfig(cfg, actor);
                    notify(`Saved ${cfg.category} template.`, 'success');
                  }}
                  className="h-8 border border-[#d9a94e]/45 px-3 text-xs text-[#ecc472]"
                >
                  Save Template
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delivery Queue */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">Delivery Queue</h3>
          <button type="button" onClick={() => void loadAll()} className="inline-flex h-9 items-center gap-1.5 border border-white/15 px-3 text-xs text-[#f5f3ee]">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {jobs.length === 0 ? (
          <p className="border border-white/10 bg-[#121319] p-6 text-xs text-[#9e9a92]">
            No delivery jobs queued yet. Approve an order payment and click "Queue Delivery" in Orders.
          </p>
        ) : (
          <div className="space-y-2.5">
            {jobs.map((job) => (
              <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#121319] p-4 text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-[#ecc472]">
                    {job.orderCode} · {job.playerName} · {job.productName} ×{job.quantity}
                  </p>
                  <p className="mt-1 text-[#9e9a92] break-all">
                    Status: <strong className="text-[#f5f3ee]">{job.status}</strong> · Attempts: {job.attempts} · Key: {job.idempotencyKey}
                  </p>
                  {job.lastError && <p className="mt-1 text-amber-300/90">{job.lastError}</p>}
                </div>
                {job.status !== 'delivered' && (
                  <button
                    type="button"
                    onClick={() => void dispatchJob(job)}
                    className="inline-flex h-9 items-center gap-1.5 bg-[#d9a94e] px-4 text-xs font-semibold text-[#08080a]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {job.status === 'failed' ? 'Retry' : 'Dispatch'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Support Staff Tab (with Private Notes) ----------
export function AdminSupportTab({
  actor,
  notify,
  tickets,
  refreshTickets,
}: ActorProps & { tickets: SupportTicket[]; refreshTickets: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [reply, setReply] = useState('');
  const [noteText, setNoteText] = useState('');

  const selected = tickets.find((t) => t.id === selectedId) || null;

  useEffect(() => {
    if (!selectedId) return;
    void Promise.all([fetchTicketMessages(selectedId,true), fetchTicketPrivateNotes(selectedId)]).then(([m, n]) => {
      setMessages(m);
      setNotes(n);
    });
  }, [selectedId]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-4 space-y-2">
        {tickets.length === 0 ? (
          <p className="text-xs text-[#9e9a92]">No tickets found for your region.</p>
        ) : (
          tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id || null)}
              className={`w-full border p-3.5 text-left text-xs ${
                selectedId === t.id ? 'border-[#d9a94e] bg-[#181922]' : 'border-white/10 bg-[#121319]'
              }`}
            >
              <p className="font-semibold text-[#f5f3ee]">{t.subject}</p>
              <p className="mt-1 text-[#9e9a92]">
                {t.region} · {t.status} · {t.userEmail}
              </p>
            </button>
          ))
        )}
      </div>

      <div className="lg:col-span-8">
        {!selected ? (
          <div className="border border-white/10 bg-[#121319] p-8 text-center text-xs text-[#9e9a92]">
            Select a ticket to reply or add internal private staff notes.
          </div>
        ) : (
          <div className="border border-white/10 bg-[#121319] p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#f5f3ee]">{selected.subject}</h3>
                <p className="text-xs text-[#9e9a92]">{selected.userEmail} · Order: {selected.orderCode || 'N/A'}</p>
                <p className="mt-2 text-xs text-[#d4d0c7] whitespace-pre-wrap">{selected.description}</p>
              {selected.attachmentUrl&&<button type="button" className="text-[#ecc472] underline text-xs" onClick={async()=>{try{const r=await fetch(selected.attachmentUrl!.replace('/api/v2/proofs/','/api/v2/admin/proofs/'),{headers:{Authorization:'Bearer '+getAdminBearer()}});if(!r.ok)throw new Error('Attachment unavailable.');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='ticket-evidence';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){notify((e as Error).message,'error');}}}>Download private attachment</button>}
              </div>
              <select
                value={selected.status}
                onChange={async (e) => {
                  if (!selected.id) return;
                  await updateTicketStatus(selected.id, e.target.value as SupportTicket['status'], actor.email, selected.region, actor);
                  await refreshTickets();
                  notify('Ticket status updated.', 'success');
                }}
                className="h-9 border border-white/15 bg-[#0e0f13] px-2.5 text-xs text-[#f5f3ee]"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#f5f3ee]">Public Conversation</p>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {messages.map((m) => (
                  <div key={m.id} className="border border-white/10 bg-[#0e0f13] p-2.5 text-xs">
                    <p className="font-semibold text-[#ecc472]">{m.senderName} ({m.senderRole})</p>
                    <p className="mt-0.5 text-[#d8d4cb]">{m.body}</p>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selected.id || !reply.trim()) return;
                  await addTicketMessage(selected.id, {
                    senderUid: actor.uid,
                    senderName: actor.email.split('@')[0],
                    senderRole: 'staff',
                    body: reply.trim(),
                  });
                  setReply('');
                  setMessages(await fetchTicketMessages(selected.id,true));
                }}
                className="flex gap-2"
              >
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply visible to player..."
                  className="h-9 flex-1 border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]"
                />
                <button type="submit" className="h-9 bg-[#d9a94e] px-4 text-xs font-semibold text-[#08080a]">
                  Reply
                </button>
              </form>
            </div>

            <div className="border-t border-white/10 pt-4 space-y-2">
              <p className="text-xs font-semibold text-amber-300">Private Staff Notes (Hidden from Player)</p>
              <div className="max-h-36 space-y-2 overflow-y-auto">
                {notes.map((n) => (
                  <div key={n.id} className="border border-amber-400/25 bg-amber-400/5 p-2.5 text-xs">
                    <p className="text-[11px] text-amber-300">{n.authorEmail} · {formatDate(n.createdAt)}</p>
                    <p className="mt-0.5 text-[#d8d4cb]">{n.body}</p>
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!selected.id || !noteText.trim()) return;
                  await addTicketPrivateNote(selected.id, {
                    authorUid: actor.uid,
                    authorEmail: actor.email,
                    body: noteText.trim(),
                  });
                  setNoteText('');
                  setNotes(await fetchTicketPrivateNotes(selected.id));
                  notify('Private note added.', 'success');
                }}
                className="flex gap-2"
              >
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add internal staff note..."
                  className="h-9 flex-1 border border-amber-400/30 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]"
                />
                <button type="submit" className="h-9 border border-amber-400/50 px-4 text-xs text-amber-300">
                  Add Note
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Policies, Staff RBAC & Audit Logs ----------
export function AdminPoliciesTab({
  actor,
  notify,
  policies,
  refreshCatalog,
}: ActorProps & { policies: PolicyPage[]; refreshCatalog: () => Promise<void> }) {
  const [selected, setSelected] = useState<PolicyPage['id']>('terms');
  const active = policies.find((p) => p.id === selected) || policies[0];
  const [body, setBody] = useState(active?.body || '');

  useEffect(() => {
    setBody(active?.body || '');
  }, [active]);

  if (actor.role !== 'super_admin') {
    return <p className="text-sm text-[#9e9a92]">Policy editing is restricted to Super Admin.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {policies.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelected(p.id)}
            className={`h-9 px-4 text-xs font-medium ${selected === p.id ? 'bg-[#d9a94e] text-[#08080a]' : 'border border-white/15 bg-[#121319] text-[#b4b0a7]'}`}
          >
            {p.title}
          </button>
        ))}
      </div>
      <textarea
        rows={10}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="w-full border border-white/15 bg-[#121319] p-4 text-sm text-[#f5f3ee]"
      />
      <button
        type="button"
        onClick={async () => {
          if (!active) return;
          await savePolicy({ ...active, body }, actor);
          await refreshCatalog();
          notify(`${active.title} updated.`, 'success');
        }}
        className="h-10 bg-[#d9a94e] px-6 text-xs font-semibold text-[#08080a]"
      >
        Save Policy
      </button>
    </div>
  );
}

export function AdminStaffTab({ actor, notify }: ActorProps) {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<AdminRole>('india_owner');

  const load = useCallback(async () => {
    if (actor.role !== 'super_admin') return;
    setAdmins(await listAdmins());
  }, [actor.role]);

  useEffect(() => {
    void load();
  }, [load]);

  if (actor.role !== 'super_admin') {
    return <p className="text-sm text-[#9e9a92]">Staff RBAC management is restricted to Super Admin.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await upsertAdmin({ uid: uid.trim(), email: email.trim(), displayName: displayName.trim() || email, role, active: true }, actor);
          setUid('');
          setEmail('');
          setDisplayName('');
          await load();
          notify('Staff role saved.', 'success');
        }}
        className="lg:col-span-5 space-y-3 border border-white/10 bg-[#121319] p-5 h-fit"
      >
        <h3 className="font-[var(--font-display)] text-base font-semibold text-[#f5f3ee]">Assign Staff Role</h3>
        <input required value={uid} onChange={(e) => setUid(e.target.value)} placeholder="Firebase Auth UID" className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee]" />
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Verified Email" className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]" />
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display Name" className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]" />
        <select value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-xs text-[#f5f3ee]">
          <option value="india_owner">India Owner (IN only)</option>
          <option value="pakistan_owner">Pakistan Owner (PK only)</option>
          <option value="super_admin">Super Admin (All regions)</option>
        </select>
        <button type="submit" className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#d9a94e] text-xs font-semibold text-[#08080a]">
          <Plus className="h-3.5 w-3.5" /> Assign Role
        </button>
      </form>

      <div className="lg:col-span-7 space-y-2.5">
        {admins.map((a) => (
          <div key={a.uid} className="flex items-center justify-between border border-white/10 bg-[#121319] p-4 text-xs">
            <div>
              <p className="font-semibold text-[#f5f3ee]">{a.displayName} · <span className="text-[#ecc472]">{a.role}</span></p>
              <p className="font-mono text-[#9e9a92]">{a.email} · {a.uid}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await removeAdmin(a.uid, actor);
                await load();
                notify('Staff role removed.', 'info');
              }}
              className="border border-rose-500/40 px-3 py-1.5 text-rose-400"
            >
              Revoke
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminAuditTab({ actor }: { actor: { role: AdminRole } }) {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (actor.role !== 'super_admin') return;
    void fetchAuditLogs().then(setLogs);
  }, [actor.role]);

  if (actor.role !== 'super_admin') {
    return <p className="text-sm text-[#9e9a92]">Audit logs are restricted to Super Admin.</p>;
  }

  return (
    <div className="overflow-x-auto border border-white/10 bg-[#121319]">
      <table className="w-full min-w-[680px] text-left text-xs">
        <thead className="border-b border-white/10 uppercase tracking-wider text-[#9e9a92]">
          <tr>
            <th className="px-4 py-3">Time</th>
            <th className="px-4 py-3">Actor</th>
            <th className="px-4 py-3">Action</th>
            <th className="px-4 py-3">Region</th>
            <th className="px-4 py-3">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="px-4 py-2.5 text-[#9e9a92] whitespace-nowrap">{formatDate(l.createdAt)}</td>
              <td className="px-4 py-2.5 text-[#f5f3ee]">{l.actorEmail}</td>
              <td className="px-4 py-2.5 font-mono text-[#ecc472]">{l.action}</td>
              <td className="px-4 py-2.5 text-[#b4b0a7]">{l.region}</td>
              <td className="px-4 py-2.5 text-[#c7c3ba]">{l.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
