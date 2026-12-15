/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {AnimatePresence, MotionConfig, motion} from 'motion/react';
import {useCallback, useEffect, useMemo, useRef, useState, useTransition} from 'react';
import BottomNavbar, {type NavTabId} from './components/BottomNavbar.tsx';
import ConfirmDialog, {
  type ConfirmDialogState,
} from './components/ConfirmDialog.tsx';
import ExportReportModal from './components/ExportReportModal.tsx';
import ExportStockModal from './components/ExportStockModal.tsx';
import LightningLoader from './components/LightningLoader.tsx';
import LoginGateView from './components/LoginGateView.tsx';
import HomeView, {
  HomeHeader,
  HomePayLaterHeader,
  sortHomeProducts,
  type CartItem,
  type HomeSortOption,
} from './components/HomeView.tsx';
import InventoryView, {
  InventoryHeader,
  InventoryHistoryHeader,
  type InventorySortOption,
} from './components/InventoryView.tsx';
import MasterDataView, {
  MasterDataTabs,
  type MasterSortOption,
  type MasterTab,
} from './components/MasterDataView.tsx';
import ReportView, {
  ReportExportButton,
  ReportHeader,
  formatRupiah,
  useReportData,
  useReportProductOrdering,
  type ReportDetailTab,
  type ReportPeriod,
} from './components/ReportView.tsx';
import SettingsView, {
  SettingsBackHeader,
  type SettingsSectionId,
} from './components/SettingsView.tsx';
import ToastContainer, {
  type ToastDetailItem,
  type ToastItem,
  type ToastOptions,
  type ToastTone,
} from './components/ToastContainer.tsx';
import {OfflineIndicator} from './components/PWAInstallControl.tsx';
import TopHeader from './components/TopHeader.tsx';
import {
  DEFAULT_BRANCH_ID,
  DEFAULT_MERCHANT_ID,
  DEFAULT_PDF_SETTINGS,
  DEFAULT_THEME_SETTINGS,
  convertMeasurementUnit,
  generateInvoiceCode,
  generateMerchantCode,
  getEffectivePermissions,
  getProductUnitShortLabel,
  isProductSoldInBranch,
  resolveProductPromoPrice,
  useMasterStore,
  type EposBackupData,
  type GroupedTransaction,
  type MerchantAccount,
  type PayLaterOrder,
  type PayLaterOrderItem,
  type ProductItem,
  type ProductTransaction,
  type StaffMember,
  type StaffRole,
  type TransactionFilter,
  type UserProfile,
} from './data/masterDataStore.ts';
import {
  getBackLayerCount,
  popTopBackLayer,
  subscribeBackLayers,
} from './utils/hardwareBack.ts';
import {printThermalReceipt} from './utils/thermalPrinter.ts';
import LanguageSwitchButton from './components/LanguageSwitchButton.tsx';
import CloudSyncPanel from './components/CloudSyncPanel.tsx';
import {
  readUrlCloudInvite,
  useCloudWorkspaceSync,
} from './utils/cloudSync.ts';
import {generateSaltHex, hashSecretWithSalt} from './utils/passwordHash.ts';
import {
  NOTIFICATION_HOOK_CHANNEL_NAME,
  parsePaymentNotification,
  readNotificationHookFromUrl,
  type NotificationHookEvent,
  type NotificationHookSource,
} from './utils/notificationHook.ts';

const HEADER_CONTROL_TRANSITION = {
  duration: 0.11,
  ease: [0.22, 1, 0.36, 1] as const,
};

const TAB_ORDER: ReadonlyArray<NavTabId> = [
  'master-data',
  'inventory',
  'home',
  'report',
  'settings',
];

const MAIN_TAB_VARIANTS = {
  initial: (dir: number) => ({
    opacity: 0,
    x: dir * 14,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir * -10,
    transition: {
      duration: 0.1,
      ease: 'easeIn' as const,
    },
  }),
};

