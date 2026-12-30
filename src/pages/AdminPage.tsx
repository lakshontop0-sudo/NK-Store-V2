import { canTransition } from '../types/orderFlow.ts';
import { AdminCustomers, AdminStoreSettings } from '../components/AdminStoreSettings.tsx';
import { setAdminBearer, api } from '../lib/phase2Api.ts';
import { RegionalPaymentManager } from '../components/RegionalPaymentManager.tsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Eye, EyeOff, Lock, LogOut, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { STORE_IMAGES } from '../data/catalog.ts';
import {
  adminUpdateOrder,
  createDeliveryJobsForOrder,
  deleteProduct,
  fetchAdminOrders,
  fetchAdminTickets,
  fetchDeliveryConfigs,
  formatDate,
  saveProduct,
  seedStoreDatabase,
} from '../lib/storeService.ts';
import {
  ALL_ORDER_STATUSES,
  GAME_MODES, GAME_MODE_LABELS, gameModeLabel,
  formatMoney,
  type Order,
  type Product,
  type ProductCategory,
  type SupportTicket,
} from '../types/store.ts';
import { AdminAccessTab, type StaffAccount } from '../components/AdminAccessTab.tsx';
import {
  AdminAuditTab,
  AdminCouponsTab,
  AdminDeliveryTab,
  AdminPoliciesTab,
  AdminStaffTab,
  AdminSupportTab,
} from './AdminSubTabs.tsx';

type AdminTab =
  | 'access'
  | 'overview'
  | 'orders'
  | 'products'
  | 'payments'
  | 'coupons'
  | 'delivery'
  | 'support'
  | 'policies'
  | 'staff'
  | 'audit' | 'customers' | 'settings';

