import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { INITIAL_COUPONS, INITIAL_POLICIES, INITIAL_PRODUCTS } from '../data/catalog.ts';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase.ts';
import {
  fetchAdminRole,
  fetchCoupons,
  fetchOrCreateUserProfile,
  fetchPolicies,
  fetchProducts,
  fetchPublicPaymentInfo,
  loadCloudCart,
  saveCloudCart,
  updateUserProfile,
} from '../lib/storeService.ts';
import {
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  DEFAULT_PKR_RATE,
  convertInrToRegional,
  getEffectiveInr,
  type AdminRole,
  type AppView,
  type CartItem,
  type Coupon,
  type Order,
  type PolicyPage,
  type PlatformType,
  type Product,
  type RegionCode,
  type UserProfile,
} from '../types/store.ts';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  // Navigation
  view: AppView;
  selectedProductId: string | null;
  selectedPolicyId: PolicyPage['id'];
  searchQuery: string;
  navigate: (view: AppView, opts?: { productId?: string; policyId?: PolicyPage['id'] }) => void;
  setSearchQuery: (q: string) => void;

  // Region & pricing
  region: RegionCode;
  pkrRate: number;
  setRegion: (region: RegionCode) => void;

  // Quick Player Identity (linked before sign-in like FireMC)
  guestMcUsername: string;
  guestPlatform: PlatformType;
  setGuestPlayer: (username: string, platform: PlatformType) => void;

  // Auth & Profile
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  adminRole: AdminRole | null;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  saveProfilePreferences: (patch: Partial<Pick<UserProfile, 'displayName' | 'minecraftUsername' | 'platform' | 'region'>>) => Promise<void>;

  // Catalog
  products: Product[];
  coupons: Coupon[];
  policies: PolicyPage[];
  catalogLoading: boolean;
  refreshCatalog: () => Promise<void>;

  // Cart
  cart: CartItem[];
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  couponCode: string;
  setCouponCode: (code: string) => void;
  appliedCoupon: Coupon | null;
  subtotalInr: number;
  discountInr: number;
  finalInr: number;
  finalRegional: number;
  cartCount: number;
  addToCart: (product: Product, qty?: number) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  applyCoupon: (code: string) => { ok: boolean; message: string };

  // Celebration modal
  celebrationOrder: Order | null;
  setCelebrationOrder: (order: Order | null) => void;

  // Toasts
  toasts: ToastMessage[];
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}

