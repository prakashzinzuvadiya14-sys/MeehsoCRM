import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BarChart3,
  Database,
  FileSpreadsheet,
  IndianRupee,
  LogIn,
  LogOut,
  Menu,
  Package,
  ShoppingBag,
  Upload,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  clearCloudWorkspaceRecords,
  deleteCloudBatch,
  deleteCloudSkuMedia,
  ensureSellerProfile,
  loadCloudBatches,
  loadCloudSkuCosts,
  loadCloudSkuMedia,
  loadCloudWorkspaceRecords,
  persistCloudOrders,
  persistCloudPaymentsWorkbook,
  saveCloudBatch,
  saveCloudSkuCost,
  saveCloudSkuMedia,
} from './lib/firestoreRepo';
import {
  createAttachedOrdersDataset,
  createSampleMeeshoDataset,
} from './data/sampleMeeshoData';
import type {
  AdsChargeEntry,
  DateRangeFilter,
  MeeshoOrder,
  MeeshoOrderPayment,
  OrderStatus,
  ParsedOrderWorkbook,
  ParsedPaymentWorkbook,
  PlatformChargeEntry,
  ReconciledOrder,
  SavedBatchSummary,
  SkuImageConfig,
  SkuPerformance,
  TimeGranularity,
} from './types/crm';
import {
  buildFullCrmReportWorkbook,
  buildOrdersExportWorkbook,
  buildSkuExportWorkbook,
  downloadCsvFile,
  downloadWorkbookFile,
} from './utils/meeshoParser';
import {
  buildDashboardAnalytics,
  deduplicateOrders,
  exportReconciledCsv,
  exportSkuCsv,
  mergeAdsById,
  mergeOrdersById,
  mergePaymentsById,
  mergePlatformChargesById,
  reconcileOrdersAndPayments,
} from './utils/reconciliation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AccessRestrictedView } from './components/AccessRestrictedView';
import { LandingPage } from './components/LandingPage';
import { PageLoader } from './components/PageLoader';
import { OverviewDashboard } from './components/OverviewDashboard';
import { OrdersLedgerView } from './components/OrdersLedgerView';
import { PaymentsChargesView, type PaymentsSubTab } from './components/PaymentsChargesView';
import { SkuPerformanceView } from './components/SkuPerformanceView';
import { UploadWorkspaceView, type ImportMode } from './components/UploadWorkspaceView';
import { formatGoogleAuthError, isAllowedSellerEmail } from './utils/authAccess';

type NavTab = 'overview' | 'orders' | 'payments' | 'skus' | 'uploads';
type AppScreen = 'landing' | 'crm';

const LOCAL_WORKSPACE_KEY = 'meesho_ledger_workspace_v2';
const LOCAL_BATCHES_KEY = 'meesho_ledger_batches_v2';

