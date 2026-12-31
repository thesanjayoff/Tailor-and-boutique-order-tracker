import { useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  Globe,
  Home,
  Image as ImageIcon,
  MessageSquare,
  Settings,
  Tag,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { AppProvider, useApp } from './state/AppContext';
import { APP_NAME, APP_NAME_TA } from './config/app';
import { t } from './i18n/translations';
import { canAccessNavTab } from './lib/rbac';
import { TodayView } from './components/TodayView';
import { OrdersView } from './components/OrdersView';
import { CustomersView } from './components/CustomersView';
import { LedgerView } from './components/LedgerView';
import { WorkloadView } from './components/WorkloadView';
import { PricingView } from './components/PricingView';
import { WorkersView } from './components/WorkersView';
import { MessagesView } from './components/MessagesView';
import { GalleryView, ReportsView } from './components/ReportsGalleryView';
import { SettingsView } from './components/SettingsView';
import { PinLockScreen } from './components/PinLockScreen';

const NAV_ITEMS = [
  { id: 'today', icon: Home },
  { id: 'orders', icon: ClipboardList },
  { id: 'customers', icon: Users },
  { id: 'ledger', icon: Wallet },
  { id: 'workload', icon: CalendarDays },
  { id: 'workers', icon: UserCog },
  { id: 'pricing', icon: Tag },
  { id: 'messages', icon: MessageSquare },
  { id: 'reports', icon: BarChart3 },
  { id: 'gallery', icon: ImageIcon },
  { id: 'settings', icon: Settings },
] as const;

type TabId = (typeof NAV_ITEMS)[number]['id'];

function AppShell() {
  const { state, hydrated, locked, setLocale, toast, undoAction, dismissUndo } = useApp();
  const tr = t(state.locale);
  const [tab, setTab] = useState<TabId>('today');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [openNewOrder, setOpenNewOrder] = useState(false);
  const [openNewCustomer, setOpenNewCustomer] = useState(false);
  const [preselectedCustId, setPreselectedCustId] = useState<string | null>(null);

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-parchment flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-zari text-white flex items-center justify-center font-bold text-xl">
            த
          </div>
          <div className="font-bold text-ink">{APP_NAME}</div>
        </div>
      </div>
    );
  }

  if (locked) {
    return <PinLockScreen />;
  }

  const allowedNav = NAV_ITEMS.filter((item) => canAccessNavTab(state.currentRole, item.id));
  const primaryMobileNav = allowedNav.slice(0, 5);

  const openOrder = (id: string) => {
    setSelectedOrderId(id);
    setTab('orders');
  };

  return (
    <div className="min-h-screen bg-parchment text-ink flex flex-col lg:flex-row">
      {/* Desktop / Tablet Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-card border-r border-hairline sticky top-0 h-screen no-print">
        <div className="p-5 border-b border-hairline flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zari text-white flex items-center justify-center font-tamil font-bold text-lg shrink-0">
            த
          </div>
          <div className="min-w-0">
            <div className="font-bold text-ink truncate leading-tight">
              {state.locale === 'ta' ? APP_NAME_TA : APP_NAME}
            </div>
            <div className="text-[11px] text-muted truncate">
              {state.locale === 'ta' ? APP_NAME : APP_NAME_TA}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNav.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 min-h-[46px] rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-zari-soft text-zari font-semibold'
                    : 'text-ink hover:bg-parchment'
                }`}
              >
                <Icon className="w-4.5 h-4.5 shrink-0" />
                <span className="truncate">{tr.nav[item.id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-hairline space-y-2">
          <button
            type="button"
            onClick={() => setLocale(state.locale === 'en' ? 'ta' : 'en')}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-hairline bg-parchment text-sm font-semibold text-ink hover:border-zari/40"
          >
            <Globe className="w-4 h-4 text-zari" />
            {tr.actions.switchLang}
          </button>
          <div className="text-[11px] text-center text-muted">
            Role: <strong className="capitalize">{state.currentRole}</strong> · Encrypted Offline
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-card/95 backdrop-blur border-b border-hairline px-4 py-2.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zari text-white flex items-center justify-center font-tamil font-bold shrink-0">
              த
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-ink truncate">
                {state.locale === 'ta' ? APP_NAME_TA : APP_NAME}
              </div>
              <div className="text-[10px] text-muted capitalize">{state.currentRole} · Offline</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(state.locale === 'en' ? 'ta' : 'en')}
              className="px-3 min-h-[40px] rounded-full border border-hairline bg-parchment text-xs font-bold text-ink"
            >
              {tr.actions.switchLang}
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              aria-label="Settings"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-parchment text-ink"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Demo Data Notice Strip */}
        {state.isDemoData && (
          <div className="bg-gold-soft border-b border-gold/25 px-4 py-1.5 text-[11px] font-medium text-ink text-center no-print">
            {tr.demoBanner}
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {tab === 'today' && (
            <TodayView
              onOpenNewOrder={() => {
                setPreselectedCustId(null);
                setOpenNewOrder(true);
                setTab('orders');
              }}
              onOpenNewCustomer={() => {
                setOpenNewCustomer(true);
                setTab('customers');
              }}
              onSelectOrder={openOrder}
              onNavigate={(nextTab) => setTab(nextTab as TabId)}
            />
          )}
          {tab === 'orders' && (
            <OrdersView
              selectedOrderId={selectedOrderId}
              onSelectOrder={setSelectedOrderId}
              openNewTrigger={openNewOrder}
              preselectedCustomerId={preselectedCustId}
              onClearNewTrigger={() => {
                setOpenNewOrder(false);
                setPreselectedCustId(null);
              }}
            />
          )}
          {tab === 'customers' && (
            <CustomersView
              openNewTrigger={openNewCustomer}
              onClearNewTrigger={() => setOpenNewCustomer(false)}
              onStartOrderForCustomer={(custId) => {
                setPreselectedCustId(custId);
                setOpenNewOrder(true);
                setTab('orders');
              }}
            />
          )}
          {tab === 'ledger' && <LedgerView />}
          {tab === 'workload' && <WorkloadView onSelectOrder={openOrder} />}
          {tab === 'workers' && <WorkersView onSelectOrder={openOrder} />}
          {tab === 'pricing' && <PricingView onConvertedOrder={openOrder} />}
          {tab === 'messages' && <MessagesView />}
          {tab === 'reports' && <ReportsView />}
          {tab === 'gallery' && <GalleryView />}
          {tab === 'settings' && <SettingsView />}

          {/* Mobile Secondary Navigation Pills */}
          <div className="lg:hidden mt-6 pt-4 border-t border-hairline flex flex-wrap gap-2 no-print">
            {allowedNav.slice(5).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-full text-xs font-semibold border ${
                    tab === item.id ? 'bg-zari text-white border-zari' : 'bg-card border-hairline text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tr.nav[item.id]}
                </button>
              );
            })}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur border-t border-hairline grid grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)] no-print"
        aria-label="Primary navigation"
      >
        {primaryMobileNav.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center py-2 min-h-[58px] gap-0.5 text-[10px] font-semibold transition ${
                active ? 'text-zari' : 'text-muted'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span className="truncate max-w-full px-1">{tr.nav[item.id]}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast / Undo Snackbar */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-ink text-white px-4 py-3 rounded-2xl shadow-raised flex items-center gap-3 max-w-[92vw] text-sm no-print"
        >
          <span>{toast}</span>
          {undoAction && (
            <button
              type="button"
              onClick={() => {
                undoAction.restore();
                dismissUndo();
              }}
              className="text-gold font-bold underline whitespace-nowrap"
            >
              {undoAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
