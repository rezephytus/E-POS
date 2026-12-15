import {AnimatePresence, motion} from 'motion/react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  IoArrowBack,
  IoCameraOutline,
  IoCheckmarkCircle,
  IoChevronForward,
  IoClose,
  IoColorPaletteOutline,
  IoEllipseOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoHelpCircleOutline,
  IoLockClosedOutline,
  IoLogOutOutline,
  IoNotificationsOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoPricetagOutline,
  IoReceiptOutline,
  IoRefreshOutline,
  IoServerOutline,
  IoSettingsOutline,
  IoStorefrontOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  STAFF_ROLE_OPTIONS,
  SURFACE_THEME_OPTIONS,
  getSystemPrefersDark,
  isProductSoldInBranch,
  resolveEffectiveAccentTokens,
  validatePasswordRules,
  type EposBackupData,
  type MerchantAccount,
  type PaperSize,
  type PdfExportSettings,
  type ProductPromotion,
  type ProductRecipe,
  type ReceiptSettings,
  type RolePermissionSet,
  type RolePermissionsMap,
  type StaffMember,
  type StaffRole,
  type ThemeSettings,
  type UserProfile,
} from '../data/masterDataStore.ts';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';
import {verifySecretAgainstMember} from '../utils/passwordHash.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import SettingsBackupSection from './SettingsBackupSection.tsx';
import type {
  NotificationHookEvent,
  NotificationHookSettings,
  NotificationHookSource,
} from '../utils/notificationHook.ts';
import SettingsNotificationHookSection from './SettingsNotificationHookSection.tsx';
import SettingsProductManagementSection from './SettingsProductManagementSection.tsx';
import SettingsReceiptSection from './SettingsReceiptSection.tsx';
import SettingsStaffSection from './SettingsStaffSection.tsx';
import SettingsStoreSection from './SettingsStoreSection.tsx';
import SettingsTemplateReportSection from './SettingsTemplateReportSection.tsx';
import SettingsThemesSection from './SettingsThemesSection.tsx';
import {usePWAInstall} from '../hooks/usePWAInstall.ts';
import {PWAInstallButton} from './PWAInstallControl.tsx';
import type {ToastTone} from './ToastContainer.tsx';

export type SettingsSectionId =
  | 'profile'
  | 'store'
  | 'product-management'
  | 'template-report'
  | 'notification-hook'
  | 'receipt-settings'
  | 'themes'
  | 'staff'
  | 'backup-restore';

