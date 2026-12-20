import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Send, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import {
  addTicketMessage,
  createSupportTicket,
  fetchPlayerTickets,
  fetchTicketMessages,
  formatDate,
} from '../lib/storeService.ts';
import type { RegionCode, SupportTicket, TicketMessage } from '../types/store.ts';

const CATEGORIES = [
  'Payment Verification',
  'Missing Delivery',
  'Rank / Kit Question',
  'Account Issue',
  'Refund Request',
  'Other',
];

export function SupportPage() {
  const { user, profile, region, openAuthModal, notify } = useStore();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<TicketMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(false);

  // New ticket form
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [orderCode, setOrderCode] = useState('');
  const [ticketRegion, setTicketRegion] = useState<RegionCode>(region);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await fetchPlayerTickets(user.uid);
      setTickets(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void fetchTicketMessages(selectedId).then(setMessages);
  }, [selectedId]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">NK STORE Support</h1>
        <p className="mt-2 text-sm text-[#9e9a92]">Sign in to submit a support ticket and track replies from staff.</p>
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

  const selectedTicket = tickets.find((t) => t.id === selectedId) || null;

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('Evidence image must be 2 MB or smaller.', 'error');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/uploads/payment-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setAttachmentUrl(data.url);
      notify('Evidence attached.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createSupportTicket({
        userId: user.uid,
        userEmail: user.email || '',
        minecraftUsername: profile?.minecraftUsername || '',
        orderCode: orderCode.trim(),
        region: ticketRegion,
        category,
        subject: subject.trim(),
        description: description.trim(),
        attachmentUrl,
      });
      setSubject('');
      setDescription('');
      setOrderCode('');
      setAttachmentUrl('');
      notify('Support ticket submitted.', 'success');
      await loadTickets();
      if (created.id) setSelectedId(created.id);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket?.id || !replyText.trim()) return;
    await addTicketMessage(selectedTicket.id, {
      senderUid: user.uid,
      senderName: profile?.displayName || user.displayName || 'Player',
      senderRole: 'player',
      body: replyText.trim(),
    });
    setReplyText('');
    const updated = await fetchTicketMessages(selectedTicket.id);
    setMessages(updated);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">Help Desk</p>
        <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">Support Tickets</h1>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Submit New Ticket */}
        <form onSubmit={handleCreate} className="lg:col-span-5 space-y-4 border border-white/10 bg-[#121319] p-6 h-fit">
          <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee]">Open a New Ticket</h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#b4b0a7] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full border border-white/15 bg-[#0e0f13] px-2.5 text-xs text-[#f5f3ee]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#b4b0a7] mb-1">Region</label>
              <select
                value={ticketRegion}
                onChange={(e) => setTicketRegion(e.target.value as RegionCode)}
                className="h-10 w-full border border-white/15 bg-[#0e0f13] px-2.5 text-xs text-[#f5f3ee]"
              >
                <option value="IN">India</option>
                <option value="PK">Pakistan</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">Order ID (optional)</label>
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="e.g. NK-20261220-ABCD"
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 font-mono text-xs text-[#f5f3ee]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">Subject *</label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#b4b0a7] mb-1">Description *</label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full border border-white/15 bg-[#0e0f13] p-3 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
            />
          </div>

          <label className="inline-flex h-10 cursor-pointer items-center gap-2 border border-white/15 px-3 text-xs text-[#d8d4cb] hover:border-[#d9a94e]">
            <Upload className="h-3.5 w-3.5 text-[#d9a94e]" />
            {attachmentUrl ? 'Evidence Attached' : 'Attach Screenshot (optional)'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleUpload(e.target.files?.[0] || null)}
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full bg-[#d9a94e] text-sm font-semibold text-[#08080a] hover:bg-[#ecc472] disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        {/* Ticket List & Thread */}
        <div className="lg:col-span-7 space-y-5">
          {loading ? (
            <div className="h-32 border border-white/10 nk-skeleton" />
          ) : tickets.length === 0 ? (
            <div className="border border-white/10 bg-[#14151b] p-10 text-center text-sm text-[#9e9a92]">
              <MessageSquare className="mx-auto h-8 w-8 mb-2 opacity-60" />
              You have not submitted any tickets yet.
            </div>
          ) : (
            <div className="space-y-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id || null)}
                  className={`w-full border p-4 text-left transition-colors ${
                    selectedId === t.id
                      ? 'border-[#d9a94e] bg-[#181922]'
                      : 'border-white/10 bg-[#121319] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#9e9a92]">
                    <span>{t.category} · {t.region}</span>
                    <span className="capitalize text-[#ecc472]">{t.status.replace('_', ' ')}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#f5f3ee]">{t.subject}</p>
                  <p className="mt-0.5 text-xs text-[#7e7a72]">
                    {t.orderCode ? `Order ${t.orderCode} · ` : ''}{formatDate(t.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          )}

          {selectedTicket && (
            <div className="border border-[#d9a94e]/25 bg-[#121319] p-5 space-y-4">
              <div className="border-b border-white/10 pb-3">
                <h3 className="text-base font-semibold text-[#f5f3ee]">{selectedTicket.subject}</h3>
                <p className="mt-1 text-xs text-[#c7c3ba] whitespace-pre-wrap">{selectedTicket.description}</p>
              </div>

              <div className="max-h-72 space-y-3 overflow-y-auto">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`border p-3 text-xs ${
                      m.senderRole === 'staff'
                        ? 'border-[#d9a94e]/35 bg-[#d9a94e]/10'
                        : 'border-white/10 bg-[#0e0f13]'
                    }`}
                  >
                    <p className="font-semibold text-[#f5f3ee]">
                      {m.senderName} · <span className="capitalize text-[#d9a94e]">{m.senderRole}</span>
                    </p>
                    <p className="mt-1 text-[#d8d4cb] whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))}
              </div>

              {selectedTicket.status !== 'closed' && (
                <form onSubmit={handleReply} className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                    className="h-10 flex-1 border border-white/15 bg-[#0e0f13] px-3 text-sm text-[#f5f3ee] focus:border-[#d9a94e] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-1.5 bg-[#d9a94e] px-4 text-xs font-semibold text-[#08080a]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