export function AdminPage() {
  const { user, adminRole, products, coupons, policies, refreshCatalog, notify, openAuthModal } = useStore();

  // In-memory-only admin panel Bearer session (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [staffUser, setStaffUser] = useState<StaffAccount | null>(null);
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  // Login / setup form state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginConfirm, setLoginConfirm] = useState('');
  const [loginDisplayName, setLoginDisplayName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderGameModeFilter,setOrderGameModeFilter]=useState('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Product editor state
  const [prodDraft, setProdDraft] = useState<Product>({
    id: '',
    name: '',
    category: 'ranks',
    subcategory: '',
    description: '',
    priceInr: 99,
    discountPercent: 0,
    imageUrl: STORE_IMAGES.rankArmor,
    featured: false,
    active: true,
    sortOrder: 100,
    allowQuantity: true,
    coinsReward: 0,
    shardsReward: 0,
    kitItems: [],
  });
  const [kitItemText, setKitItemText] = useState('');

  const checkAdminStatus = useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const resp = await fetch('/api/admin/status');
      const data = await resp.json();
      setSetupRequired(Boolean(data.setupRequired));
    } catch {
      setAuthError('Unable to reach server authentication service.');
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAdminStatus();
  }, [checkAdminStatus]);

  const effectiveRole = staffUser?.role || null;
  const hasFirestoreAdmin = Boolean(adminToken && staffUser);

  const actor = useMemo(()=>staffUser?{uid:staffUser.id,email:staffUser.username,role:staffUser.role}:null,[staffUser]);
  const loadOrdersAndTickets = useCallback(async () => {
    if(!staffUser||!adminToken)return;
    try {const [o,t]=await Promise.all([fetchAdminOrders(staffUser.role),fetchAdminTickets(staffUser.role)]);setOrders(o);setTickets(t);}
    catch(e){notify((e as Error).message,'error');}
  },[staffUser,adminToken,notify]);
  useEffect(() => {
    void loadOrdersAndTickets();
  }, [loadOrdersAndTickets]);

  const handleLockSession = useCallback(async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminBearer(null);
    setAdminToken(null);
    setStaffUser(null);
    setLoginPassword('');
    setLoginConfirm('');
    setAuthError('');
    setOrders([]);
    setTickets([]);
    void checkAdminStatus();
  }, [adminToken, checkAdminStatus]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (setupRequired) {
      if (loginPassword !== loginConfirm) {
        setAuthError('Passwords do not match.');
        return;
      }
      if (loginPassword.length < 8) {
        setAuthError('Password must be at least 8 characters.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = setupRequired ? '/api/admin/setup' : '/api/admin/login';
      const body = setupRequired
        ? {
            username: loginUsername.trim().toLowerCase(),
            displayName: loginDisplayName.trim(),
            password: loginPassword,
          }
        : {
            username: loginUsername.trim().toLowerCase(),
            password: loginPassword,
          };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setAdminBearer(data.token);
      setAdminToken(data.token);
      setStaffUser(data.staff as StaffAccount);
      setSetupRequired(false);
      setLoginPassword('');
      setLoginConfirm('');
      setTab('overview');
      notify(`Welcome, ${data.staff.displayName}.`, 'success');
    } catch {
      setAuthError('Network error while signing in. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Locked screen — nobody sees ANY admin dashboard data without matching username & password
  if (!adminToken || !staffUser || !effectiveRole || !actor) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <div className="border border-[#d9a94e]/35 bg-[#121319] p-7 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="flex h-12 w-12 items-center justify-center border border-[#d9a94e]/45 bg-[#0e0f13] text-[#d9a94e] mb-3">
              {setupRequired ? <ShieldCheck className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d9a94e]">
              {setupRequired ? 'First-Time Owner Setup' : 'Restricted Staff Portal'}
            </p>
            <h1 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#f5f3ee]">
              {setupRequired ? 'Create Admin Login' : 'Admin Panel Login'}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#9e9a92]">
              {setupRequired
                ? 'Set the primary Super Admin username and password. Once saved, this setup form locks permanently.'
                : 'Enter your authorized staff username and password to unlock the NK STORE Admin Panel.'}
            </p>
          </div>

          {authStatusLoading ? (
            <div className="space-y-3">
              <div className="h-11 nk-skeleton border border-white/10" />
              <div className="h-11 nk-skeleton border border-white/10" />
              <div className="h-11 nk-skeleton border border-white/10" />
            </div>
          ) : (
            <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
              {setupRequired && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#b4b0a7]">Owner Display Name</label>
                  <input
                    required
                    minLength={2}
                    maxLength={60}
                    type="text"
                    value={loginDisplayName}
                    onChange={(e) => setLoginDisplayName(e.target.value)}
                    placeholder="e.g. NK Owner"
                    className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] placeholder:text-[#6e6a63] focus:border-[#d9a94e] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#b4b0a7]">Username</label>
                <input
                  required
                  autoComplete="username"
                  type="text"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Enter staff username"
                  className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 font-mono text-sm text-[#f5f3ee] placeholder:text-[#6e6a63] focus:border-[#d9a94e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#b4b0a7]">Password</label>
                <div className="flex border border-white/15 bg-[#0e0f13] focus-within:border-[#d9a94e]">
                  <input
                    required
                    autoComplete={setupRequired ? 'new-password' : 'current-password'}
                    type={showPass ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={setupRequired ? 'Create password (min 8 chars)' : 'Enter password'}
                    className="h-11 flex-1 bg-transparent px-3.5 text-sm text-[#f5f3ee] placeholder:text-[#6e6a63] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="flex w-11 items-center justify-center text-[#9e9a92] hover:text-[#f5f3ee]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {setupRequired && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#b4b0a7]">Confirm Password</label>
                  <input
                    required
                    autoComplete="new-password"
                    type={showPass ? 'text' : 'password'}
                    value={loginConfirm}
                    onChange={(e) => setLoginConfirm(e.target.value)}
                    placeholder="Repeat password"
                    className="h-11 w-full border border-white/15 bg-[#0e0f13] px-3.5 text-sm text-[#f5f3ee] placeholder:text-[#6e6a63] focus:border-[#d9a94e] focus:outline-none"
                  />
                </div>
              )}

              {authError && (
                <div className="border border-rose-500/40 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="h-12 w-full bg-[#d9a94e] text-xs font-bold uppercase tracking-[0.14em] text-[#08080a] hover:bg-[#ecc472] transition-colors disabled:opacity-50"
              >
                {authSubmitting
                  ? setupRequired
                    ? 'Creating Access...'
                    : 'Verifying...'
                  : setupRequired
                    ? 'Save & Unlock Admin Panel'
                    : 'Sign In to Admin Panel'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Overview KPIs
  const pendingCount = orders.filter((o) => o.status === 'Pending Payment' || o.status === 'Payment Submitted' || o.status === 'Under Verification').length;
  const verifiedCount = orders.filter((o) => o.status === 'Payment Approved' || o.status === 'Queued for Delivery' || o.status === 'Processing' || o.status === 'Delivered').length;
  const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
  const failedCount = orders.filter((o) => o.status === 'Failed').length;
  const indiaSalesInr = orders.filter((o) => !o.testMode && o.region === 'IN' && ['Payment Approved', 'Queued for Delivery', 'Processing', 'Delivered'].includes(o.status)).reduce((s, o) => s + o.finalInr, 0);
  const pkSalesPkr = orders.filter((o) => !o.testMode && o.region === 'PK' && ['Payment Approved', 'Queued for Delivery', 'Processing', 'Delivered'].includes(o.status)).reduce((s, o) => s + o.finalRegional, 0);

  const filteredOrders = orders.filter((o) => {
    const matchStatus = orderStatusFilter === 'ALL' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      o.orderCode.toLowerCase().includes(q) ||
      o.minecraftUsername.toLowerCase().includes(q) ||
      o.userEmail.toLowerCase().includes(q) ||
      gameModeLabel(o.gameMode).toLowerCase().includes(q) ||
      (o.paymentRef || '').toLowerCase().includes(q);
    const matchMode=orderGameModeFilter==='ALL'||(orderGameModeFilter==='LEGACY'?!o.gameMode:o.gameMode===orderGameModeFilter);
    return matchStatus && matchMode && matchQ;
  });

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || null;

  const tabs: { id: AdminTab; label: string; superOnly?: boolean }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'access', label: 'Admin Access', superOnly: true },
    { id: 'orders', label: 'Orders' },
    { id: 'products', label: 'Products', superOnly: true },
    { id: 'payments', label: 'Payments' },
    { id: 'coupons', label: 'Coupons', superOnly: true },
    { id: 'delivery', label: 'Delivery' },
    { id: 'support', label: 'Support' },
    { id: 'policies', label: 'Policies', superOnly: true },
    { id: 'audit', label: 'Audit Logs', superOnly: true },
    { id: 'customers', label: 'Customers', superOnly: true },
    { id: 'settings', label: 'Settings', superOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => (!t.superOnly || effectiveRole === 'super_admin'));

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedStoreDatabase(actor);
      await refreshCatalog();
      notify('Initialized NK STORE catalog, coupons, regional payment placeholders, delivery templates, and policies in Firestore.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Seed failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleProdImageUpload = async (file: File | null) => {
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Read error'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/v2/admin/assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer '+adminToken },
      body: JSON.stringify({ dataUrl }),
    });
    const data = await res.json();
    if (res.ok) {
      setProdDraft((prev) => ({ ...prev, imageUrl: data.url }));
      notify('Product image uploaded.', 'success');
    } else {
      notify(data.error || 'Upload failed.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#d9a94e]">
            Staff Console · {staffUser.displayName} (@{staffUser.username}) · {effectiveRole.replace('_', ' ')}
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-bold text-[#f5f3ee]">
            NK STORE Admin Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {false && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeed()}
              className="inline-flex h-10 items-center gap-2 border border-[#d9a94e]/50 bg-[#14151b] px-4 text-xs font-semibold text-[#ecc472] hover:bg-[#d9a94e] hover:text-[#08080a] transition-colors disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5" />
              {seeding ? 'Syncing Defaults...' : 'Initialize Database Defaults'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLockSession()}
            className="inline-flex h-10 items-center gap-2 border border-white/15 bg-[#14151b] px-4 text-xs font-semibold text-[#d8d4cb] hover:border-rose-500/50 hover:text-rose-300 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Lock & Log Out
          </button>
        </div>
      </div>

      <p className="mt-5 text-xs text-amber-200">NK Store V2 · Manual payment review and fulfillment. Test orders are marked separately. Live payment collection requires explicit activation.</p>

      {/* Horizontal scrollable tab strip (mobile-friendly) */}
      <div className="mt-5 flex gap-1.5 overflow-x-auto pb-2">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`h-10 px-4 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'bg-[#d9a94e] text-[#08080a]'
                : 'border border-white/10 bg-[#121319] text-[#b4b0a7] hover:text-[#f5f3ee]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="border border-white/10 bg-[#121319] p-4">
                <p className="text-xs text-[#9e9a92]">Recent Orders (up to 250)</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#f5f3ee]">{orders.length}</p>
              </div>
              <div className="border border-white/10 bg-[#121319] p-4">
                <p className="text-xs text-[#9e9a92]">Pending Verification</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#ecc472]">{pendingCount}</p>
              </div>
              <div className="border border-white/10 bg-[#121319] p-4">
                <p className="text-xs text-[#9e9a92]">Verified</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">{verifiedCount}</p>
              </div>
              <div className="border border-white/10 bg-[#121319] p-4">
                <p className="text-xs text-[#9e9a92]">Delivered</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#f5f3ee]">{deliveredCount}</p>
              </div>
              <div className="border border-white/10 bg-[#121319] p-4">
                <p className="text-xs text-[#9e9a92]">Failed Jobs</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-400">{failedCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {effectiveRole !== 'pakistan_owner' && (
                <div className="border border-white/10 bg-[#121319] p-5">
                  <p className="text-xs text-[#9e9a92]">Recent verified India sales</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#ecc472]">{formatMoney(indiaSalesInr, 'IN')}</p>
                </div>
              )}
              {effectiveRole !== 'india_owner' && (
                <div className="border border-white/10 bg-[#121319] p-5">
                  <p className="text-xs text-[#9e9a92]">Recent verified Pakistan sales</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#ecc472]">{formatMoney(pkSalesPkr, 'PK')}</p>
                </div>
              )}
              <div className="border border-white/10 bg-[#121319] p-5">
                <p className="text-xs text-[#9e9a92]">Active Coupons</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#f5f3ee]">
                  {coupons.filter((c) => c.active).length}
                </p>
              </div>
            </div>

            <div className="border border-white/10 bg-[#121319] p-5">
              <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#f5f3ee] mb-3">Recent Orders</h2>
              {orders.length === 0 ? (
                <p className="text-xs text-[#9e9a92]">No orders recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="border-b border-white/10 text-[#9e9a92]">
                      <tr>
                        <th className="py-2 pr-4">Order</th>
                        <th className="py-2 pr-4">Player</th>
                        <th className="py-2 pr-4">Game mode</th>
                        <th className="py-2 pr-4">Region</th>
                        <th className="py-2 pr-4">Status</th>
                        <th className="py-2 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {orders.slice(0, 8).map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 pr-4 font-mono text-[#ecc472]">{o.orderCode}</td>
                          <td className="py-2.5 pr-4 text-[#f5f3ee]">{o.minecraftUsername}</td>
                          <td className="py-2.5 pr-4 text-[#ecc472]">{gameModeLabel(o.gameMode)}</td>
                          <td className="py-2.5 pr-4 text-[#b4b0a7]">{o.region}</td>
                          <td className="py-2.5 pr-4 text-[#d8d4cb]">{o.status}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#f5f3ee]">{formatMoney(o.finalRegional, o.region)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order ID, player, email, game mode or ref..."
                className="h-10 flex-1 min-w-[220px] border border-white/15 bg-[#121319] px-3 text-xs text-[#f5f3ee]"
              />
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="h-10 border border-white/15 bg-[#121319] px-3 text-xs text-[#f5f3ee]"
              >
                <option value="ALL">All Statuses</option>
                {ALL_ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select aria-label="Filter orders by game mode" value={orderGameModeFilter} onChange={e=>setOrderGameModeFilter(e.target.value)} className="h-10 border border-white/15 bg-[#121319] px-3 text-xs text-[#f5f3ee]">
                <option value="ALL">All game modes</option>
                {GAME_MODES.map(m=><option key={m} value={m}>{GAME_MODE_LABELS[m]}</option>)}
                <option value="LEGACY">Not specified (older orders)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-2">
                {filteredOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(o.id || null);
                      setAdminNoteInput(o.adminNotes || '');
                    }}
                    className={`w-full border p-4 text-left text-xs ${
                      selectedOrderId === o.id ? 'border-[#d9a94e] bg-[#181922]' : 'border-white/10 bg-[#121319]'
                    }`}
                  >
                    <div className="flex justify-between font-mono">
                      <span className="text-[#ecc472]">{o.testMode?'TEST · ':''}{o.orderCode}</span>
                      <span className="text-[#9e9a92]">{o.region}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#f5f3ee]">{o.minecraftUsername} ({o.platform}) · <span className="text-[#ecc472]">{gameModeLabel(o.gameMode)}</span></p>
                    <div className="mt-1.5 flex justify-between">
                      <span className="text-[#b4b0a7]">{o.status}</span>
                      <span className="font-mono tabular-nums text-[#f5f3ee]">{formatMoney(o.finalRegional, o.region)}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-7">
                {!selectedOrder ? (
                  <div className="border border-white/10 bg-[#121319] p-8 text-center text-xs text-[#9e9a92]">
                    Select an order to verify payment, add notes, or queue delivery.
                  </div>
                ) : (
                  <div className="border border-[#d9a94e]/25 bg-[#121319] p-6 space-y-4 text-xs">
                    <div className="border-b border-white/10 pb-3">
                      <p className="font-mono text-sm text-[#ecc472]">{selectedOrder.orderCode}</p>
                      <p className="mt-1 text-[#d4d0c7]">
                        Player: <strong>{selectedOrder.minecraftUsername}</strong> ({selectedOrder.platform}) · {selectedOrder.userEmail}
                      </p>
                      <p className="mt-1 text-[#9e9a92]">
                        Game mode: <strong className="text-[#ecc472]">{gameModeLabel(selectedOrder.gameMode)}</strong> · Region: {selectedOrder.region} · Placed: {formatDate(selectedOrder.createdAt)} · Ref: <span className="font-mono text-[#f5f3ee]">{selectedOrder.paymentRef || 'None'}</span>
                      </p>
                    </div>

                    {!selectedOrder.gameMode&&<p className="text-amber-300">Older order: game mode not recorded. Confirm the destination with the player before fulfillment.</p>}
                    {selectedOrder.paymentProofUrl && <button type="button" className="border border-[#d9a94e]/40 px-3 py-2 text-[#ecc472]" onClick={async()=>{try{const r=await fetch(selectedOrder.paymentProofUrl!.replace('/api/v2/proofs/','/api/v2/admin/proofs/'),{headers:{Authorization:'Bearer '+adminToken}});if(!r.ok)throw new Error('Proof unavailable.');const blob=await r.blob();const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='payment-proof';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){notify((e as Error).message,'error');}}}>Download private payment proof</button>}
                    {selectedOrder.testMode&&<p className="text-amber-300 font-semibold">TEST ORDER · No real payment or delivery</p>}

                    <ul className="divide-y divide-white/5 border-y border-white/10">
                      {selectedOrder.items.map((item, idx) => (
                        <li key={idx} className="flex justify-between py-2">
                          <span className="text-[#d8d4cb]">{item.name} ×{item.quantity}</span>
                          <span className="font-mono">₹{item.finalUnitInr * item.quantity}</span>
                        </li>
                      ))}
                    </ul>

                    <div>
                      <label className="block text-[#b4b0a7] mb-1">Admin Notes</label>
                      <textarea
                        rows={2}
                        value={adminNoteInput}
                        onChange={(e) => setAdminNoteInput(e.target.value)}
                        className="w-full border border-white/15 bg-[#0e0f13] p-2.5 text-xs text-[#f5f3ee]"
                      />
                    </div>

                    {selectedOrder.status==='Pending Payment'&&!selectedOrder.testMode&&<p className="text-amber-300">Waiting for the player to submit a payment reference and proof before review.</p>}
                    <div className="flex flex-wrap gap-2">
                      {canTransition(selectedOrder.status,'Payment Approved',selectedOrder.testMode===true)&&(<button
                        type="button"
                        onClick={async () => {
                          try {
if(!window.confirm(selectedOrder.testMode?'Approve this test payment?':'Confirm you independently verified the exact amount and transaction reference in the receiving account.'))return;
                          await adminUpdateOrder(selectedOrder, { status: 'Payment Approved', adminNotes: adminNoteInput, markVerified: true }, actor);
                          await loadOrdersAndTickets();
                          notify('Payment approved.', 'success');
                          } catch(e){notify((e as Error).message,'error');}
                        }}
                        className="h-9 bg-emerald-600 px-3.5 font-semibold text-white"
                      >
                        {selectedOrder.testMode?'Approve Test Payment':'Approve Payment'}
                      </button>)}
                      {canTransition(selectedOrder.status,'Payment Rejected',selectedOrder.testMode===true)&&(<button
                        type="button"
                        onClick={async () => {
                          try {
await adminUpdateOrder(selectedOrder, { status: 'Payment Rejected', adminNotes: adminNoteInput, markVerified: true }, actor);
                          await loadOrdersAndTickets();
                          notify('Payment rejected.', 'info');
                          } catch(e){notify((e as Error).message,'error');}
                        }}
                        className="h-9 bg-rose-600 px-3.5 font-semibold text-white"
                      >
                        {selectedOrder.testMode?'Reject Test Payment':'Reject Payment'}
                      </button>)}
                      {canTransition(selectedOrder.status,'Queued for Delivery',selectedOrder.testMode===true)&&(<button
                        type="button"
                        onClick={async () => {
                          try {
await adminUpdateOrder(selectedOrder, { status: 'Queued for Delivery', deliveryStatus: 'queued', adminNotes: adminNoteInput }, actor);
                          await loadOrdersAndTickets();
                          notify('Order queued for manual delivery.', 'success');
                          } catch(e){notify((e as Error).message,'error');}
                        }}
                        className="h-9 bg-[#d9a94e] px-3.5 font-semibold text-[#08080a]"
                      >
                        {selectedOrder.testMode?'Queue Test Delivery':'Queue Delivery'}
                      </button>)}
                      {canTransition(selectedOrder.status,'Delivered',selectedOrder.testMode===true)&&(<button
                        type="button"
                        onClick={async () => {
                          try {
if(!window.confirm(selectedOrder.testMode?'Mark test order as delivered? No Minecraft rewards will be granted.':'Confirm that this order has already been manually fulfilled in the selected Minecraft game mode.'))return;
                          await adminUpdateOrder(selectedOrder, { status: 'Delivered', adminNotes: adminNoteInput, markDelivered: true }, actor);
                          await loadOrdersAndTickets();
                          notify('Order marked Delivered (celebration unlocked for player).', 'success');
                          } catch(e){notify((e as Error).message,'error');}
                        }}
                        className="h-9 border border-emerald-400/50 px-3.5 text-emerald-400"
                      >
                        {selectedOrder.testMode?'Mark Test Delivered':'Mark Delivered'}
                      </button>)}
                      {canTransition(selectedOrder.status,'Refunded',selectedOrder.testMode===true)&&(<button
                        type="button"
                        onClick={async () => {
                          try {
if(!window.confirm('Confirm that the refund was already completed externally.'))return;
                          await adminUpdateOrder(selectedOrder, { status: 'Refunded', adminNotes: adminNoteInput }, actor);
                          await loadOrdersAndTickets();
                          notify('Order marked Refunded.', 'info');
                          } catch(e){notify((e as Error).message,'error');}
                        }}
                        className="h-9 border border-white/20 px-3.5 text-[#d8d4cb]"
                      >
                        {selectedOrder.testMode?'Record Test Refund':'Refund'}
                      </button>)}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'access' && (
          <AdminAccessTab
            token={adminToken}
            currentStaff={staffUser}
            notify={notify}
            onSessionExpired={() => {
              setAdminBearer(null);
    setAdminToken(null);
              setStaffUser(null);
              notify('Admin session expired. Please sign in again.', 'info');
            }}
          />
        )}

        {tab === 'products' && effectiveRole === 'super_admin' && hasFirestoreAdmin && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const id = prodDraft.id.trim() || `${prodDraft.category}-${prodDraft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                await saveProduct({ ...prodDraft, id }, actor);
                await refreshCatalog();
                notify(`Saved product ${prodDraft.name}.`, 'success');
              }}
              className="lg:col-span-5 space-y-3 border border-white/10 bg-[#121319] p-5 h-fit text-xs"
            >
              <h3 className="font-[var(--font-display)] text-base font-semibold text-[#f5f3ee]">Add / Edit Product</h3>
              <input required placeholder="Product Name" value={prodDraft.name} onChange={(e) => setProdDraft({ ...prodDraft, name: e.target.value })} className="h-10 w-full border border-white/15 bg-[#0e0f13] px-3 text-[#f5f3ee]" />
              <div className="grid grid-cols-2 gap-2">
                <select value={prodDraft.category} onChange={(e) => setProdDraft({ ...prodDraft, category: e.target.value as ProductCategory })} className="h-10 border border-white/15 bg-[#0e0f13] px-2 text-[#f5f3ee]">
                  <option value="ranks">Ranks</option>
                  <option value="kits">Kits</option>
                  <option value="keys">Keys</option>
                  <option value="shards">Shards</option>
                  <option value="coins">Coins</option>
                  <option value="money">Money</option>
                </select>
                <input placeholder="Subcategory (e.g. Matrix)" value={prodDraft.subcategory || ''} onChange={(e) => setProdDraft({ ...prodDraft, subcategory: e.target.value })} className="h-10 border border-white/15 bg-[#0e0f13] px-3 text-[#f5f3ee]" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min="0" placeholder="Price INR" value={prodDraft.priceInr} onChange={(e) => setProdDraft({ ...prodDraft, priceInr: Number(e.target.value) })} className="h-10 border border-white/15 bg-[#0e0f13] px-2 font-mono text-[#f5f3ee]" />
                <input type="number" min="0" max="95" placeholder="Disc %" value={prodDraft.discountPercent || 0} onChange={(e) => setProdDraft({ ...prodDraft, discountPercent: Number(e.target.value) })} className="h-10 border border-white/15 bg-[#0e0f13] px-2 font-mono text-[#f5f3ee]" />
                <input type="number" min="0" placeholder="Order" value={prodDraft.sortOrder} onChange={(e) => setProdDraft({ ...prodDraft, sortOrder: Number(e.target.value) })} className="h-10 border border-white/15 bg-[#0e0f13] px-2 font-mono text-[#f5f3ee]" />
              </div>
              <textarea rows={3} placeholder="Description" value={prodDraft.description} onChange={(e) => setProdDraft({ ...prodDraft, description: e.target.value })} className="w-full border border-white/15 bg-[#0e0f13] p-2.5 text-[#f5f3ee]" />
              <div className="flex gap-2">
                <input placeholder="Image URL" value={prodDraft.imageUrl || ''} onChange={(e) => setProdDraft({ ...prodDraft, imageUrl: e.target.value })} className="h-10 flex-1 border border-white/15 bg-[#0e0f13] px-2.5 text-[#f5f3ee]" />
                <label className="inline-flex h-10 cursor-pointer items-center gap-1 border border-[#d9a94e]/45 px-3 text-[#ecc472]">
                  <Upload className="h-3.5 w-3.5" />
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleProdImageUpload(e.target.files?.[0] || null)} />
                </label>
              </div>
              {prodDraft.category === 'ranks' && (
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" placeholder="Coins Grant" value={prodDraft.coinsReward || 0} onChange={(e) => setProdDraft({ ...prodDraft, coinsReward: Number(e.target.value) })} className="h-9 border border-white/15 bg-[#0e0f13] px-2 font-mono text-[#f5f3ee]" />
                  <input type="number" placeholder="Shards Grant" value={prodDraft.shardsReward || 0} onChange={(e) => setProdDraft({ ...prodDraft, shardsReward: Number(e.target.value) })} className="h-9 border border-white/15 bg-[#0e0f13] px-2 font-mono text-[#f5f3ee]" />
                </div>
              )}
              {prodDraft.category === 'kits' && (
                <div className="space-y-1.5 border border-white/10 bg-[#0e0f13] p-3">
                  <p className="text-[11px] text-[#9e9a92]">Kit Contents (one item per click):</p>
                  <div className="flex gap-2">
                    <input value={kitItemText} onChange={(e) => setKitItemText(e.target.value)} placeholder="Item name (e.g. Diamond Sword)" className="h-8 flex-1 border border-white/15 bg-[#121319] px-2 text-[#f5f3ee]" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!kitItemText.trim()) return;
                        setProdDraft({
                          ...prodDraft,
                          kitItems: [...(prodDraft.kitItems || []), { slot: 'gear', item: kitItemText.trim(), quantity: 1 }],
                        });
                        setKitItemText('');
                      }}
                      className="h-8 border border-[#d9a94e]/45 px-2.5 text-[#ecc472]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={prodDraft.active} onChange={(e) => setProdDraft({ ...prodDraft, active: e.target.checked })} /> Active</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={Boolean(prodDraft.featured)} onChange={(e) => setProdDraft({ ...prodDraft, featured: e.target.checked })} /> Featured</label>
              </div>
              <button type="submit" className="h-10 w-full bg-[#d9a94e] font-semibold text-[#08080a]">
                Save Product
              </button>
            </form>

            <div className="lg:col-span-7 space-y-2 max-h-[680px] overflow-y-auto">
              {products.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 border border-white/10 bg-[#121319] p-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#f5f3ee]">{p.name} <span className="text-[#9e9a92]">· {p.category}</span></p>
                    <p className="font-mono text-[#ecc472]">₹{p.priceInr}{p.discountPercent ? ` (-${p.discountPercent}%)` : ''} · {p.active ? 'Enabled' : 'Disabled'}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setProdDraft(p)} className="h-8 border border-white/15 px-3 text-[#f5f3ee]">Edit</button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProduct(p.id, actor);
                        await refreshCatalog();
                        notify(`Deleted ${p.name}.`, 'info');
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
        )}

        {tab === 'payments' && adminToken && effectiveRole && <RegionalPaymentManager token={adminToken} role={effectiveRole} notify={notify} />}
        {tab === 'coupons' && hasFirestoreAdmin && <AdminCouponsTab actor={actor} notify={notify} coupons={coupons} refreshCatalog={refreshCatalog} />}
        {tab === 'delivery' && <section className="space-y-3 border border-white/10 bg-[#121319] p-5"><h2 className="font-bold text-lg">Manual fulfillment queue</h2><p className="text-sm text-[#9e9a92]">Verify the real payment externally first. Deliver only approved non-test orders on the Minecraft server, then record delivery in Orders. Automatic dispatch is not connected.</p>{orders.filter(o=>['Payment Approved','Queued for Delivery','Failed'].includes(o.status)).map(o=><button key={o.id} className="block w-full border border-white/15 p-3 text-left" onClick={()=>{setSelectedOrderId(o.id||null);setTab('orders');}}>{o.testMode?'TEST · ':''}{o.orderCode} · {o.minecraftUsername} · {gameModeLabel(o.gameMode)} · {o.items.map(i=>i.name+' ×'+i.quantity).join(', ')}</button>)}</section>}
        {tab === 'support' && hasFirestoreAdmin && <AdminSupportTab actor={actor} notify={notify} tickets={tickets} refreshTickets={loadOrdersAndTickets} />}
        {tab === 'policies' && hasFirestoreAdmin && <AdminPoliciesTab actor={actor} notify={notify} policies={policies} refreshCatalog={refreshCatalog} />}
        
        {tab === 'audit' && hasFirestoreAdmin && <AdminAuditTab actor={actor} />}
        {tab === 'customers' && effectiveRole==='super_admin'&&<AdminCustomers notify={notify}/>}
        {tab === 'settings' && effectiveRole==='super_admin'&&<AdminStoreSettings notify={notify} refreshCatalog={refreshCatalog}/>} 
      </div>
    </div>
  );
}