export default function App() {
  const {
    categories,
    setCategories,
    products,
    setProducts,
    transactions,
    setTransactions,
    payLaterOrders,
    setPayLaterOrders,
    homeProductOrder,
    setHomeProductOrder,
    pdfSettings,
    setPdfSettings,
    userProfile,
    setUserProfile,
    themeSettings,
    setThemeSettings,
    staffList,
    setStaffList,
    activeStaffId,
    setActiveStaffId,
    merchants,
    setMerchants,
    activeMerchantId,
    setActiveMerchantId,
    activeBranchId,
    setActiveBranchId,
    rememberedLogin,
    setRememberedLogin,
    rolePermissions,
    setRolePermissions,
    promotions,
    setPromotions,
    recipes,
    setRecipes,
    receiptSettings,
    setReceiptSettings,
    notificationHookSettings,
    setNotificationHookSettings,
    notificationHookLogs,
    setNotificationHookLogs,
    lastBackupAt,
    setLastBackupAt,
  } = useMasterStore();

  const currentStaffMember = useMemo(
    () => staffList.find((m) => m.id === activeStaffId) ?? staffList[0] ?? null,
    [staffList, activeStaffId],
  );
  const activeRole: StaffRole = currentStaffMember?.role ?? 'owner';
  const effectivePermissions = useMemo(
    () => getEffectivePermissions(activeRole, rolePermissions),
    [activeRole, rolePermissions],
  );
  const allowedNavTabs = useMemo<NavTabId[]>(() => {
    const tabs: NavTabId[] = [];
    if (effectivePermissions.masterData) tabs.push('master-data');
    if (effectivePermissions.inventory) tabs.push('inventory');
    tabs.push('home');
    if (effectivePermissions.report) tabs.push('report');
    tabs.push('settings');
    return tabs;
  }, [effectivePermissions]);

  const activeMerchantObj = useMemo(
    () =>
      merchants.find((m) => m.id === activeMerchantId) ?? merchants[0] ?? null,
    [merchants, activeMerchantId],
  );
  const disabledProductIdsForActiveStore = useMemo(
    () =>
      products
        .filter(
          (p) => !isProductSoldInBranch(p.id, activeMerchantObj, activeBranchId),
        )
        .map((p) => p.id),
    [products, activeMerchantObj, activeBranchId],
  );

  const [activeTab, setActiveTab] = useState<NavTabId>('home');
  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const [homeCategoryId, setHomeCategoryId] = useState('');
  const [homeSortBy, setHomeSortBy] = useState<HomeSortOption>('custom');
  const [homeReorderMode, setHomeReorderMode] = useState(false);
  const [homeShowHistory, setHomeShowHistory] = useState(false);
  const [homeCartOpen, setHomeCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [activePayLaterId, setActivePayLaterId] = useState<string | null>(null);
  const [isEditingCartFromMenu, setIsEditingCartFromMenu] = useState(false);
  const [payLaterName, setPayLaterName] = useState('');
  const [selectedHomeProductId, setSelectedHomeProductId] = useState<
    string | null
  >(null);
  const [homeHistoryFilter, setHomeHistoryFilter] =
    useState<TransactionFilter>('semua');
  const [masterSubTab, setMasterSubTab] = useState<MasterTab>('produk');
  const [masterSearchQuery, setMasterSearchQuery] = useState('');
  const [masterSortBy, setMasterSortBy] = useState<MasterSortOption>('az');
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([]);
  const [selectedMasterProductId, setSelectedMasterProductId] = useState<
    string | null
  >(null);
  const [masterHistoryFilter, setMasterHistoryFilter] =
    useState<TransactionFilter>('semua');

  // Inventory state
  const [invSearchQuery, setInvSearchQuery] = useState('');
  const [invCategoryId, setInvCategoryId] = useState('');
  const [invSortBy, setInvSortBy] = useState<InventorySortOption>('az');
  const [invSelectedProductId, setInvSelectedProductId] = useState<
    string | null
  >(null);
  const [invShowAllHistory, setInvShowAllHistory] = useState(false);
  const [invHistoryFilter, setInvHistoryFilter] =
    useState<TransactionFilter>('semua');

  // Report state
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('daily');
  const [reportOffset, setReportOffset] = useState(0);
  const [reportSelectedKey, setReportSelectedKey] = useState<string | null>(
    null,
  );
  const [reportDetailTab, setReportDetailTab] =
    useState<ReportDetailTab>('transaksi');
  const [reportHeaderHeight, setReportHeaderHeight] = useState(0);
  const [settingsHeaderHeight, setSettingsHeaderHeight] = useState(0);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [stockExportModalOpen, setStockExportModalOpen] = useState(false);
  const [settingsSection, setSettingsSection] =
    useState<SettingsSectionId | null>(null);
  const [staffRoleInfoOpen, setStaffRoleInfoOpen] = useState(false);
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(() => {
    try {
      if (localStorage.getItem('epos_logged_out') === '1') return true;
      if (
        localStorage.getItem('epos_remember_session') === '0' &&
        sessionStorage.getItem('epos_session_active') !== '1'
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (isLoggedOut) {
        localStorage.setItem('epos_logged_out', '1');
        sessionStorage.removeItem('epos_session_active');
      } else {
        localStorage.removeItem('epos_logged_out');
        sessionStorage.setItem('epos_session_active', '1');
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [isLoggedOut]);

  useEffect(() => {
    if (isLoggedOut) return;
    if (!allowedNavTabs.includes(activeTab)) {
      setActiveTab('home');
    }
    if (activeTab === 'settings' && settingsSection !== null) {
      const sectionAllowed =
        settingsSection === 'profile' ||
        (settingsSection === 'store' &&
          effectivePermissions.storeManagement) ||
        (settingsSection === 'product-management' &&
          effectivePermissions.productManagement) ||
        (settingsSection === 'staff' &&
          effectivePermissions.staffManagement) ||
        (settingsSection === 'template-report' &&
          effectivePermissions.templateReport) ||
        (settingsSection === 'notification-hook' &&
          effectivePermissions.notificationHook) ||
        (settingsSection === 'receipt-settings' &&
          effectivePermissions.receiptSettings) ||
        (settingsSection === 'themes' && effectivePermissions.themes) ||
        (settingsSection === 'backup-restore' &&
          effectivePermissions.backupRestore);
      if (!sectionAllowed) {
        setSettingsSection(null);
      }
    }
  }, [
    isLoggedOut,
    allowedNavTabs,
    activeTab,
    settingsSection,
    effectivePermissions,
  ]);

  // Global confirmation dialog & toast notifications
  const [confirmDialog, setConfirmDialog] =
    useState<ConfirmDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Duration-matched lightning loader: tracks tab/heavy view transitions and heavy async/CPU tasks
  const [isTransitionPending, startUiTransition] = useTransition();
  const [showDelayedPending, setShowDelayedPending] = useState(false);
  const [heavyTaskCount, setHeavyTaskCount] = useState(0);
  const [isTabTransitioning, setIsTabTransitioning] = useState(false);
  const [pendingNavTab, setPendingNavTab] = useState<NavTabId | null>(null);
  const [tabDirection, setTabDirection] = useState(1);
  const tabSwapTimerRef = useRef<number | null>(null);
  const tabDoneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isTransitionPending) {
      setShowDelayedPending(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowDelayedPending(true);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [isTransitionPending]);

  useEffect(() => {
    return () => {
      if (tabSwapTimerRef.current !== null) {
        window.clearTimeout(tabSwapTimerRef.current);
      }
      if (tabDoneTimerRef.current !== null) {
        window.clearTimeout(tabDoneTimerRef.current);
      }
    };
  }, []);

  // Sync browser/mobile hardware Back button with tabs, sub-menus, detail views, and global/child modals
  const suppressNextPopCountRef = useRef(0);
  const [childBackLayerCount, setChildBackLayerCount] = useState(getBackLayerCount);
  useEffect(() => {
    return subscribeBackLayers(() => {
      setChildBackLayerCount(getBackLayerCount());
    });
  }, []);

  const hasNonHomeTab = !isLoggedOut && activeTab !== 'home';
  const hasHomeCartEditBack =
    !isLoggedOut &&
    activeTab === 'home' &&
    !homeCartOpen &&
    isEditingCartFromMenu;
  const hasSubViewOpen =
    !isLoggedOut &&
    ((activeTab === 'settings' && settingsSection !== null) ||
      (activeTab === 'home' &&
        (selectedHomeProductId !== null || homeShowHistory || homeCartOpen)) ||
      (activeTab === 'master-data' && selectedMasterProductId !== null) ||
      (activeTab === 'inventory' &&
        (invSelectedProductId !== null || invShowAllHistory)));
  const hasModalOpen =
    confirmDialog !== null ||
    (!isLoggedOut &&
      (exportModalOpen ||
        stockExportModalOpen ||
        (activeTab === 'settings' &&
          settingsSection === 'staff' &&
          staffRoleInfoOpen)));
  const targetHistoryDepth =
    (hasNonHomeTab ? 1 : 0) +
    (hasHomeCartEditBack ? 2 : 0) +
    (hasSubViewOpen ? 1 : 0) +
    (hasModalOpen ? 1 : 0) +
    childBackLayerCount;

  const handleHardwareBackRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawDepth = window.history.state?.__eposDepth;
    const currentDepth = typeof rawDepth === 'number' ? rawDepth : 0;

    if (targetHistoryDepth > currentDepth) {
      try {
        for (let d = currentDepth + 1; d <= targetHistoryDepth; d++) {
          window.history.pushState({__eposDepth: d}, '');
        }
      } catch {
        // Ignore restricted history environments
      }
    } else if (targetHistoryDepth < currentDepth) {
      const delta = currentDepth - targetHistoryDepth;
      suppressNextPopCountRef.current += delta;
      try {
        window.history.go(-delta);
      } catch {
        suppressNextPopCountRef.current = Math.max(
          0,
          suppressNextPopCountRef.current - delta,
        );
      }
    }
  }, [targetHistoryDepth]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      if (suppressNextPopCountRef.current > 0) {
        suppressNextPopCountRef.current -= 1;
        return;
      }
      handleHardwareBackRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const triggerLightningTransition = useCallback(
    (onSwap: () => void, weightUnits = 0, targetTab?: NavTabId) => {
      if (tabSwapTimerRef.current !== null) {
        window.clearTimeout(tabSwapTimerRef.current);
      }
      if (tabDoneTimerRef.current !== null) {
        window.clearTimeout(tabDoneTimerRef.current);
      }
      const totalDurationMs =
        245 + Math.min(125, Math.floor(Math.max(0, weightUnits) / 3));
      if (targetTab) {
        setPendingNavTab(targetTab);
      }
      setIsTabTransitioning(true);
      tabSwapTimerRef.current = window.setTimeout(() => {
        tabSwapTimerRef.current = null;
        startUiTransition(() => {
          onSwap();
        });
      }, 105);
      tabDoneTimerRef.current = window.setTimeout(() => {
        tabDoneTimerRef.current = null;
        setPendingNavTab(null);
        setIsTabTransitioning(false);
      }, totalDurationMs);
    },
    [],
  );

  const runHeavyTask = useCallback(
    async (task: () => void | Promise<void>) => {
      setHeavyTaskCount((count) => count + 1);
      try {
        // Yield 1 animation frame so LightningLoader paints before heavy CPU/IO work runs
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => {
            window.setTimeout(resolve, 0);
          });
        });
        await task();
      } finally {
        setHeavyTaskCount((count) => Math.max(0, count - 1));
      }
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'info', options?: ToastOptions) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          message,
          tone,
          kind: options?.kind,
          detail: options?.detail,
        },
      ]);
      const durationMs = options?.detail ? 4500 : 3200;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    [],
  );

  const urlCloudInvite = useMemo(() => readUrlCloudInvite(), []);
  const cloudSync = useCloudWorkspaceSync({
    categories,
    setCategories,
    products,
    setProducts,
    transactions,
    setTransactions,
    payLaterOrders,
    setPayLaterOrders,
    homeProductOrder,
    setHomeProductOrder,
    pdfSettings,
    setPdfSettings,
    staffList,
    setStaffList,
    merchants,
    setMerchants,
    rolePermissions,
    setRolePermissions,
    promotions,
    setPromotions,
    recipes,
    setRecipes,
    receiptSettings,
    setReceiptSettings,
    activeStaffId,
    setActiveStaffId,
    activeMerchantId,
    setActiveMerchantId,
    activeBranchId,
    setActiveBranchId,
    onNotify: notify,
  });

  const commitSaleFromHookEvent = useCallback(
    (
      event: NotificationHookEvent,
      overrideProductId?: string,
    ): {refCode: string; txId: string} | null => {
      const resolvedItems: Array<{product: ProductItem; qty: number; unitPrice: number}> = [];

      if (
        !overrideProductId &&
        event.matchedItems &&
        event.matchedItems.length > 0
      ) {
        for (const item of event.matchedItems) {
          const matchedProd = products.find(
            (p) => p.id === item.productId && p.isActive !== false,
          );
          if (!matchedProd) continue;
          const qty = Math.max(1, Math.round(item.qty || 1));
          resolvedItems.push({
            product: matchedProd,
            qty,
            unitPrice: item.unitPrice || matchedProd.price,
          });
        }
      }

      if (resolvedItems.length === 0) {
        const targetProductId =
          overrideProductId ||
          event.matchedProductId ||
          notificationHookSettings.defaultProductId;
        if (!targetProductId) return null;

        const product = products.find(
          (p) => p.id === targetProductId && p.isActive !== false,
        );
        if (!product) {
          notify('Produk target untuk notifikasi tidak ditemukan', 'error');
          return null;
        }
        const qty = Math.max(1, Math.round(event.matchedQty || 1));
        resolvedItems.push({
          product,
          qty,
          unitPrice: product.price,
        });
      }

      for (const entry of resolvedItems) {
        if (entry.product.stock < entry.qty) {
          notify(
            `Stok "${entry.product.name}" tidak mencukupi (${entry.product.stock} tersisa)`,
            'error',
          );
          return null;
        }
      }

      const prodMap = new Map(products.map((p) => [p.id, p]));
      const directQtyByProduct = new Map<string, number>();
      const recipeDeductionByIngredient = new Map<string, number>();

      for (const entry of resolvedItems) {
        directQtyByProduct.set(
          entry.product.id,
          (directQtyByProduct.get(entry.product.id) ?? 0) + entry.qty,
        );
        const matchedRecipe = recipes.find(
          (r) =>
            r.isActive &&
            r.autoDeductStock &&
            r.targetProductId === entry.product.id,
        );
        if (matchedRecipe) {
          const yieldFactor = Math.max(1, matchedRecipe.yieldQty || 1);
          for (const ing of matchedRecipe.ingredients) {
            const ingProd = prodMap.get(ing.ingredientProductId);
            if (!ingProd || ing.qty <= 0) continue;
            const converted = convertMeasurementUnit(
              (ing.qty / yieldFactor) * entry.qty,
              ing.unit,
              ingProd.unitType ?? 'pcs',
            );
            recipeDeductionByIngredient.set(
              ingProd.id,
              (recipeDeductionByIngredient.get(ingProd.id) ?? 0) + converted,
            );
          }
        }
      }

      setProducts((prev) =>
        prev.map((p) => {
          const direct = directQtyByProduct.get(p.id) ?? 0;
          const recipeUsed = recipeDeductionByIngredient.get(p.id) ?? 0;
          const totalDeduct = direct + recipeUsed;
          if (totalDeduct <= 0) return p;
          return {
            ...p,
            stock: Math.max(0, Number((p.stock - totalDeduct).toFixed(4))),
          };
        }),
      );

      const nowIso = new Date().toISOString();
      const refCode = generateInvoiceCode('keluar', nowIso, transactions);
      const sourceLabel =
        event.linkedAppName || event.source.toUpperCase();
      const amountText =
        event.parsedAmount !== null
          ? `Rp ${Math.round(event.parsedAmount).toLocaleString('id-ID')}`
          : '';
      const noteParts = [
        `Hook ${sourceLabel}`,
        event.groupName ? `Grup: ${event.groupName}` : '',
        amountText,
        event.parsedCustomer ? `Pelanggan: ${event.parsedCustomer}` : '',
      ].filter(Boolean);
      const note = noteParts.join(' · ');

      const newTransactions: ProductTransaction[] = resolvedItems.map(
        (entry) => ({
          id: crypto.randomUUID(),
          productId: entry.product.id,
          type: 'keluar',
          qty: entry.qty,
          date: nowIso,
          note,
          refCode,
        }),
      );

      setTransactions((prev) => [...newTransactions, ...prev]);

      const totalQty = resolvedItems.reduce((sum, e) => sum + e.qty, 0);
      const computedSubtotal = resolvedItems.reduce(
        (sum, e) => sum + e.unitPrice * e.qty,
        0,
      );
      const totalAmount = event.parsedAmount ?? computedSubtotal;
      const summaryLabel =
        resolvedItems.length === 1
          ? `${resolvedItems[0].product.name} ${resolvedItems[0].qty}`
          : `${resolvedItems.length} produk (${totalQty} item)`;

      notify(`Penjualan Hook tercatat: ${summaryLabel}`, 'success', {
        kind: 'keluar',
        detail: {
          title: 'Transaksi dari Hook Notifikasi',
          kind: 'keluar',
          refCode,
          subtitle: note,
          totalQty,
          totalAmount,
          items: resolvedItems.map((entry) => ({
            name: entry.product.name,
            qty: entry.qty,
            subtotal:
              resolvedItems.length === 1
                ? totalAmount
                : entry.unitPrice * entry.qty,
          })),
        },
      });
      return {refCode, txId: newTransactions[0].id};
    },
    [
      notificationHookSettings.defaultProductId,
      notify,
      products,
      recipes,
      setProducts,
      setTransactions,
      transactions,
    ],
  );

  const handleProcessIncomingHook = useCallback(
    (payload: {
      title: string;
      body: string;
      appPackage?: string;
      groupName?: string;
      hintSource?: NotificationHookSource;
    }) => {
      const {event, shouldIgnore, ignoreReason} = parsePaymentNotification(
        payload,
        notificationHookSettings,
        products,
      );

      let finalEvent = event;
      if (
        !shouldIgnore &&
        notificationHookSettings.autoRecordSales &&
        (event.matchedProductId ||
          (event.matchedItems && event.matchedItems.length > 0) ||
          notificationHookSettings.defaultProductId)
      ) {
        const result = commitSaleFromHookEvent(event);
        if (result) {
          finalEvent = {
            ...event,
            status: 'recorded',
            recordedRefCode: result.refCode,
            recordedTransactionId: result.txId,
          };
        }
      }

      setNotificationHookLogs((prev) => [finalEvent, ...prev].slice(0, 100));
      if (shouldIgnore) {
        notify(ignoreReason ?? 'Notifikasi diabaikan filter hook', 'info');
      } else if (finalEvent.status === 'pending') {
        notify(
          `Notifikasi ${finalEvent.linkedAppName || finalEvent.source.toUpperCase()} masuk${
            finalEvent.parsedAmount
              ? ` (Rp ${Math.round(finalEvent.parsedAmount).toLocaleString('id-ID')})`
              : ''
          }`,
          'info',
        );
      }
    },
    [
      commitSaleFromHookEvent,
      notificationHookSettings,
      notify,
      products,
      setNotificationHookLogs,
    ],
  );

  const handleRecordPendingHook = useCallback(
    (eventId: string, overrideProductId?: string) => {
      const target = notificationHookLogs.find((l) => l.id === eventId);
      if (!target || target.status !== 'pending') return;
      const result = commitSaleFromHookEvent(target, overrideProductId);
      if (!result) return;
      setNotificationHookLogs((prev) =>
        prev.map((item) =>
          item.id === eventId
            ? {
                ...item,
                status: 'recorded',
                matchedProductId: overrideProductId || item.matchedProductId,
                recordedRefCode: result.refCode,
                recordedTransactionId: result.txId,
              }
            : item,
        ),
      );
    },
    [commitSaleFromHookEvent, notificationHookLogs, setNotificationHookLogs],
  );

  const handleIgnorePendingHook = useCallback(
    (eventId: string) => {
      setNotificationHookLogs((prev) =>
        prev.map((item) =>
          item.id === eventId ? {...item, status: 'ignored'} : item,
        ),
      );
      notify('Notifikasi ditandai diabaikan', 'info');
    },
    [notify, setNotificationHookLogs],
  );

  const handleDeleteHookLog = useCallback(
    (eventId: string) => {
      setNotificationHookLogs((prev) => prev.filter((item) => item.id !== eventId));
    },
    [setNotificationHookLogs],
  );

  const handleClearHookLogs = useCallback(() => {
    setConfirmDialog({
      title: 'Bersihkan Log Hook Notifikasi?',
      message: 'Seluruh riwayat notifikasi yang tertangkap akan dihapus dari daftar.',
      confirmLabel: 'Bersihkan',
      onConfirm: () => {
        setNotificationHookLogs([]);
        notify('Log hook notifikasi dibersihkan', 'info');
      },
    });
  }, [notify, setNotificationHookLogs]);

  const hookHandlerRef = useRef(handleProcessIncomingHook);
  hookHandlerRef.current = handleProcessIncomingHook;
  const hookSettingsRef = useRef(notificationHookSettings);
  hookSettingsRef.current = notificationHookSettings;

  useEffect(() => {
    const incomingUrlHook = readNotificationHookFromUrl();
    if (incomingUrlHook) {
      const settingsNow = hookSettingsRef.current;
      if (
        settingsNow.enabled &&
        (!incomingUrlHook.token ||
          incomingUrlHook.token === settingsNow.hookToken)
      ) {
        hookHandlerRef.current({
          title: incomingUrlHook.title,
          body: incomingUrlHook.body,
          appPackage: incomingUrlHook.appPackage,
          groupName: incomingUrlHook.groupName,
          hintSource: incomingUrlHook.source,
        });
      }
    }

    const onWindowMessage = (e: MessageEvent) => {
      const data = e.data as
        | {
            type?: string;
            hookToken?: string;
            title?: string;
            text?: string;
            body?: string;
            appPackage?: string;
            groupName?: string;
            source?: NotificationHookSource;
          }
        | undefined;
      if (!data || data.type !== 'EPOS_NOTIFICATION_HOOK') return;
      const settingsNow = hookSettingsRef.current;
      if (!settingsNow.enabled) return;
      if (data.hookToken && data.hookToken !== settingsNow.hookToken) return;
      hookHandlerRef.current({
        title: String(data.title || 'Notifikasi Masuk'),
        body: String(data.text || data.body || ''),
        appPackage: data.appPackage ? String(data.appPackage) : undefined,
        groupName: data.groupName ? String(data.groupName) : undefined,
        hintSource: data.source || 'auto',
      });
    };

    window.addEventListener('message', onWindowMessage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(NOTIFICATION_HOOK_CHANNEL_NAME);
      channel.onmessage = (e) => {
        const data = e.data as
          | {
              hookToken?: string;
              title?: string;
              text?: string;
              body?: string;
              appPackage?: string;
              groupName?: string;
              source?: NotificationHookSource;
            }
          | undefined;
        if (!data) return;
        const settingsNow = hookSettingsRef.current;
        if (!settingsNow.enabled) return;
        if (data.hookToken && data.hookToken !== settingsNow.hookToken) return;
        hookHandlerRef.current({
          title: String(data.title || 'Notifikasi Masuk'),
          body: String(data.text || data.body || ''),
          appPackage: data.appPackage ? String(data.appPackage) : undefined,
          groupName: data.groupName ? String(data.groupName) : undefined,
          hintSource: data.source || 'auto',
        });
      };
    }

    return () => {
      window.removeEventListener('message', onWindowMessage);
      channel?.close();
    };
  }, []);

  const reportData = useReportData({
    categories,
    products,
    transactions,
    period: reportPeriod,
    offset: reportOffset,
    selectedKey: reportSelectedKey,
  });
  const reportProductOrdering = useReportProductOrdering(reportData);

  const isInventoryHistoryView =
    invShowAllHistory || invSelectedProductId !== null;
  const invSelectedProduct =
    products.find((p) => p.id === invSelectedProductId) ?? null;
  const selectedMasterProduct =
    products.find((p) => p.id === selectedMasterProductId) ?? null;
  const selectedHomeProduct =
    products.find((p) => p.id === selectedHomeProductId) ?? null;

  const handleToggleCategory = (id: string) => {
    setExpandedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleMasterSubTabChange = (tab: MasterTab) => {
    startUiTransition(() => {
      setMasterSubTab(tab);
      setSelectedMasterProductId(null);
      setMasterHistoryFilter('semua');
    });
  };

  const handleBottomTabChange = (tab: NavTabId) => {
    setHomeReorderMode(false);
    const currentVisualTab = pendingNavTab ?? activeTab;
    if (tab === currentVisualTab && !isTabTransitioning) {
      startUiTransition(() => {
        if (tab === 'home') {
          setHomeShowHistory(false);
          setHomeCartOpen(false);
          if (isEditingCartFromMenu) {
            setCartItems([]);
            setActivePayLaterId(null);
            setPayLaterName('');
            setIsEditingCartFromMenu(false);
          }
          setSelectedHomeProductId(null);
          setHomeHistoryFilter('semua');
        }
        if (tab === 'master-data') {
          setSelectedMasterProductId(null);
          setMasterHistoryFilter('semua');
        }
        if (tab === 'inventory') {
          setInvSelectedProductId(null);
          setInvShowAllHistory(false);
          setInvHistoryFilter('semua');
        }
        if (tab === 'settings') {
          setSettingsSection(null);
        }
      });
      return;
    }

    const nextIdx = TAB_ORDER.indexOf(tab);
    const prevIdx = TAB_ORDER.indexOf(currentVisualTab);
    setTabDirection(nextIdx >= prevIdx ? 1 : -1);

    const destinationWeight =
      tab === 'report'
        ? transactions.length * 2 + products.length
        : tab === 'inventory' || tab === 'home'
          ? products.length + Math.floor(transactions.length / 2)
          : tab === 'master-data'
            ? products.length + categories.length
            : 0;

    triggerLightningTransition(
      () => {
        if (typeof window !== 'undefined') {
          window.scrollTo({top: 0, behavior: 'auto'});
        }
        if (tab === 'settings') {
          setSettingsSection(null);
        }
        setActiveTab(tab);
      },
      destinationWeight,
      tab,
    );
  };

  handleHardwareBackRef.current = () => {
    if (confirmDialog !== null) {
      setConfirmDialog(null);
      return;
    }
    if (popTopBackLayer()) {
      return;
    }
    if (exportModalOpen) {
      setExportModalOpen(false);
      return;
    }
    if (stockExportModalOpen) {
      setStockExportModalOpen(false);
      return;
    }
    if (activeTab === 'settings' && settingsSection !== null) {
      if (staffRoleInfoOpen) {
        setStaffRoleInfoOpen(false);
        return;
      }
      startUiTransition(() => {
        setSettingsSection(null);
      });
      return;
    }
    if (activeTab === 'home') {
      if (selectedHomeProductId !== null) {
        startUiTransition(() => {
          setSelectedHomeProductId(null);
          setHomeHistoryFilter('semua');
        });
        return;
      }
      if (homeShowHistory) {
        startUiTransition(() => {
          setHomeShowHistory(false);
          setHomeHistoryFilter('semua');
        });
        return;
      }
      if (homeCartOpen) {
        setHomeCartOpen(false);
        return;
      }
      if (isEditingCartFromMenu) {
        startUiTransition(() => {
          setCartItems([]);
          setActivePayLaterId(null);
          setPayLaterName('');
          setIsEditingCartFromMenu(false);
          setHomeCartOpen(true);
        });
        return;
      }
    }
    if (activeTab === 'master-data' && selectedMasterProductId !== null) {
      startUiTransition(() => {
        setSelectedMasterProductId(null);
        setMasterHistoryFilter('semua');
      });
      return;
    }
    if (
      activeTab === 'inventory' &&
      (invSelectedProductId !== null || invShowAllHistory)
    ) {
      startUiTransition(() => {
        setInvSelectedProductId(null);
        setInvShowAllHistory(false);
        setInvHistoryFilter('semua');
      });
      return;
    }
    if (!isLoggedOut && (pendingNavTab ?? activeTab) !== 'home') {
      handleBottomTabChange('home');
    }
  };

  const handleAddToCart = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (
      product &&
      !isProductSoldInBranch(product.id, activeMerchantObj, activeBranchId)
    ) {
      notify(
        `"${product.name}" tidak dijual di toko atau cabang aktif`,
        'error',
      );
      return;
    }
    if (!product || product.stock <= 0) {
      notify(
        product
          ? `Stock "${product.name}" sedang habis, lakukan re-stock segera`
          : 'Stock sedang habis, lakukan re-stock segera',
        'error',
      );
      return;
    }

    const currentQty =
      cartItems.find((item) => item.productId === productId)?.qty ?? 0;
    if (currentQty >= product.stock) {
      notify(
        `Stok "${product.name}" tersisa ${product.stock} ${getProductUnitShortLabel(product.unitType)}, lakukan re-stock segera`,
        'error',
      );
      return;
    }

    setCartItems((prev) => {
      const existing = prev.find((item) => item.productId === productId);
      if (existing) {
        return prev.map((item) =>
          item.productId === productId ? {...item, qty: item.qty + 1} : item,
        );
      }
      return [...prev, {productId, qty: 1}];
    });
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    const product = products.find((p) => p.id === productId);
    const currentQty =
      cartItems.find((item) => item.productId === productId)?.qty ?? 0;

    if (delta > 0) {
      if (!product || product.stock <= 0) {
        notify(
          product
            ? `Stock "${product.name}" sedang habis, lakukan re-stock segera`
            : 'Stock sedang habis, lakukan re-stock segera',
          'error',
        );
        return;
      }
      if (currentQty + delta > product.stock) {
        notify(
          `Stok "${product.name}" tersisa ${product.stock} ${getProductUnitShortLabel(product.unitType)}, lakukan re-stock segera`,
          'error',
        );
        return;
      }
    }

    setCartItems((prev) =>
      prev
        .map((item) =>
          item.productId === productId
            ? {...item, qty: item.qty + delta}
            : item,
        )
        .filter((item) => item.qty > 0),
    );
  };

  const handleClearCart = () => {
    const activeOrder = activePayLaterId
      ? payLaterOrders.find((o) => o.id === activePayLaterId)
      : null;

    if (activePayLaterId) {
      setPayLaterOrders((prev) =>
        prev.filter((order) => order.id !== activePayLaterId),
      );
    }
    setCartItems([]);
    setActivePayLaterId(null);
    setIsEditingCartFromMenu(false);
    setPayLaterName('');
    notify(
      activeOrder
        ? `Bayar nanti "${activeOrder.customerName}" dihapus`
        : 'Keranjang dikosongkan',
      'info',
    );
  };

  const handleCheckoutCart = () => {
    if (cartItems.length === 0) return;

    const productIds = new Set(products.map((p) => p.id));
    const validItems = cartItems.filter(
      (item) => item.qty > 0 && productIds.has(item.productId),
    );
    if (validItems.length === 0) {
      setCartItems([]);
      setActivePayLaterId(null);
      setIsEditingCartFromMenu(false);
      setPayLaterName('');
      return;
    }

    const nowDate = new Date();
    const prodMap = new Map(products.map((p) => [p.id, p]));
    const promoPriceById = new Map(
      validItems.map((item) => {
        const prod = prodMap.get(item.productId);
        return [
          item.productId,
          prod
            ? resolveProductPromoPrice(
                prod,
                promotions,
                activeMerchantId,
                activeBranchId,
                nowDate,
              )
            : null,
        ] as const;
      }),
    );

    const qtyByProduct = new Map<string, number>();
    for (const item of validItems) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.qty,
      );
    }

    const recipeDeductionByIngredient = new Map<string, number>();
    for (const item of validItems) {
      const matchedRecipe = recipes.find(
        (r) =>
          r.isActive && r.autoDeductStock && r.targetProductId === item.productId,
      );
      if (!matchedRecipe) continue;
      const yieldFactor = Math.max(1, matchedRecipe.yieldQty || 1);
      for (const ing of matchedRecipe.ingredients) {
        const ingProd = prodMap.get(ing.ingredientProductId);
        if (!ingProd || ing.qty <= 0) continue;
        const neededPerPortion = ing.qty / yieldFactor;
        const convertedNeeded = convertMeasurementUnit(
          neededPerPortion * item.qty,
          ing.unit,
          ingProd.unitType ?? 'pcs',
        );
        recipeDeductionByIngredient.set(
          ingProd.id,
          (recipeDeductionByIngredient.get(ingProd.id) ?? 0) + convertedNeeded,
        );
      }
    }

    setProducts((prev) =>
      prev.map((product) => {
        const sold = qtyByProduct.get(product.id) ?? 0;
        const recipeUsed = recipeDeductionByIngredient.get(product.id) ?? 0;
        const totalDeduction = sold + recipeUsed;
        if (totalDeduction <= 0) return product;
        return {
          ...product,
          stock: Math.max(0, Number((product.stock - totalDeduction).toFixed(4))),
        };
      }),
    );

    const nowIso = nowDate.toISOString();
    const sharedRefCode = generateInvoiceCode('keluar', nowIso, transactions);
    const activeOrder = activePayLaterId
      ? payLaterOrders.find((o) => o.id === activePayLaterId)
      : null;
    const baseTxNote = activeOrder
      ? activeOrder.customerName === '-'
        ? 'Penjualan kasir'
        : `Penjualan kasir · ${activeOrder.customerName}`
      : 'Penjualan kasir';
    const appliedPromoNames = Array.from(
      new Set(
        validItems
          .map((item) => promoPriceById.get(item.productId)?.appliedPromo)
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => (p.eventName ?? '').trim() || p.name),
      ),
    );
    const txNote =
      appliedPromoNames.length > 0
        ? `${baseTxNote} · Promo: ${appliedPromoNames.join(', ')}`
        : baseTxNote;

    const newTransactions: ProductTransaction[] = validItems.map((item) => ({
      id: crypto.randomUUID(),
      productId: item.productId,
      type: 'keluar',
      qty: item.qty,
      date: nowIso,
      note: txNote,
      refCode: sharedRefCode,
    }));

    const detailItems: ToastDetailItem[] = validItems.map((item) => {
      const prod = prodMap.get(item.productId);
      const promoInfo = promoPriceById.get(item.productId);
      const price = promoInfo?.finalPrice ?? prod?.price ?? 0;
      return {
        name: prod?.name ?? 'Produk',
        qty: item.qty,
        subtotal: item.qty * price,
      };
    });
    const totalQtySold = validItems.reduce((sum, item) => sum + item.qty, 0);
    const totalRevenue = detailItems.reduce(
      (sum, item) => sum + (item.subtotal ?? 0),
      0,
    );
    const firstItem = detailItems[0];
    const extraCount = detailItems.length - 1;
    const summaryLabel = firstItem
      ? `Transaksi Keluar : ${firstItem.name} ${firstItem.qty}${extraCount > 0 ? ` (+${extraCount})` : ''}`
      : 'Transaksi Keluar';

    setTransactions((prev) => [...newTransactions, ...prev]);
    if (activePayLaterId) {
      setPayLaterOrders((prev) => prev.filter((o) => o.id !== activePayLaterId));
    }
    setCartItems([]);
    setActivePayLaterId(null);
    setIsEditingCartFromMenu(false);
    setPayLaterName('');
    setHomeCartOpen(false);
    notify(summaryLabel, 'success', {
      kind: 'keluar',
      detail: {
        title: 'Detail Transaksi Keluar',
        kind: 'keluar',
        refCode: sharedRefCode,
        subtitle: txNote,
        totalQty: totalQtySold,
        totalAmount: totalRevenue,
        items: detailItems,
      },
    });

    if (receiptSettings.autoPrintOnCheckout) {
      const activeBranchObj =
        activeBranchId === ''
          ? null
          : activeMerchantObj?.branches.find((b) => b.id === activeBranchId) ??
            activeMerchantObj?.branches[0] ??
            null;
      const dateTimeLabel = nowDate.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      let originalSubtotal = 0;
      let totalPromoSavings = 0;
      const receiptItems = validItems.map((item) => {
        const prod = prodMap.get(item.productId);
        const promoInfo = promoPriceById.get(item.productId);
        const basePrice = prod?.price ?? 0;
        const unitPrice = promoInfo?.finalPrice ?? basePrice;
        originalSubtotal += basePrice * item.qty;
        totalPromoSavings += Math.max(0, basePrice - unitPrice) * item.qty;
        return {
          name: prod?.name ?? 'Produk',
          qty: item.qty,
          unitPrice,
          subtotal: item.qty * unitPrice,
          unitLabel: getProductUnitShortLabel(prod?.unitType),
        };
      });

      void printThermalReceipt(
        {
          storeName: activeMerchantObj?.name || pdfSettings.storeName || 'Toko E·POS',
          storeAddress: pdfSettings.storeAddress,
          branchName:
            activeBranchId === ''
              ? 'Semua Cabang'
              : activeBranchObj?.name ?? 'Cabang Pusat',
          cashierName: currentStaffMember?.name || userProfile.username || 'Kasir',
          storeLogoDataUrl: pdfSettings.storeLogoDataUrl,
          orderNumber: sharedRefCode,
          dateTimeLabel,
          items: receiptItems,
          subtotal: originalSubtotal,
          promoDiscount: totalPromoSavings,
          paymentLabel: 'Bayar (Tunai)',
        },
        receiptSettings,
      ).catch((err) => {
        notify(
          err instanceof Error ? err.message : 'Gagal mencetak struk thermal',
          'error',
        );
      });
    }
  };

  const handleSavePayLater = (customerName: string) => {
    if (cartItems.length === 0) return;
    const finalName = customerName.trim() || '-';

    const prodMap = new Map(products.map((p) => [p.id, p]));
    const nowDate = new Date();
    const orderItems: PayLaterOrderItem[] = [];
    for (const item of cartItems) {
      const product = prodMap.get(item.productId);
      if (product && item.qty > 0) {
        const promoInfo = resolveProductPromoPrice(
          product,
          promotions,
          activeMerchantId,
          activeBranchId,
          nowDate,
        );
        orderItems.push({
          productId: product.id,
          productName: product.name,
          price: promoInfo.finalPrice,
          qty: item.qty,
        });
      }
    }

    if (orderItems.length === 0) {
      setCartItems([]);
      setActivePayLaterId(null);
      setIsEditingCartFromMenu(false);
      setPayLaterName('');
      return;
    }

    const existingOrder = activePayLaterId
      ? payLaterOrders.find((o) => o.id === activePayLaterId)
      : undefined;

    let orderRefCode = '';
    let toastMessage = '';
    let toastTone: ToastTone = 'info';

    if (existingOrder) {
      orderRefCode = existingOrder.refCode ?? '';
      const prevMap = new Map(
        existingOrder.items.map((item) => [item.productId, item]),
      );
      const nextMap = new Map(
        orderItems.map((item) => [item.productId, item]),
      );

      const addedItems: Array<{name: string; delta: number}> = [];
      const reducedItems: Array<{name: string; delta: number}> = [];

      for (const nextItem of orderItems) {
        const prevQty = prevMap.get(nextItem.productId)?.qty ?? 0;
        if (nextItem.qty > prevQty) {
          addedItems.push({
            name: nextItem.productName,
            delta: nextItem.qty - prevQty,
          });
        } else if (nextItem.qty < prevQty) {
          reducedItems.push({
            name: nextItem.productName,
            delta: prevQty - nextItem.qty,
          });
        }
      }
      for (const prevItem of existingOrder.items) {
        if (!nextMap.has(prevItem.productId) && prevItem.qty > 0) {
          reducedItems.push({
            name: prevItem.productName,
            delta: prevItem.qty,
          });
        }
      }

      setPayLaterOrders((prev) =>
        prev.map((order) =>
          order.id === existingOrder.id
            ? {
                ...order,
                customerName: finalName,
                items: orderItems,
                createdAt: new Date().toISOString(),
              }
            : order,
        ),
      );

      if (addedItems.length > 0 && reducedItems.length === 0) {
        const addedLabel =
          addedItems.length <= 2
            ? addedItems.map((c) => `${c.name} (${c.delta}x)`).join(', ')
            : `${addedItems[0].name} (${addedItems[0].delta}x) +${addedItems.length - 1} produk`;
        toastMessage = `Berhasil menambahkan ${addedLabel} ke Keranjang`;
        toastTone = 'success';
      } else if (addedItems.length > 0 && reducedItems.length > 0) {
        const plusLabel = addedItems
          .slice(0, 2)
          .map((c) => `${c.name} (+${c.delta}x)`)
          .join(', ');
        const minusLabel = reducedItems
          .slice(0, 2)
          .map((c) => `${c.name} (-${c.delta}x)`)
          .join(', ');
        toastMessage = `Keranjang diperbarui: ${plusLabel}, ${minusLabel}`;
        toastTone = 'success';
      } else if (reducedItems.length > 0) {
        const minusLabel =
          reducedItems.length <= 2
            ? reducedItems.map((c) => `${c.name} (${c.delta}x)`).join(', ')
            : `${reducedItems[0].name} (${reducedItems[0].delta}x) +${reducedItems.length - 1} produk`;
        toastMessage = `Mengurangi ${minusLabel} dari Keranjang`;
        toastTone = 'info';
      } else {
        toastMessage =
          finalName === '-'
            ? 'Keranjang disimpan'
            : `Keranjang (${finalName}) disimpan`;
        toastTone = 'info';
      }
    } else {
      orderRefCode = `BN-${Date.now().toString().slice(-6)}`;
      const newOrder: PayLaterOrder = {
        id: crypto.randomUUID(),
        customerName: finalName,
        items: orderItems,
        createdAt: new Date().toISOString(),
        refCode: orderRefCode,
      };
      setPayLaterOrders((prev) => [newOrder, ...prev]);

      const firstItem = orderItems[0];
      const extraCount = orderItems.length - 1;
      const nameLabel =
        finalName === '-' ? 'Keranjang' : `Keranjang (${finalName})`;
      toastMessage = `${nameLabel} : ${firstItem.productName} ${firstItem.qty}${extraCount > 0 ? ` (+${extraCount})` : ''}`;
      toastTone = 'info';
    }

    const detailItems: ToastDetailItem[] = orderItems.map((item) => ({
      name: item.productName,
      qty: item.qty,
      subtotal: item.price * item.qty,
    }));
    const totalQty = detailItems.reduce((sum, item) => sum + item.qty, 0);
    const totalAmount = detailItems.reduce(
      (sum, item) => sum + (item.subtotal ?? 0),
      0,
    );

    setCartItems([]);
    setActivePayLaterId(null);
    setIsEditingCartFromMenu(false);
    setPayLaterName('');
    notify(toastMessage, toastTone, {
      kind: 'paylater',
      detail: {
        title: 'Detail Keranjang',
        kind: 'paylater',
        refCode: orderRefCode,
        subtitle:
          finalName === '-' ? 'Pelanggan: -' : `Pelanggan: ${finalName}`,
        totalQty,
        totalAmount,
        items: detailItems,
      },
    });
  };

  const handleSelectPayLaterOrder = (order: PayLaterOrder) => {
    setCartItems(
      order.items.map((item) => ({
        productId: item.productId,
        qty: item.qty,
      })),
    );
    setActivePayLaterId(order.id);
    setIsEditingCartFromMenu(true);
    setPayLaterName(order.customerName === '-' ? '' : order.customerName);
    setHomeCartOpen(false);
  };

  const handleDeletePayLater = (orderId: string) => {
    const target = payLaterOrders.find((o) => o.id === orderId);
    setConfirmDialog({
      title: 'Hapus Bayar Nanti?',
      message: `Pesanan atas nama "${target?.customerName ?? 'pelanggan'}" akan dihapus dari daftar Bayar Nanti.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        setPayLaterOrders((prev) =>
          prev.filter((order) => order.id !== orderId),
        );
        if (activePayLaterId === orderId) {
          setCartItems([]);
          setActivePayLaterId(null);
          setIsEditingCartFromMenu(false);
          setPayLaterName('');
        }
        notify(`Bayar nanti "${target?.customerName ?? ''}" dihapus`, 'info');
      },
    });
  };

  const handleMoveHomeProduct = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const catMap = new Map<string, string>();
    for (const c of categories) {
      catMap.set(c.id, c.name);
    }
    const disabledSet = new Set(disabledProductIdsForActiveStore);
    const activeSorted = sortHomeProducts(
      products.filter((p) => p.isActive !== false && !disabledSet.has(p.id)),
      homeSortBy,
      catMap,
      homeProductOrder,
    );
    const fullIds = [
      ...activeSorted.map((p) => p.id),
      ...products
        .filter((p) => p.isActive === false || disabledSet.has(p.id))
        .map((p) => p.id),
    ];
    const fromIdx = fullIds.indexOf(fromId);
    const toIdx = fullIds.indexOf(toId);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextOrder = [...fullIds];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    setHomeProductOrder(nextOrder);
    if (homeSortBy !== 'custom') {
      setHomeSortBy('custom');
    }
  };

  const handleToggleHomeHistory = () => {
    setHomeReorderMode(false);
    const willOpen = !homeShowHistory;
    if (willOpen && transactions.length >= 25) {
      triggerLightningTransition(() => {
        setHomeCartOpen(false);
        setSelectedHomeProductId(null);
        setHomeHistoryFilter('semua');
        setHomeShowHistory(true);
      }, transactions.length);
      return;
    }
    startUiTransition(() => {
      setHomeCartOpen(false);
      setSelectedHomeProductId(null);
      setHomeHistoryFilter('semua');
      setHomeShowHistory((prev) => !prev);
    });
  };

  const handleToggleHomeCart = () => {
    setHomeReorderMode(false);
    startUiTransition(() => {
      setHomeShowHistory(false);
      setSelectedHomeProductId(null);
      if (!homeCartOpen && isEditingCartFromMenu) {
        setCartItems([]);
        setActivePayLaterId(null);
        setPayLaterName('');
        setIsEditingCartFromMenu(false);
      }
      setHomeCartOpen((prev) => !prev);
    });
  };

  const handleToggleInvAllHistory = () => {
    const willOpen = !invShowAllHistory;
    if (willOpen && transactions.length >= 25) {
      triggerLightningTransition(() => {
        setInvSelectedProductId(null);
        setInvHistoryFilter('semua');
        setInvShowAllHistory(true);
      }, transactions.length);
      return;
    }
    startUiTransition(() => {
      setInvSelectedProductId(null);
      setInvHistoryFilter('semua');
      setInvShowAllHistory((prev) => !prev);
    });
  };

  const executeCancelTransactionIds = (ids: string[]) => {
    const idSet = new Set(ids);
    const targets = transactions.filter(
      (t) => idSet.has(t.id) && t.type !== 'batal',
    );
    if (targets.length === 0) return;

    const stockDelta = new Map<string, number>();
    for (const target of targets) {
      const delta = target.type === 'masuk' ? -target.qty : target.qty;
      stockDelta.set(
        target.productId,
        (stockDelta.get(target.productId) ?? 0) + delta,
      );
    }

    setProducts((prev) =>
      prev.map((product) => {
        const delta = stockDelta.get(product.id);
        return delta !== undefined
          ? {...product, stock: Math.max(0, product.stock + delta)}
          : product;
      }),
    );

    setTransactions((prev) => {
      const usedCodes: Array<{refCode: string}> = prev.map((t) => ({
        refCode: t.refCode,
      }));
      const cancelCodeByGroup = new Map<string, string>();
      const cancelDateIso = new Date().toISOString();

      return prev.map((trx) => {
        if (!idSet.has(trx.id) || trx.type === 'batal') return trx;
        const prevType: 'masuk' | 'keluar' = trx.type;
        const prevTypeLabel = prevType === 'masuk' ? 'Masuk' : 'Keluar';
        const groupKey = `${trx.refCode || trx.id}__${prevType}`;
        let canCode = cancelCodeByGroup.get(groupKey);
        if (!canCode) {
          canCode = generateInvoiceCode('batal', cancelDateIso, usedCodes);
          cancelCodeByGroup.set(groupKey, canCode);
          usedCodes.push({refCode: canCode});
        }
        return {
          ...trx,
          previousType: prevType,
          originalRefCode: trx.originalRefCode ?? trx.refCode,
          refCode: canCode,
          originalNote: trx.originalNote ?? trx.note,
          type: 'batal',
          note: trx.note.startsWith('Dibatalkan')
            ? trx.note
            : `Dibatalkan (${prevTypeLabel}) · ${trx.note}`,
        };
      });
    });
  };

  const executeReverseTransactionIds = (ids: string[]) => {
    const idSet = new Set(ids);
    const targets = transactions.filter(
      (t) => idSet.has(t.id) && t.type === 'batal',
    );
    if (targets.length === 0) return;

    const stockDelta = new Map<string, number>();
    for (const target of targets) {
      const restoreType = target.previousType ?? 'keluar';
      const delta = restoreType === 'masuk' ? target.qty : -target.qty;
      stockDelta.set(
        target.productId,
        (stockDelta.get(target.productId) ?? 0) + delta,
      );
    }

    setProducts((prev) =>
      prev.map((product) => {
        const delta = stockDelta.get(product.id);
        return delta !== undefined
          ? {...product, stock: Math.max(0, product.stock + delta)}
          : product;
      }),
    );

    setTransactions((prev) => {
      const usedCodes: Array<{refCode: string}> = prev.map((t) => ({
        refCode: t.refCode,
      }));
      const restoredCodeByGroup = new Map<string, string>();

      return prev.map((trx) => {
        if (!idSet.has(trx.id) || trx.type !== 'batal') return trx;
        const restoreType = trx.previousType ?? 'keluar';
        let restoredRef = trx.originalRefCode;
        if (!restoredRef) {
          const groupKey = `${trx.refCode || trx.id}__${restoreType}`;
          restoredRef = restoredCodeByGroup.get(groupKey);
          if (!restoredRef) {
            restoredRef = generateInvoiceCode(restoreType, trx.date, usedCodes);
            restoredCodeByGroup.set(groupKey, restoredRef);
            usedCodes.push({refCode: restoredRef});
          }
        }
        return {
          ...trx,
          type: restoreType,
          refCode: restoredRef,
          note:
            trx.originalNote ??
            trx.note.replace(/^Dibatalkan \((?:Masuk|Keluar)\) · /, ''),
        };
      });
    });
  };

  const handleCancelTransaction = (transactionId: string) => {
    const target = transactions.find((t) => t.id === transactionId);
    if (!target || target.type === 'batal') return;
    const prod = products.find((p) => p.id === target.productId);
    const prodName = prod?.name ?? 'Produk';
    executeCancelTransactionIds([transactionId]);
    notify(`Transaksi Batal : ${prodName} ${target.qty}`, 'info', {
      kind: 'batal',
      detail: {
        title: 'Detail Transaksi Batal',
        kind: 'batal',
        refCode: target.refCode,
        subtitle: target.note,
        totalQty: target.qty,
        items: [{name: prodName, qty: target.qty}],
      },
    });
  };

  const handleReverseTransaction = (transactionId: string) => {
    const target = transactions.find((t) => t.id === transactionId);
    if (!target || target.type !== 'batal') return;
    const prod = products.find((p) => p.id === target.productId);
    const prodName = prod?.name ?? 'Produk';
    executeReverseTransactionIds([transactionId]);
    notify(`Transaksi Dikembalikan : ${prodName} ${target.qty}`, 'success', {
      kind: 'reverse',
      detail: {
        title: 'Detail Transaksi Dikembalikan',
        kind: 'reverse',
        refCode: target.originalRefCode ?? target.refCode,
        subtitle: target.originalNote ?? target.note,
        totalQty: target.qty,
        items: [{name: prodName, qty: target.qty}],
      },
    });
  };

  const handleDeleteTransaction = (transactionId: string) => {
    const target = transactions.find((t) => t.id === transactionId);
    if (!target) return;
    setConfirmDialog({
      title: 'Hapus Riwayat Transaksi?',
      message: `Riwayat transaksi ${target.refCode} akan dihapus permanen.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        setTransactions((prev) => prev.filter((t) => t.id !== transactionId));
        if (cloudSync.activeWorkspaceId) {
          void cloudSync.deleteCloudDoc('transactions', transactionId);
        }
        notify(`Riwayat ${target.refCode} dihapus`, 'info');
      },
    });
  };

  const handleCancelTransactionGroup = (group: GroupedTransaction) => {
    const ids = group.items.map((item) => item.transaction.id);
    if (ids.length === 0) return;
    executeCancelTransactionIds(ids);
    const detailItems: ToastDetailItem[] = group.items.map((item) => ({
      name: item.productName,
      qty: item.transaction.qty,
      subtotal: item.lineTotal > 0 ? item.lineTotal : undefined,
    }));
    const firstItem = detailItems[0];
    const extraCount = detailItems.length - 1;
    notify(
      `Transaksi Batal : ${firstItem?.name ?? 'Produk'} ${firstItem?.qty ?? 0}${extraCount > 0 ? ` (+${extraCount})` : ''}`,
      'info',
      {
        kind: 'batal',
        detail: {
          title: 'Detail Transaksi Batal',
          kind: 'batal',
          refCode: group.refCode,
          subtitle: group.note,
          totalQty: group.totalQty,
          totalAmount: group.totalAmount > 0 ? group.totalAmount : undefined,
          items: detailItems,
        },
      },
    );
  };

  const handleReverseTransactionGroup = (group: GroupedTransaction) => {
    const ids = group.items.map((item) => item.transaction.id);
    if (ids.length === 0) return;
    executeReverseTransactionIds(ids);
    const detailItems: ToastDetailItem[] = group.items.map((item) => ({
      name: item.productName,
      qty: item.transaction.qty,
      subtotal: item.lineTotal > 0 ? item.lineTotal : undefined,
    }));
    const firstItem = detailItems[0];
    const extraCount = detailItems.length - 1;
    notify(
      `Transaksi Dikembalikan : ${firstItem?.name ?? 'Produk'} ${firstItem?.qty ?? 0}${extraCount > 0 ? ` (+${extraCount})` : ''}`,
      'success',
      {
        kind: 'reverse',
        detail: {
          title: 'Detail Transaksi Dikembalikan',
          kind: 'reverse',
          refCode: group.refCode,
          subtitle: group.note,
          totalQty: group.totalQty,
          totalAmount: group.totalAmount > 0 ? group.totalAmount : undefined,
          items: detailItems,
        },
      },
    );
  };

  const handleSaveUserProfile = (nextProfile: UserProfile) => {
    const nextPassword = nextProfile.password ?? '';
    const passwordChanged =
      nextPassword.length > 0 && nextPassword !== (userProfile.password ?? '');
    setUserProfile(nextProfile);
    setStaffList((prev) =>
      prev.map((member) =>
        member.id === activeStaffId
          ? {
              ...member,
              name: nextProfile.username,
              phone: nextProfile.phone,
              email: nextProfile.email,
              avatarDataUrl: nextProfile.avatarDataUrl,
              password: nextPassword || member.password || '',
              hasPassword: Boolean(
                nextPassword || member.hasPassword || member.passwordHash,
              ),
              updatedAt: new Date().toISOString(),
            }
          : member,
      ),
    );
    if (passwordChanged) {
      const targetId = activeStaffId;
      void (async () => {
        const salt = generateSaltHex(12);
        const hash = await hashSecretWithSalt(nextPassword, salt);
        setStaffList((prev) =>
          prev.map((member) =>
            member.id === targetId
              ? {
                  ...member,
                  hasPassword: true,
                  passwordSalt: salt,
                  passwordHash: hash,
                }
              : member,
          ),
        );
      })();
    }
  };

  const handleSaveStaffList = (
    nextList: StaffMember[],
    nextActiveId?: string,
  ) => {
    setStaffList(nextList);
    const resolvedActiveId = nextActiveId ?? activeStaffId;
    if (nextActiveId) {
      setActiveStaffId(nextActiveId);
    }
    const activeMember =
      nextList.find((member) => member.id === resolvedActiveId) ??
      nextList.find((member) => member.isActive) ??
      nextList[0];
    if (activeMember) {
      setUserProfile({
        username: activeMember.name,
        phone: activeMember.phone,
        email: activeMember.email,
        avatarDataUrl: activeMember.avatarDataUrl,
        password: activeMember.password ?? '',
      });
    }
  };

  const handleLogoutRequest = () => {
    const currentMember =
      staffList.find((member) => member.id === activeStaffId) ?? staffList[0];
    setConfirmDialog({
      title: 'Logout Akun?',
      message: `Anda akan keluar dari sesi "${currentMember?.name ?? userProfile.username}".`,
      confirmLabel: 'Logout',
      onConfirm: () => {
        setSettingsSection(null);
        setExportModalOpen(false);
        setStockExportModalOpen(false);
        setIsLoggedOut(true);
        notify('Berhasil logout dari akun', 'info');
      },
    });
  };

  const handleLoginStaff = (
    member: StaffMember,
    targetBranchId?: string,
    rememberMe = true,
  ) => {
    if (member.role !== 'owner' && !member.merchantId) {
      notify(
        'Akun Anda belum ditempatkan di Merchant oleh Owner atau Manager.',
        'info',
      );
      return;
    }

    const merchant =
      member.role === 'owner'
        ? merchants.find((m) => m.id === activeMerchantId) ??
          (member.merchantId
            ? merchants.find((m) => m.id === member.merchantId)
            : undefined) ??
          merchants[0]
        : merchants.find((m) => m.id === member.merchantId);
    if (!merchant) {
      notify('Data Merchant untuk akun ini tidak ditemukan.', 'error');
      return;
    }
    const resolvedMerchantId = merchant.id;
    const resolvedBranchId =
      targetBranchId !== undefined
        ? targetBranchId
        : member.assignedBranchId ||
          merchant.branches[0]?.id ||
          activeBranchId ||
          DEFAULT_BRANCH_ID;
    const branch = merchant.branches.find((b) => b.id === resolvedBranchId);

    setActiveStaffId(member.id);
    setUserProfile({
      username: member.name,
      phone: member.phone,
      email: member.email,
      avatarDataUrl: member.avatarDataUrl,
      password: member.password ?? '',
    });
    setActiveMerchantId(resolvedMerchantId);
    setActiveBranchId(resolvedBranchId);
    try {
      localStorage.setItem('epos_remember_session', rememberMe ? '1' : '0');
      sessionStorage.setItem('epos_session_active', '1');
    } catch {
      // Ignore storage quota errors
    }
    if (rememberMe) {
      setRememberedLogin({
        staffId: member.id,
        role: member.role,
        merchantId: resolvedMerchantId,
        assignedBranchId: member.assignedBranchId ?? '',
        activeBranchId: resolvedBranchId,
        loggedInAt: new Date().toISOString(),
      });
    } else {
      setRememberedLogin(null);
    }

    triggerLightningTransition(() => {
      setIsLoggedOut(false);
      setSettingsSection(null);
      setActiveTab('home');
    }, 0);
    notify(
      `Masuk sebagai ${member.name}${
        resolvedBranchId === ''
          ? ' (Semua Cabang)'
          : branch
            ? ` (${branch.name})`
            : ''
      }`,
      'success',
    );
  };

  const handleRegisterMerchant = (payload: {
    businessName: string;
    ownerName: string;
    phone: string;
    email: string;
    password: string;
  }) => {
    const nowIso = new Date().toISOString();
    const newBranchId = `branch-${crypto.randomUUID().slice(0, 8)}`;
    const newMerchantId = `merchant-${crypto.randomUUID().slice(0, 8)}`;
    const newMerchant: MerchantAccount = {
      id: newMerchantId,
      name: payload.businessName.trim(),
      code: generateMerchantCode(payload.businessName, merchants),
      branches: [
        {
          id: newBranchId,
          name: 'Cabang Pusat',
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
    };

    const newOwner: StaffMember = {
      id: crypto.randomUUID(),
      name: payload.ownerName.trim(),
      role: 'owner',
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      pin: '',
      password: payload.password,
      hasPassword: Boolean(payload.password),
      avatarDataUrl: '',
      isActive: true,
      createdAt: nowIso,
      merchantId: newMerchantId,
      assignedBranchId: '',
    };

    setMerchants((prev) => [...prev, newMerchant]);
    setStaffList((prev) => [...prev, newOwner]);
    if (payload.password) {
      const ownerId = newOwner.id;
      const rawPwd = payload.password;
      void (async () => {
        const salt = generateSaltHex(12);
        const hash = await hashSecretWithSalt(rawPwd, salt);
        setStaffList((prev) =>
          prev.map((m) =>
            m.id === ownerId
              ? {...m, hasPassword: true, passwordSalt: salt, passwordHash: hash}
              : m,
          ),
        );
      })();
    }
    setActiveMerchantId(newMerchantId);
    setActiveBranchId(newBranchId);
    setActiveStaffId(newOwner.id);
    setUserProfile({
      username: newOwner.name,
      phone: newOwner.phone,
      email: newOwner.email,
      avatarDataUrl: '',
      password: newOwner.password ?? '',
    });
    try {
      localStorage.setItem('epos_remember_session', '1');
      sessionStorage.setItem('epos_session_active', '1');
    } catch {
      // Ignore storage quota errors
    }
    setRememberedLogin({
      staffId: newOwner.id,
      role: 'owner',
      merchantId: newMerchantId,
      assignedBranchId: '',
      activeBranchId: newBranchId,
      loggedInAt: nowIso,
    });

    triggerLightningTransition(() => {
      setIsLoggedOut(false);
      setSettingsSection(null);
      setActiveTab('home');
    }, 0);
    notify(
      `Usaha "${newMerchant.name}" berhasil dibuat (${newMerchant.code})`,
      'success',
    );
  };

  const handleRegisterEmployee = (payload: {
    name: string;
    phone: string;
    email: string;
    password: string;
  }): StaffMember | null => {
    const cleanedName = payload.name.trim();
    const cleanedPhone = payload.phone.trim();
    const cleanedEmail = payload.email.trim();
    const normalizedPhone = cleanedPhone.replace(/\D/g, '');
    const nowIso = new Date().toISOString();

    const matchesIdentity = (member: StaffMember) => {
      const sameEmail =
        cleanedEmail.length > 0 &&
        member.email.trim().toLowerCase() === cleanedEmail.toLowerCase();
      const samePhone =
        normalizedPhone.length >= 6 &&
        member.phone.replace(/\D/g, '') === normalizedPhone;
      const sameUsername =
        cleanedName.length > 0 &&
        member.name.trim().toLowerCase() === cleanedName.toLowerCase();
      return sameEmail || samePhone || sameUsername;
    };

    const conflictingOwner = staffList.find(
      (member) => member.role === 'owner' && matchesIdentity(member),
    );
    if (conflictingOwner) {
      notify(
        'Username, email, atau nomor telepon sudah terdaftar sebagai Owner. Silakan Masuk.',
        'error',
      );
      return null;
    }

    const employeeCandidates = staffList.filter(
      (member) => member.role !== 'owner' && matchesIdentity(member),
    );
    const matchedExisting =
      employeeCandidates.find((member) => Boolean(member.merchantId)) ??
      employeeCandidates[0];

    if (matchedExisting) {
      if (!matchedExisting.isActive) {
        notify(
          'Akun staff Anda sedang dinonaktifkan oleh Owner/Manager.',
          'error',
        );
        return null;
      }
      if (
        (matchedExisting.password && matchedExisting.password.length > 0) ||
        matchedExisting.hasPassword ||
        matchedExisting.passwordHash
      ) {
        notify(
          'Akun ini sudah terdaftar dan memiliki kata sandi. Silakan masuk melalui menu Masuk.',
          'error',
        );
        return null;
      }
      const updatedMember: StaffMember = {
        ...matchedExisting,
        name: cleanedName || matchedExisting.name,
        phone: cleanedPhone || matchedExisting.phone,
        email: cleanedEmail || matchedExisting.email,
        password: payload.password,
        hasPassword: Boolean(payload.password),
      };
      setStaffList((prev) =>
        prev.map((m) => (m.id === matchedExisting.id ? updatedMember : m)),
      );
      if (payload.password) {
        const targetId = matchedExisting.id;
        const rawPwd = payload.password;
        void (async () => {
          const salt = generateSaltHex(12);
          const hash = await hashSecretWithSalt(rawPwd, salt);
          setStaffList((prev) =>
            prev.map((m) =>
              m.id === targetId
                ? {...m, hasPassword: true, passwordSalt: salt, passwordHash: hash}
                : m,
            ),
          );
        })();
      }
      return updatedMember;
    }

    const newEmployee: StaffMember = {
      id: crypto.randomUUID(),
      name: cleanedName,
      role: 'kasir',
      phone: cleanedPhone,
      email: cleanedEmail,
      pin: '',
      password: payload.password,
      hasPassword: Boolean(payload.password),
      avatarDataUrl: '',
      isActive: true,
      createdAt: nowIso,
      merchantId: '',
      assignedBranchId: '',
    };
    setStaffList((prev) => [...prev, newEmployee]);
    if (payload.password) {
      const targetId = newEmployee.id;
      const rawPwd = payload.password;
      void (async () => {
        const salt = generateSaltHex(12);
        const hash = await hashSecretWithSalt(rawPwd, salt);
        setStaffList((prev) =>
          prev.map((m) =>
            m.id === targetId
              ? {...m, hasPassword: true, passwordSalt: salt, passwordHash: hash}
              : m,
          ),
        );
      })();
    }
    return newEmployee;
  };

  const handleRunLoginLightning = useCallback(
    (onSwap: () => void) => {
      triggerLightningTransition(onSwap, 0);
    },
    [triggerLightningTransition],
  );

  const handleRestoreBackup = (data: EposBackupData) => {
    setCategories(data.categories);
    setProducts(data.products);
    setTransactions(data.transactions);
    setPayLaterOrders(data.payLaterOrders);
    setHomeProductOrder(data.homeProductOrder);
    setPdfSettings(data.pdfSettings);
    setThemeSettings(data.themeSettings);
    setStaffList(data.staffList);
    setActiveStaffId(data.activeStaffId);
    setUserProfile(data.userProfile);
    if (data.merchants && data.merchants.length > 0) {
      setMerchants(data.merchants);
    }
    if (data.activeMerchantId) {
      setActiveMerchantId(data.activeMerchantId);
    }
    if (data.activeBranchId !== undefined) {
      setActiveBranchId(data.activeBranchId);
    }
    if (data.rolePermissions) {
      setRolePermissions(data.rolePermissions);
    }
    if (data.promotions) {
      setPromotions(data.promotions);
    }
    if (data.recipes) {
      setRecipes(data.recipes);
    }
    if (data.receiptSettings) {
      setReceiptSettings(data.receiptSettings);
    }
    setCartItems([]);
    setActivePayLaterId(null);
    setIsEditingCartFromMenu(false);
    setPayLaterName('');
    setIsLoggedOut(false);
  };

  const handleDeleteTransactionGroup = (group: GroupedTransaction) => {
    const idSet = new Set(group.items.map((item) => item.transaction.id));
    setConfirmDialog({
      title: 'Hapus Riwayat Transaksi?',
      message: `Riwayat transaksi ${group.refCode} akan dihapus permanen.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        setTransactions((prev) => prev.filter((t) => !idSet.has(t.id)));
        if (cloudSync.activeWorkspaceId) {
          for (const txId of idSet) {
            void cloudSync.deleteCloudDoc('transactions', txId);
          }
        }
        notify(`Riwayat transaksi ${group.refCode} dihapus`, 'info');
      },
    });
  };

  const cloudPanelNode = (
    <CloudSyncPanel
      firebaseUser={cloudSync.firebaseUser}
      workspaceMeta={cloudSync.workspaceMeta}
      membership={cloudSync.membership}
      status={cloudSync.status}
      lastSyncedAt={cloudSync.lastSyncedAt}
      busyAction={cloudSync.busyAction}
      shareUrl={cloudSync.shareUrl}
      defaultStoreName={
        activeMerchantObj?.name || pdfSettings.storeName || 'Toko E·POS'
      }
      initialInvite={urlCloudInvite}
      compact={isLoggedOut}
      onConnectGoogle={cloudSync.connectWithGoogle}
      onCreateWorkspace={cloudSync.createCloudWorkspace}
      onJoinWorkspace={cloudSync.joinCloudWorkspace}
      onToggleCodeJoin={cloudSync.toggleWorkspaceCodeJoin}
      onDisconnect={cloudSync.disconnectGoogleCloud}
      onNotify={notify}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      {isLoggedOut ? (
        <>
          <LoginGateView
            staffList={staffList}
            merchants={merchants}
            rememberedLogin={rememberedLogin}
            onLoginStaff={handleLoginStaff}
            onRegisterMerchant={handleRegisterMerchant}
            onRegisterEmployee={handleRegisterEmployee}
            onRunLightningTransition={handleRunLoginLightning}
            onNotify={notify}
            cloudPanel={cloudPanelNode}
          />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </>
      ) : (
      <div className="min-h-screen w-full bg-canvas text-ink antialiased">
        <TopHeader
          rightAction={
            activeTab === 'report' ? (
              <ReportExportButton
                onOpenExport={() => setExportModalOpen(true)}
              />
            ) : activeTab === 'settings' ? (
              <LanguageSwitchButton
                onLanguageChanged={(next) =>
                  notify(
                    next === 'en'
                      ? 'System language changed to English'
                      : 'Bahasa sistem diubah ke Bahasa Indonesia',
                    'info',
                  )
                }
              />
            ) : undefined
          }
          onChildrenHeightChange={
            activeTab === 'report'
              ? setReportHeaderHeight
              : activeTab === 'settings'
                ? setSettingsHeaderHeight
                : undefined
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'home' &&
              !homeShowHistory &&
              !homeCartOpen &&
              !selectedHomeProduct && (
                <motion.div
                  key="home-header-controls"
                  initial={{opacity: 0}}
                  animate={{opacity: 1}}
                  exit={{opacity: 0}}
                  transition={HEADER_CONTROL_TRANSITION}
                >
                  <HomeHeader
                    products={products}
                    categories={categories}
                    transactions={transactions}
                    searchQuery={homeSearchQuery}
                    onSearchChange={setHomeSearchQuery}
                    selectedCategoryId={homeCategoryId}
                    onCategoryChange={setHomeCategoryId}
                    sortBy={homeSortBy}
                    onSortChange={(nextSort) => {
                      setHomeSortBy(nextSort);
                      if (nextSort !== 'custom') {
                        setHomeReorderMode(false);
                      }
                    }}
                    reorderMode={homeReorderMode}
                    onToggleReorderMode={() =>
                      setHomeReorderMode((prev) => !prev)
                    }
                    showHistory={homeShowHistory}
                    onToggleHistory={handleToggleHomeHistory}
                    cartOpen={homeCartOpen}
                    cartCount={payLaterOrders.length}
                    onToggleCart={handleToggleHomeCart}
                  />
                </motion.div>
              )}
            {activeTab === 'home' && homeCartOpen && !selectedHomeProduct && (
              <motion.div
                key="home-cart-header"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <HomePayLaterHeader onBack={() => setHomeCartOpen(false)} />
              </motion.div>
            )}
            {activeTab === 'home' && selectedHomeProduct && (
              <motion.div
                key="home-product-history-tabs"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <InventoryHistoryHeader
                  selectedProduct={selectedHomeProduct}
                  categories={categories}
                  transactions={transactions}
                  historyFilter={homeHistoryFilter}
                  onHistoryFilterChange={setHomeHistoryFilter}
                  tabLayoutId="fixed-home-product-history-indicator"
                  onBack={() => {
                    startUiTransition(() => {
                      setSelectedHomeProductId(null);
                      setHomeHistoryFilter('semua');
                    });
                  }}
                />
              </motion.div>
            )}
            {activeTab === 'home' &&
              homeShowHistory &&
              !homeCartOpen &&
              !selectedHomeProduct && (
                <motion.div
                  key="home-history-tabs"
                  initial={{opacity: 0}}
                  animate={{opacity: 1}}
                  exit={{opacity: 0}}
                  transition={HEADER_CONTROL_TRANSITION}
                >
                  <InventoryHistoryHeader
                    selectedProduct={null}
                    categories={categories}
                    transactions={transactions}
                    historyFilter={homeHistoryFilter}
                    onHistoryFilterChange={setHomeHistoryFilter}
                    tabLayoutId="fixed-home-history-indicator"
                    onBack={() => {
                      startUiTransition(() => {
                        setHomeShowHistory(false);
                        setHomeHistoryFilter('semua');
                      });
                    }}
                  />
                </motion.div>
              )}
            {activeTab === 'master-data' && !selectedMasterProduct && (
              <motion.div
                key="master-data-tabs"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <MasterDataTabs
                  subTab={masterSubTab}
                  onTabChange={handleMasterSubTabChange}
                  searchQuery={masterSearchQuery}
                  onSearchChange={setMasterSearchQuery}
                  sortBy={masterSortBy}
                  onSortChange={setMasterSortBy}
                />
              </motion.div>
            )}
            {activeTab === 'master-data' && selectedMasterProduct && (
              <motion.div
                key="master-history-tabs"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <InventoryHistoryHeader
                  selectedProduct={selectedMasterProduct}
                  categories={categories}
                  transactions={transactions}
                  historyFilter={masterHistoryFilter}
                  onHistoryFilterChange={setMasterHistoryFilter}
                  tabLayoutId="fixed-master-history-indicator"
                  onBack={() => {
                    startUiTransition(() => {
                      setSelectedMasterProductId(null);
                      setMasterHistoryFilter('semua');
                    });
                  }}
                />
              </motion.div>
            )}
            {activeTab === 'inventory' && !isInventoryHistoryView && (
              <motion.div
                key="inventory-header-controls"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <InventoryHeader
                  searchQuery={invSearchQuery}
                  onSearchChange={setInvSearchQuery}
                  selectedCategoryId={invCategoryId}
                  onCategoryChange={setInvCategoryId}
                  sortBy={invSortBy}
                  onSortChange={setInvSortBy}
                  categories={categories}
                  showAllHistory={invShowAllHistory}
                  onToggleAllHistory={handleToggleInvAllHistory}
                  onOpenExport={() => setStockExportModalOpen(true)}
                />
              </motion.div>
            )}
            {activeTab === 'inventory' && isInventoryHistoryView && (
              <motion.div
                key="inventory-history-tabs"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <InventoryHistoryHeader
                  selectedProduct={invSelectedProduct}
                  categories={categories}
                  transactions={transactions}
                  historyFilter={invHistoryFilter}
                  onHistoryFilterChange={setInvHistoryFilter}
                  onBack={() => {
                    startUiTransition(() => {
                      setInvSelectedProductId(null);
                      setInvShowAllHistory(false);
                      setInvHistoryFilter('semua');
                    });
                  }}
                />
              </motion.div>
            )}
            {activeTab === 'report' && (
              <motion.div
                key="report-header-controls"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <ReportHeader
                  period={reportPeriod}
                  onPeriodChange={(next) => {
                    startUiTransition(() => {
                      setReportPeriod(next);
                      setReportOffset(0);
                      setReportSelectedKey(null);
                    });
                  }}
                  offset={reportOffset}
                  onOffsetChange={(nextOffset) => {
                    startUiTransition(() => {
                      setReportOffset(nextOffset);
                    });
                  }}
                  selectedKey={reportSelectedKey}
                  onSelectKey={(key) => {
                    startUiTransition(() => {
                      setReportSelectedKey(key);
                    });
                  }}
                  detailTab={reportDetailTab}
                  onDetailTabChange={(nextTab) => {
                    if (nextTab !== 'produk') {
                      reportProductOrdering.closeReorderMode();
                    }
                    startUiTransition(() => {
                      setReportDetailTab(nextTab);
                    });
                  }}
                  reportData={reportData}
                  productOrdering={reportProductOrdering}
                />
              </motion.div>
            )}
            {activeTab === 'settings' && settingsSection !== null && (
              <motion.div
                key={`settings-back-header-${settingsSection}`}
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={HEADER_CONTROL_TRANSITION}
              >
                <SettingsBackHeader
                  activeSection={settingsSection}
                  onBack={() => {
                    setStaffRoleInfoOpen(false);
                    startUiTransition(() => {
                      setSettingsSection(null);
                    });
                  }}
                  onResetThemes={() => {
                    setThemeSettings(DEFAULT_THEME_SETTINGS);
                    notify(
                      'Tema dikembalikan ke Ikuti Sistem · Cyan E·POS',
                      'info',
                    );
                  }}
                  onResetTemplateReport={() => {
                    setConfirmDialog({
                      title: 'Reset Pengaturan Report?',
                      message:
                        'Semua template, aturan kategori, tanda tangan, dan tata letak PDF akan dikembalikan ke standar awal.',
                      confirmLabel: 'Reset',
                      onConfirm: () => {
                        setPdfSettings(DEFAULT_PDF_SETTINGS);
                        notify(
                          'Pengaturan Template Report direset ke default',
                          'info',
                        );
                      },
                    });
                  }}
                  onOpenStaffRoleInfo={() => setStaffRoleInfoOpen(true)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </TopHeader>
        <main
          className="min-h-screen w-full overflow-x-clip pt-[calc(52px+env(safe-area-inset-top))] pb-20"
          aria-label={activeTab}
        >
          <AnimatePresence mode="wait" custom={tabDirection} initial={false}>
            <motion.div
              key={activeTab}
              custom={tabDirection}
              variants={MAIN_TAB_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {activeTab === 'home' && (
                <HomeView
                  categories={categories}
                  products={products}
                  setProducts={setProducts}
                  transactions={transactions}
                  searchQuery={homeSearchQuery}
                  selectedCategoryId={homeCategoryId}
                  sortBy={homeSortBy}
                  customOrder={homeProductOrder}
                  reorderMode={homeReorderMode}
                  onMoveProduct={handleMoveHomeProduct}
                  showHistory={homeShowHistory}
                  onCloseHistory={() => {
                    startUiTransition(() => {
                      setHomeShowHistory(false);
                      setHomeHistoryFilter('semua');
                    });
                  }}
                  selectedProductId={selectedHomeProductId}
                  onSelectProduct={(id) => {
                    setHomeReorderMode(false);
                    startUiTransition(() => {
                      setHomeShowHistory(false);
                      setHomeHistoryFilter('semua');
                      setSelectedHomeProductId(id);
                    });
                  }}
                  historyFilter={homeHistoryFilter}
                  onHistoryFilterChange={setHomeHistoryFilter}
                  cartItems={cartItems}
                  onAddToCart={handleAddToCart}
                  onUpdateCartQty={handleUpdateCartQty}
                  onClearCart={handleClearCart}
                  onCheckoutCart={handleCheckoutCart}
                  payLaterOrders={payLaterOrders}
                  payLaterName={payLaterName}
                  onPayLaterNameChange={setPayLaterName}
                  onSavePayLater={handleSavePayLater}
                  onSelectPayLaterOrder={handleSelectPayLaterOrder}
                  onDeletePayLater={handleDeletePayLater}
                  cartOpen={homeCartOpen}
                  onCloseCart={() => setHomeCartOpen(false)}
                  disabledProductIds={disabledProductIdsForActiveStore}
                  promotions={promotions}
                  activeMerchantId={activeMerchantId}
                  activeBranchId={activeBranchId}
                  onCancelTransaction={handleCancelTransaction}
                  onReverseTransaction={handleReverseTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onCancelTransactionGroup={handleCancelTransactionGroup}
                  onReverseTransactionGroup={handleReverseTransactionGroup}
                  onDeleteTransactionGroup={handleDeleteTransactionGroup}
                  onNotify={notify}
                />
              )}
              {activeTab === 'master-data' && (
                <MasterDataView
                  subTab={masterSubTab}
                  searchQuery={masterSearchQuery}
                  sortBy={masterSortBy}
                  expandedCategoryIds={expandedCategoryIds}
                  onToggleCategory={handleToggleCategory}
                  selectedProductId={selectedMasterProductId}
                  onSelectProduct={(id) => {
                    startUiTransition(() => {
                      setMasterHistoryFilter('semua');
                      setSelectedMasterProductId(id);
                    });
                  }}
                  historyFilter={masterHistoryFilter}
                  onHistoryFilterChange={setMasterHistoryFilter}
                  categories={categories}
                  setCategories={setCategories}
                  products={products}
                  setProducts={setProducts}
                  transactions={transactions}
                  setTransactions={setTransactions}
                  onCancelTransaction={handleCancelTransaction}
                  onReverseTransaction={handleReverseTransaction}
                  onRequestConfirm={setConfirmDialog}
                  onNotify={notify}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryView
                  categories={categories}
                  products={products}
                  setProducts={setProducts}
                  transactions={transactions}
                  setTransactions={setTransactions}
                  searchQuery={invSearchQuery}
                  selectedCategoryId={invCategoryId}
                  sortBy={invSortBy}
                  selectedProductId={invSelectedProductId}
                  onSelectProduct={(id) => {
                    startUiTransition(() => {
                      setInvShowAllHistory(false);
                      setInvHistoryFilter('semua');
                      setInvSelectedProductId(id);
                    });
                  }}
                  showAllHistory={invShowAllHistory}
                  onCloseAllHistory={() => {
                    startUiTransition(() => {
                      setInvShowAllHistory(false);
                      setInvHistoryFilter('semua');
                    });
                  }}
                  historyFilter={invHistoryFilter}
                  onHistoryFilterChange={setInvHistoryFilter}
                  onCancelTransaction={handleCancelTransaction}
                  onReverseTransaction={handleReverseTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onNotify={notify}
                />
              )}
              {activeTab === 'report' && (
                <ReportView
                  reportData={reportData}
                  detailTab={reportDetailTab}
                  topOffsetPx={reportHeaderHeight}
                  productOrdering={reportProductOrdering}
                  onCancelTransactionGroup={handleCancelTransactionGroup}
                  onReverseTransactionGroup={handleReverseTransactionGroup}
                  onDeleteTransactionGroup={handleDeleteTransactionGroup}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView
                  activeSection={settingsSection}
                  onSelectSection={(section) => {
                    setStaffRoleInfoOpen(false);
                    startUiTransition(() => {
                      setSettingsSection(section);
                    });
                  }}
                  topOffsetPx={settingsHeaderHeight}
                  userProfile={userProfile}
                  onSaveUserProfile={handleSaveUserProfile}
                  pdfSettings={pdfSettings}
                  onSavePdfSettings={setPdfSettings}
                  themeSettings={themeSettings}
                  onSaveThemeSettings={setThemeSettings}
                  staffList={staffList}
                  activeStaffId={activeStaffId}
                  activeRole={activeRole}
                  effectivePermissions={effectivePermissions}
                  rolePermissions={rolePermissions}
                  onSaveRolePermissions={setRolePermissions}
                  merchants={merchants}
                  activeMerchantId={activeMerchantId}
                  activeBranchId={activeBranchId}
                  onSaveMerchants={setMerchants}
                  onSelectMerchant={(merchantId) => {
                    const target = merchants.find((m) => m.id === merchantId);
                    setActiveMerchantId(merchantId);
                    if (target?.branches[0]) {
                      setActiveBranchId(target.branches[0].id);
                    }
                  }}
                  onSelectBranch={setActiveBranchId}
                  onSaveStaffList={handleSaveStaffList}
                  onSyncStaffInvite={cloudSync.syncStaffEmailInvite}
                  promotions={promotions}
                  onSavePromotions={setPromotions}
                  recipes={recipes}
                  onSaveRecipes={setRecipes}
                  receiptSettings={receiptSettings}
                  onSaveReceiptSettings={setReceiptSettings}
                  notificationHookSettings={notificationHookSettings}
                  onSaveNotificationHookSettings={setNotificationHookSettings}
                  notificationHookLogs={notificationHookLogs}
                  onProcessIncomingHook={handleProcessIncomingHook}
                  onRecordPendingHook={handleRecordPendingHook}
                  onIgnorePendingHook={handleIgnorePendingHook}
                  onDeleteHookLog={handleDeleteHookLog}
                  onClearHookLogs={handleClearHookLogs}
                  staffRoleInfoOpen={staffRoleInfoOpen}
                  onCloseStaffRoleInfo={() => setStaffRoleInfoOpen(false)}
                  cloudPanel={cloudPanelNode}
                  backupData={{
                    categories,
                    products,
                    transactions,
                    payLaterOrders,
                    homeProductOrder,
                    pdfSettings,
                    userProfile,
                    themeSettings,
                    staffList,
                    activeStaffId,
                    merchants,
                    activeMerchantId,
                    activeBranchId,
                    rolePermissions,
                    promotions,
                    recipes,
                    receiptSettings,
                  }}
                  lastBackupAt={lastBackupAt}
                  onBackupCompleted={(isoTimestamp) =>
                    setLastBackupAt(isoTimestamp)
                  }
                  onRestoreBackup={handleRestoreBackup}
                  onRunHeavyTask={runHeavyTask}
                  onRequestConfirm={setConfirmDialog}
                  onLogout={handleLogoutRequest}
                  onNotify={notify}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
        <BottomNavbar
          activeTab={pendingNavTab ?? activeTab}
          allowedTabs={allowedNavTabs}
          onTabChange={handleBottomTabChange}
        />

        <ExportReportModal
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          categories={categories}
          products={products}
          transactions={transactions}
          pdfSettings={pdfSettings}
          activeStaff={
            staffList.find((m) => m.id === activeStaffId) ?? staffList[0] ?? null
          }
          onOpenSettings={() => {
            setTabDirection(1);
            triggerLightningTransition(
              () => {
                if (typeof window !== 'undefined') {
                  window.scrollTo({top: 0, behavior: 'auto'});
                }
                setSettingsSection('template-report');
                setActiveTab('settings');
              },
              0,
              'settings',
            );
          }}
          onRunHeavyTask={runHeavyTask}
          onNotify={notify}
        />

        <ExportStockModal
          open={stockExportModalOpen}
          onClose={() => setStockExportModalOpen(false)}
          categories={categories}
          products={products}
          transactions={transactions}
          pdfSettings={pdfSettings}
          onRunHeavyTask={runHeavyTask}
          onNotify={notify}
        />

        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />

        <OfflineIndicator />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
      )}
      <LightningLoader
        open={isTabTransitioning || showDelayedPending || heavyTaskCount > 0}
        coverViewport={isLoggedOut || exportModalOpen || stockExportModalOpen}
      />
    </MotionConfig>
  );
}
