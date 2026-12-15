import {useEffect, useState} from 'react';
import {
  deriveCustomAccentTokens,
  normalizeHex,
} from '../utils/themeColors.ts';
import {
  DEFAULT_NOTIFICATION_HOOK_SETTINGS,
  NOTIFICATION_HOOK_LOGS_STORAGE_KEY,
  NOTIFICATION_HOOK_SETTINGS_STORAGE_KEY,
  normalizeNotificationHookEvents,
  normalizeNotificationHookSettings,
  type NotificationHookEvent,
  type NotificationHookSettings,
} from '../utils/notificationHook.ts';

export type TransactionType = 'masuk' | 'keluar' | 'batal';
export type TransactionFilter = 'semua' | TransactionType;

export interface CategoryItem {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface ProductPriceChange {
  id: string;
  oldPrice: number;
  newPrice: number;
  changedAt: string;
}

export type ProductMeasurementUnit = 'pcs' | 'gram' | 'kg' | 'ml' | 'liter';

export const PRODUCT_MEASUREMENT_UNITS: ReadonlyArray<{
  id: ProductMeasurementUnit;
  label: string;
  shortLabel: string;
  isFnbTrigger: boolean;
  description: string;
}> = [
  {
    id: 'pcs',
    label: 'Satuan / Pcs',
    shortLabel: 'pcs',
    isFnbTrigger: false,
    description: 'Produk retail atau satuan standar (non-gramasi).',
  },
  {
    id: 'gram',
    label: 'Gramasi (Gram)',
    shortLabel: 'g',
    isFnbTrigger: true,
    description: 'Hitungan berat gram untuk bahan / menu F&B & Recipe.',
  },
  {
    id: 'kg',
    label: 'Kiloan (Kilogram)',
    shortLabel: 'kg',
    isFnbTrigger: true,
    description: 'Hitungan berat kilogram untuk bahan / menu F&B & Recipe.',
  },
  {
    id: 'ml',
    label: 'Mililiter (ml)',
    shortLabel: 'ml',
    isFnbTrigger: true,
    description: 'Hitungan takaran cair mililiter untuk F&B & Recipe.',
  },
  {
    id: 'liter',
    label: 'Liter (L)',
    shortLabel: 'L',
    isFnbTrigger: true,
    description: 'Hitungan takaran cair liter untuk F&B & Recipe.',
  },
];

export function isFnbMeasurementUnit(unit?: ProductMeasurementUnit): boolean {
  return unit === 'gram' || unit === 'kg' || unit === 'ml' || unit === 'liter';
}

export function isFnbProduct(product?: Pick<ProductItem, 'unitType'> | null): boolean {
  return isFnbMeasurementUnit(product?.unitType);
}

export function getProductUnitShortLabel(unit?: ProductMeasurementUnit): string {
  return (
    PRODUCT_MEASUREMENT_UNITS.find((u) => u.id === unit)?.shortLabel ?? 'pcs'
  );
}

export function convertMeasurementUnit(
  qty: number,
  fromUnit: ProductMeasurementUnit,
  toUnit: ProductMeasurementUnit,
): number {
  if (fromUnit === toUnit) return qty;
  if (fromUnit === 'gram' && toUnit === 'kg') return qty / 1000;
  if (fromUnit === 'kg' && toUnit === 'gram') return qty * 1000;
  if (fromUnit === 'ml' && toUnit === 'liter') return qty / 1000;
  if (fromUnit === 'liter' && toUnit === 'ml') return qty * 1000;
  return qty;
}

export interface ProductItem {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  stock: number;
  unitType?: ProductMeasurementUnit;
  isActive?: boolean;
  createdAt: string;
  priceHistory?: ProductPriceChange[];
}

export interface ProductTransaction {
  id: string;
  productId: string;
  type: TransactionType;
  qty: number;
  date: string;
  note: string;
  refCode: string;
  originalRefCode?: string;
  previousType?: 'masuk' | 'keluar';
  originalNote?: string;
}

const INVOICE_FORMAT_REGEX = /^(In|Out|Can)-\d{6}\d{3,}$/;

export function getInvoicePrefix(type: TransactionType): 'In' | 'Out' | 'Can' {
  if (type === 'masuk') return 'In';
  if (type === 'keluar') return 'Out';
  return 'Can';
}

export function formatInvoiceDatePart(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const yy = String(safe.getFullYear()).slice(-2);
  const mm = String(safe.getMonth() + 1).padStart(2, '0');
  const dd = String(safe.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function generateInvoiceCode(
  type: TransactionType,
  dateInput: Date | string,
  existingTransactions: ReadonlyArray<{refCode?: string}>,
): string {
  const prefix = `${getInvoicePrefix(type)}-${formatInvoiceDatePart(dateInput)}`;
  let maxSeq = 0;

  for (const trx of existingTransactions) {
    const code = trx.refCode;
    if (!code || !code.startsWith(prefix)) continue;
    const seqPart = code.slice(prefix.length);
    if (/^\d+$/.test(seqPart)) {
      const n = Number(seqPart);
      if (n > maxSeq) maxSeq = n;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export interface PayLaterOrderItem {
  productId: string;
  productName: string;
  price: number;
  qty: number;
}

export interface PayLaterOrder {
  id: string;
  customerName: string;
  items: PayLaterOrderItem[];
  createdAt: string;
  refCode: string;
}

export type PaperSize = 'a4' | 'a5' | 'f4' | 'letter' | 'thermal-80' | 'thermal-58';
export type PdfOrientation = 'portrait' | 'landscape';
export type PdfMarginSize = 'narrow' | 'normal' | 'wide';

export type LayoutSourceMode = 'file' | 'manual';
export type TemplateTableStyle = 'bordered' | 'striped' | 'minimal';
export type CategoryInheritanceMode = 'default' | 'inherit' | 'custom';

export type ReportColumnField =
  | 'no'
  | 'date'
  | 'refCode'
  | 'category'
  | 'product'
  | 'qty'
  | 'unitPrice'
  | 'total'
  | 'note'
  | 'txCount'
  | 'status'
  | 'empty';

export interface TemplateTableColumn {
  header: string;
  field: ReportColumnField;
  widthRatio?: number;
  align?: 'left' | 'center' | 'right';
  visible?: boolean;
}

export interface UploadedReportTemplate {
  id: string;
  fileName: string;
  fileFormat: 'excel' | 'csv' | 'pdf' | 'image' | 'json';
  uploadedAt: string;
  detectedStoreName?: string;
  detectedTitle?: string;
  detectedSubtitle?: string;
  detectedPaperSize?: PaperSize;
  detectedOrientation?: PdfOrientation;
  detectedMargin?: PdfMarginSize;
  detectedTableStyle?: TemplateTableStyle;
  detectedSampleValues?: string[];
  detectedRowCount?: number;
  columns: TemplateTableColumn[];
  imageDataUrl?: string;
}

export interface RoleSignatureConfig {
  signatureDataUrl: string;
  signatureAspectRatio?: number;
  nameSource?: 'account' | 'custom';
  signatoryName?: string;
  signatoryTitle?: string;
  showTitle?: boolean;
  cityOrLocation?: string;
}

export interface CategoryReportOverride {
  mode: CategoryInheritanceMode;
  inheritFromCategoryId?: string;
  useCustomTemplates?: boolean;
  weeklyTemplate?: UploadedReportTemplate | null;
  monthlyTemplate?: UploadedReportTemplate | null;
  weeklyTemplates?: UploadedReportTemplate[];
  monthlyTemplates?: UploadedReportTemplate[];
  selectedWeeklyTemplateId?: string | null;
  selectedMonthlyTemplateId?: string | null;
  headerTitle?: string;
  headerSubtitle?: string;
  titleSource?: LayoutSourceMode;
  subtitleSource?: LayoutSourceMode;
  defaultPaperSize?: PaperSize;
  paperSizeSource?: LayoutSourceMode;
  orientation?: PdfOrientation;
  orientationSource?: LayoutSourceMode;
  margin?: PdfMarginSize;
  marginSource?: LayoutSourceMode;
  tableStyle?: TemplateTableStyle;
}

export interface PdfExportSettings {
  storeName: string;
  storeAddress: string;
  storeLogoDataUrl?: string;
  storeLogoAspectRatio?: number;
  headerTitle: string;
  headerSubtitle: string;
  footerNote: string;
  exportFileName?: string;
  defaultPaperSize: PaperSize;
  orientation: PdfOrientation;
  margin: PdfMarginSize;
  tableStyle: TemplateTableStyle;
  paperSizeSource: LayoutSourceMode;
  orientationSource: LayoutSourceMode;
  marginSource: LayoutSourceMode;
  titleSource: LayoutSourceMode;
  subtitleSource: LayoutSourceMode;
  showSummary: boolean;
  showTransactionList: boolean;
  showProductBreakdown: boolean;
  showSignature: boolean;
  showFooter: boolean;
  roleSignatures: Record<'owner' | 'manager' | 'admin' | 'kasir', RoleSignatureConfig>;
  accountSignatures?: Record<string, RoleSignatureConfig>;
  categoryConfigs: Record<string, CategoryReportOverride>;
  customTemplateName: string;
  customTemplateDataUrl: string;
  weeklyTemplate: UploadedReportTemplate | null;
  monthlyTemplate: UploadedReportTemplate | null;
  weeklyTemplates: UploadedReportTemplate[];
  monthlyTemplates: UploadedReportTemplate[];
  selectedWeeklyTemplateId: string | null;
  selectedMonthlyTemplateId: string | null;
}

export const DEFAULT_ROLE_SIGNATURES: Record<
  'owner' | 'manager' | 'admin' | 'kasir',
  RoleSignatureConfig
> = {
  owner: {signatureDataUrl: '', nameSource: 'account', signatoryName: '', showTitle: true},
  manager: {signatureDataUrl: '', nameSource: 'account', signatoryName: '', showTitle: true},
  admin: {signatureDataUrl: '', nameSource: 'account', signatoryName: '', showTitle: true},
  kasir: {signatureDataUrl: '', nameSource: 'account', signatoryName: '', showTitle: true},
};

export const SYSTEM_TEMPLATE_ID = '__system__';

export const DEFAULT_PDF_SETTINGS: PdfExportSettings = {
  storeName: 'E·POS',
  storeAddress: '',
  storeLogoDataUrl: '',
  storeLogoAspectRatio: undefined,
  headerTitle: 'Laporan Penjualan',
  headerSubtitle: '',
  footerNote: 'Dicetak dari E·POS',
  exportFileName: '',
  defaultPaperSize: 'a4',
  orientation: 'landscape',
  margin: 'narrow',
  tableStyle: 'striped',
  paperSizeSource: 'file',
  orientationSource: 'file',
  marginSource: 'file',
  titleSource: 'file',
  subtitleSource: 'file',
  showSummary: true,
  showTransactionList: true,
  showProductBreakdown: true,
  showSignature: true,
  showFooter: true,
  roleSignatures: DEFAULT_ROLE_SIGNATURES,
  accountSignatures: {},
  categoryConfigs: {},
  customTemplateName: '',
  customTemplateDataUrl: '',
  weeklyTemplate: null,
  monthlyTemplate: null,
  weeklyTemplates: [],
  monthlyTemplates: [],
  selectedWeeklyTemplateId: SYSTEM_TEMPLATE_ID,
  selectedMonthlyTemplateId: SYSTEM_TEMPLATE_ID,
};

export interface UserProfile {
  avatarDataUrl: string;
  username: string;
  phone: string;
  email: string;
  password?: string;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  avatarDataUrl: '',
  username: 'Kasir E·POS',
  phone: '0812-3456-7890',
  email: 'kasir@epos.id',
  password: '',
};

export interface PasswordValidationResult {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  isValid: boolean;
}

export function validatePasswordRules(
  password: string,
): PasswordValidationResult {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSymbol,
    isValid:
      minLength && hasUppercase && hasLowercase && hasNumber && hasSymbol,
  };
}

export type SurfaceThemeId = 'system' | 'amoled' | 'slate' | 'light';
export type AccentThemeId =
  | 'cyan'
  | 'emerald'
  | 'amber'
  | 'indigo'
  | 'rose'
  | 'violet'
  | 'custom';

export interface ThemeSettings {
  surface: SurfaceThemeId;
  accent: AccentThemeId;
  customAccentHex?: string;
  customAccentPresets?: string[];
}

export const DEFAULT_CUSTOM_ACCENT_HEX = '#0ea5e9';
export const DEFAULT_CUSTOM_ACCENT_PRESETS: string[] = [
  '#0ea5e9',
  '#14b8a6',
  '#84cc16',
  '#f97316',
  '#ec4899',
  '#a855f7',
];

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  surface: 'system',
  accent: 'cyan',
  customAccentHex: DEFAULT_CUSTOM_ACCENT_HEX,
  customAccentPresets: DEFAULT_CUSTOM_ACCENT_PRESETS,
};

export interface ConcreteSurfacePalette {
  id: Exclude<SurfaceThemeId, 'system'>;
  label: string;
  description: string;
  isDark: boolean;
  canvas: string;
  surface: string;
  surfaceElevated: string;
  ink: string;
  ink2: string;
  ink3: string;
  inkMuted: string;
  inkSubtle: string;
  line: string;
}

export const CONCRETE_SURFACE_PALETTES: ReadonlyArray<ConcreteSurfacePalette> = [
  {
    id: 'amoled',
    label: 'Gelap Pekat',
    description: 'Hitam murni kontras tinggi & hemat layar.',
    isDark: true,
    canvas: '#000000',
    surface: '#06080b',
    surfaceElevated: '#05080a',
    ink: '#ffffff',
    ink2: '#e5e5e5',
    ink3: '#d4d4d4',
    inkMuted: '#a3a3a3',
    inkSubtle: '#737373',
    line: '#ffffff',
  },
  {
    id: 'slate',
    label: 'Midnight Slate',
    description: 'Biru gelap modern lembut di mata.',
    isDark: true,
    canvas: '#0b1220',
    surface: '#111a2d',
    surfaceElevated: '#0e1627',
    ink: '#f8fafc',
    ink2: '#e2e8f0',
    ink3: '#cbd5e1',
    inkMuted: '#94a3b8',
    inkSubtle: '#64748b',
    line: '#cbd5e1',
  },
  {
    id: 'light',
    label: 'Terang',
    description: 'Tampilan cerah bersih untuk ruangan terang.',
    isDark: false,
    canvas: '#f3f6fa',
    surface: '#ffffff',
    surfaceElevated: '#ffffff',
    ink: '#0f172a',
    ink2: '#1e293b',
    ink3: '#334155',
    inkMuted: '#64748b',
    inkSubtle: '#94a3b8',
    line: '#0f172a',
  },
];

export const SURFACE_THEME_OPTIONS: ReadonlyArray<{
  id: SurfaceThemeId;
  label: string;
  description: string;
}> = [
  {
    id: 'system',
    label: 'Ikuti Sistem',
    description: 'Otomatis ikuti mode terang/gelap perangkat.',
  },
  ...CONCRETE_SURFACE_PALETTES.map(({id, label, description}) => ({
    id,
    label,
    description,
  })),
];

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveEffectiveSurfacePalette(
  surfaceId: SurfaceThemeId,
  systemPrefersDark: boolean = getSystemPrefersDark(),
): ConcreteSurfacePalette {
  const targetId: Exclude<SurfaceThemeId, 'system'> =
    surfaceId === 'system'
      ? systemPrefersDark
        ? 'amoled'
        : 'light'
      : surfaceId;
  return (
    CONCRETE_SURFACE_PALETTES.find((s) => s.id === targetId) ??
    CONCRETE_SURFACE_PALETTES[0]
  );
}

export const ACCENT_THEME_OPTIONS: ReadonlyArray<{
  id: Exclude<AccentThemeId, 'custom'>;
  label: string;
  hex: string;
  hoverHex: string;
  softDarkHex: string;
  softLightHex: string;
  onAccentHex: string;
}> = [
  {
    id: 'cyan',
    label: 'Cyan E·POS',
    hex: '#07b1db',
    hoverHex: '#23c3eb',
    softDarkHex: '#5ce0ff',
    softLightHex: '#0369a1',
    onAccentHex: '#000000',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    hex: '#10b981',
    hoverHex: '#34d399',
    softDarkHex: '#6ee7b7',
    softLightHex: '#047857',
    onAccentHex: '#000000',
  },
  {
    id: 'amber',
    label: 'Amber Gold',
    hex: '#f59e0b',
    hoverHex: '#fbbf24',
    softDarkHex: '#fcd34d',
    softLightHex: '#b45309',
    onAccentHex: '#000000',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    hex: '#6366f1',
    hoverHex: '#818cf8',
    softDarkHex: '#a5b4fc',
    softLightHex: '#4338ca',
    onAccentHex: '#ffffff',
  },
  {
    id: 'rose',
    label: 'Rose',
    hex: '#f43f5e',
    hoverHex: '#fb7185',
    softDarkHex: '#fda4af',
    softLightHex: '#be123c',
    onAccentHex: '#ffffff',
  },
  {
    id: 'violet',
    label: 'Violet',
    hex: '#8b5cf6',
    hoverHex: '#a78bfa',
    softDarkHex: '#c4b5fd',
    softLightHex: '#6d28d9',
    onAccentHex: '#ffffff',
  },
];

export function resolveEffectiveAccentTokens(theme: ThemeSettings): {
  id: AccentThemeId;
  label: string;
  hex: string;
  hoverHex: string;
  softDarkHex: string;
  softLightHex: string;
  onAccentHex: string;
} {
  if (theme.accent === 'custom') {
    const derived = deriveCustomAccentTokens(
      theme.customAccentHex ?? DEFAULT_CUSTOM_ACCENT_HEX,
    );
    return {
      id: 'custom',
      label: `Kustom (${derived.hex.toUpperCase()})`,
      ...derived,
    };
  }
  return (
    ACCENT_THEME_OPTIONS.find((a) => a.id === theme.accent) ??
    ACCENT_THEME_OPTIONS[0]
  );
}

export function applyThemeToDocument(theme: ThemeSettings): void {
  if (typeof document === 'undefined') return;
  const surface = resolveEffectiveSurfacePalette(theme.surface);
  const accent = resolveEffectiveAccentTokens(theme);

  const root = document.documentElement;
  root.classList.toggle('dark', surface.isDark);
  root.dataset.surfaceTheme = theme.surface;
  root.dataset.effectiveSurface = surface.id;
  root.dataset.accentTheme = accent.id;
  root.style.colorScheme = surface.isDark ? 'dark' : 'light';

  root.style.setProperty('--epos-canvas', surface.canvas);
  root.style.setProperty('--epos-surface', surface.surface);
  root.style.setProperty('--epos-surface-elevated', surface.surfaceElevated);
  root.style.setProperty('--epos-ink', surface.ink);
  root.style.setProperty('--epos-ink-2', surface.ink2);
  root.style.setProperty('--epos-ink-3', surface.ink3);
  root.style.setProperty('--epos-ink-muted', surface.inkMuted);
  root.style.setProperty('--epos-ink-subtle', surface.inkSubtle);
  root.style.setProperty('--epos-line', surface.line);

  root.style.setProperty('--epos-accent', accent.hex);
  root.style.setProperty('--epos-accent-hover', accent.hoverHex);
  root.style.setProperty(
    '--epos-accent-soft',
    surface.isDark ? accent.softDarkHex : accent.softLightHex,
  );
  root.style.setProperty('--epos-on-accent', accent.onAccentHex);

  const themeColorMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (themeColorMeta) {
    themeColorMeta.content = surface.canvas;
  }
  const appleStatusMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-status-bar-style"]',
  );
  if (appleStatusMeta) {
    appleStatusMeta.content = surface.isDark ? 'black-translucent' : 'default';
  }
}

export type StaffRole = 'owner' | 'manager' | 'admin' | 'kasir';

export type RoleAccessKey =
  | 'home'
  | 'masterData'
  | 'inventory'
  | 'report'
  | 'storeManagement'
  | 'productManagement'
  | 'staffManagement'
  | 'templateReport'
  | 'receiptSettings'
  | 'notificationHook'
  | 'themes'
  | 'backupRestore';

export type ManagedRole = Exclude<StaffRole, 'owner'>;
export type RolePermissionSet = Record<RoleAccessKey, boolean>;
export type RolePermissionsMap = Record<ManagedRole, RolePermissionSet>;

export const ROLE_ACCESS_ITEMS: ReadonlyArray<{
  key: RoleAccessKey;
  label: string;
  description: string;
}> = [
  {
    key: 'home',
    label: 'Kasir / Home',
    description: 'Penjualan harian, keranjang kasir, & bayar nanti.',
  },
  {
    key: 'masterData',
    label: 'Master Data',
    description: 'Tambah, ubah, & hapus produk serta kategori.',
  },
  {
    key: 'inventory',
    label: 'Inventory',
    description: 'Kelola stok masuk & pantau riwayat mutasi stok.',
  },
  {
    key: 'report',
    label: 'Report & Export',
    description: 'Lihat laporan penjualan & ekspor laporan PDF.',
  },
  {
    key: 'storeManagement',
    label: 'Store Management',
    description: 'Kelola nama toko, cabang, status aktif, & produk per toko.',
  },
  {
    key: 'productManagement',
    label: 'Product Management',
    description: 'Atur produk per cabang, promosi event, & recipe F&B.',
  },
  {
    key: 'staffManagement',
    label: 'Staff Management',
    description: 'Kelola staff, penempatan cabang, & status akun.',
  },
  {
    key: 'templateReport',
    label: 'Template Report',
    description: 'Atur template laporan mingguan, bulanan, & tanda tangan.',
  },
  {
    key: 'receiptSettings',
    label: 'Receipt Settings',
    description: 'Atur layout struk thermal, pajak, catatan footer, & cetak.',
  },
  {
    key: 'notificationHook',
    label: 'Hook Notifikasi Penjualan',
    description: 'Tangkap notifikasi pembayaran masuk (QRIS/E-Wallet/Bank) ke penjualan.',
  },
  {
    key: 'themes',
    label: 'Themes',
    description: 'Ubah mode tampilan gelap/terang & warna aksen.',
  },
  {
    key: 'backupRestore',
    label: 'Backup & Restore',
    description: 'Ekspor & pulihkan cadangan seluruh data aplikasi.',
  },
];

export const FULL_OWNER_PERMISSIONS: RolePermissionSet = {
  home: true,
  masterData: true,
  inventory: true,
  report: true,
  storeManagement: true,
  productManagement: true,
  staffManagement: true,
  templateReport: true,
  receiptSettings: true,
  notificationHook: true,
  themes: true,
  backupRestore: true,
};

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionsMap = {
  manager: {
    home: true,
    masterData: true,
    inventory: true,
    report: true,
    storeManagement: true,
    productManagement: true,
    staffManagement: true,
    templateReport: true,
    receiptSettings: true,
    notificationHook: true,
    themes: true,
    backupRestore: false,
  },
  admin: {
    home: true,
    masterData: true,
    inventory: true,
    report: true,
    storeManagement: false,
    productManagement: true,
    staffManagement: false,
    templateReport: true,
    receiptSettings: true,
    notificationHook: true,
    themes: true,
    backupRestore: false,
  },
  kasir: {
    home: true,
    masterData: false,
    inventory: false,
    report: true,
    storeManagement: false,
    productManagement: false,
    staffManagement: false,
    templateReport: false,
    receiptSettings: false,
    notificationHook: false,
    themes: true,
    backupRestore: false,
  },
};

export function getEffectivePermissions(
  role: StaffRole,
  rolePermissions: RolePermissionsMap,
): RolePermissionSet {
  // Owner ALWAYS holds unrestricted control over every feature and setting.
  if (role === 'owner') {
    return FULL_OWNER_PERMISSIONS;
  }
  return rolePermissions[role] ?? DEFAULT_ROLE_PERMISSIONS[role];
}

export interface MerchantBranch {
  id: string;
  name: string;
  address?: string;
  isActive?: boolean;
  disabledProductIds?: string[];
  createdAt: string;
}

export interface MerchantAccount {
  id: string;
  name: string;
  code: string;
  isActive?: boolean;
  disabledProductIds?: string[];
  branches: MerchantBranch[];
  createdAt: string;
}

export function isProductSoldInBranch(
  productId: string,
  merchant: MerchantAccount | null | undefined,
  branchId?: string,
): boolean {
  if (!merchant) return true;
  if (!branchId) {
    if (merchant.disabledProductIds?.includes(productId)) return false;
    if (merchant.branches.length === 0) return true;
    return merchant.branches.some(
      (b) => !(b.disabledProductIds?.includes(productId) ?? false),
    );
  }
  const branch = merchant.branches.find((b) => b.id === branchId);
  if (!branch) {
    return !(merchant.disabledProductIds?.includes(productId) ?? false);
  }
  return !(branch.disabledProductIds?.includes(productId) ?? false);
}

export function setProductAvailabilityForScope(
  merchants: MerchantAccount[],
  targetMerchantId: string | null,
  targetBranchId: string | null,
  productIds: string[],
  sold: boolean,
): MerchantAccount[] {
  const idSet = new Set(productIds);
  if (idSet.size === 0) return merchants;

  const updateIdList = (existing: string[] | undefined): string[] => {
    const next = new Set(existing ?? []);
    if (sold) {
      for (const id of idSet) next.delete(id);
    } else {
      for (const id of idSet) next.add(id);
    }
    return Array.from(next);
  };

  return merchants.map((merchant) => {
    if (targetMerchantId && merchant.id !== targetMerchantId) {
      return merchant;
    }

    // Whole merchant (all branches) update
    if (!targetBranchId) {
      return {
        ...merchant,
        disabledProductIds: updateIdList(merchant.disabledProductIds),
        branches: merchant.branches.map((branch) => ({
          ...branch,
          disabledProductIds: updateIdList(branch.disabledProductIds),
        })),
      };
    }

    // Specific branch update within merchant
    const nextBranches = merchant.branches.map((branch) =>
      branch.id === targetBranchId
        ? {...branch, disabledProductIds: updateIdList(branch.disabledProductIds)}
        : branch,
    );

    const nextMerchantDisabled = new Set(merchant.disabledProductIds ?? []);
    for (const id of idSet) {
      if (sold) {
        nextMerchantDisabled.delete(id);
      } else if (
        nextBranches.length > 0 &&
        nextBranches.every((b) => b.disabledProductIds?.includes(id))
      ) {
        nextMerchantDisabled.add(id);
      } else {
        nextMerchantDisabled.delete(id);
      }
    }

    return {
      ...merchant,
      disabledProductIds: Array.from(nextMerchantDisabled),
      branches: nextBranches,
    };
  });
}

export interface RememberedLoginContext {
  staffId: string;
  role: StaffRole;
  merchantId: string;
  assignedBranchId: string;
  activeBranchId: string;
  loggedInAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  phone: string;
  email: string;
  pin: string;
  password?: string;
  hasPassword?: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  hasPin?: boolean;
  pinHash?: string;
  avatarDataUrl: string;
  isActive: boolean;
  createdAt: string;
  merchantId?: string;
  assignedBranchId?: string;
}

export const STAFF_ROLE_OPTIONS: ReadonlyArray<{
  id: StaffRole;
  label: string;
  description: string;
}> = [
  {
    id: 'owner',
    label: 'Owner',
    description: 'Pemilik usaha dengan akses penuh ke seluruh fitur, toko, staff, & backup.',
  },
  {
    id: 'manager',
    label: 'Manager',
    description: 'Kelola operasional, laporan keuangan, stok, & pengawasan kasir.',
  },
  {
    id: 'admin',
    label: 'Admin',
    description: 'Kelola produk, stok masuk, laporan penjualan, & harga barang.',
  },
  {
    id: 'kasir',
    label: 'Kasir',
    description: 'Fokus penjualan harian, keranjang kasir, & bayar nanti.',
  },
];

export type PromotionScheduleMode = 'event' | 'date-range';
export type PromotionDiscountType = 'percent' | 'fixed';
export type PromotionTargetType = 'all' | 'products' | 'categories';
export type PromotionLiveStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export const PRESET_PROMO_EVENTS: ReadonlyArray<{
  id: string;
  label: string;
}> = [
  {id: 'custom', label: 'Event Kustom (Tentukan Sendiri)'},
  {id: 'ramadan', label: 'Promo Ramadan'},
  {id: 'lebaran', label: 'Lebaran / Idul Fitri'},
  {id: 'natal-tahun-baru', label: 'Natal & Tahun Baru'},
  {id: 'payday', label: 'Payday / Gajian'},
  {id: 'weekend', label: 'Weekend Deals'},
  {id: 'grand-opening', label: 'Grand Opening'},
  {id: 'anniversary', label: 'Anniversary Toko'},
];

export interface ProductPromotion {
  id: string;
  name: string;
  scheduleMode: PromotionScheduleMode;
  eventPresetId?: string;
  eventName?: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  targetType: PromotionTargetType;
  targetProductIds: string[];
  targetCategoryIds: string[];
  merchantId: string;
  branchId: string;
  isActive: boolean;
  createdAt: string;
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTimeStr(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getPromotionStatus(
  promo: ProductPromotion,
  now: Date = new Date(),
): PromotionLiveStatus {
  if (!promo.isActive) return 'inactive';
  const todayStr = toLocalDateStr(now);
  if (promo.startDate && todayStr < promo.startDate) return 'scheduled';
  if (promo.endDate && todayStr > promo.endDate) return 'expired';
  const nowTime = toLocalTimeStr(now);
  if (
    promo.startTime &&
    (!promo.startDate || todayStr === promo.startDate) &&
    nowTime < promo.startTime
  ) {
    return 'scheduled';
  }
  if (
    promo.endTime &&
    (!promo.endDate || todayStr === promo.endDate) &&
    nowTime > promo.endTime
  ) {
    return 'expired';
  }
  return 'active';
}

export function isPromotionActiveForContext(
  promo: ProductPromotion,
  product: Pick<ProductItem, 'id' | 'categoryId'>,
  merchantId: string,
  branchId: string,
  now: Date = new Date(),
): boolean {
  if (getPromotionStatus(promo, now) !== 'active') return false;
  if (promo.merchantId !== 'all' && promo.merchantId !== merchantId) {
    return false;
  }
  if (
    promo.merchantId !== 'all' &&
    promo.branchId !== 'all' &&
    branchId !== '' &&
    promo.branchId !== branchId
  ) {
    return false;
  }
  if (promo.targetType === 'products') {
    return promo.targetProductIds.includes(product.id);
  }
  if (promo.targetType === 'categories') {
    return promo.targetCategoryIds.includes(product.categoryId);
  }
  return true;
}

export function resolveProductPromoPrice(
  product: Pick<ProductItem, 'id' | 'categoryId' | 'price'>,
  promotions: ReadonlyArray<ProductPromotion>,
  merchantId: string,
  branchId: string,
  now: Date = new Date(),
): {
  originalPrice: number;
  finalPrice: number;
  discountAmount: number;
  appliedPromo: ProductPromotion | null;
} {
  const originalPrice = Math.max(0, product.price);
  let bestFinal = originalPrice;
  let bestPromo: ProductPromotion | null = null;

  for (const promo of promotions) {
    if (!isPromotionActiveForContext(promo, product, merchantId, branchId, now)) {
      continue;
    }
    const rawDiscount =
      promo.discountType === 'percent'
        ? Math.round((originalPrice * Math.min(100, Math.max(0, promo.discountValue))) / 100)
        : Math.max(0, promo.discountValue);
    const candidatePrice = Math.max(0, originalPrice - rawDiscount);
    if (candidatePrice < bestFinal) {
      bestFinal = candidatePrice;
      bestPromo = promo;
    }
  }

  return {
    originalPrice,
    finalPrice: bestFinal,
    discountAmount: Math.max(0, originalPrice - bestFinal),
    appliedPromo: bestPromo,
  };
}

export interface RecipeIngredient {
  id: string;
  ingredientProductId: string;
  qty: number;
  unit: ProductMeasurementUnit;
}

export interface ProductRecipe {
  id: string;
  targetProductId: string;
  name: string;
  yieldQty: number;
  ingredients: RecipeIngredient[];
  notes: string;
  autoDeductStock: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export function calculateRecipeIngredientCost(
  ingredient: RecipeIngredient,
  productMap: Map<string, ProductItem>,
): number {
  const source = productMap.get(ingredient.ingredientProductId);
  if (!source || source.price <= 0 || ingredient.qty <= 0) return 0;
  const sourceUnit = source.unitType ?? 'pcs';
  const convertedQty = convertMeasurementUnit(
    ingredient.qty,
    ingredient.unit,
    sourceUnit,
  );
  return Math.round(convertedQty * source.price);
}

export function calculateRecipeTotalCost(
  recipe: ProductRecipe,
  productMap: Map<string, ProductItem>,
): {totalCost: number; costPerPortion: number} {
  const totalCost = recipe.ingredients.reduce(
    (sum, item) => sum + calculateRecipeIngredientCost(item, productMap),
    0,
  );
  const safeYield = Math.max(1, recipe.yieldQty || 1);
  return {
    totalCost,
    costPerPortion: Math.round(totalCost / safeYield),
  };
}

export type ReceiptPaperWidth = '58mm' | '80mm';
export type ThermalConnectionType = 'system' | 'bluetooth' | 'usb-serial';
export type SerialBaudRateOption = 9600 | 19200 | 38400 | 115200;

export interface ReceiptSettings {
  connectionType: ThermalConnectionType;
  printerName: string;
  serialBaudRate: SerialBaudRateOption;
  autoCutPaper: boolean;
  openCashDrawer: boolean;
  paperWidth: ReceiptPaperWidth;
  showLogo: boolean;
  headerTitle: string;
  headerSubtitle: string;
  showAddress: boolean;
  showCashierName: boolean;
  showBranchName: boolean;
  showOrderNumber: boolean;
  showDateTime: boolean;
  showItemUnitPrice: boolean;
  showPromoDiscount: boolean;
  showTaxLine: boolean;
  taxLabel: string;
  taxPercent: number;
  showServiceCharge: boolean;
  serviceChargePercent: number;
  showPaymentDetails: boolean;
  footerMessage: string;
  secondaryFooterNote: string;
  autoPrintOnCheckout: boolean;
  enableCopies: boolean;
  copies: number;
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  connectionType: 'system',
  printerName: '',
  serialBaudRate: 9600,
  autoCutPaper: true,
  openCashDrawer: false,
  paperWidth: '80mm',
  showLogo: true,
  headerTitle: '',
  headerSubtitle: 'Struk Penjualan Resmi',
  showAddress: true,
  showCashierName: true,
  showBranchName: true,
  showOrderNumber: true,
  showDateTime: true,
  showItemUnitPrice: true,
  showPromoDiscount: true,
  showTaxLine: false,
  taxLabel: 'Pajak (PPN)',
  taxPercent: 11,
  showServiceCharge: false,
  serviceChargePercent: 5,
  showPaymentDetails: true,
  footerMessage: 'Terima kasih atas kunjungan Anda!',
  secondaryFooterNote:
    'Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan.',
  autoPrintOnCheckout: false,
  enableCopies: true,
  copies: 1,
};

export interface EposBackupData {
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  payLaterOrders: PayLaterOrder[];
  homeProductOrder: string[];
  pdfSettings: PdfExportSettings;
  userProfile: UserProfile;
  themeSettings: ThemeSettings;
  staffList: StaffMember[];
  activeStaffId: string;
  merchants?: MerchantAccount[];
  activeMerchantId?: string;
  activeBranchId?: string;
  rolePermissions?: RolePermissionsMap;
  promotions?: ProductPromotion[];
  recipes?: ProductRecipe[];
  receiptSettings?: ReceiptSettings;
}

export interface EposBackupFile {
  app: 'E-POS';
  version: number;
  exportedAt: string;
  data: EposBackupData;
}

export interface GroupedTransactionItem {
  transaction: ProductTransaction;
  productName: string;
  categoryId: string;
  unitPrice: number;
  lineTotal: number;
}

export interface GroupedTransaction {
  groupKey: string;
  refCode: string;
  type: TransactionType;
  date: string;
  note: string;
  items: GroupedTransactionItem[];
  totalQty: number;
  totalAmount: number;
}

export function groupTransactionsByRef(
  transactions: ProductTransaction[],
  productMap: Map<string, ProductItem>,
): GroupedTransaction[] {
  const groups = new Map<string, GroupedTransaction>();

  for (const trx of transactions) {
    const key = `${trx.refCode || trx.id}__${trx.type}`;
    const prod = productMap.get(trx.productId);
    const unitPrice = prod?.price ?? 0;
    const lineTotal = unitPrice * trx.qty;
    const itemEntry: GroupedTransactionItem = {
      transaction: trx,
      productName: prod?.name ?? 'Produk Dihapus',
      categoryId: prod?.categoryId ?? '',
      unitPrice,
      lineTotal,
    };

    const existing = groups.get(key);
    if (existing) {
      existing.items.push(itemEntry);
      existing.totalQty += trx.qty;
      existing.totalAmount += lineTotal;
      if (new Date(trx.date).getTime() > new Date(existing.date).getTime()) {
        existing.date = trx.date;
      }
    } else {
      groups.set(key, {
        groupKey: key,
        refCode: trx.refCode || trx.id.slice(0, 8).toUpperCase(),
        type: trx.type,
        date: trx.date,
        note: trx.note,
        items: [itemEntry],
        totalQty: trx.qty,
        totalAmount: lineTotal,
      });
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
}

export const CATEGORIES_STORAGE_KEY = 'epos_master_categories';
export const PRODUCTS_STORAGE_KEY = 'epos_master_products';
export const TRANSACTIONS_STORAGE_KEY = 'epos_product_transactions';
export const PAY_LATER_STORAGE_KEY = 'epos_pay_later_orders';
export const HOME_PRODUCT_ORDER_KEY = 'epos_home_product_order';
export const PDF_SETTINGS_STORAGE_KEY = 'epos_pdf_export_settings';
export const USER_PROFILE_STORAGE_KEY = 'epos_user_profile';
export const THEME_SETTINGS_STORAGE_KEY = 'epos_theme_settings';
const THEME_SYSTEM_DEFAULT_MIGRATED_KEY = 'epos_theme_system_default_v1';
export const STAFF_LIST_STORAGE_KEY = 'epos_staff_list';
export const ACTIVE_STAFF_ID_STORAGE_KEY = 'epos_active_staff_id';
export const MERCHANTS_STORAGE_KEY = 'epos_merchants_v1';
export const ACTIVE_MERCHANT_ID_STORAGE_KEY = 'epos_active_merchant_id_v1';
export const ACTIVE_BRANCH_ID_STORAGE_KEY = 'epos_active_branch_id_v1';
export const REMEMBERED_LOGIN_STORAGE_KEY = 'epos_remembered_login_v1';
export const ROLE_PERMISSIONS_STORAGE_KEY = 'epos_role_permissions_v1';
export const PROMOTIONS_STORAGE_KEY = 'epos_product_promotions_v1';
export const RECIPES_STORAGE_KEY = 'epos_product_recipes_v1';
export const RECEIPT_SETTINGS_STORAGE_KEY = 'epos_receipt_settings_v1';
export const DEFAULT_MERCHANT_ID = 'merchant-default-1';
export const DEFAULT_BRANCH_ID = 'branch-pusat-1';
export const LAST_BACKUP_AT_STORAGE_KEY = 'epos_last_backup_at';
const DUMMY_ADMIN_SEEDED_STORAGE_KEY = 'epos_dummy_admin_seeded';
export const SEED_FLAG_KEY = 'epos_master_seed_v2';
export const TRANSACTIONS_SEED_FLAG_KEY = 'epos_transactions_seed_v2';

export const CATEGORY_BADGE_PALETTE = [
  'bg-accent/15 text-accent-soft',
  'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
];

export const UNASSIGNED_BADGE_CLASS = 'bg-line/[0.08] text-ink-muted';

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    id: 'cat-minuman',
    name: 'Minuman',
    description: '',
    createdAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'cat-ice-cream',
    name: 'Ice Cream',
    description: '',
    createdAt: '2026-12-07T00:01:00.000Z',
  },
  {
    id: 'cat-snack',
    name: 'Snack',
    description: '',
    createdAt: '2026-12-07T00:02:00.000Z',
  },
  {
    id: 'cat-perlengkapan-badminton',
    name: 'Perlengkapan Badminton',
    description: '',
    createdAt: '2026-12-07T00:03:00.000Z',
  },
  {
    id: 'cat-soyjoy',
    name: 'Soyjoy',
    description: '',
    createdAt: '2026-12-07T00:04:00.000Z',
  },
  {
    id: 'cat-produk-enseval',
    name: 'Produk Enseval',
    description: '',
    createdAt: '2026-12-07T00:05:00.000Z',
  },
];

export const DEFAULT_PRODUCTS: ProductItem[] = [
  // Minuman (24)
  {
    id: 'prod-pocari-ion-500',
    name: 'Pocari Ion water 500ml',
    categoryId: 'cat-minuman',
    price: 12500,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:00:00.000Z',
  },
  {
    id: 'prod-pocari-sweat-500',
    name: 'Pocari Sweat 500ml',
    categoryId: 'cat-minuman',
    price: 12500,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:01:00.000Z',
  },
  {
    id: 'prod-pocari-sweat-900',
    name: 'Pocari Sweat 900ml',
    categoryId: 'cat-minuman',
    price: 18000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:02:00.000Z',
  },
  {
    id: 'prod-hydrococo-500',
    name: 'Hydrococo 500ml',
    categoryId: 'cat-minuman',
    price: 18000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:03:00.000Z',
  },
  {
    id: 'prod-hydrococo-vitad-250',
    name: 'Hydrococo Vita-D 250ml',
    categoryId: 'cat-minuman',
    price: 15000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:04:00.000Z',
  },
  {
    id: 'prod-uc1000-orange-500',
    name: 'UC-1000 Orange Water 500ml',
    categoryId: 'cat-minuman',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:05:00.000Z',
  },
  {
    id: 'prod-uc1000-lemon-500',
    name: 'UC-1000 Lemon Water 500ml',
    categoryId: 'cat-minuman',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:06:00.000Z',
  },
  {
    id: 'prod-nipis-madu-330',
    name: 'Nipis Madu 330ml',
    categoryId: 'cat-minuman',
    price: 8000,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:07:00.000Z',
  },
  {
    id: 'prod-teh-pucuk-450',
    name: 'Teh Pucuk 450ml',
    categoryId: 'cat-minuman',
    price: 8000,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:08:00.000Z',
  },
  {
    id: 'prod-prima-1500',
    name: 'Prima 1,5 Liter',
    categoryId: 'cat-minuman',
    price: 10000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:09:00.000Z',
  },
  {
    id: 'prod-prima-600',
    name: 'Prima 600ml',
    categoryId: 'cat-minuman',
    price: 6000,
    stock: 30,
    isActive: true,
    createdAt: '2026-12-07T00:10:00.000Z',
  },
  {
    id: 'prod-yeos-cincau',
    name: "Ye'os Cincau",
    categoryId: 'cat-minuman',
    price: 13000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:11:00.000Z',
  },
  {
    id: 'prod-yeos-chrysanthemum',
    name: "Ye'os Chrysanthemum",
    categoryId: 'cat-minuman',
    price: 13000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:12:00.000Z',
  },
  {
    id: 'prod-yeos-sarang-burung',
    name: "Ye'os Sarang Burung",
    categoryId: 'cat-minuman',
    price: 13000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:13:00.000Z',
  },
  {
    id: 'prod-yeos-sari-kacang-kedelai',
    name: "Ye'os sari Kacang Kedelai",
    categoryId: 'cat-minuman',
    price: 13000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:14:00.000Z',
  },
  {
    id: 'prod-yeos-leci',
    name: "Ye'os leci",
    categoryId: 'cat-minuman',
    price: 13000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:15:00.000Z',
  },
  {
    id: 'prod-honeymon-330',
    name: 'Honeymon 330ml',
    categoryId: 'cat-minuman',
    price: 11000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:16:00.000Z',
  },
  {
    id: 'prod-honeyjus-200',
    name: 'Honeyjus 200ml',
    categoryId: 'cat-minuman',
    price: 10000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:17:00.000Z',
  },
  {
    id: 'prod-teh-botol-sosro',
    name: 'Teh Botol Sosro',
    categoryId: 'cat-minuman',
    price: 9000,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:18:00.000Z',
  },
  {
    id: 'prod-natsbee-lemon-450',
    name: 'Natsbee Honey Lemon 450ml',
    categoryId: 'cat-minuman',
    price: 12000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:19:00.000Z',
  },
  {
    id: 'prod-nastbee-orange-350',
    name: 'Nastbee Honey Orange 350ml',
    categoryId: 'cat-minuman',
    price: 10000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:20:00.000Z',
  },
  {
    id: 'prod-chi-forest-lychee',
    name: 'Chi Forest Lychee',
    categoryId: 'cat-minuman',
    price: 15000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:21:00.000Z',
  },
  {
    id: 'prod-chi-forest-grape',
    name: 'Chi forest Grape',
    categoryId: 'cat-minuman',
    price: 15000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:22:00.000Z',
  },
  {
    id: 'prod-chi-forest-white-peach',
    name: 'Chi forest White Peach',
    categoryId: 'cat-minuman',
    price: 15000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:23:00.000Z',
  },

  // Ice Cream (13)
  {
    id: 'prod-paddlepop-trico',
    name: 'Paddlepop trico',
    categoryId: 'cat-ice-cream',
    price: 7000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:24:00.000Z',
  },
  {
    id: 'prod-paddlepop-chocomagma',
    name: 'Paddlepop chocomagma',
    categoryId: 'cat-ice-cream',
    price: 7000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:25:00.000Z',
  },
  {
    id: 'prod-walls-twister',
    name: "Wall's Twister",
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:26:00.000Z',
  },
  {
    id: 'prod-walls-feast-chocolate',
    name: "Wall's Feast Chocolate",
    categoryId: 'cat-ice-cream',
    price: 10000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:27:00.000Z',
  },
  {
    id: 'prod-walls-feast-vanilla',
    name: "Wall's Feast Vanilla",
    categoryId: 'cat-ice-cream',
    price: 10000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:28:00.000Z',
  },
  {
    id: 'prod-populaire-chocolate',
    name: 'Populaire Chocolate',
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:29:00.000Z',
  },
  {
    id: 'prod-walls-happy-berry',
    name: "Wall's happy berry",
    categoryId: 'cat-ice-cream',
    price: 6000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:30:00.000Z',
  },
  {
    id: 'prod-paddlepop-jelly-strawberry',
    name: 'Paddlepop Jelly Strawberry',
    categoryId: 'cat-ice-cream',
    price: 7000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:31:00.000Z',
  },
  {
    id: 'prod-cornetto-choco-brownie',
    name: 'Cornetto choco Brownie',
    categoryId: 'cat-ice-cream',
    price: 13000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:32:00.000Z',
  },
  {
    id: 'prod-paddlepop-fruity-tower',
    name: 'Paddlepop Fruity Tower',
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:33:00.000Z',
  },
  {
    id: 'prod-populaire-strawberry',
    name: 'Populaire Strawberry',
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:34:00.000Z',
  },
  {
    id: 'prod-walls-solero-jelly-peach',
    name: "Wall's Solero Jelly Peach",
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:35:00.000Z',
  },
  {
    id: 'prod-walls-solero-jelly-grape',
    name: "Wall's Solero Jelly Grape",
    categoryId: 'cat-ice-cream',
    price: 9000,
    stock: 16,
    isActive: true,
    createdAt: '2026-12-07T00:36:00.000Z',
  },

  // Snack (5)
  {
    id: 'prod-fitbar-choco',
    name: 'Fitbar Choco Delight',
    categoryId: 'cat-snack',
    price: 9000,
    stock: 30,
    isActive: true,
    createdAt: '2026-12-07T00:37:00.000Z',
  },
  {
    id: 'prod-fitbar-fruits',
    name: 'Fitbar Fruits Delight',
    categoryId: 'cat-snack',
    price: 9000,
    stock: 30,
    isActive: true,
    createdAt: '2026-12-07T00:38:00.000Z',
  },
  {
    id: 'prod-fitbar-tiramisu',
    name: 'Fitbar tiramisu delight',
    categoryId: 'cat-snack',
    price: 9000,
    stock: 30,
    isActive: true,
    createdAt: '2026-12-07T00:39:00.000Z',
  },
  {
    id: 'prod-pocky-cokelat',
    name: 'Pocky Cokelat',
    categoryId: 'cat-snack',
    price: 10000,
    stock: 25,
    isActive: true,
    createdAt: '2026-12-07T00:40:00.000Z',
  },
  {
    id: 'prod-pocky-strawberry',
    name: 'Pocky strawberry',
    categoryId: 'cat-snack',
    price: 10000,
    stock: 25,
    isActive: true,
    createdAt: '2026-12-07T00:41:00.000Z',
  },

  // Perlengkapan Badminton (9)
  {
    id: 'prod-shuttlecock-sg-play',
    name: 'Shuttlecock SG Play',
    categoryId: 'cat-perlengkapan-badminton',
    price: 110000,
    stock: 12,
    isActive: true,
    createdAt: '2026-12-07T00:42:00.000Z',
  },
  {
    id: 'prod-shuttlecock-sg-power',
    name: 'Shuttlecock SG Power',
    categoryId: 'cat-perlengkapan-badminton',
    price: 135000,
    stock: 10,
    isActive: true,
    createdAt: '2026-12-07T00:43:00.000Z',
  },
  {
    id: 'prod-shuttlecock-sg-gold',
    name: 'Shuttlecock SG Gold',
    categoryId: 'cat-perlengkapan-badminton',
    price: 150000,
    stock: 8,
    isActive: true,
    createdAt: '2026-12-07T00:44:00.000Z',
  },
  {
    id: 'prod-handgrip-sph-handuk',
    name: 'Handgrip SPH Handuk',
    categoryId: 'cat-perlengkapan-badminton',
    price: 16000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:45:00.000Z',
  },
  {
    id: 'prod-handgrip-smash-power-karet',
    name: 'Handgrip Smash Power Karet',
    categoryId: 'cat-perlengkapan-badminton',
    price: 20000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:46:00.000Z',
  },
  {
    id: 'prod-kaos-kaki-tru3d',
    name: 'Kaos Kaki Tru3D',
    categoryId: 'cat-perlengkapan-badminton',
    price: 25000,
    stock: 15,
    isActive: true,
    createdAt: '2026-12-07T00:47:00.000Z',
  },
  {
    id: 'prod-handgrip-dracaena-karet',
    name: 'Handgrip Dracaena Karet',
    categoryId: 'cat-perlengkapan-badminton',
    price: 15000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:48:00.000Z',
  },
  {
    id: 'prod-handgrip-eco-karet',
    name: 'Handgrip ECO Karet',
    categoryId: 'cat-perlengkapan-badminton',
    price: 11000,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T00:49:00.000Z',
  },
  {
    id: 'prod-handgrip-agnesis-handuk',
    name: 'Handgrip Agnesis Handuk',
    categoryId: 'cat-perlengkapan-badminton',
    price: 20000,
    stock: 18,
    isActive: true,
    createdAt: '2026-12-07T00:50:00.000Z',
  },

  // Soyjoy (9)
  {
    id: 'prod-soyjoy-almond-chocolate',
    name: 'Soyjoy Almond Chocolate',
    categoryId: 'cat-soyjoy',
    price: 13000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:51:00.000Z',
  },
  {
    id: 'prod-soyjoy-strawberry',
    name: 'Soyjoy strawberry',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:52:00.000Z',
  },
  {
    id: 'prod-soyjoy-raisin-almond',
    name: 'Soyjoy raisin almond',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:53:00.000Z',
  },
  {
    id: 'prod-soyjoy-open-sesame',
    name: 'Soyjoy open sesame',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:54:00.000Z',
  },
  {
    id: 'prod-soyjoy-kurma-nastar',
    name: 'Soyjoy kurma nastar',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:55:00.000Z',
  },
  {
    id: 'prod-soyjoy-tropical-cranberries',
    name: 'Soyjoy tropical Cranberries',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:56:00.000Z',
  },
  {
    id: 'prod-soyjoy-lekker-nuts',
    name: 'Soyjoy lekker nuts',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:57:00.000Z',
  },
  {
    id: 'prod-soyjoy-mochachoco',
    name: 'Soyjoy Mochachoco',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:58:00.000Z',
  },
  {
    id: 'prod-soyjoy-danish-cheese',
    name: 'Soyjoy Danish Cheese',
    categoryId: 'cat-soyjoy',
    price: 12000,
    stock: 20,
    isActive: true,
    createdAt: '2026-12-07T00:59:00.000Z',
  },

  // Produk Enseval (1)
  {
    id: 'prod-extrajoss-250',
    name: 'ExtraJoss 250ml',
    categoryId: 'cat-produk-enseval',
    price: 13000,
    stock: 24,
    isActive: true,
    createdAt: '2026-12-07T01:00:00.000Z',
  },
];

const CAT_DESC_CLEARED_KEY = 'epos_cat_desc_cleared_v1';

function loadInitialMasterData(): {
  categories: CategoryItem[];
  products: ProductItem[];
} {
  try {
    const alreadySeeded = localStorage.getItem(SEED_FLAG_KEY) === '1';

    if (!alreadySeeded) {
      localStorage.setItem(SEED_FLAG_KEY, '1');
      localStorage.setItem(CAT_DESC_CLEARED_KEY, '1');
      localStorage.setItem(
        CATEGORIES_STORAGE_KEY,
        JSON.stringify(DEFAULT_CATEGORIES),
      );
      localStorage.setItem(
        PRODUCTS_STORAGE_KEY,
        JSON.stringify(DEFAULT_PRODUCTS),
      );
      return {categories: DEFAULT_CATEGORIES, products: DEFAULT_PRODUCTS};
    }

    const rawCats = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    const rawProds = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    const parsedCats: CategoryItem[] = rawCats ? JSON.parse(rawCats) : [];
    const parsedProds: ProductItem[] = rawProds ? JSON.parse(rawProds) : [];

    let categoriesList = Array.isArray(parsedCats) ? parsedCats : [];
    if (localStorage.getItem(CAT_DESC_CLEARED_KEY) !== '1') {
      categoriesList = categoriesList.map((cat) => ({...cat, description: ''}));
      localStorage.setItem(
        CATEGORIES_STORAGE_KEY,
        JSON.stringify(categoriesList),
      );
      localStorage.setItem(CAT_DESC_CLEARED_KEY, '1');
    }

    return {
      categories: categoriesList,
      products: Array.isArray(parsedProds) ? parsedProds : [],
    };
  } catch {
    return {categories: DEFAULT_CATEGORIES, products: DEFAULT_PRODUCTS};
  }
}

function buildSeedTransactionsForProducts(
  productList: ProductItem[],
): ProductTransaction[] {
  const baseTimestamp = Date.now();
  const entries: ProductTransaction[] = [];

  productList.forEach((product, idx) => {
    const inQty = Math.max(product.stock + 6, 12);
    const outQty = 2 + (idx % 4);
    const cancelQty = 1 + (idx % 2);

    const inDate = new Date(baseTimestamp - (idx * 3 + 24) * 3600000).toISOString();
    const outDate = new Date(baseTimestamp - (idx % 6) * 3600000).toISOString();
    const cancelDate = new Date(baseTimestamp - (idx * 2 + 8) * 3600000).toISOString();

    const inCode = generateInvoiceCode('masuk', inDate, entries);
    entries.push({
      id: `trx-${product.id}-in-1`,
      productId: product.id,
      type: 'masuk',
      qty: inQty,
      date: inDate,
      note: 'Restok gudang utama',
      refCode: inCode,
    });

    const outCode = generateInvoiceCode('keluar', outDate, entries);
    entries.push({
      id: `trx-${product.id}-out-1`,
      productId: product.id,
      type: 'keluar',
      qty: outQty,
      date: outDate,
      note: 'Penjualan kasir',
      refCode: outCode,
    });

    const cancelCode = generateInvoiceCode('batal', cancelDate, entries);
    entries.push({
      id: `trx-${product.id}-cancel-1`,
      productId: product.id,
      type: 'batal',
      qty: cancelQty,
      date: cancelDate,
      note: 'Pembatalan transaksi pelanggan',
      refCode: cancelCode,
      previousType: 'keluar',
      originalRefCode: outCode,
    });
  });

  return entries;
}

function normalizeLegacyRefCodes(
  list: ProductTransaction[],
): {items: ProductTransaction[]; changed: boolean} {
  let changed = false;
  const usedCodes: Array<{refCode: string}> = list
    .filter((t) => INVOICE_FORMAT_REGEX.test(t.refCode || ''))
    .map((t) => ({refCode: t.refCode}));
  const groupCodeMap = new Map<string, string>();

  const items = list.map((trx) => {
    if (INVOICE_FORMAT_REGEX.test(trx.refCode || '')) {
      return trx;
    }
    changed = true;
    const key = `${trx.refCode || trx.id}__${trx.type}`;
    let nextCode = groupCodeMap.get(key);
    if (!nextCode) {
      nextCode = generateInvoiceCode(trx.type, trx.date, usedCodes);
      groupCodeMap.set(key, nextCode);
      usedCodes.push({refCode: nextCode});
    }
    return {
      ...trx,
      refCode: nextCode,
    };
  });

  return {items, changed};
}

function loadInitialTransactions(
  productList: ProductItem[],
): ProductTransaction[] {
  try {
    const alreadySeeded =
      localStorage.getItem(TRANSACTIONS_SEED_FLAG_KEY) === '1';

    if (!alreadySeeded) {
      const seeded = buildSeedTransactionsForProducts(productList);
      localStorage.setItem(TRANSACTIONS_SEED_FLAG_KEY, '1');
      localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }

    const raw = localStorage.getItem(TRANSACTIONS_STORAGE_KEY);
    const parsed: ProductTransaction[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const {items, changed} = normalizeLegacyRefCodes(parsed);
    if (changed) {
      localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(items));
    }
    return items;
  } catch {
    return buildSeedTransactionsForProducts(productList);
  }
}

function loadInitialPayLaterOrders(): PayLaterOrder[] {
  try {
    const raw = localStorage.getItem(PAY_LATER_STORAGE_KEY);
    const parsed: PayLaterOrder[] = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInitialHomeProductOrder(): string[] {
  try {
    const raw = localStorage.getItem(HOME_PRODUCT_ORDER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function normalizeTemplateList(
  list: unknown,
  legacySingle: UploadedReportTemplate | null | undefined,
  selectedId: string | null | undefined,
  prefix: 'weekly' | 'monthly',
): {
  templates: UploadedReportTemplate[];
  selectedId: string | null;
  active: UploadedReportTemplate | null;
} {
  let templates: UploadedReportTemplate[] = Array.isArray(list)
    ? list
        .filter((item): item is UploadedReportTemplate =>
          Boolean(item && typeof item === 'object' && 'fileName' in item),
        )
        .map((item, idx) => ({
          ...item,
          id: item.id || `tpl-${prefix}-${idx + 1}`,
        }))
    : [];

  if (templates.length === 0 && legacySingle && legacySingle.fileName) {
    templates = [
      {
        ...legacySingle,
        id: legacySingle.id || `tpl-${prefix}-1`,
      },
    ];
  }

  if (selectedId === SYSTEM_TEMPLATE_ID || templates.length === 0) {
    return {
      templates,
      selectedId: SYSTEM_TEMPLATE_ID,
      active: null,
    };
  }

  const matched =
    selectedId && templates.some((t) => t.id === selectedId)
      ? templates.find((t) => t.id === selectedId) ?? null
      : templates[0] ?? null;

  return {
    templates,
    selectedId: matched?.id ?? SYSTEM_TEMPLATE_ID,
    active: matched,
  };
}

export function normalizePdfExportSettings(
  parsed: Partial<PdfExportSettings> | null | undefined,
): PdfExportSettings {
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_PDF_SETTINGS;
  }
  const weekly = normalizeTemplateList(
    parsed.weeklyTemplates,
    parsed.weeklyTemplate,
    parsed.selectedWeeklyTemplateId,
    'weekly',
  );
  const monthly = normalizeTemplateList(
    parsed.monthlyTemplates,
    parsed.monthlyTemplate,
    parsed.selectedMonthlyTemplateId,
    'monthly',
  );

  const rawRoleSigs =
    parsed.roleSignatures && typeof parsed.roleSignatures === 'object'
      ? parsed.roleSignatures
      : ({} as Partial<PdfExportSettings['roleSignatures']>);

  const normalizeRoleSig = (
    base: RoleSignatureConfig,
    incoming?: Partial<RoleSignatureConfig>,
  ): RoleSignatureConfig => {
    const merged = {...base, ...(incoming ?? {})};
    return {
      ...merged,
      cityOrLocation:
        typeof incoming?.cityOrLocation === 'string'
          ? incoming.cityOrLocation
          : (base.cityOrLocation ?? ''),
      showTitle:
        incoming?.showTitle !== undefined ? Boolean(incoming.showTitle) : true,
      nameSource:
        incoming?.nameSource === 'custom' || incoming?.nameSource === 'account'
          ? incoming.nameSource
          : incoming?.signatoryName?.trim()
            ? 'custom'
            : 'account',
    };
  };

  const roleSignatures: PdfExportSettings['roleSignatures'] = {
    owner: normalizeRoleSig(DEFAULT_ROLE_SIGNATURES.owner, rawRoleSigs.owner),
    manager: normalizeRoleSig(DEFAULT_ROLE_SIGNATURES.manager, rawRoleSigs.manager),
    admin: normalizeRoleSig(DEFAULT_ROLE_SIGNATURES.admin, rawRoleSigs.admin),
    kasir: normalizeRoleSig(DEFAULT_ROLE_SIGNATURES.kasir, rawRoleSigs.kasir),
  };

  const rawAccountSigs =
    parsed.accountSignatures && typeof parsed.accountSignatures === 'object'
      ? parsed.accountSignatures
      : {};
  const accountSignatures: Record<string, RoleSignatureConfig> = {};
  for (const [accId, sigCfg] of Object.entries(rawAccountSigs)) {
    if (!sigCfg || typeof sigCfg !== 'object') continue;
    accountSignatures[accId] = normalizeRoleSig(
      DEFAULT_ROLE_SIGNATURES.owner,
      sigCfg,
    );
  }

  const rawCategoryConfigs =
    parsed.categoryConfigs && typeof parsed.categoryConfigs === 'object'
      ? parsed.categoryConfigs
      : {};
  const categoryConfigs: Record<string, CategoryReportOverride> = {};
  for (const [catId, cfg] of Object.entries(rawCategoryConfigs)) {
    if (!cfg || typeof cfg !== 'object') continue;
    const catWeekly = normalizeTemplateList(
      cfg.weeklyTemplates,
      cfg.weeklyTemplate,
      cfg.selectedWeeklyTemplateId,
      'weekly',
    );
    const catMonthly = normalizeTemplateList(
      cfg.monthlyTemplates,
      cfg.monthlyTemplate,
      cfg.selectedMonthlyTemplateId,
      'monthly',
    );
    categoryConfigs[catId] = {
      ...cfg,
      mode:
        cfg.mode === 'inherit' || cfg.mode === 'custom' ? cfg.mode : 'default',
      weeklyTemplates: catWeekly.templates,
      selectedWeeklyTemplateId: catWeekly.selectedId,
      weeklyTemplate: catWeekly.active,
      monthlyTemplates: catMonthly.templates,
      selectedMonthlyTemplateId: catMonthly.selectedId,
      monthlyTemplate: catMonthly.active,
    };
  }

  return {
    ...DEFAULT_PDF_SETTINGS,
    ...parsed,
    exportFileName:
      typeof parsed.exportFileName === 'string' ? parsed.exportFileName : '',
    showSignature: true,
    showFooter:
      parsed.showFooter !== undefined ? Boolean(parsed.showFooter) : true,
    roleSignatures,
    accountSignatures,
    categoryConfigs,
    weeklyTemplates: weekly.templates,
    selectedWeeklyTemplateId: weekly.selectedId,
    weeklyTemplate: weekly.active,
    monthlyTemplates: monthly.templates,
    selectedMonthlyTemplateId: monthly.selectedId,
    monthlyTemplate: monthly.active,
  };
}

export interface ExportFileNameTokens {
  jenis: string;
  periode: string;
  tanggal: string;
  toko: string;
  kategori: string;
}

function sanitizeExportFileSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[-.\s]+|[-.\s]+$/g, '');
}

export function resolveExportFileName(
  pattern: string | undefined,
  fallbackBase: string,
  extension: 'pdf' | 'csv',
  tokens: ExportFileNameTokens,
): string {
  const rawPattern = (pattern ?? '').trim();
  if (!rawPattern) {
    return `${fallbackBase}.${extension}`;
  }
  const replaced = rawPattern
    .replace(/\{jenis\}/gi, tokens.jenis)
    .replace(/\{periode\}/gi, tokens.periode)
    .replace(/\{tanggal\}/gi, tokens.tanggal)
    .replace(/\{toko\}/gi, tokens.toko || 'E-POS')
    .replace(/\{kategori\}/gi, tokens.kategori || 'Semua Kategori');
  const withoutExt = replaced.replace(/\.(pdf|csv|xlsx?)$/i, '');
  const sanitized = sanitizeExportFileSegment(withoutExt);
  return `${sanitized || fallbackBase}.${extension}`;
}

export interface EffectiveReportConfig {
  template: UploadedReportTemplate | null;
  paperSize: PaperSize;
  orientation: PdfOrientation;
  margin: PdfMarginSize;
  title: string;
  subtitle: string;
  tableStyle: TemplateTableStyle;
  appliedMode: CategoryInheritanceMode;
  appliedCategoryId: string | null;
}

export function resolveEffectiveReportConfig(
  settings: PdfExportSettings,
  categoryId: string,
  periodMode: 'harian' | 'mingguan' | 'bulanan',
): EffectiveReportConfig {
  const defaultTemplate =
    periodMode === 'harian'
      ? null
      : periodMode === 'mingguan'
        ? settings.selectedWeeklyTemplateId === SYSTEM_TEMPLATE_ID
          ? null
          : (settings.weeklyTemplates?.find(
              (t) => t.id === settings.selectedWeeklyTemplateId,
            ) ?? settings.weeklyTemplate)
        : settings.selectedMonthlyTemplateId === SYSTEM_TEMPLATE_ID
          ? null
          : (settings.monthlyTemplates?.find(
              (t) => t.id === settings.selectedMonthlyTemplateId,
            ) ?? settings.monthlyTemplate);

  let resolvedCategoryId: string | null = null;
  let customOverride: CategoryReportOverride | null = null;
  let appliedMode: CategoryInheritanceMode = 'default';

  if (categoryId && settings.categoryConfigs?.[categoryId]) {
    const visited = new Set<string>();
    let cursorId: string | undefined = categoryId;
    while (cursorId && !visited.has(cursorId)) {
      visited.add(cursorId);
      const cfg: CategoryReportOverride | undefined =
        settings.categoryConfigs[cursorId];
      if (!cfg || cfg.mode === 'default') {
        break;
      }
      if (cfg.mode === 'custom') {
        customOverride = cfg;
        resolvedCategoryId = cursorId;
        appliedMode = cursorId === categoryId ? 'custom' : 'inherit';
        break;
      }
      if (cfg.mode === 'inherit') {
        appliedMode = 'inherit';
        resolvedCategoryId = cfg.inheritFromCategoryId ?? null;
        cursorId = cfg.inheritFromCategoryId;
        continue;
      }
      break;
    }
  }

  const template =
    periodMode === 'harian'
      ? null
      : customOverride?.useCustomTemplates
        ? periodMode === 'mingguan'
          ? customOverride.selectedWeeklyTemplateId === SYSTEM_TEMPLATE_ID
            ? null
            : (customOverride.weeklyTemplates?.find(
                (t) => t.id === customOverride.selectedWeeklyTemplateId,
              ) ?? customOverride.weeklyTemplate ?? null)
          : customOverride.selectedMonthlyTemplateId === SYSTEM_TEMPLATE_ID
            ? null
            : (customOverride.monthlyTemplates?.find(
                (t) => t.id === customOverride.selectedMonthlyTemplateId,
              ) ?? customOverride.monthlyTemplate ?? null)
        : defaultTemplate;

  const paperSource = customOverride?.paperSizeSource ?? settings.paperSizeSource;
  const manualPaper = customOverride?.defaultPaperSize ?? settings.defaultPaperSize;
  const paperSize =
    paperSource === 'file' && template?.detectedPaperSize
      ? template.detectedPaperSize
      : manualPaper;

  const orientationSource =
    customOverride?.orientationSource ?? settings.orientationSource;
  const manualOrientation = customOverride?.orientation ?? settings.orientation;
  const orientation =
    orientationSource === 'file'
      ? (template?.detectedOrientation ?? 'landscape')
      : manualOrientation;

  const marginSource = customOverride?.marginSource ?? settings.marginSource;
  const manualMargin = customOverride?.margin ?? settings.margin;
  const margin =
    marginSource === 'file'
      ? (template?.detectedMargin ?? 'narrow')
      : manualMargin;

  const titleSource = customOverride?.titleSource ?? settings.titleSource;
  const manualTitle =
    (customOverride?.headerTitle !== undefined
      ? customOverride.headerTitle
      : settings.headerTitle) || 'Laporan Penjualan';
  const title =
    titleSource === 'file' && template?.detectedTitle
      ? template.detectedTitle
      : manualTitle;

  const subtitleSource = customOverride?.subtitleSource ?? settings.subtitleSource;
  const manualSubtitle =
    customOverride?.headerSubtitle !== undefined
      ? customOverride.headerSubtitle
      : settings.headerSubtitle;
  const subtitle =
    subtitleSource === 'file' && template?.detectedSubtitle
      ? template.detectedSubtitle
      : manualSubtitle;

  const tableStyle =
    customOverride?.tableStyle ??
    template?.detectedTableStyle ??
    settings.tableStyle;

  return {
    template,
    paperSize,
    orientation,
    margin,
    title,
    subtitle,
    tableStyle,
    appliedMode,
    appliedCategoryId: resolvedCategoryId,
  };
}

function loadInitialPdfSettings(): PdfExportSettings {
  try {
    const raw = localStorage.getItem(PDF_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_PDF_SETTINGS;
    return normalizePdfExportSettings(JSON.parse(raw) as Partial<PdfExportSettings>);
  } catch {
    return DEFAULT_PDF_SETTINGS;
  }
}

function loadInitialUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...DEFAULT_USER_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

function normalizeThemeSettings(
  parsed: Partial<ThemeSettings> | null | undefined,
): ThemeSettings {
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_THEME_SETTINGS;
  }
  const validSurface = SURFACE_THEME_OPTIONS.some((s) => s.id === parsed.surface)
    ? parsed.surface!
    : DEFAULT_THEME_SETTINGS.surface;
  const validAccent =
    parsed.accent === 'custom' ||
    ACCENT_THEME_OPTIONS.some((a) => a.id === parsed.accent)
      ? parsed.accent!
      : DEFAULT_THEME_SETTINGS.accent;
  const customAccentHex =
    normalizeHex(parsed.customAccentHex ?? '') ?? DEFAULT_CUSTOM_ACCENT_HEX;
  const customAccentPresets = Array.isArray(parsed.customAccentPresets)
    ? parsed.customAccentPresets
        .map((hex) => normalizeHex(String(hex)))
        .filter((hex): hex is string => Boolean(hex))
        .slice(0, 8)
    : DEFAULT_CUSTOM_ACCENT_PRESETS;

  return {
    surface: validSurface,
    accent: validAccent,
    customAccentHex,
    customAccentPresets:
      customAccentPresets.length > 0
        ? customAccentPresets
        : DEFAULT_CUSTOM_ACCENT_PRESETS,
  };
}

function loadInitialThemeSettings(): ThemeSettings {
  try {
    const raw = localStorage.getItem(THEME_SETTINGS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(THEME_SYSTEM_DEFAULT_MIGRATED_KEY, '1');
      return DEFAULT_THEME_SETTINGS;
    }
    const normalized = normalizeThemeSettings(
      JSON.parse(raw) as Partial<ThemeSettings>,
    );
    const alreadyMigrated = localStorage.getItem(
      THEME_SYSTEM_DEFAULT_MIGRATED_KEY,
    );
    if (!alreadyMigrated) {
      localStorage.setItem(THEME_SYSTEM_DEFAULT_MIGRATED_KEY, '1');
      if (normalized.surface === 'amoled') {
        return {...normalized, surface: 'system'};
      }
    }
    return normalized;
  } catch {
    return DEFAULT_THEME_SETTINGS;
  }
}

export function generateMerchantCode(
  name: string,
  existing: ReadonlyArray<MerchantAccount> = [],
): string {
  const letters = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
    .padEnd(3, 'X');
  let seq = existing.length + 1;
  let candidate = `MRC-${letters}${String(seq).padStart(2, '0')}`;
  const used = new Set(existing.map((m) => m.code.toUpperCase()));
  while (used.has(candidate)) {
    seq += 1;
    candidate = `MRC-${letters}${String(seq).padStart(2, '0')}`;
  }
  return candidate;
}

function createDefaultMerchant(storeName?: string): MerchantAccount {
  const cleanedName = storeName?.trim() || 'Champions Badminton Hall';
  return {
    id: DEFAULT_MERCHANT_ID,
    name: cleanedName,
    code: 'MRC-CBH01',
    isActive: true,
    branches: [
      {
        id: DEFAULT_BRANCH_ID,
        name: 'Cabang Pusat',
        isActive: true,
        createdAt: '2026-12-07T00:00:00.000Z',
      },
    ],
    createdAt: '2026-12-07T00:00:00.000Z',
  };
}

function normalizeMerchants(
  rawList: unknown,
  fallbackStoreName?: string,
): MerchantAccount[] {
  const parsed: MerchantAccount[] = Array.isArray(rawList)
    ? rawList
        .filter((item): item is Partial<MerchantAccount> =>
          Boolean(item && typeof item === 'object' && 'name' in item),
        )
        .map((item, idx) => {
          const rawBranches: unknown[] = Array.isArray(item.branches)
            ? item.branches
            : [];
          const branches: MerchantBranch[] = rawBranches
            .filter((b): b is Partial<MerchantBranch> =>
              Boolean(b && typeof b === 'object' && 'name' in b),
            )
            .map((b, bIdx) => ({
              id:
                typeof b.id === 'string' && b.id.trim()
                  ? b.id
                  : `branch-${idx + 1}-${bIdx + 1}`,
              name:
                typeof b.name === 'string' && b.name.trim()
                  ? b.name.trim()
                  : `Cabang ${bIdx + 1}`,
              address: typeof b.address === 'string' ? b.address : undefined,
              isActive: b.isActive !== false,
              disabledProductIds: Array.isArray(b.disabledProductIds)
                ? b.disabledProductIds.filter(
                    (pid): pid is string => typeof pid === 'string',
                  )
                : [],
              createdAt:
                typeof b.createdAt === 'string'
                  ? b.createdAt
                  : new Date().toISOString(),
            }));

          const merchantName =
            typeof item.name === 'string' && item.name.trim()
              ? item.name.trim()
              : `Merchant ${idx + 1}`;
          return {
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id
                : `merchant-${idx + 1}`,
            name: merchantName,
            code:
              typeof item.code === 'string' && item.code.trim()
                ? item.code.trim().toUpperCase()
                : `MRC-${String(idx + 1).padStart(3, '0')}`,
            isActive: item.isActive !== false,
            disabledProductIds: Array.isArray(item.disabledProductIds)
              ? item.disabledProductIds.filter(
                  (pid): pid is string => typeof pid === 'string',
                )
              : [],
            branches:
              branches.length > 0
                ? branches
                : [
                    {
                      id: `branch-${idx + 1}-1`,
                      name: 'Cabang Pusat',
                      isActive: true,
                      disabledProductIds: [],
                      createdAt: new Date().toISOString(),
                    },
                  ],
            createdAt:
              typeof item.createdAt === 'string'
                ? item.createdAt
                : new Date().toISOString(),
          };
        })
    : [];

  if (parsed.length === 0) {
    return [createDefaultMerchant(fallbackStoreName)];
  }
  return parsed;
}

function normalizeRolePermissions(raw: unknown): RolePermissionsMap {
  const source =
    raw && typeof raw === 'object'
      ? (raw as Partial<Record<ManagedRole, Partial<RolePermissionSet>>>)
      : {};
  const normalizeRoleSet = (role: ManagedRole): RolePermissionSet => {
    const defaults = DEFAULT_ROLE_PERMISSIONS[role];
    const incoming = source[role];
    if (!incoming || typeof incoming !== 'object') return defaults;
    return {
      home: typeof incoming.home === 'boolean' ? incoming.home : defaults.home,
      masterData:
        typeof incoming.masterData === 'boolean'
          ? incoming.masterData
          : defaults.masterData,
      inventory:
        typeof incoming.inventory === 'boolean'
          ? incoming.inventory
          : defaults.inventory,
      report:
        typeof incoming.report === 'boolean' ? incoming.report : defaults.report,
      storeManagement:
        typeof incoming.storeManagement === 'boolean'
          ? incoming.storeManagement
          : defaults.storeManagement,
      productManagement:
        typeof incoming.productManagement === 'boolean'
          ? incoming.productManagement
          : defaults.productManagement,
      staffManagement:
        typeof incoming.staffManagement === 'boolean'
          ? incoming.staffManagement
          : defaults.staffManagement,
      templateReport:
        typeof incoming.templateReport === 'boolean'
          ? incoming.templateReport
          : defaults.templateReport,
      receiptSettings:
        typeof incoming.receiptSettings === 'boolean'
          ? incoming.receiptSettings
          : defaults.receiptSettings,
      notificationHook:
        typeof incoming.notificationHook === 'boolean'
          ? incoming.notificationHook
          : defaults.notificationHook,
      themes:
        typeof incoming.themes === 'boolean' ? incoming.themes : defaults.themes,
      backupRestore:
        typeof incoming.backupRestore === 'boolean'
          ? incoming.backupRestore
          : defaults.backupRestore,
    };
  };

  return {
    manager: normalizeRoleSet('manager'),
    admin: normalizeRoleSet('admin'),
    kasir: normalizeRoleSet('kasir'),
  };
}

function normalizePromotions(raw: unknown): ProductPromotion[] {
  if (!Array.isArray(raw)) return [];
  const validModes: PromotionScheduleMode[] = ['event', 'date-range'];
  const validDiscounts: PromotionDiscountType[] = ['percent', 'fixed'];
  const validTargets: PromotionTargetType[] = ['all', 'products', 'categories'];
  return raw
    .filter((item): item is Partial<ProductPromotion> =>
      Boolean(item && typeof item === 'object' && 'name' in item),
    )
    .map((item, idx) => ({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id
          : `promo-${idx + 1}`,
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : `Promo ${idx + 1}`,
      scheduleMode: validModes.includes(item.scheduleMode as PromotionScheduleMode)
        ? (item.scheduleMode as PromotionScheduleMode)
        : 'date-range',
      eventPresetId:
        typeof item.eventPresetId === 'string' ? item.eventPresetId : undefined,
      eventName: typeof item.eventName === 'string' ? item.eventName : undefined,
      startDate: typeof item.startDate === 'string' ? item.startDate : '',
      endDate: typeof item.endDate === 'string' ? item.endDate : '',
      startTime: typeof item.startTime === 'string' ? item.startTime : undefined,
      endTime: typeof item.endTime === 'string' ? item.endTime : undefined,
      discountType: validDiscounts.includes(
        item.discountType as PromotionDiscountType,
      )
        ? (item.discountType as PromotionDiscountType)
        : 'percent',
      discountValue:
        typeof item.discountValue === 'number' && Number.isFinite(item.discountValue)
          ? Math.max(0, item.discountValue)
          : 0,
      targetType: validTargets.includes(item.targetType as PromotionTargetType)
        ? (item.targetType as PromotionTargetType)
        : 'all',
      targetProductIds: Array.isArray(item.targetProductIds)
        ? item.targetProductIds.filter((id): id is string => typeof id === 'string')
        : [],
      targetCategoryIds: Array.isArray(item.targetCategoryIds)
        ? item.targetCategoryIds.filter((id): id is string => typeof id === 'string')
        : [],
      merchantId:
        typeof item.merchantId === 'string' && item.merchantId
          ? item.merchantId
          : 'all',
      branchId:
        typeof item.branchId === 'string' && item.branchId
          ? item.branchId
          : 'all',
      isActive: item.isActive !== false,
      createdAt:
        typeof item.createdAt === 'string'
          ? item.createdAt
          : new Date().toISOString(),
    }));
}

function loadInitialPromotions(): ProductPromotion[] {
  try {
    const raw = localStorage.getItem(PROMOTIONS_STORAGE_KEY);
    if (!raw) return [];
    return normalizePromotions(JSON.parse(raw));
  } catch {
    return [];
  }
}

function normalizeRecipes(raw: unknown): ProductRecipe[] {
  if (!Array.isArray(raw)) return [];
  const validUnits: ProductMeasurementUnit[] = ['pcs', 'gram', 'kg', 'ml', 'liter'];
  return raw
    .filter((item): item is Partial<ProductRecipe> =>
      Boolean(item && typeof item === 'object' && 'targetProductId' in item),
    )
    .map((item, idx) => ({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id
          : `recipe-${idx + 1}`,
      targetProductId:
        typeof item.targetProductId === 'string' ? item.targetProductId : '',
      name:
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : `Resep ${idx + 1}`,
      yieldQty:
        typeof item.yieldQty === 'number' && Number.isFinite(item.yieldQty)
          ? Math.max(1, item.yieldQty)
          : 1,
      ingredients: Array.isArray(item.ingredients)
        ? item.ingredients
            .filter((ing): ing is RecipeIngredient =>
              Boolean(ing && typeof ing === 'object' && 'ingredientProductId' in ing),
            )
            .map((ing, iIdx) => ({
              id:
                typeof ing.id === 'string' && ing.id.trim()
                  ? ing.id
                  : `ing-${idx + 1}-${iIdx + 1}`,
              ingredientProductId:
                typeof ing.ingredientProductId === 'string'
                  ? ing.ingredientProductId
                  : '',
              qty:
                typeof ing.qty === 'number' && Number.isFinite(ing.qty)
                  ? Math.max(0, ing.qty)
                  : 0,
              unit: validUnits.includes(ing.unit as ProductMeasurementUnit)
                ? (ing.unit as ProductMeasurementUnit)
                : 'gram',
            }))
        : [],
      notes: typeof item.notes === 'string' ? item.notes : '',
      autoDeductStock: Boolean(item.autoDeductStock),
      isActive: item.isActive !== false,
      createdAt:
        typeof item.createdAt === 'string'
          ? item.createdAt
          : new Date().toISOString(),
      updatedAt:
        typeof item.updatedAt === 'string'
          ? item.updatedAt
          : new Date().toISOString(),
    }));
}

function loadInitialRecipes(): ProductRecipe[] {
  try {
    const raw = localStorage.getItem(RECIPES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeRecipes(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function normalizeReceiptSettings(
  raw: Partial<ReceiptSettings> | null | undefined,
): ReceiptSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_RECEIPT_SETTINGS;
  const headerSubtitle =
    raw.headerSubtitle === 'Official Sales Receipt'
      ? DEFAULT_RECEIPT_SETTINGS.headerSubtitle
      : (raw.headerSubtitle ?? DEFAULT_RECEIPT_SETTINGS.headerSubtitle);
  const taxLabel =
    raw.taxLabel === 'Tax (PPN)'
      ? DEFAULT_RECEIPT_SETTINGS.taxLabel
      : (raw.taxLabel ?? DEFAULT_RECEIPT_SETTINGS.taxLabel);
  const footerMessage =
    raw.footerMessage === 'Thank you for your purchase!'
      ? DEFAULT_RECEIPT_SETTINGS.footerMessage
      : (raw.footerMessage ?? DEFAULT_RECEIPT_SETTINGS.footerMessage);
  const secondaryFooterNote =
    raw.secondaryFooterNote ===
    'Goods purchased cannot be returned unless defective.'
      ? DEFAULT_RECEIPT_SETTINGS.secondaryFooterNote
      : (raw.secondaryFooterNote ??
        DEFAULT_RECEIPT_SETTINGS.secondaryFooterNote);
  const validConnections: ThermalConnectionType[] = [
    'system',
    'bluetooth',
    'usb-serial',
  ];
  const validBaudRates: SerialBaudRateOption[] = [9600, 19200, 38400, 115200];
  return {
    ...DEFAULT_RECEIPT_SETTINGS,
    ...raw,
    connectionType: validConnections.includes(
      raw.connectionType as ThermalConnectionType,
    )
      ? (raw.connectionType as ThermalConnectionType)
      : DEFAULT_RECEIPT_SETTINGS.connectionType,
    printerName:
      typeof raw.printerName === 'string'
        ? raw.printerName
        : DEFAULT_RECEIPT_SETTINGS.printerName,
    serialBaudRate: validBaudRates.includes(
      raw.serialBaudRate as SerialBaudRateOption,
    )
      ? (raw.serialBaudRate as SerialBaudRateOption)
      : DEFAULT_RECEIPT_SETTINGS.serialBaudRate,
    autoCutPaper:
      typeof raw.autoCutPaper === 'boolean'
        ? raw.autoCutPaper
        : DEFAULT_RECEIPT_SETTINGS.autoCutPaper,
    openCashDrawer:
      typeof raw.openCashDrawer === 'boolean'
        ? raw.openCashDrawer
        : DEFAULT_RECEIPT_SETTINGS.openCashDrawer,
    headerSubtitle,
    taxLabel,
    footerMessage,
    secondaryFooterNote,
    paperWidth: raw.paperWidth === '58mm' ? '58mm' : '80mm',
    taxPercent:
      typeof raw.taxPercent === 'number' && Number.isFinite(raw.taxPercent)
        ? Math.min(100, Math.max(0, raw.taxPercent))
        : DEFAULT_RECEIPT_SETTINGS.taxPercent,
    serviceChargePercent:
      typeof raw.serviceChargePercent === 'number' &&
      Number.isFinite(raw.serviceChargePercent)
        ? Math.min(100, Math.max(0, raw.serviceChargePercent))
        : DEFAULT_RECEIPT_SETTINGS.serviceChargePercent,
    enableCopies:
      typeof raw.enableCopies === 'boolean'
        ? raw.enableCopies
        : DEFAULT_RECEIPT_SETTINGS.enableCopies,
    copies:
      typeof raw.copies === 'number' && Number.isFinite(raw.copies)
        ? Math.min(5, Math.max(1, Math.round(raw.copies)))
        : 1,
  };
}

function loadInitialReceiptSettings(): ReceiptSettings {
  try {
    const raw = localStorage.getItem(RECEIPT_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_RECEIPT_SETTINGS;
    return normalizeReceiptSettings(
      JSON.parse(raw) as Partial<ReceiptSettings>,
    );
  } catch {
    return DEFAULT_RECEIPT_SETTINGS;
  }
}

function loadInitialNotificationHookSettings(): NotificationHookSettings {
  try {
    const raw = localStorage.getItem(NOTIFICATION_HOOK_SETTINGS_STORAGE_KEY);
    if (!raw) return normalizeNotificationHookSettings(null);
    return normalizeNotificationHookSettings(
      JSON.parse(raw) as Partial<NotificationHookSettings>,
    );
  } catch {
    return normalizeNotificationHookSettings(null);
  }
}

function loadInitialNotificationHookLogs(): NotificationHookEvent[] {
  try {
    const raw = localStorage.getItem(NOTIFICATION_HOOK_LOGS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeNotificationHookEvents(JSON.parse(raw));
  } catch {
    return [];
  }
}

function loadInitialRolePermissions(): RolePermissionsMap {
  try {
    const raw = localStorage.getItem(ROLE_PERMISSIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_ROLE_PERMISSIONS;
    return normalizeRolePermissions(JSON.parse(raw));
  } catch {
    return DEFAULT_ROLE_PERMISSIONS;
  }
}

function loadInitialMerchantState(storeName?: string): {
  merchants: MerchantAccount[];
  activeMerchantId: string;
  activeBranchId: string;
} {
  try {
    const rawMerchants = localStorage.getItem(MERCHANTS_STORAGE_KEY);
    const rawMerchantId = localStorage.getItem(ACTIVE_MERCHANT_ID_STORAGE_KEY);
    const rawBranchId = localStorage.getItem(ACTIVE_BRANCH_ID_STORAGE_KEY);
    const merchants = rawMerchants
      ? normalizeMerchants(JSON.parse(rawMerchants), storeName)
      : [createDefaultMerchant(storeName)];
    const activeMerchant =
      merchants.find((m) => m.id === rawMerchantId) ?? merchants[0];
    if (rawBranchId === '') {
      return {
        merchants,
        activeMerchantId: activeMerchant.id,
        activeBranchId: '',
      };
    }
    const activeBranch =
      activeMerchant.branches.find((b) => b.id === rawBranchId) ??
      activeMerchant.branches[0];
    return {
      merchants,
      activeMerchantId: activeMerchant.id,
      activeBranchId: activeBranch?.id ?? DEFAULT_BRANCH_ID,
    };
  } catch {
    const fallback = createDefaultMerchant(storeName);
    return {
      merchants: [fallback],
      activeMerchantId: fallback.id,
      activeBranchId: fallback.branches[0].id,
    };
  }
}

function loadInitialRememberedLogin(): RememberedLoginContext | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_LOGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedLoginContext>;
    if (
      !parsed ||
      typeof parsed.staffId !== 'string' ||
      !parsed.staffId ||
      typeof parsed.merchantId !== 'string'
    ) {
      return null;
    }
    const validRoles: ReadonlyArray<StaffRole> = [
      'owner',
      'manager',
      'admin',
      'kasir',
    ];
    return {
      staffId: parsed.staffId,
      role: validRoles.includes(parsed.role as StaffRole)
        ? (parsed.role as StaffRole)
        : 'kasir',
      merchantId: parsed.merchantId,
      assignedBranchId:
        typeof parsed.assignedBranchId === 'string'
          ? parsed.assignedBranchId
          : '',
      activeBranchId:
        typeof parsed.activeBranchId === 'string' ? parsed.activeBranchId : '',
      loggedInAt:
        typeof parsed.loggedInAt === 'string'
          ? parsed.loggedInAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function createOwnerFromProfile(profile: UserProfile): StaffMember {
  return {
    id: 'staff-owner-1',
    name: profile.username?.trim() || DEFAULT_USER_PROFILE.username,
    role: 'owner',
    phone: profile.phone ?? '',
    email: profile.email ?? '',
    pin: '',
    password: profile.password ?? '',
    avatarDataUrl: profile.avatarDataUrl ?? '',
    isActive: true,
    createdAt: new Date().toISOString(),
    merchantId: DEFAULT_MERCHANT_ID,
    assignedBranchId: '',
  };
}

function createDummyAdminStaff(): StaffMember {
  return {
    id: 'staff-admin-dummy',
    name: 'Admin Toko',
    role: 'admin',
    phone: '0813-0000-1122',
    email: 'admin@epos.id',
    pin: '',
    password: '',
    avatarDataUrl: '',
    isActive: true,
    createdAt: new Date().toISOString(),
    merchantId: DEFAULT_MERCHANT_ID,
    assignedBranchId: DEFAULT_BRANCH_ID,
  };
}

function normalizeStaffList(
  rawList: unknown,
  fallbackProfile: UserProfile,
): StaffMember[] {
  const validRoles: ReadonlyArray<StaffRole> = [
    'owner',
    'manager',
    'admin',
    'kasir',
  ];
  const parsed: StaffMember[] = Array.isArray(rawList)
    ? rawList
        .filter((item): item is Partial<StaffMember> =>
          Boolean(item && typeof item === 'object' && 'name' in item),
        )
        .map((item, idx) => {
          const role: StaffRole = validRoles.includes(item.role as StaffRole)
            ? (item.role as StaffRole)
            : 'kasir';
          return {
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id
                : `staff-${idx + 1}`,
            name:
              typeof item.name === 'string' && item.name.trim()
                ? item.name.trim()
                : `Staff ${idx + 1}`,
            role,
            phone: typeof item.phone === 'string' ? item.phone : '',
            email: typeof item.email === 'string' ? item.email : '',
            pin: typeof item.pin === 'string' ? item.pin : '',
            password: typeof item.password === 'string' ? item.password : '',
            hasPassword:
              typeof item.hasPassword === 'boolean'
                ? item.hasPassword
                : Boolean(
                    (typeof item.password === 'string' && item.password) ||
                      (typeof item.passwordHash === 'string' && item.passwordHash),
                  ),
            passwordHash:
              typeof item.passwordHash === 'string' ? item.passwordHash : undefined,
            passwordSalt:
              typeof item.passwordSalt === 'string' ? item.passwordSalt : undefined,
            hasPin:
              typeof item.hasPin === 'boolean'
                ? item.hasPin
                : Boolean(
                    (typeof item.pin === 'string' && item.pin) ||
                      (typeof item.pinHash === 'string' && item.pinHash),
                  ),
            pinHash:
              typeof item.pinHash === 'string' ? item.pinHash : undefined,
            avatarDataUrl:
              typeof item.avatarDataUrl === 'string' ? item.avatarDataUrl : '',
            isActive: role === 'owner' ? true : item.isActive !== false,
            createdAt:
              typeof item.createdAt === 'string'
                ? item.createdAt
                : new Date().toISOString(),
            merchantId:
              typeof item.merchantId === 'string'
                ? item.merchantId.trim()
                : DEFAULT_MERCHANT_ID,
            assignedBranchId:
              typeof item.assignedBranchId === 'string'
                ? item.assignedBranchId
                : '',
          };
        })
    : [];

  if (parsed.length === 0) {
    return [createOwnerFromProfile(fallbackProfile), createDummyAdminStaff()];
  }

  // Ensure at least one active owner exists
  if (!parsed.some((m) => m.role === 'owner')) {
    parsed[0] = {...parsed[0], role: 'owner', isActive: true};
  }

  return parsed;
}

function loadInitialStaffState(initialProfile: UserProfile): {
  staffList: StaffMember[];
  activeStaffId: string;
} {
  try {
    const rawList = localStorage.getItem(STAFF_LIST_STORAGE_KEY);
    const rawActiveId = localStorage.getItem(ACTIVE_STAFF_ID_STORAGE_KEY);
    if (!rawList) {
      const owner = createOwnerFromProfile(initialProfile);
      const dummyAdmin = createDummyAdminStaff();
      const initialList = [owner, dummyAdmin];
      localStorage.setItem(STAFF_LIST_STORAGE_KEY, JSON.stringify(initialList));
      localStorage.setItem(ACTIVE_STAFF_ID_STORAGE_KEY, owner.id);
      localStorage.setItem(DUMMY_ADMIN_SEEDED_STORAGE_KEY, '1');
      return {staffList: initialList, activeStaffId: owner.id};
    }

    const staffList = normalizeStaffList(JSON.parse(rawList), initialProfile);

    // One-time seed of 1 dummy Admin account if only initial accounts exist without Admin
    if (!localStorage.getItem(DUMMY_ADMIN_SEEDED_STORAGE_KEY)) {
      if (!staffList.some((m) => m.role === 'admin')) {
        staffList.push(createDummyAdminStaff());
        localStorage.setItem(STAFF_LIST_STORAGE_KEY, JSON.stringify(staffList));
      }
      localStorage.setItem(DUMMY_ADMIN_SEEDED_STORAGE_KEY, '1');
    }

    const activeMember =
      staffList.find((m) => m.id === rawActiveId && m.isActive) ??
      staffList.find((m) => m.role === 'owner') ??
      staffList[0];
    return {staffList, activeStaffId: activeMember.id};
  } catch {
    const owner = createOwnerFromProfile(initialProfile);
    const dummyAdmin = createDummyAdminStaff();
    return {staffList: [owner, dummyAdmin], activeStaffId: owner.id};
  }
}

function loadInitialLastBackupAt(): string | null {
  try {
    const val = localStorage.getItem(LAST_BACKUP_AT_STORAGE_KEY);
    return val || null;
  } catch {
    return null;
  }
}

export function createEposBackupFile(data: EposBackupData): EposBackupFile {
  return {
    app: 'E-POS',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function parseEposBackupFile(rawText: string): {
  exportedAt: string;
  data: EposBackupData;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File JSON tidak valid atau rusak.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file backup tidak dikenali.');
  }

  const record = parsed as Record<string, unknown>;
  const payload =
    record.data && typeof record.data === 'object'
      ? (record.data as Record<string, unknown>)
      : record;

  if (!Array.isArray(payload.categories) || !Array.isArray(payload.products)) {
    throw new Error(
      'File backup tidak memiliki data kategori atau produk E·POS yang valid.',
    );
  }

  const categories = payload.categories.filter(
    (c): c is CategoryItem =>
      Boolean(c && typeof c === 'object' && 'id' in c && 'name' in c),
  );
  const products = payload.products.filter(
    (p): p is ProductItem =>
      Boolean(p && typeof p === 'object' && 'id' in p && 'name' in p),
  );
  const rawTransactions = Array.isArray(payload.transactions)
    ? payload.transactions.filter(
        (t): t is ProductTransaction =>
          Boolean(t && typeof t === 'object' && 'id' in t && 'productId' in t),
      )
    : [];
  const {items: transactions} = normalizeLegacyRefCodes(rawTransactions);
  const payLaterOrders = Array.isArray(payload.payLaterOrders)
    ? payload.payLaterOrders.filter(
        (o): o is PayLaterOrder =>
          Boolean(o && typeof o === 'object' && 'id' in o && 'customerName' in o),
      )
    : [];
  const homeProductOrder = Array.isArray(payload.homeProductOrder)
    ? payload.homeProductOrder.filter((id): id is string => typeof id === 'string')
    : [];

  const pdfSettings = normalizePdfExportSettings(
    payload.pdfSettings as Partial<PdfExportSettings> | undefined,
  );

  const parsedProfile =
    payload.userProfile && typeof payload.userProfile === 'object'
      ? (payload.userProfile as Partial<UserProfile>)
      : {};
  const userProfile: UserProfile = {
    ...DEFAULT_USER_PROFILE,
    ...parsedProfile,
  };

  const themeSettings = normalizeThemeSettings(
    payload.themeSettings as Partial<ThemeSettings> | undefined,
  );

  const staffList = normalizeStaffList(payload.staffList, userProfile);
  const requestedActiveStaffId =
    typeof payload.activeStaffId === 'string' ? payload.activeStaffId : '';
  const activeMember =
    staffList.find((m) => m.id === requestedActiveStaffId && m.isActive) ??
    staffList.find((m) => m.role === 'owner') ??
    staffList[0];

  const syncedProfile: UserProfile = {
    username: activeMember.name,
    phone: activeMember.phone,
    email: activeMember.email,
    avatarDataUrl: activeMember.avatarDataUrl,
    password: activeMember.password ?? '',
  };

  const merchants = normalizeMerchants(payload.merchants, pdfSettings.storeName);
  const requestedActiveMerchantId =
    typeof payload.activeMerchantId === 'string'
      ? payload.activeMerchantId
      : activeMember.merchantId ?? '';
  const activeMerchant =
    merchants.find((m) => m.id === requestedActiveMerchantId) ?? merchants[0];
  const requestedActiveBranchId =
    typeof payload.activeBranchId === 'string'
      ? payload.activeBranchId
      : activeMember.assignedBranchId ?? '';
  const activeBranch =
    activeMerchant.branches.find((b) => b.id === requestedActiveBranchId) ??
    activeMerchant.branches[0];

  const rolePermissions = normalizeRolePermissions(payload.rolePermissions);
  const promotions = normalizePromotions(payload.promotions);
  const recipes = normalizeRecipes(payload.recipes);
  const receiptSettings = normalizeReceiptSettings(
    payload.receiptSettings as Partial<ReceiptSettings> | undefined,
  );

  return {
    exportedAt:
      typeof record.exportedAt === 'string'
        ? record.exportedAt
        : new Date().toISOString(),
    data: {
      categories,
      products,
      transactions,
      payLaterOrders,
      homeProductOrder,
      pdfSettings,
      userProfile: syncedProfile,
      themeSettings,
      staffList,
      activeStaffId: activeMember.id,
      merchants,
      activeMerchantId: activeMerchant.id,
      activeBranchId:
        requestedActiveBranchId === ''
          ? ''
          : (activeBranch?.id ?? DEFAULT_BRANCH_ID),
      rolePermissions,
      promotions,
      recipes,
      receiptSettings,
    },
  };
}

export function useMasterStore() {
  const [initialData] = useState(loadInitialMasterData);
  const [initialProfile] = useState(loadInitialUserProfile);
  const [initialPdfSettings] = useState(loadInitialPdfSettings);
  const [initialStaffState] = useState(() =>
    loadInitialStaffState(initialProfile),
  );
  const [initialMerchantState] = useState(() =>
    loadInitialMerchantState(initialPdfSettings.storeName),
  );
  const [categories, setCategories] = useState<CategoryItem[]>(
    initialData.categories,
  );
  const [products, setProducts] = useState<ProductItem[]>(initialData.products);
  const [transactions, setTransactions] = useState<ProductTransaction[]>(() =>
    loadInitialTransactions(initialData.products),
  );
  const [payLaterOrders, setPayLaterOrders] = useState<PayLaterOrder[]>(
    loadInitialPayLaterOrders,
  );
  const [homeProductOrder, setHomeProductOrder] = useState<string[]>(
    loadInitialHomeProductOrder,
  );
  const [pdfSettings, setPdfSettings] =
    useState<PdfExportSettings>(initialPdfSettings);
  const [userProfile, setUserProfile] = useState<UserProfile>(initialProfile);
  const [staffList, setStaffList] = useState<StaffMember[]>(
    initialStaffState.staffList,
  );
  const [activeStaffId, setActiveStaffId] = useState<string>(
    initialStaffState.activeStaffId,
  );
  const [merchants, setMerchants] = useState<MerchantAccount[]>(
    initialMerchantState.merchants,
  );
  const [activeMerchantId, setActiveMerchantId] = useState<string>(
    initialMerchantState.activeMerchantId,
  );
  const [activeBranchId, setActiveBranchId] = useState<string>(
    initialMerchantState.activeBranchId,
  );
  const [rememberedLogin, setRememberedLogin] =
    useState<RememberedLoginContext | null>(loadInitialRememberedLogin);
  const [rolePermissions, setRolePermissions] = useState<RolePermissionsMap>(
    loadInitialRolePermissions,
  );
  const [promotions, setPromotions] = useState<ProductPromotion[]>(
    loadInitialPromotions,
  );
  const [recipes, setRecipes] = useState<ProductRecipe[]>(loadInitialRecipes);
  const [receiptSettings, setReceiptSettings] = useState<ReceiptSettings>(
    loadInitialReceiptSettings,
  );
  const [notificationHookSettings, setNotificationHookSettings] =
    useState<NotificationHookSettings>(loadInitialNotificationHookSettings);
  const [notificationHookLogs, setNotificationHookLogs] = useState<
    NotificationHookEvent[]
  >(loadInitialNotificationHookLogs);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(
    loadInitialLastBackupAt,
  );
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(() => {
    const initial = loadInitialThemeSettings();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    } catch {
      // Ignore storage quota errors
    }
  }, [categories]);

  useEffect(() => {
    try {
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch {
      // Ignore storage quota errors
    }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(
        TRANSACTIONS_STORAGE_KEY,
        JSON.stringify(transactions),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PAY_LATER_STORAGE_KEY,
        JSON.stringify(payLaterOrders),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [payLaterOrders]);

  useEffect(() => {
    try {
      localStorage.setItem(
        HOME_PRODUCT_ORDER_KEY,
        JSON.stringify(homeProductOrder),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [homeProductOrder]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PDF_SETTINGS_STORAGE_KEY,
        JSON.stringify(pdfSettings),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [pdfSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        USER_PROFILE_STORAGE_KEY,
        JSON.stringify(userProfile),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [userProfile]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_LIST_STORAGE_KEY, JSON.stringify(staffList));
    } catch {
      // Ignore storage quota errors
    }
  }, [staffList]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_STAFF_ID_STORAGE_KEY, activeStaffId);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeStaffId]);

  useEffect(() => {
    try {
      localStorage.setItem(MERCHANTS_STORAGE_KEY, JSON.stringify(merchants));
    } catch {
      // Ignore storage quota errors
    }
  }, [merchants]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_MERCHANT_ID_STORAGE_KEY, activeMerchantId);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeMerchantId]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_BRANCH_ID_STORAGE_KEY, activeBranchId);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeBranchId]);

  useEffect(() => {
    try {
      if (rememberedLogin) {
        localStorage.setItem(
          REMEMBERED_LOGIN_STORAGE_KEY,
          JSON.stringify(rememberedLogin),
        );
      } else {
        localStorage.removeItem(REMEMBERED_LOGIN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [rememberedLogin]);

  useEffect(() => {
    try {
      if (lastBackupAt) {
        localStorage.setItem(LAST_BACKUP_AT_STORAGE_KEY, lastBackupAt);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [lastBackupAt]);

  useEffect(() => {
    applyThemeToDocument(themeSettings);
    try {
      localStorage.setItem(
        THEME_SETTINGS_STORAGE_KEY,
        JSON.stringify(themeSettings),
      );
    } catch {
      // Ignore storage quota errors
    }

    if (
      themeSettings.surface !== 'system' ||
      typeof window === 'undefined' ||
      !window.matchMedia
    ) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemChange = () => {
      applyThemeToDocument(themeSettings);
    };
    mediaQuery.addEventListener('change', handleSystemChange);
    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange);
    };
  }, [themeSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        ROLE_PERMISSIONS_STORAGE_KEY,
        JSON.stringify(rolePermissions),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [rolePermissions]);

  useEffect(() => {
    try {
      localStorage.setItem(PROMOTIONS_STORAGE_KEY, JSON.stringify(promotions));
    } catch {
      // Ignore storage quota errors
    }
  }, [promotions]);

  useEffect(() => {
    try {
      localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(recipes));
    } catch {
      // Ignore storage quota errors
    }
  }, [recipes]);

  useEffect(() => {
    try {
      localStorage.setItem(
        RECEIPT_SETTINGS_STORAGE_KEY,
        JSON.stringify(receiptSettings),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [receiptSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        NOTIFICATION_HOOK_SETTINGS_STORAGE_KEY,
        JSON.stringify(notificationHookSettings),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [notificationHookSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        NOTIFICATION_HOOK_LOGS_STORAGE_KEY,
        JSON.stringify(notificationHookLogs.slice(0, 100)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [notificationHookLogs]);

  return {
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
    themeSettings,
    setThemeSettings,
  };
}
