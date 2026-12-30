import {Season,Header} from './Season';import {preview} from './context/StoreContext';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { Footer } from './components/Footer.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { PurchaseCelebration } from './components/PurchaseCelebration.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { SupportPage } from './pages/SupportPage.tsx';
import { PoliciesPage } from './pages/PoliciesPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

function StoreShell() {
  const { view, celebrationOrder, setCelebrationOrder, toasts } = useStore();

  const renderView = () => {
    switch (view) {
      case 'home': case 'powers': case 'weapons': case 'patrons': case 'punishments': return <Season key={view} />; case 'store':
        return <HomePage />;
      case 'ranks':
      case 'kits':
      case 'keys':
      case 'shards':
      case 'coins':
      case 'money':
      case 'offers':
        return <CatalogPage category={view} />;
      case 'product':
        return <ProductDetailPage />;
      case 'checkout':
        return <CheckoutPage />;
      case 'orders':
        return <OrdersPage />;
      case 'account':
        return <AccountPage />;
      case 'support':
        return <SupportPage />;
      case 'policies':
        return <PoliciesPage />;
      case 'admin':
        return <AdminPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#08080a] text-[#f5f3ee]">
      
      <Header />
      <main className="flex-1">{preview && ['admin','checkout','orders','account','support'].includes(view)?<p className="p-12">Account services are offline during the preview. <a className="underline" href="https://discord.gg/nksmp">Contact support on Discord</a></p>:renderView()}</main>
      <Footer />

      <CartDrawer />
      <AuthModal />
      <PurchaseCelebration order={celebrationOrder} onClose={() => setCelebrationOrder(null)} />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto border px-4 py-3 text-xs font-medium shadow-xl animate-nk-fade-up ${
              t.tone === 'success'
                ? 'border-emerald-500/40 bg-[#121614] text-emerald-300'
                : t.tone === 'error'
                ? 'border-rose-500/40 bg-[#181214] text-rose-300'
                : 'border-[#d9a94e]/40 bg-[#14151b] text-[#f5f3ee]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StoreShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
