import { useStore } from '../context/StoreContext.tsx';
import type { PolicyPage } from '../types/store.ts';

const POLICY_TABS: { id: PolicyPage['id']; label: string }[] = [
  { id: 'terms', label: 'Terms' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'refund', label: 'Refund' },
  { id: 'payment', label: 'Payment' },
  { id: 'delivery', label: 'Delivery' },
];

export function PoliciesPage() {
  const { policies, selectedPolicyId, navigate } = useStore();
  const active = policies.find((p) => p.id === selectedPolicyId) || policies[0];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">Store Policies</p>
      <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">
        {active?.title || 'Policies'}
      </h1>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-white/10 pb-4">
        {POLICY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate('policies', { policyId: tab.id })}
            className={`h-9 px-4 text-xs font-medium transition-colors ${
              selectedPolicyId === tab.id
                ? 'bg-[#d9a94e] text-[#08080a]'
                : 'border border-white/10 bg-[#14151b] text-[#b4b0a7] hover:text-[#f5f3ee]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <article className="mt-8 border border-white/10 bg-[#121319] p-6 sm:p-8 text-sm leading-relaxed text-[#d4d0c7] whitespace-pre-wrap">
        {active?.body}
      </article>
      <p className="mt-4 text-xs text-[#7e7a72]">
        Administrators can edit all policy texts from the Admin Console → Policies tab.
      </p>
    </div>
  );
}
