import {AnimatePresence, motion} from 'motion/react';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {createPortal} from 'react-dom';
import {
  IoAddOutline,
  IoAppsOutline,
  IoChatbubblesOutline,
  IoCheckmark,
  IoCheckmarkCircleOutline,
  IoChevronDown,
  IoClipboardOutline,
  IoCloseCircleOutline,
  IoCloseOutline,
  IoCopyOutline,
  IoFlashOutline,
  IoFolderOpenOutline,
  IoLinkOutline,
  IoLogoWhatsapp,
  IoNotificationsOutline,
  IoPlayOutline,
  IoRefreshOutline,
  IoScanOutline,
  IoSearchOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import type {ProductItem} from '../data/masterDataStore.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';
import {
  KNOWN_HOOK_APP_CATALOG,
  NOTIFICATION_HOOK_SAMPLES,
  NOTIFICATION_HOOK_SOURCES,
  buildNotificationHookTemplateUrl,
  isChatAppSource,
  scanDeviceInstalledApps,
  type CatalogHookApp,
  type HookAppCatalogCategory,
  type LinkedChatGroup,
  type LinkedHookApp,
  type NotificationHookEvent,
  type NotificationHookSettings,
  type NotificationHookSource,
} from '../utils/notificationHook.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsNotificationHookSectionProps {
  settings: NotificationHookSettings;
  onSaveSettings: (next: NotificationHookSettings) => void;
  logs: NotificationHookEvent[];
  products: ProductItem[];
  onProcessIncomingHook: (payload: {
    title: string;
    body: string;
    appPackage?: string;
    groupName?: string;
    hintSource?: NotificationHookSource;
  }) => void;
  onRecordPendingHook: (eventId: string, overrideProductId?: string) => void;
  onIgnorePendingHook: (eventId: string) => void;
  onDeleteHookLog: (eventId: string) => void;
  onClearHookLogs: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink">{label}</p>
        {description && (
          <p className="mt-0.5 text-[11px] text-ink-muted">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className="flex min-h-[32px] shrink-0 cursor-pointer items-center justify-center rounded-lg px-0.5"
      >
        <span
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
            checked ? 'bg-accent' : 'bg-line/20'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
              checked
                ? 'translate-x-[18px] bg-on-accent'
                : 'translate-x-[3px] bg-ink-3'
            }`}
          />
        </span>
      </button>
    </div>
  );
}

interface HookDropdownOption {
  value: string;
  label: string;
  meta?: string;
}

interface HookCustomDropdownProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<HookDropdownOption>;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
}

function HookCustomDropdown({
  id,
  value,
  onChange,
  options,
  placeholder = '-- Pilih --',
  ariaLabel,
  size = 'md',
  searchable = false,
  searchPlaceholder = 'Cari...',
  className = '',
}: HookCustomDropdownProps) {
  const instanceId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rect, setRect] = useState<{
    top: number;
    bottom: number;
    left: number;
    width: number;
    openUp: boolean;
    maxListHeight: number;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.meta && opt.meta.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const updateRect = () => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const spaceAbove = r.top;
    const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;
    const maxListHeight = Math.max(
      140,
      Math.min(240, (openUp ? spaceAbove : spaceBelow) - 14),
    );
    setRect({
      top: r.bottom,
      bottom: window.innerHeight - r.top,
      left: r.left,
      width: r.width,
      openUp,
      maxListHeight,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    updateRect();
    if (searchable) {
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (target.closest(`[data-hook-dropdown="${instanceId}"]`)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (e?: Event) => {
      const target = e?.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest(`[data-hook-dropdown="${instanceId}"]`)
      ) {
        return;
      }
      updateRect();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, {passive: true});
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [instanceId, open, searchable]);

  const heightCls =
    size === 'sm' ? 'h-9 text-xs' : size === 'lg' ? 'h-11 text-sm' : 'h-10 text-xs';

  const openCornerCls = rect?.openUp
    ? 'rounded-b-xl rounded-t-none border-x border-b border-accent border-t-line/10 bg-surface-elevated/80'
    : 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/80';

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 border px-3 font-medium backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none ${heightCls} ${
          open
            ? `${openCornerCls} text-ink`
            : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-accent/45'
        }`}
      >
        <span className="min-w-0 truncate text-left">
          {selectedOption ? (
            <>
              <span className="font-semibold text-ink">
                {selectedOption.label}
              </span>
              {selectedOption.meta && (
                <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                  ({selectedOption.meta})
                </span>
              )}
            </>
          ) : (
            <span className="text-ink-muted">{placeholder}</span>
          )}
        </span>
        <IoChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : 'text-ink-muted'
          }`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && rect && (
              <motion.div
                key={`hook-dd-${instanceId}`}
                data-hook-dropdown={instanceId}
                role="listbox"
                aria-label={ariaLabel || placeholder}
                style={{
                  ...(rect.openUp ? {bottom: rect.bottom} : {top: rect.top}),
                  left: rect.left,
                  width: rect.width,
                }}
                initial={{opacity: 0, height: 0}}
                animate={{opacity: 1, height: 'auto'}}
                exit={{opacity: 0, height: 0}}
                transition={{
                  height: {duration: 0.2, ease: [0.22, 1, 0.36, 1]},
                  opacity: {duration: 0.14, ease: 'easeOut'},
                }}
                className={`fixed z-[75] overflow-hidden border-x border-accent bg-surface-elevated/85 backdrop-blur-[14px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.85)] ${
                  rect.openUp
                    ? 'rounded-t-xl rounded-b-none border-t'
                    : 'rounded-t-none rounded-b-xl border-b'
                }`}
              >
                {searchable && options.length > 6 && (
                  <div className="border-b border-line/10 p-1.5">
                    <div className="relative">
                      <IoSearchOutline
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        className="h-8 w-full rounded-lg border border-line/15 bg-canvas/70 pr-2.5 pl-8 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div
                  style={{maxHeight: rect.maxListHeight}}
                  className="overflow-y-auto overscroll-contain p-1.5"
                >
                  {filteredOptions.length === 0 ? (
                    <p className="px-2.5 py-2 text-center text-xs text-ink-muted">
                      Tidak ada pilihan cocok
                    </p>
                  ) : (
                    filteredOptions.map((opt) => {
                      const isSelected = opt.value === value;
                      return (
                        <button
                          key={`${opt.value}-${opt.label}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChange(opt.value);
                            setOpen(false);
                          }}
                          className={`flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-accent/15 font-semibold text-accent'
                              : 'text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate">{opt.label}</p>
                            {opt.meta && (
                              <p
                                className={`truncate text-[10px] ${
                                  isSelected
                                    ? 'text-accent/80'
                                    : 'text-ink-muted'
                                }`}
                              >
                                {opt.meta}
                              </p>
                            )}
                          </div>
                          {isSelected && (
                            <IoCheckmark
                              className="h-3.5 w-3.5 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

export default function SettingsNotificationHookSection({
  settings,
  onSaveSettings,
  logs,
  products,
  onProcessIncomingHook,
  onRecordPendingHook,
  onIgnorePendingHook,
  onDeleteHookLog,
  onClearHookLogs,
  onNotify,
}: SettingsNotificationHookSectionProps) {
  const [lang] = useAppLanguage();
  const [testTitle, setTestTitle] = useState('');
  const [testBody, setTestBody] = useState('');
  const [testGroup, setTestGroup] = useState('');
  const [testSource, setTestSource] = useState<NotificationHookSource>('auto');
  const [newAppName, setNewAppName] = useState('');
  const [newAppPkg, setNewAppPkg] = useState('');
  const [showManualPkgField, setShowManualPkgField] = useState(false);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [appPickerSearch, setAppPickerSearch] = useState('');
  const [appPickerCategory, setAppPickerCategory] = useState<
    'all' | HookAppCatalogCategory
  >('all');
  const [scannedCatalog, setScannedCatalog] = useState<CatalogHookApp[]>(() => [
    ...KNOWN_HOOK_APP_CATALOG,
  ]);
  const [scannedFromDevice, setScannedFromDevice] = useState(false);
  const [isScanningApps, setIsScanningApps] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupAppId, setNewGroupAppId] = useState('whatsapp');
  const [aliasProductId, setAliasProductId] = useState('');
  const [aliasKeywords, setAliasKeywords] = useState('');
  const [productOverrideByEvent, setProductOverrideByEvent] = useState<
    Record<string, string>
  >({});
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products],
  );
  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const hookUrlTemplate = useMemo(
    () => buildNotificationHookTemplateUrl(settings.hookToken),
    [settings.hookToken],
  );

  const jsBridgeSnippet = useMemo(
    () =>
      `window.postMessage({ type: 'EPOS_NOTIFICATION_HOOK', hookToken: '${settings.hookToken}', source: 'whatsapp', appPackage: 'com.whatsapp', groupName: 'Grup Order Toko', title: 'Grup Order Toko: Budi', text: '2x Kopi Susu Rp 45.000' }, '*');`,
    [settings.hookToken],
  );

  const pendingCount = useMemo(
    () => logs.filter((l) => l.status === 'pending').length,
    [logs],
  );
  const recordedCount = useMemo(
    () => logs.filter((l) => l.status === 'recorded').length,
    [logs],
  );

  const updateSettings = (patch: Partial<NotificationHookSettings>) => {
    onSaveSettings({
      ...settings,
      ...patch,
    });
  };

  const toggleSource = (sourceId: NotificationHookSource) => {
    const exists = settings.preferredSources.includes(sourceId);
    const next = exists
      ? settings.preferredSources.filter((s) => s !== sourceId)
      : [...settings.preferredSources, sourceId];
    updateSettings({preferredSources: next});
  };

  const handleToggleLinkedApp = (appId: string) => {
    const nextApps = settings.linkedApps.map((app) =>
      app.id === appId ? {...app, enabled: !app.enabled} : app,
    );
    updateSettings({linkedApps: nextApps});
  };

  const handleAddLinkedApp = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newAppName.trim();
    const cleanPkg = newAppPkg.trim();
    if (!cleanName) {
      onNotify(
        pickLang(lang, 'Masukkan nama aplikasi terlebih dahulu', 'Enter app name first'),
        'error',
      );
      return;
    }
    const newApp: LinkedHookApp = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      packageName: cleanPkg,
      source: 'custom',
      enabled: true,
    };
    updateSettings({linkedApps: [...settings.linkedApps, newApp]});
    setNewAppName('');
    setNewAppPkg('');
    onNotify(`Aplikasi "${cleanName}" dikaitkan`, 'success');
  };

  const handleRemoveLinkedApp = (appId: string) => {
    updateSettings({
      linkedApps: settings.linkedApps.filter((a) => a.id !== appId),
    });
  };

  const runAppScan = async () => {
    setIsScanningApps(true);
    try {
      const res = await scanDeviceInstalledApps();
      setScannedCatalog(res.apps);
      setScannedFromDevice(res.fromDeviceBridge);
      if (res.fromDeviceBridge) {
        onNotify(
          pickLang(
            lang,
            `${res.apps.length} aplikasi terdeteksi di perangkat`,
            `${res.apps.length} installed apps detected on device`,
          ),
          'success',
        );
      }
    } finally {
      setIsScanningApps(false);
    }
  };

  const handleOpenAppPicker = () => {
    setAppPickerSearch('');
    setAppPickerCategory('all');
    setShowManualPkgField(false);
    setAppPickerOpen(true);
    void runAppScan();
  };

  const isCatalogAppLinked = (item: CatalogHookApp): boolean =>
    settings.linkedApps.some(
      (existing) =>
        (existing.packageName &&
          item.packageName &&
          existing.packageName.toLowerCase() ===
            item.packageName.toLowerCase()) ||
        existing.id === item.id ||
        existing.name.trim().toLowerCase() === item.name.trim().toLowerCase(),
    );

  const handleToggleCatalogApp = (item: CatalogHookApp) => {
    const linked = isCatalogAppLinked(item);
    if (linked) {
      updateSettings({
        linkedApps: settings.linkedApps.filter(
          (existing) =>
            !(
              (existing.packageName &&
                item.packageName &&
                existing.packageName.toLowerCase() ===
                  item.packageName.toLowerCase()) ||
              existing.id === item.id ||
              existing.name.trim().toLowerCase() ===
                item.name.trim().toLowerCase()
            ),
        ),
      });
      onNotify(
        pickLang(
          lang,
          `"${item.name}" dilepas dari kaitkan aplikasi`,
          `"${item.name}" unlinked`,
        ),
        'info',
      );
    } else {
      const newLinked: LinkedHookApp = {
        id: item.id,
        name: item.name,
        packageName: item.packageName,
        source: item.source,
        enabled: true,
      };
      updateSettings({
        linkedApps: [...settings.linkedApps, newLinked],
      });
      onNotify(
        pickLang(
          lang,
          `Aplikasi "${item.name}" berhasil dikaitkan`,
          `App "${item.name}" linked`,
        ),
        'success',
      );
    }
  };

  const filteredCatalogApps = useMemo(() => {
    const q = appPickerSearch.trim().toLowerCase();
    return scannedCatalog.filter((item) => {
      if (appPickerCategory !== 'all' && item.category !== appPickerCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.packageName.toLowerCase().includes(q)
      );
    });
  }, [appPickerCategory, appPickerSearch, scannedCatalog]);

  const handleToggleLinkedGroup = (groupId: string) => {
    const nextGroups = settings.linkedGroups.map((grp) =>
      grp.id === groupId ? {...grp, enabled: !grp.enabled} : grp,
    );
    updateSettings({linkedGroups: nextGroups});
  };

  const handleAddLinkedGroup = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newGroupName.trim();
    if (!cleanName) {
      onNotify(
        pickLang(
          lang,
          'Masukkan nama grup WhatsApp / chat terlebih dahulu',
          'Enter group name first',
        ),
        'error',
      );
      return;
    }
    if (
      settings.linkedGroups.some(
        (g) => g.name.trim().toLowerCase() === cleanName.toLowerCase(),
      )
    ) {
      onNotify(
        pickLang(lang, 'Grup tersebut sudah terdaftar', 'Group already exists'),
        'info',
      );
      return;
    }
    const newGrp: LinkedChatGroup = {
      id: `grp-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      appId: newGroupAppId,
      enabled: true,
    };
    updateSettings({linkedGroups: [...settings.linkedGroups, newGrp]});
    setNewGroupName('');
    onNotify(`Grup "${cleanName}" ditambahkan`, 'success');
  };

  const handleRemoveLinkedGroup = (groupId: string) => {
    updateSettings({
      linkedGroups: settings.linkedGroups.filter((g) => g.id !== groupId),
    });
  };

  const handleSaveProductAlias = (e: FormEvent) => {
    e.preventDefault();
    const targetId = aliasProductId || activeProducts[0]?.id || '';
    const cleanAlias = aliasKeywords.trim();
    if (!targetId || !cleanAlias) {
      onNotify(
        pickLang(
          lang,
          'Pilih produk dan isi kata singkat / aliasnya',
          'Select a product and enter its short alias',
        ),
        'error',
      );
      return;
    }
    const existing = settings.productAliases?.[targetId] ?? '';
    const merged = Array.from(
      new Set(
        [...existing.split(','), ...cleanAlias.split(',')]
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ).join(', ');
    updateSettings({
      productAliases: {
        ...(settings.productAliases ?? {}),
        [targetId]: merged,
      },
    });
    setAliasKeywords('');
    onNotify(
      pickLang(lang, 'Alias produk disimpan', 'Product alias saved'),
      'success',
    );
  };

  const handleRemoveProductAlias = (productId: string) => {
    const next = {...(settings.productAliases ?? {})};
    delete next[productId];
    updateSettings({productAliases: next});
  };

  const handleCopy = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onNotify(
        pickLang(lang, `${label} berhasil disalin`, `${label} copied`),
        'success',
      );
    } catch {
      onNotify(
        pickLang(lang, 'Gagal menyalin ke clipboard', 'Failed to copy'),
        'error',
      );
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        onNotify(
          pickLang(
            lang,
            'Browser tidak mendukung baca clipboard otomatis. Tempel manual pada kolom di bawah.',
            'Clipboard read is not supported here. Paste manually below.',
          ),
          'info',
        );
        return;
      }
      const clipText = (await navigator.clipboard.readText()).trim();
      if (!clipText) {
        onNotify(
          pickLang(lang, 'Clipboard kosong', 'Clipboard is empty'),
          'info',
        );
        return;
      }
      onProcessIncomingHook({
        title: pickLang(lang, 'Notifikasi Clipboard', 'Clipboard Notification'),
        body: clipText,
        hintSource: 'auto',
      });
    } catch {
      onNotify(
        pickLang(
          lang,
          'Izin membaca clipboard ditolak. Tempel teks notifikasi di kolom Uji Coba.',
          'Clipboard permission denied. Paste the notification text below.',
        ),
        'error',
      );
    }
  };

  const handleRequestBrowserNotif = async () => {
    if (typeof Notification === 'undefined') {
      onNotify(
        pickLang(
          lang,
          'Browser ini tidak mendukung API Notifikasi.',
          'Notifications API is not supported in this browser.',
        ),
        'error',
      );
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      onNotify(
        perm === 'granted'
          ? pickLang(
              lang,
              'Izin notifikasi browser diaktifkan',
              'Browser notifications enabled',
            )
          : pickLang(
              lang,
              'Izin notifikasi belum diberikan',
              'Notification permission was not granted',
            ),
        perm === 'granted' ? 'success' : 'info',
      );
    } catch {
      onNotify('Gagal meminta izin notifikasi browser', 'error');
    }
  };

  const handleRegenerateToken = () => {
    const suffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8).toUpperCase()
        : Math.random().toString(36).slice(2, 10).toUpperCase();
    updateSettings({hookToken: `HK-${suffix}`});
    onNotify(
      pickLang(lang, 'Token hook diperbarui', 'Hook token regenerated'),
      'info',
    );
  };

  const handleTestSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!testTitle.trim() && !testBody.trim()) {
      onNotify(
        pickLang(
          lang,
          'Isi judul atau teks notifikasi terlebih dahulu',
          'Enter notification title or body first',
        ),
        'error',
      );
      return;
    }
    onProcessIncomingHook({
      title: testTitle.trim() || testGroup.trim() || 'Notifikasi Pembayaran',
      body: testBody.trim(),
      groupName: testGroup.trim() || undefined,
      hintSource: testSource,
    });
    setTestTitle('');
    setTestBody('');
    setTestGroup('');
  };

  const chatLinkedApps = useMemo(
    () =>
      settings.linkedApps.filter(
        (a) =>
          isChatAppSource(a.source) ||
          a.id === 'whatsapp' ||
          a.id === 'whatsapp-business' ||
          a.id === 'telegram',
      ),
    [settings.linkedApps],
  );

  return (
    <div className="space-y-4">
      {/* 1. Status & Pengaturan Utama */}
      <div className="rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoNotificationsOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
              {pickLang(
                lang,
                'Status Hook Notifikasi',
                'Notification Hook Status',
              )}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md border border-line/15 bg-canvas/55 px-2 py-0.5 text-ink-2 tabular-nums">
              {pendingCount} {pickLang(lang, 'Antrean', 'Pending')}
            </span>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
              {recordedCount} {pickLang(lang, 'Tercatat', 'Recorded')}
            </span>
          </div>
        </div>

        <div className="divide-y divide-line/10">
          <ToggleRow
            label={pickLang(
              lang,
              'Aktifkan Hook Notifikasi Penjualan',
              'Enable Sales Notification Hook',
            )}
            description={pickLang(
              lang,
              'Tangkap notifikasi pembayaran & pesan transaksi masuk (WhatsApp, QRIS, e-wallet, bank).',
              'Capture incoming payment notifications & order chats (WhatsApp, QRIS, e-wallet, bank).',
            )}
            checked={settings.enabled}
            onToggle={() => updateSettings({enabled: !settings.enabled})}
          />
          <ToggleRow
            label={pickLang(
              lang,
              'Otomatis Catat Menjadi Transaksi Keluar',
              'Auto-Record as Sales Transaction',
            )}
            description={pickLang(
              lang,
              'Jika produk terdeteksi (atau Produk Default dipilih), penjualan langsung dicatat & memotong stok tanpa antre.',
              'When products match (or Default Product is set), sales record immediately and deduct stock.',
            )}
            checked={settings.autoRecordSales}
            onToggle={() =>
              updateSettings({autoRecordSales: !settings.autoRecordSales})
            }
          />
        </div>
      </div>

      {/* 2. Kaitkan Aplikasi & Pilih Grup (WhatsApp / Telegram / Pembayaran) */}
      <div className="space-y-4 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center gap-2">
          <IoAppsOutline className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
            {pickLang(
              lang,
              'Kaitkan Aplikasi & Pilih Grup',
              'Link Apps & Select Chat Groups',
            )}
          </h2>
        </div>

        {/* Linked Apps List */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-ink-3">
            {pickLang(
              lang,
              'Aplikasi Sumber Notifikasi',
              'Linked Notification Source Apps',
            )}
          </p>
          <div className="space-y-2">
            {settings.linkedApps.map((app) => {
              const isWa =
                app.source === 'whatsapp' || app.source === 'whatsapp-business';
              const isDefaultCore = [
                'whatsapp',
                'whatsapp-business',
                'telegram',
                'gobiz',
                'dana',
              ].includes(app.id);
              return (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-line/15 bg-canvas/55 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        app.enabled
                          ? isWa
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-accent/15 text-accent'
                          : 'bg-line/[0.06] text-ink-muted'
                      }`}
                    >
                      {isWa ? (
                        <IoLogoWhatsapp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <IoAppsOutline className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-ink">
                        {app.name}
                      </p>
                      {app.packageName && (
                        <p className="truncate font-mono text-[10px] text-ink-muted">
                          {app.packageName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isDefaultCore && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLinkedApp(app.id)}
                        aria-label={`Hapus ${app.name}`}
                        className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={app.enabled}
                      aria-label={`Aktifkan ${app.name}`}
                      onClick={() => handleToggleLinkedApp(app.id)}
                      className="flex min-h-[28px] cursor-pointer items-center justify-center rounded-lg px-0.5"
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                          app.enabled ? 'bg-accent' : 'bg-line/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                            app.enabled
                              ? 'translate-x-[18px] bg-on-accent'
                              : 'translate-x-[3px] bg-ink-3'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleOpenAppPicker}
              className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-accent/55 bg-accent/10 px-3.5 py-2.5 text-xs font-bold text-accent transition-colors hover:bg-accent/20"
            >
              <IoFolderOpenOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {pickLang(
                  lang,
                  'Pilih / Scan Aplikasi dari Daftar (Tanpa Hafal ID Package)',
                  'Browse / Scan Apps (No Package ID Needed)',
                )}
              </span>
            </button>
          </div>
        </div>

        {/* WhatsApp / Chat Group Picker */}
        <div className="space-y-2.5 border-t border-line/10 pt-3">
          <div className="flex items-center gap-2">
            <IoChatbubblesOutline
              className="h-4 w-4 text-emerald-500"
              aria-hidden="true"
            />
            <p className="text-xs font-bold text-ink">
              {pickLang(
                lang,
                'Pilih Grup WhatsApp / Chat Pencatat Transaksi',
                'Select WhatsApp / Chat Groups for Transactions',
              )}
            </p>
          </div>

          <ToggleRow
            label={pickLang(
              lang,
              'Hanya tangkap pesan dari Grup yang dipilih',
              'Only capture messages from selected Groups',
            )}
            description={pickLang(
              lang,
              'Pesan WhatsApp/Telegram di luar grup terpilih akan otomatis diabaikan agar chat pribadi tidak tercatat.',
              'WhatsApp/Telegram notifications outside checked groups are ignored.',
            )}
            checked={settings.onlySelectedGroupsForChat}
            onToggle={() =>
              updateSettings({
                onlySelectedGroupsForChat: !settings.onlySelectedGroupsForChat,
              })
            }
          />

          <div className="space-y-1.5">
            {settings.linkedGroups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line/15 bg-canvas/35 px-3 py-2.5 text-center text-[11px] text-ink-muted">
                {pickLang(
                  lang,
                  'Belum ada grup yang ditambahkan. Tambahkan nama grup WhatsApp di bawah.',
                  'No groups added yet. Add a WhatsApp group name below.',
                )}
              </p>
            ) : (
              settings.linkedGroups.map((grp) => {
                const appLabel =
                  settings.linkedApps.find((a) => a.id === grp.appId)?.name ??
                  'WhatsApp';
                return (
                  <div
                    key={grp.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      grp.enabled
                        ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                        : 'border-line/15 bg-canvas/45 opacity-75'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleLinkedGroup(grp.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          grp.enabled
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-line/30 bg-transparent'
                        }`}
                      >
                        {grp.enabled && (
                          <IoCheckmarkCircleOutline
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">
                          {grp.name}
                        </p>
                        <p className="text-[10px] text-ink-muted">
                          {appLabel} ·{' '}
                          {grp.enabled
                            ? pickLang(lang, 'Dipantau aktif', 'Monitored')
                            : pickLang(lang, 'Nonaktif', 'Paused')}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveLinkedGroup(grp.id)}
                      aria-label={`Hapus grup ${grp.name}`}
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleAddLinkedGroup}
            className="grid gap-2 pt-1 sm:grid-cols-[1fr_140px_auto]"
          >
            <input
              type="text"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder={pickLang(
                lang,
                'Nama Grup WA (persis seperti judul grup)',
                'Group name (exact WhatsApp group title)',
              )}
              className="h-9 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <HookCustomDropdown
              size="sm"
              value={newGroupAppId}
              onChange={setNewGroupAppId}
              ariaLabel="Pilih aplikasi untuk grup"
              options={(chatLinkedApps.length > 0
                ? chatLinkedApps
                : settings.linkedApps
              ).map((app) => ({
                value: app.id,
                label: app.name,
              }))}
            />
            <button
              type="submit"
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl bg-accent px-3 text-xs font-bold text-on-accent hover:bg-accent-hover"
            >
              <IoAddOutline className="h-4 w-4" aria-hidden="true" />
              <span>{pickLang(lang, 'Tambah Grup', 'Add Group')}</span>
            </button>
          </form>
        </div>
      </div>

      {/* 3. Produk Default & Aturan Parsing */}
      <div className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center gap-2">
          <IoFlashOutline className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
            {pickLang(lang, 'Aturan Parsing & Produk', 'Parsing & Product Rules')}
          </h2>
        </div>

        <div>
          <label
            htmlFor="hook-default-product"
            className="mb-1.5 block text-xs font-medium text-ink-3"
          >
            {pickLang(
              lang,
              'Produk Default (jika nama produk tidak disebut di notifikasi)',
              'Default Product (when notification omits product name)',
            )}
          </label>
          <HookCustomDropdown
            id="hook-default-product"
            size="lg"
            searchable
            searchPlaceholder={pickLang(
              lang,
              'Cari nama produk...',
              'Search product name...',
            )}
            ariaLabel={pickLang(
              lang,
              'Produk Default',
              'Default Product',
            )}
            value={settings.defaultProductId}
            onChange={(val) => updateSettings({defaultProductId: val})}
            options={[
              {
                value: '',
                label: pickLang(
                  lang,
                  '-- Pilih Manual di Antrean / Tanpa Default --',
                  '-- Select Manually in Queue / None --',
                ),
              },
              ...activeProducts.map((p) => ({
                value: p.id,
                label: p.name,
                meta: `${formatRupiah(p.price)} · Stok ${p.stock}`,
              })),
            ]}
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-ink-3">
            {pickLang(lang, 'Sumber Pembayaran Dipantau', 'Monitored Sources')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {NOTIFICATION_HOOK_SOURCES.map((src) => {
              const active = settings.preferredSources.includes(src.id);
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => toggleSource(src.id)}
                  className={`min-h-[34px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent/55 bg-accent/15 text-accent'
                      : 'border-line/15 bg-canvas/45 text-ink-muted hover:text-ink'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="hook-required-kw"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              {pickLang(lang, 'Kata Kunci Wajib', 'Required Keywords')}
            </label>
            <input
              id="hook-required-kw"
              type="text"
              value={settings.requiredKeywords}
              onChange={(e) =>
                updateSettings({requiredKeywords: e.target.value})
              }
              placeholder="diterima, masuk, berhasil, order"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="hook-ignored-kw"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              {pickLang(lang, 'Kata Kunci Diabaikan', 'Ignored Keywords')}
            </label>
            <input
              id="hook-ignored-kw"
              type="text"
              value={settings.ignoredKeywords}
              onChange={(e) => updateSettings({ignoredKeywords: e.target.value})}
              placeholder="gagal, batal, refund, otp"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="hook-custom-regex"
            className="mb-1.5 block text-xs font-medium text-ink-3"
          >
            {pickLang(
              lang,
              'Regex Nominal Kustom (Opsional)',
              'Custom Amount Regex (Optional)',
            )}
          </label>
          <input
            id="hook-custom-regex"
            type="text"
            value={settings.customRegexPattern}
            onChange={(e) =>
              updateSettings({customRegexPattern: e.target.value})
            }
            placeholder="Contoh: nominal\\s*Rp\\.?\\s*([0-9.]+)"
            className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>

        <div className="space-y-2.5 border-t border-line/10 pt-3">
          <div>
            <p className="text-xs font-medium text-ink-3">
              {pickLang(
                lang,
                'Alias / Singkatan Produk Khusus (Opsional)',
                'Custom Product Aliases / Shorthands (Optional)',
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {pickLang(
                lang,
                'Singkatan seperti "pocari" -> "Pocari 500ml" & format "Prima 1,5Lt. 1" otomatis terbaca; tambahkan alias di sini bila ada beberapa varian serupa.',
                'Short names like "pocari" -> "Pocari 500ml" & "Prima 1,5Lt. 1" auto-match; add aliases here to pin specific variants.',
              )}
            </p>
          </div>

          {Object.keys(settings.productAliases ?? {}).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(settings.productAliases ?? {}).map(
                ([pid, aliases]) => {
                  const prod = productMap.get(pid);
                  return (
                    <span
                      key={pid}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-accent/35 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-ink"
                    >
                      <span className="font-mono text-accent">{aliases}</span>
                      <span className="text-ink-muted">→</span>
                      <span className="font-semibold">
                        {prod?.name ?? pid}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveProductAlias(pid)}
                        aria-label={`Hapus alias ${prod?.name ?? pid}`}
                        className="ml-0.5 cursor-pointer text-ink-muted hover:text-rose-500"
                      >
                        <IoCloseCircleOutline
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    </span>
                  );
                },
              )}
            </div>
          )}

          <form
            onSubmit={handleSaveProductAlias}
            className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          >
            <HookCustomDropdown
              size="sm"
              searchable
              searchPlaceholder={pickLang(
                lang,
                'Cari produk...',
                'Search product...',
              )}
              ariaLabel="Pilih produk untuk alias"
              value={aliasProductId || activeProducts[0]?.id || ''}
              onChange={setAliasProductId}
              placeholder={pickLang(lang, 'Belum ada produk', 'No products')}
              options={activeProducts.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
            />
            <input
              type="text"
              value={aliasKeywords}
              onChange={(e) => setAliasKeywords(e.target.value)}
              placeholder={pickLang(
                lang,
                'Kata singkat (mis: pocari, pcr)',
                'Short words (e.g. pocari, pcr)',
              )}
              className="h-9 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl border border-accent/45 bg-accent/15 px-3 text-xs font-bold text-accent hover:bg-accent/25"
            >
              <IoAddOutline className="h-4 w-4" aria-hidden="true" />
              <span>{pickLang(lang, 'Alias', 'Alias')}</span>
            </button>
          </form>
        </div>
      </div>

      {/* 4. Bridge & Webhook URL Perangkat */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoLinkOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
              {pickLang(
                lang,
                'Bridge Notifikasi Perangkat',
                'Device Notification Bridge',
              )}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleRegenerateToken}
            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-canvas/55 px-2.5 text-[11px] font-semibold text-ink-3 transition-colors hover:border-accent/50 hover:text-accent"
          >
            <IoRefreshOutline className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Token: {settings.hookToken}</span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          {pickLang(
            lang,
            'Gunakan MacroDroid / Tasker / Notification Forwarder di Android untuk memanggil URL Hook di bawah saat notifikasi WhatsApp Grup, QRIS, GoBiz, atau Bank masuk.',
            'Use MacroDroid / Tasker / Notification Forwarder on Android to call the Hook URL below when WhatsApp Group, QRIS, GoBiz, or Bank notifications arrive.',
          )}
        </p>

        <div className="space-y-2 rounded-xl border border-line/15 bg-canvas/55 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-3">
              URL Hook (MacroDroid / Tasker)
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(hookUrlTemplate, 'URL Hook')}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-accent/15 px-2.5 text-[11px] font-bold text-accent hover:bg-accent/25"
            >
              <IoCopyOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pickLang(lang, 'Salin URL', 'Copy URL')}</span>
            </button>
          </div>
          <p className="break-all font-mono text-[11px] text-ink-2">
            {hookUrlTemplate}
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-line/15 bg-canvas/55 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-3">
              WebView / JS Bridge Payload
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(jsBridgeSnippet, 'JS Bridge')}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-surface/80 px-2.5 text-[11px] font-semibold text-ink-2 hover:border-accent/50 hover:text-accent"
            >
              <IoCopyOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pickLang(lang, 'Salin Script', 'Copy Script')}</span>
            </button>
          </div>
          <p className="break-all font-mono text-[11px] text-ink-muted">
            {jsBridgeSnippet}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void handlePasteFromClipboard()}
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-accent/45 bg-accent/15 px-3.5 py-2 text-xs font-bold text-accent transition-colors hover:bg-accent/25"
          >
            <IoClipboardOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {pickLang(
                lang,
                'Tangkap dari Clipboard',
                'Capture from Clipboard',
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleRequestBrowserNotif()}
            className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-line/15 bg-canvas/55 px-3.5 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-accent/50 hover:text-accent"
          >
            <IoNotificationsOutline
              className="h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              {notifPermission === 'granted'
                ? pickLang(
                    lang,
                    'Notifikasi Browser Aktif',
                    'Browser Notifications Active',
                  )
                : pickLang(
                    lang,
                    'Aktifkan Notifikasi Browser',
                    'Enable Browser Notifications',
                  )}
            </span>
          </button>
        </div>
      </div>

      {/* 5. Uji Coba & Input Notifikasi Manual */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center gap-2">
          <IoPlayOutline className="h-4 w-4 text-accent" aria-hidden="true" />
          <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
            {pickLang(
              lang,
              'Uji Coba & Tempel Pesan / Notifikasi',
              'Test & Paste Message / Notification',
            )}
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {NOTIFICATION_HOOK_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setTestTitle(sample.title);
                setTestBody(sample.body);
                setTestSource(sample.source);
                setTestGroup(sample.groupName ?? '');
              }}
              className="min-h-[32px] cursor-pointer rounded-xl border border-line/15 bg-canvas/55 px-3 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-accent/50 hover:text-accent"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleTestSubmit} className="space-y-2.5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder={pickLang(
                lang,
                'Judul notifikasi (mis. Grup Order Toko: Budi)',
                'Notification title',
              )}
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <HookCustomDropdown
              size="md"
              ariaLabel={pickLang(lang, 'Sumber Notifikasi', 'Notification Source')}
              value={testSource}
              onChange={(val) => setTestSource(val as NotificationHookSource)}
              options={[
                {value: 'auto', label: 'Deteksi Otomatis'},
                ...NOTIFICATION_HOOK_SOURCES.map((s) => ({
                  value: s.id,
                  label: s.label,
                })),
              ]}
            />
          </div>

          <input
            type="text"
            value={testGroup}
            onChange={(e) => setTestGroup(e.target.value)}
            placeholder={pickLang(
              lang,
              'Nama Grup WhatsApp / Chat (opsional, mis. Grup Order Toko)',
              'WhatsApp / Chat group name (optional)',
            )}
            className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />

          <textarea
            rows={2}
            value={testBody}
            onChange={(e) => setTestBody(e.target.value)}
            placeholder={pickLang(
              lang,
              'Tempel pesan order/pembayaran, contoh: 2x Kopi Susu Gula Aren Rp 45.000 dari Budi',
              'Paste notification or WhatsApp order text...',
            )}
            className="w-full rounded-xl border border-line/15 bg-canvas/55 p-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />

          <button
            type="submit"
            className="min-h-[42px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
          >
            {pickLang(
              lang,
              'Proses Hook Notifikasi Sekarang',
              'Process Notification Hook Now',
            )}
          </button>
        </form>
      </div>

      {/* 6. Log & Antrean Notifikasi Penjualan */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold tracking-wider text-ink uppercase">
            {pickLang(
              lang,
              `Log Hook Notifikasi (${logs.length})`,
              `Notification Hook Log (${logs.length})`,
            )}
          </h2>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearHookLogs}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/20"
            >
              <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pickLang(lang, 'Bersihkan', 'Clear')}</span>
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line/15 bg-canvas/35 px-4 py-6 text-center text-xs text-ink-muted">
            {pickLang(
              lang,
              'Belum ada notifikasi penjualan yang tertangkap. Gunakan tombol simulasi atau URL Hook untuk mulai menguji.',
              'No captured sales notifications yet. Use a sample or your Hook URL to start testing.',
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {logs.map((item) => {
              const selectedProductId =
                productOverrideByEvent[item.id] ??
                item.matchedProductId ??
                settings.defaultProductId ??
                '';
              const matchedProduct = selectedProductId
                ? productMap.get(selectedProductId)
                : undefined;
              const hasMultiItems =
                item.matchedItems && item.matchedItems.length > 1;
              const timeStr = new Date(item.receivedAt).toLocaleString('id-ID', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={item.id}
                  className="space-y-2 rounded-xl border border-line/15 bg-canvas/55 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent">
                          {item.linkedAppName || item.source}
                        </span>
                        {item.groupName && (
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            Grup: {item.groupName}
                          </span>
                        )}
                        {item.status === 'recorded' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <IoCheckmarkCircleOutline
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>
                              Tercatat
                              {item.recordedRefCode
                                ? ` · ${item.recordedRefCode}`
                                : ''}
                            </span>
                          </span>
                        ) : item.status === 'ignored' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                            <IoCloseCircleOutline
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                            <span>Diabaikan</span>
                          </span>
                        ) : (
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            Menunggu Konfirmasi
                          </span>
                        )}
                        <span className="text-[10px] text-ink-muted tabular-nums">
                          {timeStr}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-ink">
                        {item.title}
                      </p>
                      {item.body && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-muted">
                          {item.body}
                        </p>
                      )}
                      {hasMultiItems && item.matchedItems && (
                        <p className="mt-1 text-[11px] font-semibold text-accent">
                          Produk terdeteksi:{' '}
                          {item.matchedItems
                            .map((mi) => `${mi.qty}× ${mi.productName}`)
                            .join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-xs font-extrabold text-accent tabular-nums">
                        {item.parsedAmount !== null
                          ? formatRupiah(item.parsedAmount)
                          : '-'}
                      </p>
                      {item.parsedCustomer && (
                        <p className="mt-0.5 text-[10px] text-ink-muted">
                          {item.parsedCustomer}
                        </p>
                      )}
                    </div>
                  </div>

                  {item.errorReason && item.status !== 'recorded' && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {item.errorReason}
                    </p>
                  )}

                  {item.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-line/10 pt-2">
                      {!hasMultiItems && (
                        <HookCustomDropdown
                          size="sm"
                          searchable
                          searchPlaceholder={pickLang(
                            lang,
                            'Cari produk...',
                            'Search product...',
                          )}
                          ariaLabel="Pilih produk untuk transaksi hook"
                          className="min-w-[180px] flex-1"
                          value={selectedProductId}
                          onChange={(val) =>
                            setProductOverrideByEvent((prev) => ({
                              ...prev,
                              [item.id]: val,
                            }))
                          }
                          options={[
                            {value: '', label: '-- Pilih Produk --'},
                            ...activeProducts.map((p) => ({
                              value: p.id,
                              label: p.name,
                              meta: formatRupiah(p.price),
                            })),
                          ]}
                        />
                      )}

                      <button
                        type="button"
                        disabled={!hasMultiItems && !matchedProduct}
                        onClick={() =>
                          onRecordPendingHook(item.id, selectedProductId)
                        }
                        className="min-h-[36px] cursor-pointer rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {pickLang(lang, 'Catat Penjualan', 'Record Sale')}
                      </button>

                      <button
                        type="button"
                        onClick={() => onIgnorePendingHook(item.id)}
                        className="min-h-[36px] cursor-pointer rounded-lg border border-line/15 px-2.5 py-1.5 text-xs font-semibold text-ink-3 hover:bg-line/[0.06]"
                      >
                        {pickLang(lang, 'Abaikan', 'Ignore')}
                      </button>
                    </div>
                  )}

                  {item.status !== 'pending' && (
                    <div className="flex items-center justify-between border-t border-line/10 pt-1.5 text-[11px] text-ink-muted">
                      <span>
                        {hasMultiItems && item.matchedItems
                          ? item.matchedItems
                              .map((mi) => `${mi.productName} × ${mi.qty}`)
                              .join(', ')
                          : matchedProduct
                            ? `${matchedProduct.name} × ${item.matchedQty}`
                            : 'Tanpa produk terhubung'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteHookLog(item.id)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-ink-3 hover:text-rose-500"
                      >
                        <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{pickLang(lang, 'Hapus', 'Delete')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Pilih / Scan Aplikasi (mirip Open File Picker) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {appPickerOpen && (
              <motion.div
                key="hook-app-picker-backdrop"
                initial={{opacity: 0}}
                animate={{opacity: 1}}
                exit={{opacity: 0}}
                transition={{duration: 0.16}}
                onClick={() => setAppPickerOpen(false)}
                className="fixed inset-0 z-[80] flex items-center justify-center overscroll-none bg-black/35 p-4 backdrop-blur-[10px] dark:bg-black/55"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="hook-app-picker-title"
                  initial={{opacity: 0, scale: 0.96, y: 10}}
                  animate={{opacity: 1, scale: 1, y: 0}}
                  exit={{opacity: 0, scale: 0.96, y: 10}}
                  transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line/20 bg-surface-elevated/95 shadow-[0_24px_60px_rgba(0,0,0,0.35)] backdrop-blur-[18px] backdrop-saturate-150"
                >
                  {/* Header */}
                  <div className="flex items-center justify-between gap-3 border-b border-line/10 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent/15 text-accent">
                        <IoFolderOpenOutline className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h3
                          id="hook-app-picker-title"
                          className="truncate text-sm font-bold text-ink"
                        >
                          {pickLang(
                            lang,
                            'Pilih / Scan Aplikasi',
                            'Browse / Scan Applications',
                          )}
                        </h3>
                        <p className="truncate text-[11px] text-ink-muted">
                          {scannedFromDevice
                            ? pickLang(
                                lang,
                                'Terdeteksi langsung dari perangkat Android',
                                'Detected from Android device',
                              )
                            : pickLang(
                                lang,
                                'Direktori aplikasi siap pilih (ID Package otomatis terisi)',
                                'Ready-to-pick app directory (Package ID auto-filled)',
                              )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void runAppScan()}
                        disabled={isScanningApps}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-canvas/60 px-2.5 text-[11px] font-semibold text-ink-2 hover:border-accent/50 hover:text-accent disabled:opacity-50"
                      >
                        <IoScanOutline
                          className={`h-3.5 w-3.5 ${isScanningApps ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>
                          {isScanningApps
                            ? pickLang(lang, 'Memindai...', 'Scanning...')
                            : pickLang(lang, 'Scan Ulang', 'Rescan')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAppPickerOpen(false)}
                        aria-label="Tutup pemilih aplikasi"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.08] hover:text-ink"
                      >
                        <IoCloseOutline className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Web/PWA capability notice */}
                  {!scannedFromDevice && (
                    <div className="border-b border-line/10 bg-accent/[0.06] px-4 py-2 text-[11px] leading-relaxed text-ink-2">
                      {pickLang(
                        lang,
                        'Di mode browser/PWA, sistem keamanan HP membatasi pemindaian aplikasi terpasang. Cukup pilih langsung aplikasi di bawah—ID Package otomatis terpasang tanpa perlu dicari manual.',
                        'In Web/PWA mode, device security blocks reading installed apps. Simply pick an app below—its Package ID is prefilled automatically.',
                      )}
                    </div>
                  )}

                  {/* Search & Category tabs */}
                  <div className="space-y-2.5 border-b border-line/10 px-4 py-3">
                    <div className="relative">
                      <IoSearchOutline
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={appPickerSearch}
                        onChange={(e) => setAppPickerSearch(e.target.value)}
                        placeholder={pickLang(
                          lang,
                          'Cari WhatsApp, BCA, GoBiz, BRImo, DANA, OVO...',
                          'Search WhatsApp, GoBiz, DANA, Bank...',
                        )}
                        className="h-10 w-full rounded-xl border border-line/15 bg-canvas/70 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          {id: 'all', label: 'Semua'},
                          {id: 'chat', label: 'Chat / WA'},
                          {id: 'ewallet', label: 'E-Wallet / QRIS'},
                          {id: 'bank', label: 'M-Banking'},
                          {id: 'delivery', label: 'Delivery / Toko'},
                        ] as const
                      ).map((cat) => {
                        const active = appPickerCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setAppPickerCategory(cat.id)}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'border-accent/55 bg-accent/15 text-accent'
                                : 'border-line/15 bg-canvas/55 text-ink-muted hover:text-ink'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scrollable App Catalog List */}
                  <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-4 py-3">
                    {filteredCatalogApps.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-line/15 bg-canvas/35 px-4 py-6 text-center text-xs text-ink-muted">
                        {pickLang(
                          lang,
                          'Aplikasi tidak ditemukan di daftar. Gunakan kolom "Aplikasi Lainnya" di bawah cukup dengan mengetik namanya.',
                          'App not found in directory. Add it by name below.',
                        )}
                      </div>
                    ) : (
                      filteredCatalogApps.map((item) => {
                        const linked = isCatalogAppLinked(item);
                        const isWa =
                          item.source === 'whatsapp' ||
                          item.source === 'whatsapp-business';
                        return (
                          <button
                            key={`${item.id}-${item.packageName}`}
                            type="button"
                            onClick={() => handleToggleCatalogApp(item)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                              linked
                                ? 'border-emerald-500/45 bg-emerald-500/[0.08]'
                                : 'border-line/15 bg-canvas/55 hover:border-accent/45'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  linked
                                    ? isWa
                                      ? 'bg-emerald-500/20 text-emerald-500'
                                      : 'bg-emerald-500/15 text-emerald-500'
                                    : isWa
                                      ? 'bg-emerald-500/15 text-emerald-500'
                                      : 'bg-accent/15 text-accent'
                                }`}
                              >
                                {isWa ? (
                                  <IoLogoWhatsapp
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <IoAppsOutline
                                    className="h-4.5 w-4.5"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-ink">
                                  {item.name}
                                </p>
                                <p className="truncate text-[11px] text-ink-muted">
                                  {item.description}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                linked
                                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                  : 'border border-accent/40 bg-accent/10 text-accent'
                              }`}
                            >
                              {linked
                                ? pickLang(lang, 'Terpasang ✓', 'Linked ✓')
                                : pickLang(lang, '+ Pilih', '+ Link')}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Quick custom app footer (Name only, optional advanced Package ID) */}
                  <form
                    onSubmit={handleAddLinkedApp}
                    className="space-y-2 border-t border-line/10 bg-canvas/55 px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-ink-3">
                        {pickLang(
                          lang,
                          'Aplikasi Lainnya (cukup isi nama aplikasi)',
                          'Other App (just enter the app name)',
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowManualPkgField((v) => !v)}
                        className="cursor-pointer text-[10px] font-semibold text-accent hover:underline"
                      >
                        {showManualPkgField
                          ? pickLang(lang, 'Sembunyikan ID Package', 'Hide Package ID')
                          : pickLang(lang, 'Isi ID Package (opsional)', 'Optional Package ID')}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={newAppName}
                        onChange={(e) => setNewAppName(e.target.value)}
                        placeholder={pickLang(
                          lang,
                          'Nama aplikasi (mis. PermataMobile / Kasir)',
                          'App name (e.g. Custom POS)',
                        )}
                        className="h-9 min-w-[160px] flex-1 rounded-xl border border-line/15 bg-surface/80 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                      {showManualPkgField && (
                        <input
                          type="text"
                          value={newAppPkg}
                          onChange={(e) => setNewAppPkg(e.target.value)}
                          placeholder="com.contoh.app (opsional)"
                          className="h-9 min-w-[150px] flex-1 rounded-xl border border-line/15 bg-surface/80 px-3 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                        />
                      )}
                      <button
                        type="submit"
                        className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-xl bg-accent px-3.5 text-xs font-bold text-on-accent hover:bg-accent-hover"
                      >
                        <IoAddOutline className="h-4 w-4" aria-hidden="true" />
                        <span>{pickLang(lang, 'Tambah', 'Add')}</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
