import { Copy, Check } from 'lucide-react';
import { useState } from 'react';
import { SERVER_INFO } from '../data/catalog.ts';
import { useStore } from '../context/StoreContext.tsx';
import type { PolicyPage } from '../types/store.ts';

const POLICY_LINKS: { id: PolicyPage['id']; label: string }[] = [
  { id: 'terms', label: 'Terms and Conditions' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'refund', label: 'Refund Policy' },
  { id: 'payment', label: 'Payment Policy' },
  { id: 'delivery', label: 'Delivery Policy' },
];

export function Footer() {
  const { navigate, notify } = useStore();
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`${SERVER_INFO.address}:${SERVER_INFO.port}`);
      setCopied(true);
      notify('Server address copied: nksmp.xyz:19149', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Copy nksmp.xyz (Port 19149)', 'info');
    }
  };

  return (
    <footer className="border-t border-[#d9a94e]/15 bg-[#0b0c10] text-[#b4b0a7]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand & Server Details */}
          <div>
            <h3 className="font-[var(--font-display)] text-lg font-bold tracking-[0.12em] text-[#f5f3ee]">
              NK STORE
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#9e9a92]">
              Official store for NK SMP. Supporting Minecraft Java & Bedrock players across India and Pakistan.
            </p>
            <button
              type="button"
              onClick={copyAddress}
              className="mt-5 inline-flex items-center gap-2 border border-[#d9a94e]/30 bg-[#14151b] px-3.5 py-2 text-xs font-mono text-[#ecc472] hover:border-[#d9a94e] transition-colors"
            >
              <span>{SERVER_INFO.address}:{SERVER_INFO.port}</span>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>

          {/* Store Navigation */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f5f3ee] mb-4">
              Store Catalogue
            </h4>
            <ul className="space-y-2.5 text-sm">
              {(['ranks', 'kits', 'keys', 'shards', 'coins', 'money', 'offers'] as const).map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => navigate(cat)}
                    className="capitalize hover:text-[#ecc472] transition-colors"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Player Help */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f5f3ee] mb-4">
              Player Services
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => navigate('orders')} className="hover:text-[#ecc472] transition-colors">
                  My Orders & Receipts
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('account')} className="hover:text-[#ecc472] transition-colors">
                  My Account
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('support')} className="hover:text-[#ecc472] transition-colors">
                  Support Tickets
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('admin')} className="text-[#d9a94e] hover:text-[#ecc472] transition-colors">
                  Admin Panel
                </button>
              </li>
              <li className="pt-2 text-xs text-[#7e7a72]">
                Regions: India (INR) · Pakistan (PKR)
              </li>
              <li className="text-xs text-[#7e7a72]">
                Platforms: Java & Bedrock Edition
              </li>
            </ul>
          </div>

          {/* Policies */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f5f3ee] mb-4">
              Policies
            </h4>
            <ul className="space-y-2.5 text-sm">
              {POLICY_LINKS.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => navigate('policies', { policyId: p.id })}
                    className="hover:text-[#ecc472] transition-colors"
                  >
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-[#7e7a72] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} NK SMP · NK STORE. Not affiliated with Mojang AB or Microsoft.</p>
          <p>Server: nksmp.xyz · Port 19149 · Social links configurable by owner</p>
        </div>
      </div>
    </footer>
  );
}
