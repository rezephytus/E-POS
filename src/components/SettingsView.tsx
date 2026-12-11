import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import {
  IoArrowBack,
  IoCameraOutline,
  IoChevronForward,
  IoColorPaletteOutline,
  IoHelpCircleOutline,
  IoLogOutOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoRefreshOutline,
  IoServerOutline,
  IoSettingsOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  STAFF_ROLE_OPTIONS,
  SURFACE_THEME_OPTIONS,
  getSystemPrefersDark,
  resolveEffectiveAccentTokens,
  type EposBackupData,
  type PaperSize,
  type PdfExportSettings,
  type StaffMember,
  type ThemeSettings,
  type UserProfile,
} from '../data/masterDataStore.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import SettingsBackupSection from './SettingsBackupSection.tsx';
import SettingsStaffSection from './SettingsStaffSection.tsx';
import SettingsTemplateReportSection from './SettingsTemplateReportSection.tsx';
import SettingsThemesSection from './SettingsThemesSection.tsx';
import type {ToastTone} from './ToastContainer.tsx';

export type SettingsSectionId =
  | 'profile'
  | 'template-report'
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
  onSaveStaffList: (nextList: StaffMember[], nextActiveId?: string) => void;
  onSwitchActiveStaff: (staffId: string) => void;
  backupData: EposBackupData;
  lastBackupAt: string | null;
  onBackupCompleted: (isoTimestamp: string) => void;
  onRestoreBackup: (data: EposBackupData) => void;
  staffRoleInfoOpen?: boolean;
  onCloseStaffRoleInfo?: () => void;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onLogout: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const SECTION_HEADER_META: Record<
  SettingsSectionId,
  {title: string; subtitle: string}
> = {
  profile: {
    title: 'Profile Setting',
    subtitle: 'Ubah foto profil, username, nomor telepon, dan email Anda.',
  },
  'template-report': {
    title: 'Template Report',
    subtitle:
      'Sesuaikan template file, aturan kategori, instansi, tanda tangan, dan tata letak PDF.',
  },
  themes: {
    title: 'Themes',
    subtitle:
      'Pilih mode tampilan, ikuti sistem perangkat, dan atur warna aksen kustom.',
  },
  staff: {
    title: 'Management Staff',
    subtitle: 'Kelola akun Owner, Manager, Admin, dan Kasir.',
  },
  'backup-restore': {
    title: 'Backup & Restore',
    subtitle:
      'Cadangkan seluruh data toko ke file JSON atau pulihkan data dari cadangan.',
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
  const meta = SECTION_HEADER_META[activeSection];

  const renderSectionIcon = () => {
    switch (activeSection) {
      case 'profile':
        return <IoSettingsOutline className="h-5 w-5" aria-hidden="true" />;
      case 'template-report':
        return <PaperGearIcon className="h-5 w-5" />;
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
      <div className="flex h-9 items-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoArrowBack className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali</span>
        </button>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
            {renderSectionIcon()}
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-ink">{meta.title}</h1>
            <p className="mt-0.5 text-xs text-ink-muted">{meta.subtitle}</p>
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
  onSaveStaffList,
  onSwitchActiveStaff,
  backupData,
  lastBackupAt,
  onBackupCompleted,
  onRestoreBackup,
  staffRoleInfoOpen = false,
  onCloseStaffRoleInfo,
  onRunHeavyTask,
  onRequestConfirm,
  onLogout,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<PdfExportSettings>(pdfSettings);
  const [profileDraft, setProfileDraft] = useState<UserProfile>(userProfile);
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'auto'});
    }
  }, [activeSection]);

  useEffect(() => {
    setDraft(pdfSettings);
  }, [pdfSettings]);

  useEffect(() => {
    setProfileDraft(userProfile);
  }, [userProfile]);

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

  const activeStaffMember =
    staffList.find((m) => m.id === activeStaffId) ?? staffList[0] ?? null;
  const activeRoleLabel =
    STAFF_ROLE_OPTIONS.find((r) => r.id === activeStaffMember?.role)?.label ??
    'Owner';
  const primaryOwner =
    staffList.find((m) => m.role === 'owner') ?? staffList[0] ?? null;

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

            {/* Menu Pengaturan Lainnya (Terpisah dari Profil) */}
            <div className="space-y-3 border-t border-line/10 pt-5">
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
                    {pdfSettings.weeklyTemplate || pdfSettings.monthlyTemplate
                      ? [
                          pdfSettings.weeklyTemplate
                            ? `Mingguan: ${pdfSettings.weeklyTemplate.fileName}`
                            : null,
                          pdfSettings.monthlyTemplate
                            ? `Bulanan: ${pdfSettings.monthlyTemplate.fileName}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : 'Atur kop, ukuran kertas, margin & upload template Excel/CSV/PDF Mingguan & Bulanan.'}
                  </p>
                </div>

                <IoChevronForward
                  className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => onSelectSection('themes')}
                className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
                  <IoColorPaletteOutline className="h-6 w-6" aria-hidden="true" />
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
                      {surfaceSummaryLabel} · Aksen {activeAccentOption.label}
                    </span>
                  </p>
                </div>

                <IoChevronForward
                  className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </button>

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
                      Management Staff
                    </span>
                    <span className="shrink-0 rounded-md border border-line/10 bg-line/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3 tabular-nums">
                      {staffList.length} Akun
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    Owner: {primaryOwner?.name ?? 'Kasir E·POS'} · Aktif:{' '}
                    {activeStaffMember?.name ?? '-'} ({activeRoleLabel})
                  </p>
                </div>

                <IoChevronForward
                  className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </button>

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
                    {backupData.products.length} produk ·{' '}
                    {backupData.transactions.length} transaksi · Ekspor & pulihkan data toko.
                  </p>
                </div>

                <IoChevronForward
                  className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Logout Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600 dark:text-rose-400 transition-colors hover:border-rose-500/50 hover:bg-rose-500/15 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <IoLogOutOutline className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Logout</span>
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
              onSaveStaffList={onSaveStaffList}
              onSwitchActiveStaff={onSwitchActiveStaff}
              roleInfoOpen={staffRoleInfoOpen}
              onCloseRoleInfo={onCloseStaffRoleInfo}
              onRequestConfirm={onRequestConfirm}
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
    </section>
  );
}