interface SettingsViewProps {
  activeSection: SettingsSectionId | null;
  onSelectSection: (section: SettingsSectionId | null) => void;
  topOffsetPx?: number;
  userProfile: UserProfile;
  onSaveUserProfile: (next: UserProfile) => void;
  pdfSettings: PdfExportSettings;
  onSavePdfSettings: (next: PdfExportSettings) => void;
  themeSettings: ThemeSettings;
  onSaveThemeSettings: (next: ThemeSettings) => void;
  staffList: StaffMember[];
  activeStaffId: string;
  activeRole: StaffRole;
  effectivePermissions: RolePermissionSet;
  rolePermissions: RolePermissionsMap;
  onSaveRolePermissions: (next: RolePermissionsMap) => void;
  merchants: MerchantAccount[];
  activeMerchantId: string;
  activeBranchId: string;
  onSaveMerchants: (next: MerchantAccount[]) => void;
  onSelectMerchant: (merchantId: string) => void;
  onSelectBranch: (branchId: string) => void;
  onSaveStaffList: (nextList: StaffMember[], nextActiveId?: string) => void;
  onSyncStaffInvite?: (member: StaffMember) => Promise<void>;
  promotions: ProductPromotion[];
  onSavePromotions: (next: ProductPromotion[]) => void;
  recipes: ProductRecipe[];
  onSaveRecipes: (next: ProductRecipe[]) => void;
  receiptSettings: ReceiptSettings;
  onSaveReceiptSettings: (next: ReceiptSettings) => void;
  notificationHookSettings: NotificationHookSettings;
  onSaveNotificationHookSettings: (next: NotificationHookSettings) => void;
  notificationHookLogs: NotificationHookEvent[];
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
  backupData: EposBackupData;
  lastBackupAt: string | null;
  onBackupCompleted: (isoTimestamp: string) => void;
  onRestoreBackup: (data: EposBackupData) => void;
  staffRoleInfoOpen?: boolean;
  onCloseStaffRoleInfo?: () => void;
  cloudPanel?: ReactNode;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onLogout: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const SECTION_HEADER_META: Record<
  SettingsSectionId,
  {title: string; subtitleId: string; subtitleEn: string}
> = {
  profile: {
    title: 'Profile Setting',
    subtitleId:
      'Ubah foto profil, username, nomor telepon, email, dan kata sandi Anda.',
    subtitleEn:
      'Update your profile photo, username, phone number, email, and password.',
  },
  store: {
    title: 'Store Management',
    subtitleId: 'Kelola nama usaha, kode merchant, cabang toko, dan produk dijual.',
    subtitleEn: 'Manage business name, merchant code, store branches, and available products.',
  },
  'product-management': {
    title: 'Product Management',
    subtitleId:
      'Atur ketersediaan produk per cabang, promosi event, dan recipe F&B.',
    subtitleEn:
      'Configure product availability per branch, event promotions, and F&B recipes.',
  },
  'template-report': {
    title: 'Template Report',
    subtitleId:
      'Sesuaikan template file, aturan kategori, instansi, tanda tangan, dan tata letak PDF.',
    subtitleEn:
      'Customize report templates, category rules, store header, signatures, and PDF layout.',
  },
  'notification-hook': {
    title: 'Hook Notifikasi Penjualan',
    subtitleId:
      'Tangkap notifikasi pembayaran masuk (QRIS, e-wallet, transfer) menjadi transaksi penjualan.',
    subtitleEn:
      'Capture incoming payment notifications (QRIS, e-wallet, bank transfer) into sales.',
  },
  'receipt-settings': {
    title: 'Receipt Settings',
    subtitleId:
      'Sesuaikan tata letak struk thermal, ukuran kertas, pajak, catatan footer, dan opsi cetak.',
    subtitleEn:
      'Sesuaikan tata letak struk thermal, ukuran kertas, pajak, catatan footer, dan opsi cetak.',
  },
  themes: {
    title: 'Themes',
    subtitleId:
      'Pilih mode tampilan, ikuti sistem perangkat, dan atur warna aksen kustom.',
    subtitleEn:
      'Choose surface theme, follow device system appearance, and pick custom accent colors.',
  },
  staff: {
    title: 'Staff Management',
    subtitleId: 'Kelola akun Owner, Manager, Admin, dan Kasir.',
    subtitleEn: 'Manage Owner, Manager, Admin, and Cashier accounts.',
  },
  'backup-restore': {
    title: 'Backup & Restore',
    subtitleId:
      'Cadangkan seluruh data toko ke file JSON atau pulihkan data dari cadangan.',
    subtitleEn:
      'Back up all store data to a JSON file or restore data from a backup.',
  },
};

export function SettingsBackHeader({
  activeSection,
  onBack,
  onResetThemes,
  onResetTemplateReport,
  onOpenStaffRoleInfo,
}: {
  activeSection: SettingsSectionId;
  onBack: () => void;
  onResetThemes?: () => void;
  onResetTemplateReport?: () => void;
  onOpenStaffRoleInfo?: () => void;
}) {
  const [lang] = useAppLanguage();
  const meta = SECTION_HEADER_META[activeSection];

  const renderSectionIcon = () => {
    switch (activeSection) {
      case 'profile':
        return <IoSettingsOutline className="h-5 w-5" aria-hidden="true" />;
      case 'store':
        return <IoStorefrontOutline className="h-5 w-5" aria-hidden="true" />;
      case 'product-management':
        return <IoPricetagOutline className="h-5 w-5" aria-hidden="true" />;
      case 'template-report':
        return <PaperGearIcon className="h-5 w-5" />;
      case 'notification-hook':
        return <IoNotificationsOutline className="h-5 w-5" aria-hidden="true" />;
      case 'receipt-settings':
        return <IoReceiptOutline className="h-5 w-5" aria-hidden="true" />;
      case 'themes':
        return <IoColorPaletteOutline className="h-5 w-5" aria-hidden="true" />;
      case 'staff':
        return <IoPeopleOutline className="h-5 w-5" aria-hidden="true" />;
      case 'backup-restore':
        return <IoServerOutline className="h-5 w-5" aria-hidden="true" />;
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-2 px-4 pb-3 sm:px-6">
      <div className="desktop-back-only flex h-9 items-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoArrowBack className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{pickLang(lang, 'Kembali', 'Back')}</span>
        </button>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
            {renderSectionIcon()}
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-ink">{meta.title}</h1>
            <p className="mt-0.5 text-xs text-ink-muted">
              {pickLang(lang, meta.subtitleId, meta.subtitleEn)}
            </p>
          </div>
        </div>

        {(activeSection === 'template-report' || activeSection === 'themes') && (
          <button
            type="button"
            onClick={
              activeSection === 'template-report'
                ? onResetTemplateReport
                : onResetThemes
            }
            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-surface/65 px-3 text-xs font-semibold text-ink-3 backdrop-blur-[10px] transition-colors hover:border-line/30 hover:text-ink"
          >
            <IoRefreshOutline className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}

        {activeSection === 'staff' && onOpenStaffRoleInfo && (
          <button
            type="button"
            onClick={onOpenStaffRoleInfo}
            aria-label="Keterangan Hak Akses"
            title="Keterangan Hak Akses"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line/15 bg-surface/65 text-accent backdrop-blur-[10px] transition-colors hover:border-accent/50 hover:bg-accent/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <IoHelpCircleOutline className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

const PAPER_LABELS: ReadonlyArray<{id: PaperSize; label: string}> = [
  {id: 'a4', label: 'A4'},
  {id: 'a5', label: 'A5'},
  {id: 'f4', label: 'F4'},
  {id: 'letter', label: 'Letter'},
  {id: 'thermal-80', label: '80mm'},
  {id: 'thermal-58', label: '58mm'},
];

function PaperGearIcon({className = 'h-6 w-6'}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Paper sheet with folded corner */}
      <path d="M14 2.5H6.5A2 2 0 0 0 4.5 4.5v15a2 2 0 0 0 2 2H11" />
      <path d="M14 2.5v4a1.5 1.5 0 0 0 1.5 1.5h4" />
      <path d="M14 2.5 19.5 8v2.5" />
      {/* Document lines */}
      <path d="M8 10.5h4.5" />
      <path d="M8 14h2.5" />
      {/* Gear overlapping bottom-right */}
      <circle cx="16.5" cy="17" r="2.2" />
      <path d="M16.5 13.7v1.1" />
      <path d="M16.5 19.2v1.1" />
      <path d="M13.2 17h1.1" />
      <path d="M18.7 17h1.1" />
      <path d="M14.17 14.67l.78.78" />
      <path d="M18.05 18.55l.78.78" />
      <path d="M14.17 19.33l.78-.78" />
      <path d="M18.05 15.45l.78-.78" />
    </svg>
  );
}

export default function SettingsView({
  activeSection,
  onSelectSection,
  topOffsetPx = 0,
  userProfile,
  onSaveUserProfile,
  pdfSettings,
  onSavePdfSettings,
  themeSettings,
  onSaveThemeSettings,
  staffList,
  activeStaffId,
  activeRole,
  effectivePermissions,
  rolePermissions,
  onSaveRolePermissions,
  merchants,
  activeMerchantId,
  activeBranchId,
  onSaveMerchants,
  onSelectMerchant,
  onSelectBranch,
  onSaveStaffList,
  onSyncStaffInvite,
  promotions,
  onSavePromotions,
  recipes,
  onSaveRecipes,
  receiptSettings,
  onSaveReceiptSettings,
  notificationHookSettings,
  onSaveNotificationHookSettings,
  notificationHookLogs,
  onProcessIncomingHook,
  onRecordPendingHook,
  onIgnorePendingHook,
  onDeleteHookLog,
  onClearHookLogs,
  backupData,
  lastBackupAt,
  onBackupCompleted,
  onRestoreBackup,
  staffRoleInfoOpen = false,
  onCloseStaffRoleInfo,
  cloudPanel,
  onRunHeavyTask,
  onRequestConfirm,
  onLogout,
  onNotify,
}: SettingsViewProps) {
  const [lang] = useAppLanguage();
  const [draft, setDraft] = useState<PdfExportSettings>(pdfSettings);
  const [profileDraft, setProfileDraft] = useState<UserProfile>(userProfile);
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);
  const {isInstalled: isPwaInstalled} = usePWAInstall();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const skipProfileDraftResetRef = useRef(false);

  // Popup Ubah Kata Sandi
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [oldPasswordDraft, setOldPasswordDraft] = useState('');
  const [newPasswordDraft, setNewPasswordDraft] = useState('');
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFormError, setPasswordFormError] = useState('');

  const closePasswordModal = useCallback(() => {
    setPasswordModalOpen(false);
    setOldPasswordDraft('');
    setNewPasswordDraft('');
    setConfirmPasswordDraft('');
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordFormError('');
  }, []);

  useHardwareBack(passwordModalOpen, closePasswordModal, 20);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [activeSection]);

  useEffect(() => {
    setDraft(pdfSettings);
  }, [pdfSettings]);

  useEffect(() => {
    if (skipProfileDraftResetRef.current) {
      skipProfileDraftResetRef.current = false;
      setProfileDraft((prev) => ({
        ...prev,
        password: userProfile.password ?? '',
      }));
      return;
    }
    setProfileDraft(userProfile);
  }, [userProfile]);

  useEffect(() => {
    if (activeSection !== 'profile' && passwordModalOpen) {
      closePasswordModal();
    }
  }, [activeSection, passwordModalOpen, closePasswordModal]);

  useEffect(() => {
    if (!passwordModalOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePasswordModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [passwordModalOpen, closePasswordModal]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const cleanedUsername = profileDraft.username.trim();
    if (!cleanedUsername) {
      onNotify('Username tidak boleh kosong', 'error');
      return;
    }
    const nextProfile: UserProfile = {
      ...profileDraft,
      username: cleanedUsername,
      phone: profileDraft.phone.trim(),
      email: profileDraft.email.trim(),
    };
    setProfileDraft(nextProfile);
    onSaveUserProfile(nextProfile);
    onNotify('Profil berhasil diperbarui', 'success');
    onSelectSection(null);
  };

  const handleAvatarUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onNotify('Unggah file foto (PNG/JPG/WEBP)', 'error');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      onNotify('Ukuran foto profil maksimal 2 MB', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setProfileDraft((prev) => ({...prev, avatarDataUrl: dataUrl}));
      onNotify('Foto profil siap disimpan', 'info');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    onRequestConfirm({
      title: 'Hapus Foto Profil?',
      message: 'Foto profil saat ini akan dihapus dan diganti dengan ikon standar.',
      confirmLabel: 'Hapus',
      onConfirm: () => {
        setProfileDraft((prev) => ({...prev, avatarDataUrl: ''}));
        onNotify('Foto profil dihapus', 'info');
      },
    });
  };

  const activePaperLabel =
    PAPER_LABELS.find((p) => p.id === pdfSettings.defaultPaperSize)?.label ??
    pdfSettings.defaultPaperSize.toUpperCase();

  const activeSurfaceOption =
    SURFACE_THEME_OPTIONS.find((s) => s.id === themeSettings.surface) ??
    SURFACE_THEME_OPTIONS[0];
  const surfaceSummaryLabel =
    themeSettings.surface === 'system'
      ? `Ikuti Sistem (${systemPrefersDark ? 'Gelap' : 'Terang'})`
      : activeSurfaceOption.label;
  const activeAccentOption = resolveEffectiveAccentTokens(themeSettings);

  const activeMerchant =
    merchants.find((m) => m.id === activeMerchantId) ?? merchants[0] ?? null;
  const activeBranch =
    activeBranchId === ''
      ? null
      : activeMerchant?.branches.find((b) => b.id === activeBranchId) ??
        activeMerchant?.branches[0] ??
        null;
  const merchantStaffList = activeMerchant
    ? staffList.filter(
        (m) => m.role === 'owner' || m.merchantId === activeMerchant.id,
      )
    : staffList;

  const activeStaffMember =
    staffList.find((m) => m.id === activeStaffId) ?? staffList[0] ?? null;
  const activeRoleLabel =
    STAFF_ROLE_OPTIONS.find((r) => r.id === activeStaffMember?.role)?.label ??
    'Owner';
  const primaryOwner =
    merchantStaffList.find((m) => m.role === 'owner') ??
    staffList.find((m) => m.role === 'owner') ??
    staffList[0] ??
    null;

  const activeCatalogProducts = backupData.products.filter(
    (p) => p.isActive !== false,
  );
  const soldInActiveBranchCount = activeCatalogProducts.filter((p) =>
    isProductSoldInBranch(p.id, activeMerchant, activeBranchId),
  ).length;

  const savedPassword =
    activeStaffMember?.password ?? userProfile.password ?? '';
  const hasExistingPassword = Boolean(
    savedPassword.length > 0 ||
      activeStaffMember?.hasPassword ||
      activeStaffMember?.passwordHash,
  );
  const passwordRules = validatePasswordRules(newPasswordDraft);
  const isConfirmMismatch =
    confirmPasswordDraft.length > 0 &&
    confirmPasswordDraft !== newPasswordDraft;
  const isConfirmMatch =
    confirmPasswordDraft.length > 0 &&
    confirmPasswordDraft === newPasswordDraft;

  const openPasswordModal = () => {
    setOldPasswordDraft('');
    setNewPasswordDraft('');
    setConfirmPasswordDraft('');
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordFormError('');
    setPasswordModalOpen(true);
  };

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordFormError('');

    if (hasExistingPassword) {
      const oldMatches = await verifySecretAgainstMember(
        oldPasswordDraft,
        savedPassword,
        activeStaffMember?.passwordHash,
        activeStaffMember?.passwordSalt,
      );
      if (!oldMatches) {
        setPasswordFormError('Kata sandi lama tidak cocok.');
        onNotify('Kata sandi lama tidak cocok', 'error');
        return;
      }
    }

    if (!passwordRules.isValid) {
      setPasswordFormError(
        'Kata sandi baru belum memenuhi semua syarat keamanan.',
      );
      onNotify(
        'Kata sandi harus min. 8 karakter dengan huruf besar, huruf kecil, angka, dan simbol',
        'error',
      );
      return;
    }

    if (confirmPasswordDraft !== newPasswordDraft) {
      setPasswordFormError('Konfirmasi kata sandi tidak cocok.');
      onNotify('Konfirmasi kata sandi tidak cocok', 'error');
      return;
    }

    if (hasExistingPassword) {
      const sameAsOld = await verifySecretAgainstMember(
        newPasswordDraft,
        savedPassword,
        activeStaffMember?.passwordHash,
        activeStaffMember?.passwordSalt,
      );
      if (sameAsOld) {
        setPasswordFormError(
          'Kata sandi baru harus berbeda dari kata sandi sebelumnya.',
        );
        onNotify('Gunakan kata sandi baru yang berbeda', 'error');
        return;
      }
    }

    skipProfileDraftResetRef.current = true;
    onSaveUserProfile({
      ...userProfile,
      password: newPasswordDraft,
    });
    setProfileDraft((prev) => ({
      ...prev,
      password: newPasswordDraft,
    }));
    closePasswordModal();
    onNotify('Kata sandi berhasil diperbarui', 'success');
  };

  return (
    <section
      aria-label="Lainnya"
      className="mx-auto w-full max-w-2xl px-4 pt-3 pb-24 sm:px-6"
      style={
        activeSection !== null
          ? {paddingTop: (topOffsetPx > 0 ? topOffsetPx : 108) + 8}
          : undefined
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {activeSection === null ? (
          <motion.div
            key="settings-menu"
            initial={{opacity: 0, x: -12}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: -10, transition: {duration: 0.08, ease: 'easeIn'}}}
            className="space-y-5 pt-1"
          >
            {/* Profile Summary Card */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 backdrop-blur-[10px] backdrop-saturate-150">
              {userProfile.avatarDataUrl ? (
                <img
                  src={userProfile.avatarDataUrl}
                  alt={`Foto profil ${userProfile.username}`}
                  className="h-14 w-14 shrink-0 rounded-full border border-accent/45 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent">
                  <IoPersonOutline className="h-7 w-7" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold text-ink sm:text-base">
                    {userProfile.username || 'Pengguna E·POS'}
                  </p>
                  <span className="shrink-0 rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold leading-none text-accent">
                    {activeRoleLabel}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs tabular-nums text-ink-3">
                  {userProfile.phone || '-'}
                </p>
                <p className="mt-1.5 truncate text-xs text-ink-muted">
                  {userProfile.email || '-'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectSection('profile')}
                aria-label="Profile Setting"
                title="Profile Setting"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line/15 bg-line/[0.04] text-accent transition-colors hover:border-accent/50 hover:bg-accent/15 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <IoSettingsOutline className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {cloudPanel}

            {/* System Section */}
            {(effectivePermissions.storeManagement ||
              effectivePermissions.productManagement ||
              effectivePermissions.staffManagement ||
              effectivePermissions.backupRestore ||
              effectivePermissions.templateReport ||
              effectivePermissions.notificationHook ||
              effectivePermissions.receiptSettings) && (
              <div className="space-y-2.5 border-t border-line/10 pt-5">
                <p className="px-1 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
                  System
                </p>

                {effectivePermissions.storeManagement && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('store')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoStorefrontOutline
                        className="h-6 w-6"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Store Management
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3 tabular-nums">
                          {activeMerchant?.branches.length ?? 0}{' '}
                          {pickLang(lang, 'Cabang', 'Branches')}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {activeMerchant?.name ?? 'Usaha E·POS'} ·{' '}
                        {activeBranchId === ''
                          ? pickLang(lang, 'Semua Cabang', 'All Branches')
                          : activeBranch?.name ?? 'Cabang Pusat'}
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.productManagement && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('product-management')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoPricetagOutline
                        className="h-6 w-6"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Product Management
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3 tabular-nums">
                          {soldInActiveBranchCount}/{activeCatalogProducts.length}{' '}
                          {pickLang(lang, 'Dijual', 'Sold')}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {pickLang(
                          lang,
                          `Atur produk yang dijual di ${activeMerchant?.name ?? 'toko'} & tiap cabang.`,
                          `Configure products sold at ${activeMerchant?.name ?? 'store'} & each branch.`,
                        )}
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.staffManagement && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('staff')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoPeopleOutline className="h-6 w-6" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Staff Management
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3 tabular-nums">
                          {activeRole === 'owner'
                            ? `${staffList.length} ${pickLang(lang, 'Akun', 'Accounts')}`
                            : `${merchantStaffList.length} ${pickLang(lang, 'Akun', 'Accounts')}`}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        Owner: {primaryOwner?.name ?? 'Kasir E·POS'} ·{' '}
                        {pickLang(lang, 'Aktif', 'Active')}:{' '}
                        {activeStaffMember?.name ?? '-'} ({activeRoleLabel})
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.templateReport && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('template-report')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <PaperGearIcon className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Template Report
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                          {activePaperLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                        {pdfSettings.weeklyTemplate ||
                        pdfSettings.monthlyTemplate
                          ? [
                              pdfSettings.weeklyTemplate
                                ? `${pickLang(lang, 'Mingguan', 'Weekly')}: ${pdfSettings.weeklyTemplate.fileName}`
                                : null,
                              pdfSettings.monthlyTemplate
                                ? `${pickLang(lang, 'Bulanan', 'Monthly')}: ${pdfSettings.monthlyTemplate.fileName}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : pickLang(
                              lang,
                              'Atur kop, ukuran kertas, margin & upload template Excel/CSV/PDF Mingguan & Bulanan.',
                              'Set header, paper size, margin & upload Weekly/Monthly Excel/CSV/PDF templates.',
                            )}
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.notificationHook && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('notification-hook')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoNotificationsOutline
                        className="h-6 w-6"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Hook Notifikasi Penjualan
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            notificationHookSettings.enabled
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'border border-line/10 bg-line/[0.05] text-ink-3'
                          }`}
                        >
                          {notificationHookSettings.enabled
                            ? pickLang(lang, 'Aktif', 'Active')
                            : pickLang(lang, 'Nonaktif', 'Off')}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {notificationHookLogs.filter((l) => l.status === 'pending')
                          .length > 0
                          ? pickLang(
                              lang,
                              `${notificationHookLogs.filter((l) => l.status === 'pending').length} notifikasi menunggu konfirmasi penjualan.`,
                              `${notificationHookLogs.filter((l) => l.status === 'pending').length} notifications awaiting sale confirmation.`,
                            )
                          : pickLang(
                              lang,
                              'Tangkap notifikasi pembayaran QRIS, e-wallet, & bank otomatis.',
                              'Capture QRIS, e-wallet, & bank payment notifications automatically.',
                            )}
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.receiptSettings && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('receipt-settings')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoReceiptOutline
                        className="h-6 w-6"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Receipt Settings
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                          {receiptSettings.paperWidth}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        Atur koneksi printer thermal, tata letak struk, pajak &amp;
                        salinan cetak.
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                {effectivePermissions.backupRestore && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('backup-restore')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoServerOutline className="h-6 w-6" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Backup & Restore
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                          JSON
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {backupData.products.length}{' '}
                        {pickLang(lang, 'produk', 'products')} ·{' '}
                        {backupData.transactions.length}{' '}
                        {pickLang(lang, 'transaksi', 'transactions')} ·{' '}
                        {pickLang(
                          lang,
                          'Ekspor & pulihkan data toko.',
                          'Export & restore store data.',
                        )}
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
            )}

            {/* Personalize Section */}
            {(effectivePermissions.themes || !isPwaInstalled) && (
              <div className="space-y-2.5 border-t border-line/10 pt-5">
                <p className="px-1 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
                  Personalize
                </p>

                {effectivePermissions.themes && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('themes')}
                    className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                      <IoColorPaletteOutline
                        className="h-6 w-6"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-ink">
                          Themes
                        </span>
                        <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                          {activeSurfaceOption.label}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-ink-muted">
                        <span
                          aria-hidden="true"
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-line/20"
                          style={{backgroundColor: activeAccentOption.hex}}
                        />
                        <span className="truncate">
                          {surfaceSummaryLabel} · {pickLang(lang, 'Aksen', 'Accent')}{' '}
                          {activeAccentOption.label}
                        </span>
                      </p>
                    </div>

                    <IoChevronForward
                      className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                )}

                <PWAInstallButton variant="card" />
              </div>
            )}

            {/* Logout Button */}
            <div className="border-t border-line/10 pt-4">
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600 dark:text-rose-400 transition-colors hover:border-rose-500/50 hover:bg-rose-500/15 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <IoLogOutOutline className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{pickLang(lang, 'Logout', 'Sign Out')}</span>
              </button>
            </div>
          </motion.div>
        ) : activeSection === 'profile' ? (
          <motion.div
            key="settings-profile"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Edit Profile Picture */}
              <div className="rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
                <span className="mb-3 block text-xs font-medium text-ink-3">
                  Foto Profil
                </span>
                <div className="flex items-center gap-4">
                  {profileDraft.avatarDataUrl ? (
                    <img
                      src={profileDraft.avatarDataUrl}
                      alt="Preview foto profil"
                      className="h-18 w-18 shrink-0 rounded-full border border-accent/50 object-cover"
                    />
                  ) : (
                    <div className="flex h-18 w-18 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent">
                      <IoPersonOutline className="h-8 w-8" aria-hidden="true" />
                    </div>
                  )}

                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-accent/45 bg-accent/15 px-3.5 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
                    >
                      <IoCameraOutline className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {profileDraft.avatarDataUrl
                          ? 'Ganti Foto'
                          : 'Upload Foto'}
                      </span>
                    </button>

                    {profileDraft.avatarDataUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors hover:bg-rose-500/20"
                      >
                        <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Edit Username, Nomor Telepon, Email */}
              <div className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
                <div>
                  <label
                    htmlFor="profile-username"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Username
                  </label>
                  <input
                    id="profile-username"
                    type="text"
                    required
                    value={profileDraft.username}
                    onChange={(e) =>
                      setProfileDraft((prev) => ({
                        ...prev,
                        username: e.target.value,
                      }))
                    }
                    placeholder="Masukkan username"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-phone"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nomor Telepon
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={profileDraft.phone}
                    onChange={(e) =>
                      setProfileDraft((prev) => ({
                        ...prev,
                        phone: e.target.value,
                      }))
                    }
                    placeholder="Contoh: 0812-3456-7890"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profile-email"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={profileDraft.email}
                    onChange={(e) =>
                      setProfileDraft((prev) => ({
                        ...prev,
                        email: e.target.value,
                      }))
                    }
                    placeholder="contoh@email.com"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                  />
                </div>
              </div>

              {/* Ubah Kata Sandi */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
                    <IoLockClosedOutline className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ink">Kata Sandi</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {hasExistingPassword
                        ? 'Kata sandi akun sudah aktif.'
                        : 'Atur kata sandi untuk keamanan akun.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openPasswordModal}
                  className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-accent/45 bg-accent/15 px-3.5 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span>Ubah Kata Sandi</span>
                </button>
              </div>

              <button
                type="submit"
                className="min-h-[46px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
              >
                Simpan Profil
              </button>
            </form>
          </motion.div>
        ) : activeSection === 'themes' ? (
          <motion.div
            key="settings-themes"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsThemesSection
              themeSettings={themeSettings}
              onSaveThemeSettings={onSaveThemeSettings}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'store' ? (
          <motion.div
            key="settings-store"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsStoreSection
              merchants={merchants}
              activeMerchantId={activeMerchantId}
              activeBranchId={activeBranchId}
              activeRole={activeRole}
              staffList={staffList}
              products={backupData.products}
              categories={backupData.categories}
              onSaveMerchants={onSaveMerchants}
              onSaveStaffList={onSaveStaffList}
              onSelectMerchant={onSelectMerchant}
              onSelectBranch={onSelectBranch}
              onRequestConfirm={onRequestConfirm}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'product-management' ? (
          <motion.div
            key="settings-product-management"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsProductManagementSection
              merchants={merchants}
              activeMerchantId={activeMerchantId}
              activeBranchId={activeBranchId}
              activeRole={activeRole}
              products={backupData.products}
              categories={backupData.categories}
              promotions={promotions}
              onSavePromotions={onSavePromotions}
              recipes={recipes}
              onSaveRecipes={onSaveRecipes}
              onSaveMerchants={onSaveMerchants}
              onSelectMerchant={onSelectMerchant}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'receipt-settings' ? (
          <motion.div
            key="settings-receipt-settings"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsReceiptSection
              receiptSettings={receiptSettings}
              onSaveReceiptSettings={onSaveReceiptSettings}
              storeName={activeMerchant?.name || pdfSettings.storeName}
              storeAddress={pdfSettings.storeAddress}
              branchName={
                activeBranchId === ''
                  ? 'Semua Cabang'
                  : activeBranch?.name ?? 'Cabang Pusat'
              }
              cashierName={activeStaffMember?.name || userProfile.username}
              storeLogoDataUrl={pdfSettings.storeLogoDataUrl}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'staff' ? (
          <motion.div
            key="settings-staff"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsStaffSection
              staffList={staffList}
              activeStaffId={activeStaffId}
              activeRole={activeRole}
              merchants={merchants}
              activeMerchantId={activeMerchantId}
              rolePermissions={rolePermissions}
              onSaveRolePermissions={onSaveRolePermissions}
              onSaveStaffList={onSaveStaffList}
              onSyncStaffInvite={onSyncStaffInvite}
              roleInfoOpen={staffRoleInfoOpen}
              onCloseRoleInfo={onCloseStaffRoleInfo}
              onRequestConfirm={onRequestConfirm}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'notification-hook' ? (
          <motion.div
            key="settings-notification-hook"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsNotificationHookSection
              settings={notificationHookSettings}
              onSaveSettings={onSaveNotificationHookSettings}
              logs={notificationHookLogs}
              products={backupData.products}
              onProcessIncomingHook={onProcessIncomingHook}
              onRecordPendingHook={onRecordPendingHook}
              onIgnorePendingHook={onIgnorePendingHook}
              onDeleteHookLog={onDeleteHookLog}
              onClearHookLogs={onClearHookLogs}
              onNotify={onNotify}
            />
          </motion.div>
        ) : activeSection === 'backup-restore' ? (
          <motion.div
            key="settings-backup-restore"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsBackupSection
              backupData={backupData}
              lastBackupAt={lastBackupAt}
              onBackupCompleted={onBackupCompleted}
              onRestoreBackup={onRestoreBackup}
              onRunHeavyTask={onRunHeavyTask}
              onRequestConfirm={onRequestConfirm}
              onNotify={onNotify}
            />
          </motion.div>
        ) : (
          <motion.div
            key="settings-template-report"
            initial={{opacity: 0, x: 14}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 10, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
            <SettingsTemplateReportSection
              draft={draft}
              setDraft={setDraft}
              categories={backupData.categories}
              staffList={staffList}
              activeStaffMember={activeStaffMember}
              onSavePdfSettings={onSavePdfSettings}
              onRunHeavyTask={onRunHeavyTask}
              onRequestConfirm={onRequestConfirm}
              onNotify={onNotify}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popup Ubah Kata Sandi */}
      <AnimatePresence>
        {passwordModalOpen && (
          <motion.div
            key="change-password-modal"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
            onClick={closePasswordModal}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="change-password-modal-title"
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-line/15 bg-surface/68 p-5 shadow-2xl backdrop-blur-[10px] backdrop-saturate-150"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
                    <IoLockClosedOutline className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id="change-password-modal-title"
                      className="text-base font-bold text-ink"
                    >
                      Ubah Kata Sandi
                    </h2>
                    <p className="text-[11px] text-ink-muted">
                      Buat kata sandi yang kuat untuk akun Anda.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePasswordModal}
                  aria-label="Tutup popup ubah kata sandi"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line/15 text-ink-3 transition-colors hover:bg-line/[0.08] hover:text-ink"
                >
                  <IoClose className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSavePassword} noValidate className="space-y-4">
                {hasExistingPassword && (
                  <div>
                    <label
                      htmlFor="profile-old-password"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Kata Sandi Lama
                    </label>
                    <div className="relative">
                      <input
                        id="profile-old-password"
                        type={showOldPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={oldPasswordDraft}
                        onChange={(e) => {
                          setOldPasswordDraft(e.target.value);
                          if (passwordFormError) setPasswordFormError('');
                        }}
                        placeholder="Masukkan kata sandi saat ini"
                        className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOldPassword((prev) => !prev)}
                        aria-label={
                          showOldPassword
                            ? 'Sembunyikan kata sandi lama'
                            : 'Tampilkan kata sandi lama'
                        }
                        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                      >
                        {showOldPassword ? (
                          <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="profile-new-password"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      id="profile-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      autoFocus
                      value={newPasswordDraft}
                      onChange={(e) => {
                        setNewPasswordDraft(e.target.value);
                        if (passwordFormError) setPasswordFormError('');
                      }}
                      placeholder="Masukkan kata sandi baru"
                      className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={
                        showNewPassword
                          ? 'Sembunyikan kata sandi baru'
                          : 'Tampilkan kata sandi baru'
                      }
                      className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                    >
                      {showNewPassword ? (
                        <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Checklist Syarat Kata Sandi */}
                  <div className="mt-2.5 space-y-1.5 rounded-xl border border-line/10 bg-canvas/45 p-3">
                    <p className="text-[11px] font-semibold text-ink-3">
                      Syarat kata sandi:
                    </p>
                    <ul className="space-y-1 text-xs">
                      {[
                        {
                          ok: passwordRules.minLength,
                          label: 'Minimal 8 karakter',
                        },
                        {
                          ok: passwordRules.hasUppercase,
                          label: 'Huruf Kapital (A–Z)',
                        },
                        {
                          ok: passwordRules.hasLowercase,
                          label: 'Huruf kecil (a–z)',
                        },
                        {
                          ok: passwordRules.hasNumber,
                          label: 'Angka (0–9)',
                        },
                        {
                          ok: passwordRules.hasSymbol,
                          label: 'Symbol (contoh: ! @ # $ % & *)',
                        },
                      ].map((rule) => (
                        <li
                          key={rule.label}
                          className={`flex items-center gap-2 transition-colors ${
                            rule.ok
                              ? 'font-medium text-emerald-600 dark:text-emerald-400'
                              : 'text-ink-muted'
                          }`}
                        >
                          {rule.ok ? (
                            <IoCheckmarkCircle
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <IoEllipseOutline
                              className="h-4 w-4 shrink-0 opacity-60"
                              aria-hidden="true"
                            />
                          )}
                          <span>{rule.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profile-confirm-password"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Konfirmasi Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      id="profile-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPasswordDraft}
                      onChange={(e) => {
                        setConfirmPasswordDraft(e.target.value);
                        if (passwordFormError) setPasswordFormError('');
                      }}
                      placeholder="Ulangi kata sandi baru"
                      className={`h-11 w-full rounded-xl border bg-canvas/55 pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] focus:outline-none ${
                        isConfirmMismatch
                          ? 'border-rose-500/60 focus:border-rose-500'
                          : 'border-line/15 focus:border-accent'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? 'Sembunyikan konfirmasi kata sandi'
                          : 'Tampilkan konfirmasi kata sandi'
                      }
                      className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink"
                    >
                      {showConfirmPassword ? (
                        <IoEyeOffOutline className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <IoEyeOutline className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {isConfirmMismatch && (
                    <p className="mt-1.5 text-xs font-medium text-rose-500">
                      Konfirmasi kata sandi belum cocok.
                    </p>
                  )}
                  {isConfirmMatch && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <IoCheckmarkCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Konfirmasi kata sandi cocok.</span>
                    </p>
                  )}
                </div>

                {passwordFormError && (
                  <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {passwordFormError}
                  </p>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closePasswordModal}
                    className="min-h-[44px] flex-1 cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
                  >
                    Simpan Kata Sandi
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