interface StoredWorkspace {
  orders: MeeshoOrder[];
  payments: MeeshoOrderPayment[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
  skuCosts: Record<string, number>;
  skuMedia?: Record<string, SkuImageConfig>;
}

function loadInitialWorkspace(): StoredWorkspace {
  try {
    const raw = localStorage.getItem(LOCAL_WORKSPACE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredWorkspace;
      if (Array.isArray(parsed.orders)) {
        const { uniqueOrders } = deduplicateOrders(parsed.orders);
        return {
          orders: uniqueOrders,
          payments: Array.isArray(parsed.payments) ? mergePaymentsById([], parsed.payments) : [],
          adsCharges: Array.isArray(parsed.adsCharges) ? mergeAdsById([], parsed.adsCharges) : [],
          platformCharges: Array.isArray(parsed.platformCharges)
            ? mergePlatformChargesById([], parsed.platformCharges)
            : [],
          skuCosts: parsed.skuCosts && typeof parsed.skuCosts === 'object' ? parsed.skuCosts : {},
          skuMedia: parsed.skuMedia && typeof parsed.skuMedia === 'object' ? parsed.skuMedia : {},
        };
      }
    }
  } catch {
    // Fallback to attached CSV seed dataset
  }
  return { ...createAttachedOrdersDataset(), skuMedia: {} };
}

function loadLocalBatches(): SavedBatchSummary[] {
  try {
    const raw = localStorage.getItem(LOCAL_BATCHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedBatchSummary[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore corrupt cache
  }
  return [];
}

function MeeshoLedgerApp() {
  const [workspace, setWorkspace] = useState<StoredWorkspace>(() => loadInitialWorkspace());
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [activeNav, setActiveNav] = useState<NavTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dateRange, setDateRange] = useState<DateRangeFilter>({
    preset: 'all',
    startDate: '',
    endDate: '',
  });
  const [granularity, setGranularity] = useState<TimeGranularity>('day');
  const [skuFilter, setSkuFilter] = useState<string>('ALL');
  const [overviewStatusFilter, setOverviewStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [paymentsSubTab, setPaymentsSubTab] = useState<PaymentsSubTab>('settled');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [minLoaderElapsed, setMinLoaderElapsed] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudBatches, setCloudBatches] = useState<SavedBatchSummary[]>([]);
  const [localBatches, setLocalBatches] = useState<SavedBatchSummary[]>(() => loadLocalBatches());

  const isAuthorizedSeller = Boolean(user && isAllowedSellerEmail(user.email));

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore quota exceeded for very large uploaded workbooks
    }
  }, [workspace]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_BATCHES_KEY, JSON.stringify(localBatches));
    } catch {
      // Ignore
    }
  }, [localBatches]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMinLoaderElapsed(true);
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    void getRedirectResult(auth)
      .then((result) => {
        if (result?.user && isAllowedSellerEmail(result.user.email)) {
          setScreen('crm');
        }
      })
      .catch((err) => {
        setAuthError(formatGoogleAuthError(err, window.location.hostname));
      });

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser || !isAllowedSellerEmail(nextUser.email)) {
        setScreen('landing');
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user?.uid || !isAllowedSellerEmail(user.email)) {
      setCloudBatches([]);
      return;
    }
    let cancelled = false;
    const syncCloud = async () => {
      setIsSyncingCloud(true);
      try {
        await ensureSellerProfile(user);
        const [cloudRecords, batches, skuCosts, skuMedia] = await Promise.all([
          loadCloudWorkspaceRecords(user.uid),
          loadCloudBatches(user.uid),
          loadCloudSkuCosts(user.uid),
          loadCloudSkuMedia(user.uid),
        ]);
        if (cancelled) return;
        setCloudBatches(batches);
        const hasCloudData =
          cloudRecords.orders.length > 0 ||
          cloudRecords.payments.length > 0 ||
          cloudRecords.adsCharges.length > 0 ||
          cloudRecords.platformCharges.length > 0;
        setWorkspace((prev) => ({
          orders: hasCloudData ? cloudRecords.orders : prev.orders,
          payments: hasCloudData ? cloudRecords.payments : prev.payments,
          adsCharges: hasCloudData ? cloudRecords.adsCharges : prev.adsCharges,
          platformCharges: hasCloudData ? cloudRecords.platformCharges : prev.platformCharges,
          skuCosts:
            Object.keys(skuCosts).length > 0 ? { ...prev.skuCosts, ...skuCosts } : prev.skuCosts,
          skuMedia:
            Object.keys(skuMedia).length > 0
              ? { ...(prev.skuMedia || {}), ...skuMedia }
              : prev.skuMedia || {},
        }));
      } catch (err) {
        console.error('Cloud sync failed:', err);
      } finally {
        if (!cancelled) setIsSyncingCloud(false);
      }
    };
    void syncCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const reconciledOrders = useMemo(
    () =>
      reconcileOrdersAndPayments(workspace.orders, workspace.payments, workspace.skuCosts),
    [workspace.orders, workspace.payments, workspace.skuCosts]
  );

  const availableSkus = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of reconciledOrders) {
      counts.set(o.sku, (counts.get(o.sku) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([sku]) => sku);
  }, [reconciledOrders]);

  const dateAnalytics = useMemo(
    () =>
      buildDashboardAnalytics(
        reconciledOrders,
        workspace.adsCharges,
        workspace.platformCharges,
        dateRange,
        granularity
      ),
    [reconciledOrders, workspace.adsCharges, workspace.platformCharges, dateRange, granularity]
  );

  const overviewAnalytics = useMemo(() => {
    if (skuFilter === 'ALL' && overviewStatusFilter === 'ALL') {
      return dateAnalytics;
    }
    const filteredForOverview = reconciledOrders.filter((o) => {
      if (skuFilter !== 'ALL' && o.sku !== skuFilter) return false;
      if (overviewStatusFilter !== 'ALL' && o.status !== overviewStatusFilter) return false;
      return true;
    });
    return buildDashboardAnalytics(
      filteredForOverview,
      workspace.adsCharges,
      workspace.platformCharges,
      dateRange,
      granularity
    );
  }, [
    dateAnalytics,
    reconciledOrders,
    skuFilter,
    overviewStatusFilter,
    workspace.adsCharges,
    workspace.platformCharges,
    dateRange,
    granularity,
  ]);

  const savedBatches = useMemo(() => {
    return user ? [...cloudBatches, ...localBatches] : localBatches;
  }, [user, cloudBatches, localBatches]);

  const handleSignIn = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (isAllowedSellerEmail(credential.user.email)) {
        setScreen('crm');
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const isTopLevelWindow = typeof window !== 'undefined' && window.self === window.top;
      if (code === 'auth/popup-blocked' && isTopLevelWindow) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(formatGoogleAuthError(redirectErr, window.location.hostname));
        }
      } else {
        setAuthError(formatGoogleAuthError(err, window.location.hostname));
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setScreen('landing');
    setMobileNavOpen(false);
  };

  const handleUpdateSkuCost = (sku: string, productName: string, unitCost: number) => {
    setWorkspace((prev) => ({
      ...prev,
      skuCosts: { ...prev.skuCosts, [sku]: unitCost },
    }));
    if (user?.uid) {
      void saveCloudSkuCost(user.uid, sku, productName, unitCost).catch((err) =>
        console.error('Failed to persist SKU cost:', err)
      );
    }
  };

  const handleSaveSkuMedia = async (config: SkuImageConfig) => {
    setWorkspace((prev) => ({
      ...prev,
      skuMedia: { ...(prev.skuMedia || {}), [config.sku]: config },
    }));
    if (user?.uid) {
      await saveCloudSkuMedia(user.uid, config);
    }
  };

  const handleRemoveSkuMedia = async (sku: string) => {
    setWorkspace((prev) => {
      const nextMedia = { ...(prev.skuMedia || {}) };
      delete nextMedia[sku];
      return {
        ...prev,
        skuMedia: nextMedia,
      };
    });
    if (user?.uid) {
      await deleteCloudSkuMedia(user.uid, sku);
    }
  };

  const handleApplyParsedSheets = async ({
    orders,
    ordersFileName,
    payments,
    paymentsFileName,
    batchLabel,
    saveSnapshot,
    importMode,
  }: {
    orders?: ParsedOrderWorkbook;
    ordersFileName?: string;
    payments?: ParsedPaymentWorkbook;
    paymentsFileName?: string;
    batchLabel: string;
    saveSnapshot: boolean;
    importMode: ImportMode;
  }): Promise<string> => {
    const isReplace = importMode === 'replace';
    const nextOrders = orders
      ? isReplace
        ? orders.orders
        : mergeOrdersById(workspace.orders, orders.orders)
      : workspace.orders;
    const nextPayments = payments
      ? isReplace
        ? payments.orderPayments
        : mergePaymentsById(workspace.payments, payments.orderPayments)
      : workspace.payments;
    const nextAds = payments
      ? isReplace
        ? payments.adsCharges
        : mergeAdsById(workspace.adsCharges, payments.adsCharges)
      : workspace.adsCharges;
    const nextPlatform = payments
      ? isReplace
        ? payments.platformCharges
        : mergePlatformChargesById(workspace.platformCharges, payments.platformCharges)
      : workspace.platformCharges;

    if (user?.uid) {
      setIsSyncingCloud(true);
      try {
        await ensureSellerProfile(user);
        if (orders) {
          await persistCloudOrders(user.uid, orders.orders, isReplace);
        }
        if (payments) {
          await persistCloudPaymentsWorkbook(
            user.uid,
            payments.orderPayments,
            payments.adsCharges,
            payments.platformCharges,
            isReplace
          );
        }
      } finally {
        setIsSyncingCloud(false);
      }
    }

    setWorkspace((prev) => ({
      ...prev,
      orders: nextOrders,
      payments: nextPayments,
      adsCharges: nextAds,
      platformCharges: nextPlatform,
    }));

    setDateRange({ preset: 'all', startDate: '', endDate: '' });
    setSkuFilter('ALL');
    setOverviewStatusFilter('ALL');

    if (saveSnapshot) {
      const nextReconciled = reconcileOrdersAndPayments(
        nextOrders,
        nextPayments,
        workspace.skuCosts
      );
      const snapshotAnalytics = buildDashboardAnalytics(
        nextReconciled,
        nextAds,
        nextPlatform,
        { preset: 'all', startDate: '', endDate: '' },
        'month'
      );

      const batchPayload = {
        label: batchLabel,
        ordersFileName: ordersFileName || '',
        paymentsFileName: paymentsFileName || '',
        dateFrom: snapshotAnalytics.resolvedBounds.startDate,
        dateTo: snapshotAnalytics.resolvedBounds.endDate,
        totalOrders: snapshotAnalytics.summary.totalOrders,
        deliveredOrders: snapshotAnalytics.summary.deliveredCount,
        returnedOrders: snapshotAnalytics.summary.customerReturnCount,
        rtoOrders: snapshotAnalytics.summary.rtoCount,
        cancelledOrders: snapshotAnalytics.summary.cancelledCount,
        paymentReceived: snapshotAnalytics.summary.grossOrderSettlementReceived,
        paymentOnHold: snapshotAnalytics.summary.totalPaymentOnHold,
        adsCharges: snapshotAnalytics.summary.adsChargesTotal,
        platformCharges: snapshotAnalytics.summary.platformChargesTotal,
        netBankPayout: snapshotAnalytics.summary.netBankReceived,
      };

      if (user?.uid) {
        const saved = await saveCloudBatch(user.uid, batchPayload);
        setCloudBatches((prev) => [saved, ...prev]);
      } else {
        const localSaved: SavedBatchSummary = {
          ...batchPayload,
          id: `local_${Date.now()}`,
          createdAt: new Date().toISOString(),
          source: 'local',
        };
        setLocalBatches((prev) => [localSaved, ...prev]);
      }
    }

    const totalDupes = (orders?.duplicatesSkipped || 0) + (payments?.duplicatesSkipped || 0);
    setActiveNav('overview');
    return user?.uid
      ? `Saved ${nextOrders.length} unique orders and ${nextPayments.length} payments to Firestore (${totalDupes} duplicates skipped).`
      : `Reconciled ${nextOrders.length} unique orders and ${nextPayments.length} payments (${totalDupes} duplicates skipped).`;
  };

  const handleSyncCurrentToDatabase = async (): Promise<string> => {
    if (!user?.uid) {
      throw new Error('Sign in with Google first to save rows into Cloud Firestore.');
    }
    setIsSyncingCloud(true);
    try {
      await ensureSellerProfile(user);
      const savedOrders = await persistCloudOrders(user.uid, workspace.orders, true);
      const savedPay = await persistCloudPaymentsWorkbook(
        user.uid,
        workspace.payments,
        workspace.adsCharges,
        workspace.platformCharges,
        true
      );
      const msg = `Saved ${savedOrders} unique orders, ${savedPay.paymentsCount} payments, ${savedPay.adsCount} ads rows, and ${savedPay.platformCount} platform charges to Firestore.`;
      setCloudNotice(msg);
      return msg;
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleDeleteBatch = async (batch: SavedBatchSummary) => {
    if (batch.source === 'cloud' && user?.uid) {
      await deleteCloudBatch(user.uid, batch.id);
      setCloudBatches((prev) => prev.filter((b) => b.id !== batch.id));
    } else {
      setLocalBatches((prev) => prev.filter((b) => b.id !== batch.id));
    }
  };

  const handleExportOrdersCsv = (rowsToExport: ReconciledOrder[]) => {
    const csv = exportReconciledCsv(rowsToExport);
    downloadCsvFile(csv, `meesho_orders_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const handleExportOrdersExcel = (rowsToExport: ReconciledOrder[]) => {
    const wb = buildOrdersExportWorkbook(rowsToExport);
    downloadWorkbookFile(wb, `meesho_orders_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportSkuCsv = (rowsToExport: SkuPerformance[]) => {
    const csv = exportSkuCsv(rowsToExport);
    downloadCsvFile(csv, `meesho_sku_performance_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const handleExportSkuExcel = (rowsToExport: SkuPerformance[]) => {
    const wb = buildSkuExportWorkbook(rowsToExport);
    downloadWorkbookFile(wb, `meesho_sku_performance_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportFullExcel = () => {
    const wb = buildFullCrmReportWorkbook(
      overviewAnalytics.summary,
      overviewAnalytics.timeSeries,
      overviewAnalytics.filteredOrders,
      overviewAnalytics.skuPerformance,
      overviewAnalytics.filteredAds,
      overviewAnalytics.filteredPlatformCharges
    );
    downloadWorkbookFile(wb, `meesho_crm_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleLoadAttachedDataset = () => {
    setWorkspace((prev) => ({ ...createAttachedOrdersDataset(), skuMedia: prev.skuMedia || {} }));
    setDateRange({ preset: 'all', startDate: '', endDate: '' });
    setGranularity('day');
    setSkuFilter('ALL');
    setOverviewStatusFilter('ALL');
    setOrderStatusFilter('ALL');
    setActiveNav('overview');
  };

  const handleLoadMultiTabSample = () => {
    setWorkspace((prev) => ({ ...createSampleMeeshoDataset(), skuMedia: prev.skuMedia || {} }));
    setDateRange({ preset: 'all', startDate: '', endDate: '' });
    setGranularity('month');
    setSkuFilter('ALL');
    setOverviewStatusFilter('ALL');
    setOrderStatusFilter('ALL');
    setActiveNav('overview');
  };

  const handleClearWorkspace = async () => {
    if (user?.uid) {
      setIsSyncingCloud(true);
      try {
        await clearCloudWorkspaceRecords(user.uid);
      } finally {
        setIsSyncingCloud(false);
      }
    }
    setWorkspace({
      orders: [],
      payments: [],
      adsCharges: [],
      platformCharges: [],
      skuCosts: workspace.skuCosts,
      skuMedia: workspace.skuMedia || {},
    });
  };

  const navItems: { id: NavTab; label: string; badge?: number; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    {
      id: 'orders',
      label: 'Orders Ledger',
      badge: workspace.orders.length,
      icon: <ShoppingBag className="w-4 h-4" />,
    },
    {
      id: 'payments',
      label: 'Payments & Charges',
      icon: <IndianRupee className="w-4 h-4" />,
    },
    {
      id: 'skus',
      label: 'SKU Performance',
      badge: dateAnalytics.skuPerformance.length,
      icon: <Package className="w-4 h-4" />,
    },
    { id: 'uploads', label: 'Upload & Database', icon: <FileSpreadsheet className="w-4 h-4" /> },
  ];

  const currentSectionTitle =
    navItems.find((n) => n.id === activeNav)?.label || 'Overview';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveNav('overview');
            setMobileNavOpen(false);
          }}
          className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 hover:text-[#8B1E5C] transition-colors whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-[#8B1E5C] text-white text-xs font-bold inline-flex items-center justify-center"
          >
            M
          </span>
          <span>MeeshoLedger</span>
        </button>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Main CRM navigation" className="flex-1 px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#8B1E5C]/10 text-[#8B1E5C]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span aria-hidden="true">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account & Firestore Database Footer */}
      <div className="p-4 border-t border-slate-200 space-y-3">
        {user ? (
          <div className="space-y-2.5">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Seller Account'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              disabled={isSyncingCloud || workspace.orders.length === 0}
              onClick={() => void handleSyncCurrentToDatabase()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-[#8B1E5C] hover:bg-[#73174B] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" aria-hidden="true" />
              {isSyncingCloud ? 'Syncing DB...' : 'Save to Database'}
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('landing');
                setMobileNavOpen(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <span>View Landing Page</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Sign in with Google to save every order, payment, ads cost, and SKU cost in Cloud
              Firestore.
            </p>
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Sign in with Google
            </button>
            {authError && <p className="text-[11px] text-red-700">{authError}</p>}
          </div>
        )}
      </div>
    </div>
  );

  const isPageLoading = !authReady || !minLoaderElapsed;

  let content: React.ReactNode;
  if (!authReady) {
    content = null;
  } else if (user && !isAuthorizedSeller) {
    content = (
      <AccessRestrictedView
        signedInEmail={user.email}
        signedInName={user.displayName}
        isSwitchingAccount={isSigningIn}
        authError={authError}
        onSwitchAccount={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />
    );
  } else if (!isAuthorizedSeller || screen === 'landing') {
    content = (
      <LandingPage
        isAuthenticated={Boolean(user)}
        isAuthorized={isAuthorizedSeller}
        userEmail={user?.email}
        isSigningIn={isSigningIn}
        authError={authError}
        onGoogleSignIn={() => void handleSignIn()}
        onOpenCrm={() => setScreen('crm')}
        onSignOut={() => void handleSignOut()}
      />
    );
  } else {
    content = (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Primary Actions on Right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                MeeshoLedger
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{currentSectionTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('uploads')}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Sheets</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {cloudNotice && (
            <div
              role="status"
              className="mb-4 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-xs text-emerald-800"
            >
              <span>{cloudNotice}</span>
              <button
                type="button"
                onClick={() => setCloudNotice(null)}
                className="text-emerald-700 hover:text-emerald-900 font-medium shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeNav !== 'overview' &&
            activeNav !== 'uploads' &&
            dateRange.preset !== 'all' &&
            dateAnalytics.resolvedBounds.startDate &&
            dateAnalytics.resolvedBounds.endDate && (
              <div className="mb-4 px-4 py-2.5 bg-white border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  Showing filtered date range:{' '}
                  <strong className="font-mono text-slate-900">
                    {dateAnalytics.resolvedBounds.startDate} to{' '}
                    {dateAnalytics.resolvedBounds.endDate}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setDateRange({ preset: 'all', startDate: '', endDate: '' })}
                  className="font-medium text-[#8B1E5C] hover:underline whitespace-nowrap"
                >
                  Reset to All Time
                </button>
              </div>
            )}

          {activeNav === 'overview' && (
            <OverviewDashboard
              summary={overviewAnalytics.summary}
              timeSeries={overviewAnalytics.timeSeries}
              dateRange={dateRange}
              onDateRangeChange={setDateRange}
              granularity={granularity}
              onGranularityChange={setGranularity}
              availableSkus={availableSkus}
              skuFilter={skuFilter}
              onSkuFilterChange={setSkuFilter}
              statusFilter={overviewStatusFilter}
              onStatusFilterChange={setOverviewStatusFilter}
              onNavigateOrdersWithStatus={(status) => {
                setOrderStatusFilter(status);
                setActiveNav('orders');
              }}
              onNavigatePaymentsTab={(tab) => {
                setPaymentsSubTab(tab);
                setActiveNav('payments');
              }}
              onOpenUpload={() => setActiveNav('uploads')}
              onExportCsv={() => handleExportOrdersCsv(overviewAnalytics.filteredOrders)}
              onExportExcel={handleExportFullExcel}
              resolvedBounds={overviewAnalytics.resolvedBounds}
              hasData={
                workspace.orders.length > 0 ||
                workspace.payments.length > 0 ||
                workspace.adsCharges.length > 0 ||
                workspace.platformCharges.length > 0
              }
              onLoadAttachedDataset={handleLoadAttachedDataset}
            />
          )}

          {activeNav === 'orders' && (
            <OrdersLedgerView
              orders={dateAnalytics.filteredOrders}
              statusFilter={orderStatusFilter}
              onStatusFilterChange={setOrderStatusFilter}
              skuFilter={skuFilter}
              onSkuFilterChange={setSkuFilter}
              hasPaymentSheetData={dateAnalytics.summary.hasPaymentSheetData}
              onExportCsv={handleExportOrdersCsv}
              onExportExcel={handleExportOrdersExcel}
            />
          )}

          {activeNav === 'payments' && (
            <PaymentsChargesView
              activeTab={paymentsSubTab}
              onTabChange={setPaymentsSubTab}
              summary={dateAnalytics.summary}
              orders={dateAnalytics.filteredOrders}
              adsCharges={dateAnalytics.filteredAds}
              platformCharges={dateAnalytics.filteredPlatformCharges}
              onExportFullExcel={handleExportFullExcel}
              onOpenUpload={() => setActiveNav('uploads')}
            />
          )}

          {activeNav === 'skus' && (
            <SkuPerformanceView
              skus={dateAnalytics.skuPerformance}
              hasPaymentSheetData={dateAnalytics.summary.hasPaymentSheetData}
              skuMedia={workspace.skuMedia || {}}
              onUpdateSkuCost={handleUpdateSkuCost}
              onSaveSkuMedia={handleSaveSkuMedia}
              onRemoveSkuMedia={handleRemoveSkuMedia}
              onExportCsv={handleExportSkuCsv}
              onExportExcel={handleExportSkuExcel}
            />
          )}

          {activeNav === 'uploads' && (
            <UploadWorkspaceView
              onApplyParsedSheets={handleApplyParsedSheets}
              savedBatches={savedBatches}
              onDeleteBatch={handleDeleteBatch}
              onLoadAttachedDataset={handleLoadAttachedDataset}
              onLoadMultiTabSample={handleLoadMultiTabSample}
              onClearWorkspace={handleClearWorkspace}
              onSyncCurrentToDatabase={handleSyncCurrentToDatabase}
              isSignedIn={Boolean(user)}
              isSyncingCloud={isSyncingCloud}
              currentOrdersCount={workspace.orders.length}
              currentPaymentsCount={workspace.payments.length}
              currentAdsCount={workspace.adsCharges.length}
              currentPlatformCount={workspace.platformCharges.length}
            />
          )}
        </main>
      </div>
    </div>
    );
  }

  return (
    <>
      {content}
      <AnimatePresence>
        {isPageLoading && <PageLoader key="initial-loader" />}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MeeshoLedgerApp />
    </ErrorBoundary>
  );
}
