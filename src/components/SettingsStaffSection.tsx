import {AnimatePresence, motion} from 'motion/react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  IoAdd,
  IoArrowBack,
  IoCameraOutline,
  IoCheckmark,
  IoClose,
  IoHelpCircleOutline,
  IoKeyOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoShieldCheckmarkOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  STAFF_ROLE_OPTIONS,
  type StaffMember,
  type StaffRole,
} from '../data/masterDataStore.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsStaffSectionProps {
  staffList: StaffMember[];
  activeStaffId: string;
  onSaveStaffList: (nextList: StaffMember[], nextActiveId?: string) => void;
  onSwitchActiveStaff?: (staffId: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onBack: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

function getRoleLabel(role: StaffRole): string {
  return STAFF_ROLE_OPTIONS.find((r) => r.id === role)?.label ?? 'Kasir';
}

export default function SettingsStaffSection({
  staffList,
  activeStaffId,
  onSaveStaffList,
  onRequestConfirm,
  onBack,
  onNotify,
}: SettingsStaffSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState<StaffRole>('kasir');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [pinDraft, setPinDraft] = useState('');
  const [avatarDraft, setAvatarDraft] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Keterangan Hak Akses modal & Edit Akses modal
  const [roleInfoOpen, setRoleInfoOpen] = useState(false);
  const [roleEditingMember, setRoleEditingMember] =
    useState<StaffMember | null>(null);
  const [roleEditDraft, setRoleEditDraft] = useState<StaffRole>('kasir');

  useEffect(() => {
    if (!modalOpen && !roleInfoOpen && !roleEditingMember) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [modalOpen, roleInfoOpen, roleEditingMember]);

  const ownerCount = staffList.filter((m) => m.role === 'owner').length;

  const orderedStaffList = [...staffList].sort((a, b) => {
    if (a.id === activeStaffId) return -1;
    if (b.id === activeStaffId) return 1;
    return 0;
  });

  const isSoleOwnerRoleEditing = Boolean(
    roleEditingMember && roleEditingMember.role === 'owner' && ownerCount <= 1,
  );

  const openAddModal = () => {
    setNameDraft('');
    setRoleDraft('kasir');
    setPhoneDraft('');
    setEmailDraft('');
    setPinDraft('');
    setAvatarDraft('');
    setModalOpen(true);
  };

  const openRoleModal = (member: StaffMember) => {
    setRoleEditingMember(member);
    setRoleEditDraft(member.role);
  };

  const handleSaveRoleOnly = (e: FormEvent) => {
    e.preventDefault();
    if (!roleEditingMember) return;
    const nextRole: StaffRole = isSoleOwnerRoleEditing ? 'owner' : roleEditDraft;
    const nextList = staffList.map((m) =>
      m.id === roleEditingMember.id
        ? {
            ...m,
            role: nextRole,
            isActive: nextRole === 'owner' ? true : m.isActive,
          }
        : m,
    );
    onSaveStaffList(nextList);
    onNotify(
      `Akses ${roleEditingMember.name} diubah ke ${getRoleLabel(nextRole)}`,
      'success',
    );
    setRoleEditingMember(null);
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
      onNotify('Ukuran foto maksimal 2 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarDraft(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStaff = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = nameDraft.trim();
    if (!cleanedName) {
      onNotify('Nama staff tidak boleh kosong', 'error');
      return;
    }
    const cleanedPin = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (cleanedPin && cleanedPin.length < 4) {
      onNotify('PIN minimal 4 digit angka (atau kosongkan)', 'error');
      return;
    }

    const newMember: StaffMember = {
      id: crypto.randomUUID(),
      name: cleanedName,
      role: roleDraft,
      phone: phoneDraft.trim(),
      email: emailDraft.trim(),
      pin: cleanedPin,
      avatarDataUrl: avatarDraft,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    onSaveStaffList([...staffList, newMember]);
    onNotify(
      `Staff "${cleanedName}" (${getRoleLabel(roleDraft)}) ditambahkan`,
      'success',
    );
    setModalOpen(false);
  };

  const handleToggleStaffActive = (member: StaffMember) => {
    if (member.id === activeStaffId) {
      onNotify('Tidak dapat menonaktifkan akun yang sedang dipakai', 'error');
      return;
    }
    if (member.role === 'owner' && ownerCount <= 1 && member.isActive) {
      onNotify('Akun Owner utama tidak boleh dinonaktifkan', 'error');
      return;
    }
    const nextActive = !member.isActive;
    const nextList = staffList.map((m) =>
      m.id === member.id ? {...m, isActive: nextActive} : m,
    );
    onSaveStaffList(nextList);
    onNotify(
      `${member.name} ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      'info',
    );
  };

  const handleDeleteStaff = (member: StaffMember) => {
    if (member.role === 'owner' && ownerCount <= 1) {
      onNotify('Akun Owner utama tidak dapat dihapus', 'error');
      return;
    }
    if (member.id === activeStaffId) {
      onNotify('Ganti ke akun lain terlebih dahulu sebelum menghapus', 'error');
      return;
    }
    onRequestConfirm({
      title: 'Hapus Akun Staff?',
      message: `Akun "${member.name}" (${getRoleLabel(member.role)}) akan dihapus permanen dari daftar staff.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        const nextList = staffList.filter((m) => m.id !== member.id);
        onSaveStaffList(nextList);
        onNotify(`Akun "${member.name}" dihapus`, 'info');
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="mb-1 flex items-center justify-between gap-2">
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
            <IoPeopleOutline className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-ink">Management Staff</h1>
            <p className="mt-0.5 text-xs text-ink-muted">
              Kelola akun Owner, Manager, Admin, dan Kasir.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRoleInfoOpen(true)}
          aria-label="Keterangan Hak Akses"
          title="Keterangan Hak Akses"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-line/15 bg-surface/90 text-accent transition-colors hover:border-accent/50 hover:bg-accent/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoHelpCircleOutline className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Header List Akun Aktif */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
          Akun Aktif
        </span>
        <span className="text-xs text-ink-muted tabular-nums">
          <span className="font-semibold text-ink">{staffList.length}</span>{' '}
          Akun
        </span>
      </div>

      {/* Daftar Staff */}
      <div className="space-y-2.5 pb-16">
        {orderedStaffList.map((member) => {
          const isCurrent = member.id === activeStaffId;
          const isOwner = member.role === 'owner';
          const canDelete = !(isOwner && ownerCount <= 1) && !isCurrent;
          const canToggle = !isCurrent && !isOwner;
          const roleClass =
            member.role === 'owner'
              ? 'bg-accent/15 text-accent'
              : member.role === 'manager'
                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                : member.role === 'admin'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-line/[0.08] text-ink-3';

          return (
            <div
              key={member.id}
              className={`rounded-2xl border p-3.5 transition-colors ${
                isCurrent
                  ? 'border-accent/55 bg-accent/[0.07]'
                  : 'border-line/15 bg-surface/90'
              } ${member.isActive ? 'opacity-100' : 'opacity-65'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {member.avatarDataUrl ? (
                    <img
                      src={member.avatarDataUrl}
                      alt={`Foto ${member.name}`}
                      className="h-11 w-11 shrink-0 rounded-full border border-accent/40 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                        isOwner
                          ? 'border-accent/40 bg-accent/15 text-accent'
                          : 'border-line/15 bg-line/[0.05] text-ink-3'
                      }`}
                    >
                      {isOwner ? (
                        <IoShieldCheckmarkOutline
                          className="h-5 w-5"
                          aria-hidden="true"
                        />
                      ) : (
                        <IoPersonOutline
                          className="h-5 w-5"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink">
                        {member.name}
                      </p>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${roleClass}`}
                      >
                        {getRoleLabel(member.role)}
                      </span>
                    </div>

                    {member.phone || member.email ? (
                      <div className="mt-1.5 space-y-1 text-xs text-ink-muted">
                        {member.phone && (
                          <p className="truncate tabular-nums text-ink-3">
                            {member.phone}
                          </p>
                        )}
                        {member.email && (
                          <p className="truncate">{member.email}</p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-ink-muted">
                        Belum ada kontak
                      </p>
                    )}

                    {member.pin && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-ink-subtle">
                        <IoKeyOutline className="h-3 w-3" aria-hidden="true" />
                        <span>PIN Akses Aktif</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Toggle Aktif/Nonaktif di kiri ikon Trash (khusus non-Owner) */}
                {!isOwner && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={member.isActive}
                      disabled={!canToggle}
                      aria-label={`${member.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${member.name}`}
                      onClick={() => handleToggleStaffActive(member)}
                      className="flex min-h-[38px] cursor-pointer items-center justify-center rounded-lg px-1 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                          member.isActive ? 'bg-accent' : 'bg-line/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                            member.isActive
                              ? 'translate-x-[18px] bg-on-accent'
                              : 'translate-x-[3px] bg-ink-3'
                          }`}
                        />
                      </span>
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(member)}
                        aria-label={`Hapus ${member.name}`}
                        className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <IoTrashOutline
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Aksi Akun: Edit Akses (non-Owner) */}
              {!isOwner && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line/10 pt-2.5">
                  <button
                    type="button"
                    onClick={() => openRoleModal(member)}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-canvas/70 px-3 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-accent/45 hover:text-accent"
                  >
                    <IoShieldCheckmarkOutline
                      className="h-3.5 w-3.5 text-accent"
                      aria-hidden="true"
                    />
                    <span>Edit Akses</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Tambah / Edit Staff */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            key="staff-form-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-modal-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/35 p-4 backdrop-blur-[14px] dark:bg-black/50"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/82 p-5 backdrop-blur-[20px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <h2
                  id="staff-modal-title"
                  className="text-base font-bold text-ink"
                >
                  Tambah Akun Staff
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Tutup modal staff"
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveStaff} className="mt-4 space-y-4">
                {/* Foto Staff */}
                <div className="flex items-center gap-3.5">
                  {avatarDraft ? (
                    <img
                      src={avatarDraft}
                      alt="Preview foto staff"
                      className="h-14 w-14 shrink-0 rounded-full border border-accent/45 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/15 text-accent">
                      <IoPersonOutline className="h-7 w-7" aria-hidden="true" />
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
                      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/45 bg-accent/15 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
                    >
                      <IoCameraOutline className="h-4 w-4" aria-hidden="true" />
                      <span>{avatarDraft ? 'Ganti Foto' : 'Upload Foto'}</span>
                    </button>
                    {avatarDraft && (
                      <button
                        type="button"
                        onClick={() => setAvatarDraft('')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center rounded-xl border border-line/15 px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-rose-500"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="staff-name"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nama Staff
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink-3">
                    Akses (Jabatan)
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {STAFF_ROLE_OPTIONS.map((opt) => {
                      const selected = roleDraft === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setRoleDraft(opt.id)}
                          className={`min-h-[40px] cursor-pointer rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                            selected
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/15 bg-canvas text-ink-2 hover:border-line/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="staff-phone"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Nomor Telepon
                    </label>
                    <input
                      id="staff-phone"
                      type="tel"
                      value={phoneDraft}
                      onChange={(e) => setPhoneDraft(e.target.value)}
                      placeholder="Opsional"
                      className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="staff-pin"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      PIN Akses (4–6 digit)
                    </label>
                    <input
                      id="staff-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinDraft}
                      onChange={(e) =>
                        setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="Opsional"
                      className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm tracking-widest text-ink placeholder:tracking-normal placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="staff-email"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Email
                  </label>
                  <input
                    id="staff-email"
                    type="email"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    placeholder="Opsional"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[44px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-line/[0.06]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Edit Akses Jabatan */}
      <AnimatePresence>
        {roleEditingMember && (
          <motion.div
            key="staff-edit-role-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-edit-role-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) setRoleEditingMember(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/35 p-4 backdrop-blur-[14px] dark:bg-black/50"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/82 p-5 backdrop-blur-[20px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line/10 pb-3">
                <div className="min-w-0">
                  <h2
                    id="staff-edit-role-title"
                    className="text-base font-bold text-ink"
                  >
                    Edit Akses
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-accent">
                    {roleEditingMember.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleEditingMember(null)}
                  aria-label="Tutup modal edit akses"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveRoleOnly} className="mt-4 space-y-2.5">
                {STAFF_ROLE_OPTIONS.map((opt) => {
                  const selected = roleEditDraft === opt.id;
                  const disabled = isSoleOwnerRoleEditing && opt.id !== 'owner';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={selected}
                      onClick={() => setRoleEditDraft(opt.id)}
                      className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        selected
                          ? 'border-accent bg-accent/15'
                          : 'border-line/15 bg-canvas/70 hover:border-line/30'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">{opt.label}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                          {opt.description}
                        </p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-accent bg-accent text-on-accent'
                            : 'border-line/30'
                        }`}
                      >
                        {selected && (
                          <IoCheckmark className="h-3 w-3" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  );
                })}

                {isSoleOwnerRoleEditing && (
                  <p className="pt-1 text-[11px] text-ink-muted">
                    Minimal harus ada 1 akun Owner utama di toko.
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRoleEditingMember(null)}
                    className="min-h-[42px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-xs font-medium text-ink-2 hover:bg-line/[0.06]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent hover:bg-accent-hover"
                  >
                    Simpan Akses
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Keterangan Hak Akses (?) */}
      <AnimatePresence>
        {roleInfoOpen && (
          <motion.div
            key="staff-role-info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-role-info-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) setRoleInfoOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/35 p-4 backdrop-blur-[14px] dark:bg-black/50"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="w-full max-w-md rounded-2xl border border-line/15 bg-surface/82 p-5 backdrop-blur-[20px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line/10 pb-3">
                <div className="flex items-center gap-2">
                  <IoHelpCircleOutline
                    className="h-5 w-5 text-accent"
                    aria-hidden="true"
                  />
                  <h2
                    id="staff-role-info-title"
                    className="text-base font-bold text-ink"
                  >
                    Keterangan Hak Akses
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setRoleInfoOpen(false)}
                  aria-label="Tutup keterangan akses"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {STAFF_ROLE_OPTIONS.map((roleOpt) => {
                  const badgeClass =
                    roleOpt.id === 'owner'
                      ? 'bg-accent/15 text-accent'
                      : roleOpt.id === 'manager'
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : roleOpt.id === 'admin'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-line/[0.08] text-ink-3';
                  return (
                    <div
                      key={roleOpt.id}
                      className="rounded-xl border border-line/10 bg-canvas/65 p-3"
                    >
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold leading-none ${badgeClass}`}
                      >
                        {roleOpt.label}
                      </span>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
                        {roleOpt.description}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => setRoleInfoOpen(false)}
                  className="min-h-[40px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent hover:bg-accent-hover"
                >
                  Mengerti
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Action Button Tambah Staff (sebelah kanan) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40">
        <div className="mx-auto flex max-w-2xl justify-end px-4 sm:px-6">
          <button
            type="button"
            onClick={openAddModal}
            aria-label="Tambah Staff"
            title="Tambah Staff"
            className="pointer-events-auto inline-flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_8px_24px_color-mix(in_oklab,var(--epos-accent)_35%,transparent)] transition-all duration-150 hover:bg-accent-hover active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <IoAdd
              className="h-7 w-7 shrink-0 [&_path]:[stroke-width:56]"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