const GUEST_CART_KEY = 'nk_store_guest_cart_v1';
const REGION_KEY = 'nk_store_region_v1';
const GUEST_PLAYER_KEY = 'nk_store_guest_player_v1';

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [view, setView] = useState<AppView>(() => {
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    const candidate = hash || path;
    const valid: AppView[] = [
      'home', 'ranks', 'kits', 'keys', 'shards', 'coins', 'money', 'offers',
      'product', 'checkout', 'orders', 'account', 'support', 'policies', 'admin',
    ];
    return valid.includes(candidate as AppView) ? (candidate as AppView) : 'home';
  });
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedPolicyId, setSelectedPolicyId] = useState<PolicyPage['id']>('terms');
  const [searchQuery, setSearchQuery] = useState('');

  const [region, setRegionState] = useState<RegionCode>(() => {
    try {
      const saved = localStorage.getItem(REGION_KEY);
      return saved === 'PK' ? 'PK' : 'IN';
    } catch {
      return 'IN';
    }
  });
  const [pkrRate, setPkrRate] = useState(DEFAULT_PKR_RATE);

  const [guestMcUsername, setGuestMcUsername] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(GUEST_PLAYER_KEY);
      return raw ? (JSON.parse(raw).username || '') : '';
    } catch {
      return '';
    }
  });
  const [guestPlatform, setGuestPlatform] = useState<PlatformType>(() => {
    try {
      const raw = localStorage.getItem(GUEST_PLAYER_KEY);
      return raw && JSON.parse(raw).platform === 'bedrock' ? 'bedrock' : 'java';
    } catch {
      return 'java';
    }
  });

  const setGuestPlayer = useCallback((username: string, platform: PlatformType) => {
    setGuestMcUsername(username);
    setGuestPlatform(platform);
    try {
      localStorage.setItem(GUEST_PLAYER_KEY, JSON.stringify({ username, platform }));
    } catch {
      // ignore storage errors
    }
  }, []);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [policies, setPolicies] = useState<PolicyPage[]>(INITIAL_POLICIES);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [couponCode, setCouponCode] = useState('');
  const [cartOpen, setCartOpen] = useState(false);

  const [celebrationOrder, setCelebrationOrder] = useState<Order | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const navigate = useCallback((nextView: AppView, opts?: { productId?: string; policyId?: PolicyPage['id'] }) => {
    setView(nextView);
    if (opts?.productId) setSelectedProductId(opts.productId);
    if (opts?.policyId) setSelectedPolicyId(opts.policyId);
    try {
      window.history.replaceState(null, '', nextView === 'home' ? '#' : `#${nextView}`);
    } catch {
      // ignore history errors inside restricted frames
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setRegion = useCallback((next: RegionCode) => {
    setRegionState(next);
    try {
      localStorage.setItem(REGION_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [prods, coups, pols, pkInfo] = await Promise.all([
        fetchProducts(),
        fetchCoupons(),
        fetchPolicies(),
        fetchPublicPaymentInfo('PK'),
      ]);
      setProducts(prods);
      setCoupons(coups);
      setPolicies(pols);
      if (pkInfo?.exchangeRate && pkInfo.exchangeRate > 0) {
        setPkrRate(pkInfo.exchangeRate);
      }
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  // Boot connection probe & initial catalog fetch
  useEffect(() => {
    void testFirestoreConnection();
    void refreshCatalog();
  }, [refreshCatalog]);

  // Auth listener & role resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        setProfile(null);
        setAdminRole(null);
        setAuthReady(true);
        return;
      }

      try {
        const [prof, adminDoc, cloudCart] = await Promise.all([
          fetchOrCreateUserProfile(fbUser.uid, fbUser.email || '', fbUser.displayName || 'Player', region),
          fetchAdminRole(fbUser.uid),
          loadCloudCart(fbUser.uid),
        ]);
        setProfile(prof);

        if (
          fbUser.emailVerified &&
          fbUser.email?.toLowerCase() === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase()
        ) {
          setAdminRole('super_admin');
        } else {
          setAdminRole(adminDoc?.role || null);
        }

        // Merge any guest cart items into cloud cart
        setCart((localItems) => {
          const map = new Map<string, CartItem>();
          for (const item of cloudCart.items) map.set(item.productId, item);
          for (const item of localItems) {
            if (map.has(item.productId)) {
              const prev = map.get(item.productId)!;
              map.set(item.productId, { ...prev, quantity: Math.min(99, prev.quantity + item.quantity) });
            } else {
              map.set(item.productId, item);
            }
          }
          const merged = Array.from(map.values());
          void saveCloudCart(fbUser.uid, merged, cloudCart.couponCode || '');
          return merged;
        });
        if (cloudCart.couponCode) setCouponCode(cloudCart.couponCode);
        try {
          localStorage.removeItem(GUEST_CART_KEY);
        } catch {
          // ignore
        }
      } catch (err) {
        console.error('Auth hydration error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [region]);

  // Persist cart changes
  useEffect(() => {
    if (!authReady) return;
    if (user) {
      const timer = setTimeout(() => {
        void saveCloudCart(user.uid, cart, couponCode);
      }, 450);
      return () => clearTimeout(timer);
    }
    try {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, couponCode, user, authReady]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const prof = await fetchOrCreateUserProfile(user.uid, user.email || '', user.displayName || 'Player', region);
    setProfile(prof);
  }, [user, region]);

  const saveProfilePreferences = useCallback(
    async (patch: Partial<Pick<UserProfile, 'displayName' | 'minecraftUsername' | 'platform' | 'region'>>) => {
      if (!user) return;
      await updateUserProfile(user.uid, patch);
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      if (patch.region) setRegion(patch.region);
      notify('Account preferences saved.', 'success');
    },
    [user, setRegion, notify]
  );

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
    setAuthModalOpen(false);
    notify('Signed in to NK STORE.', 'success');
  }, [notify]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    setAuthModalOpen(false);
    notify('Signed in successfully.', 'success');
  }, [notify]);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
    }
    setAuthModalOpen(false);
    notify('Account created. Welcome to NK STORE!', 'success');
  }, [notify]);

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
    notify('Password reset email sent. Check your inbox.', 'info');
  }, [notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setAdminRole(null);
    setView('home');
    notify('Signed out.', 'info');
  }, [notify]);

  // Cart math
  const subtotalInr = useMemo(
    () =>
      cart.reduce((sum, item) => sum + getEffectiveInr(item.priceInr, item.discountPercent) * item.quantity, 0),
    [cart]
  );

  const appliedCoupon = useMemo(() => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return null;
    const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
    if (!found) return null;
    if (found.regionRestriction !== 'ALL' && found.regionRestriction !== region) return null;
    if (subtotalInr < (found.minOrderInr || 0)) return null;
    return found;
  }, [couponCode, coupons, region, subtotalInr]);

  const discountInr = useMemo(() => {
    if (!appliedCoupon) return 0;
    const raw =
      appliedCoupon.discountType === 'percent'
        ? Math.round((subtotalInr * appliedCoupon.discountValue) / 100)
        : Math.round(appliedCoupon.discountValue);
    return Math.min(subtotalInr, Math.max(0, raw));
  }, [appliedCoupon, subtotalInr]);

  const finalInr = Math.max(0, subtotalInr - discountInr);
  const finalRegional = convertInrToRegional(finalInr, region, pkrRate);
  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);

  const addToCart = useCallback(
    (product: Product, qty = 1) => {
      if (!product.active) {
        notify('This product is currently unavailable.', 'error');
        return;
      }
      const addQty = product.allowQuantity ? Math.max(1, Math.min(99, qty)) : 1;
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === product.id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = {
            ...updated[idx],
            quantity: product.allowQuantity ? Math.min(99, updated[idx].quantity + addQty) : 1,
          };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            category: product.category,
            subcategory: product.subcategory,
            priceInr: product.priceInr,
            discountPercent: product.discountPercent,
            quantity: addQty,
            imageUrl: product.imageUrl,
            coinsReward: product.coinsReward,
            shardsReward: product.shardsReward,
          },
        ];
      });
      notify(`${product.name} added to cart.`, 'success');
    },
    [notify]
  );

  const updateCartQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(99, qty) } : i))
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setCouponCode('');
  }, []);

  const applyCoupon = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) {
        setCouponCode('');
        return { ok: true, message: 'Coupon cleared.' };
      }
      const found = coupons.find((c) => c.code.toUpperCase() === code && c.active);
      if (!found) {
        return { ok: false, message: 'Coupon code not found or inactive.' };
      }
      if (found.regionRestriction !== 'ALL' && found.regionRestriction !== region) {
        return { ok: false, message: `This coupon is only valid for ${found.regionRestriction === 'IN' ? 'India' : 'Pakistan'} orders.` };
      }
      if (subtotalInr < (found.minOrderInr || 0)) {
        return { ok: false, message: `Minimum order value for ${code} is ₹${found.minOrderInr}.` };
      }
      if (found.maxUses && found.usedCount >= found.maxUses) {
        return { ok: false, message: 'This coupon has reached its maximum usage limit.' };
      }
      setCouponCode(code);
      return { ok: true, message: `Coupon ${code} applied.` };
    },
    [coupons, region, subtotalInr]
  );

  const value: StoreContextValue = {
    view,
    selectedProductId,
    selectedPolicyId,
    searchQuery,
    navigate,
    setSearchQuery,
    region,
    pkrRate,
    setRegion,
    guestMcUsername,
    guestPlatform,
    setGuestPlayer,
    authReady,
    user,
    profile,
    adminRole,
    authModalOpen,
    openAuthModal: () => setAuthModalOpen(true),
    closeAuthModal: () => setAuthModalOpen(false),
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    requestPasswordReset,
    logout,
    refreshProfile,
    saveProfilePreferences,
    products,
    coupons,
    policies,
    catalogLoading,
    refreshCatalog,
    cart,
    cartOpen,
    setCartOpen,
    couponCode,
    setCouponCode,
    appliedCoupon,
    subtotalInr,
    discountInr,
    finalInr,
    finalRegional,
    cartCount,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    applyCoupon,
    celebrationOrder,
    setCelebrationOrder,
    toasts,
    notify,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
