import {AnimatePresence, motion} from 'motion/react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {createPortal} from 'react-dom';
import {
  IoAdd,
  IoCameraOutline,
  IoCheckmark,
  IoCheckmarkDoneOutline,
  IoChevronDown,
  IoClose,
  IoCreateOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoHelpCircleOutline,
  IoKeyOutline,
  IoLockClosedOutline,
  IoPersonOutline,
  IoShieldCheckmarkOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  DEFAULT_MERCHANT_ID,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_ACCESS_ITEMS,
  STAFF_ROLE_OPTIONS,
  type ManagedRole,
  type MerchantAccount,
  type RoleAccessKey,
  type RolePermissionsMap,
  type StaffMember,
  type StaffRole,
} from '../data/masterDataStore.ts';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {generateSaltHex, hashSecretWithSalt} from '../utils/passwordHash.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import type {ToastTone} from './ToastContainer.tsx';

interface CustomDropdownOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface DropdownFloatingPos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  openUp: boolean;
}

function ThemedCustomDropdown({
  id,
  label,
  value,
  options,
  placeholder = 'Pilih opsi',
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: CustomDropdownOption[];
  placeholder?: string;
  onChange: (nextValue: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [floatingPos, setFloatingPos] = useState<DropdownFloatingPos | null>(
    null,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const computeFloatingPos = useCallback((): DropdownFloatingPos | null => {
    const el = triggerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const padding = 12;
    const gap = 6;
    const spaceBelow = Math.max(0, viewportH - rect.bottom - padding - gap);
    const spaceAbove = Math.max(0, rect.top - padding - gap);
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(240, Math.max(120, availableSpace));
    const width = Math.min(rect.width, viewportW - padding * 2);
    const left = Math.max(
      padding,
      Math.min(rect.left, viewportW - width - padding),
    );

    return openUp
      ? {
          left,
          width,
          bottom: viewportH - rect.top + gap,
          maxHeight,
          openUp: true,
        }
      : {
          left,
          width,
          top: rect.bottom + gap,
          maxHeight,
          openUp: false,
        };
  }, []);

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const nextPos = computeFloatingPos();
    setFloatingPos(nextPos);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !containerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    const handleViewportChange = (e?: Event) => {
      if (
        e?.target instanceof Node &&
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      const nextPos = computeFloatingPos();
      if (nextPos) {
        setFloatingPos(nextPos);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, computeFloatingPos]);

  const selectedOption =
    options.find((opt) => opt.value === value) ?? options[0] ?? null;

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="mb-1.5 block text-xs font-medium text-ink-3"
      >
        {label}
      </label>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-canvas px-3.5 text-left text-sm transition-colors focus:outline-none ${
          open
            ? 'border-accent ring-1 ring-accent/40'
            : 'border-line/15 hover:border-line/30'
        }`}
      >
        <span className="min-w-0 flex-1 truncate font-medium text-ink">
          {selectedOption?.label ?? placeholder}
        </span>
        <IoChevronDown
          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && floatingPos && (
              <motion.div
                initial={{
                  opacity: 0,
                  y: floatingPos.openUp ? 4 : -4,
                  scale: 0.98,
                }}
                animate={{opacity: 1, y: 0, scale: 1}}
                exit={{
                  opacity: 0,
                  y: floatingPos.openUp ? 4 : -4,
                  scale: 0.98,
                }}
                transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
                style={{
                  left: floatingPos.left,
                  width: floatingPos.width,
                  top: floatingPos.top,
                  bottom: floatingPos.bottom,
                }}
                className="fixed z-[80] overflow-hidden rounded-xl border border-line/15 bg-surface-elevated/95 backdrop-blur-[14px] shadow-[0_14px_34px_rgba(0,0,0,0.32)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
              >
                <ul
                  ref={menuRef}
                  role="listbox"
                  aria-labelledby={id}
                  style={{maxHeight: floatingPos.maxHeight}}
                  className="touch-pan-y overflow-y-auto overscroll-y-contain p-1.5"
                >
                  {options.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <li
                        key={opt.value}
                        role="option"
                        aria-selected={isSelected}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChange(opt.value);
                            setOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-accent/15 font-bold text-accent'
                              : 'font-medium text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate">{opt.label}</p>
                            {opt.sublabel && (
                              <p className="truncate text-[10px] text-ink-muted">
                                {opt.sublabel}
                              </p>
                            )}
                          </div>
                          {isSelected && (
                            <IoCheckmark
                              className="h-4 w-4 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

interface SettingsStaffSectionProps {
  staffList: StaffMember[];
  activeStaffId: string;
  activeRole: StaffRole;
  merchants: MerchantAccount[];
  activeMerchantId: string;
  rolePermissions: RolePermissionsMap;
  onSaveRolePermissions: (next: RolePermissionsMap) => void;
  onSaveStaffList: (nextList: StaffMember[], nextActiveId?: string) => void;
  onSyncStaffInvite?: (member: StaffMember) => Promise<void>;
  roleInfoOpen?: boolean;
  onCloseRoleInfo?: () => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

function getRoleLabel(role: StaffRole): string {
  return STAFF_ROLE_OPTIONS.find((r) => r.id === role)?.label ?? 'Kasir';
}

export default function SettingsStaffSection({
  staffList,
  activeStaffId,
  activeRole,
  merchants,
  activeMerchantId,
  rolePermissions,
  onSaveRolePermissions,
  onSaveStaffList,
  onSyncStaffInvite,
  roleInfoOpen = false,
  onCloseRoleInfo,
  onRequestConfirm,
  onNotify,
}: SettingsStaffSectionProps) {
  const isOwner = activeRole === 'owner';

  // Owner can filter by a specific merchant or see ALL merchants at once
  const [merchantFilter, setMerchantFilter] = useState<string>(
    () => activeMerchantId || merchants[0]?.id || DEFAULT_MERCHANT_ID,
  );

  useEffect(() => {
    if (!isOwner) {
      setMerchantFilter(activeMerchantId || DEFAULT_MERCHANT_ID);
    }
  }, [isOwner, activeMerchantId]);

  const activeMerchant =
    merchants.find(
      (m) =>
        m.id ===
        (merchantFilter === 'all' ? activeMerchantId : merchantFilter),
    ) ??
    merchants[0] ??
    null;

  // Add / Edit full staff modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState<StaffRole>('kasir');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [pinDraft, setPinDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [showPasswordDraft, setShowPasswordDraft] = useState(false);
  const [merchantDraft, setMerchantDraft] = useState('');
  const [branchDraft, setBranchDraft] = useState('');
  const [avatarDraft, setAvatarDraft] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Quick Edit Akses modal
  const [roleEditingMember, setRoleEditingMember] =
    useState<StaffMember | null>(null);
  const [roleEditDraft, setRoleEditDraft] = useState<StaffRole>('kasir');
  const [merchantEditDraft, setMerchantEditDraft] = useState('');
  const [branchEditDraft, setBranchEditDraft] = useState('');

  // Owner Role Permission Control Modal
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);
  const [permRoleTab, setPermRoleTab] = useState<ManagedRole>('manager');

  useHardwareBack(modalOpen, () => setModalOpen(false), 20);
  useHardwareBack(
    roleEditingMember !== null,
    () => setRoleEditingMember(null),
    20,
  );
  useHardwareBack(
    permissionsModalOpen,
    () => setPermissionsModalOpen(false),
    20,
  );

  useEffect(() => {
    if (
      !modalOpen &&
      !roleInfoOpen &&
      !roleEditingMember &&
      !permissionsModalOpen
    ) {
      return;
    }
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [modalOpen, roleInfoOpen, roleEditingMember, permissionsModalOpen]);

  const currentMerchantId = activeMerchant?.id ?? DEFAULT_MERCHANT_ID;
  const unassignedEmployees = staffList.filter(
    (m) => !m.merchantId && m.role !== 'owner',
  );
  const scopedStaffList =
    isOwner && merchantFilter === 'all'
      ? staffList.filter((m) => m.role === 'owner' || Boolean(m.merchantId))
      : staffList.filter(
          (m) => m.role === 'owner' || m.merchantId === currentMerchantId,
        );

  const totalOwnerCount = staffList.filter((m) => m.role === 'owner').length;

  const orderedStaffList = [...scopedStaffList].sort((a, b) => {
    if (a.id === activeStaffId) return -1;
    if (b.id === activeStaffId) return 1;
    return 0;
  });

  const inactiveStaffCount = scopedStaffList.filter((m) => !m.isActive).length;

  const isSoleOwnerRoleEditing = Boolean(
    roleEditingMember &&
      roleEditingMember.role === 'owner' &&
      totalOwnerCount <= 1,
  );

  const canManageTargetMember = (member: StaffMember) => {
    if (isOwner) return true;
    return member.role !== 'owner' && member.role !== 'manager';
  };

  const getBranchesForMerchantId = (mId: string) =>
    merchants.find((m) => m.id === mId)?.branches ?? [];

  const getBranchDropdownOptions = (mId: string): CustomDropdownOption[] => {
    const branches = getBranchesForMerchantId(mId);
    return [
      {
        value: '',
        label: 'Semua Cabang',
        sublabel: 'Bisa memilih cabang saat masuk',
      },
      ...branches.map((b) => ({
        value: b.id,
        label: b.name,
        sublabel: b.isActive === false ? 'Cabang sedang nonaktif' : b.address,
      })),
    ];
  };

  const merchantDropdownOptions: CustomDropdownOption[] = merchants.map((m) => ({
    value: m.id,
    label: m.name,
    sublabel: `${m.code} · ${m.branches.length} cabang`,
  }));

  const openAddModal = () => {
    const targetMId = currentMerchantId;
    const targetBranches = getBranchesForMerchantId(targetMId);
    setEditingMemberId(null);
    setNameDraft('');
    setRoleDraft('kasir');
    setPhoneDraft('');
    setEmailDraft('');
    setPinDraft('');
    setPasswordDraft('');
    setShowPasswordDraft(false);
    setMerchantDraft(targetMId);
    setBranchDraft(targetBranches[0]?.id ?? '');
    setAvatarDraft('');
    setModalOpen(true);
  };

  const openEditFullModal = (member: StaffMember) => {
    if (!canManageTargetMember(member)) {
      onNotify(
        'Hanya Owner yang dapat mengedit akun Owner atau Manager',
        'error',
      );
      return;
    }
    const targetMId = member.merchantId || currentMerchantId;
    setEditingMemberId(member.id);
    setNameDraft(member.name);
    setRoleDraft(member.role);
    setPhoneDraft(member.phone);
    setEmailDraft(member.email);
    setPinDraft(member.pin);
    setPasswordDraft('');
    setShowPasswordDraft(false);
    setMerchantDraft(targetMId);
    setBranchDraft(member.assignedBranchId ?? '');
    setAvatarDraft(member.avatarDataUrl);
    setModalOpen(true);
  };

  const openRoleModal = (member: StaffMember) => {
    if (!canManageTargetMember(member)) {
      onNotify(
        'Hanya Owner yang dapat mengubah akses Owner atau Manager',
        'error',
      );
      return;
    }
    setRoleEditingMember(member);
    setRoleEditDraft(member.role);
    setMerchantEditDraft(member.merchantId || currentMerchantId);
    setBranchEditDraft(member.assignedBranchId ?? '');
  };

  const handleActivateAllStaff = () => {
    if (!isOwner) return;
    const idsInScope = new Set(scopedStaffList.map((m) => m.id));
    onSaveStaffList(
      staffList.map((m) =>
        idsInScope.has(m.id) ? {...m, isActive: true} : m,
      ),
    );
    onNotify('Semua akun staff diaktifkan', 'success');
  };

  const handleSaveRoleOnly = (e: FormEvent) => {
    e.preventDefault();
    if (!roleEditingMember) return;
    if (!isOwner && (roleEditDraft === 'owner' || roleEditDraft === 'manager')) {
      onNotify('Hanya Owner yang dapat memberikan akses Owner/Manager', 'error');
      return;
    }
    const nextRole: StaffRole = isSoleOwnerRoleEditing ? 'owner' : roleEditDraft;
    const nextMerchantId =
      nextRole === 'owner'
        ? ''
        : isOwner
          ? merchantEditDraft || currentMerchantId
          : roleEditingMember.merchantId || currentMerchantId;
    const nextList = staffList.map((m) =>
      m.id === roleEditingMember.id
        ? {
            ...m,
            role: nextRole,
            merchantId: nextMerchantId,
            assignedBranchId: nextRole === 'owner' ? '' : branchEditDraft,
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

  const handleSaveStaff = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = nameDraft.trim();
    const cleanedPhone = phoneDraft.trim();
    const cleanedEmail = emailDraft.trim();
    const normalizedPhone = cleanedPhone.replace(/\D/g, '');
    if (!cleanedName) {
      onNotify('Username staff tidak boleh kosong', 'error');
      return;
    }
    const cleanedPin = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (cleanedPin && cleanedPin.length < 4) {
      onNotify('PIN minimal 4 digit angka (atau kosongkan)', 'error');
      return;
    }
    if (!isOwner && (roleDraft === 'owner' || roleDraft === 'manager')) {
      onNotify('Hanya Owner yang dapat menetapkan akses Owner/Manager', 'error');
      return;
    }

    const targetMId = isOwner
      ? merchantDraft || currentMerchantId
      : currentMerchantId;

    if (editingMemberId) {
      const existing = staffList.find((m) => m.id === editingMemberId);
      if (!existing) return;
      const isSoleOwner =
        existing.role === 'owner' && totalOwnerCount <= 1 && roleDraft !== 'owner';
      const resolvedRole: StaffRole = isSoleOwner ? 'owner' : roleDraft;
      const salt = existing.passwordSalt || generateSaltHex(12);
      const nextPassword =
        passwordDraft.trim().length > 0
          ? passwordDraft
          : existing.password ?? '';
      const nextPasswordHash =
        passwordDraft.trim().length > 0
          ? await hashSecretWithSalt(passwordDraft, salt)
          : existing.passwordHash;
      const nextPinHash =
        cleanedPin.length > 0
          ? await hashSecretWithSalt(cleanedPin, salt)
          : undefined;
      const nextMember: StaffMember = {
        ...existing,
        name: cleanedName,
        role: resolvedRole,
        phone: cleanedPhone,
        email: cleanedEmail,
        pin: cleanedPin,
        password: nextPassword,
        hasPassword: Boolean(nextPassword || nextPasswordHash || existing.hasPassword),
        passwordHash: nextPasswordHash,
        passwordSalt: salt,
        hasPin: Boolean(cleanedPin || nextPinHash),
        pinHash: nextPinHash,
        avatarDataUrl: avatarDraft,
        merchantId: resolvedRole === 'owner' ? '' : targetMId,
        assignedBranchId: resolvedRole === 'owner' ? '' : branchDraft,
        isActive: resolvedRole === 'owner' ? true : existing.isActive,
      };
      onSaveStaffList(
        staffList.map((m) => (m.id === editingMemberId ? nextMember : m)),
      );
      if (onSyncStaffInvite) {
        void onSyncStaffInvite(nextMember);
      }
      onNotify(`Data "${cleanedName}" diperbarui`, 'success');
      setModalOpen(false);
      return;
    }

    const unassignedMatch = staffList.find((m) => {
      if (m.merchantId || m.role === 'owner') return false;
      const sameEmail =
        cleanedEmail.length > 0 &&
        m.email.trim().toLowerCase() === cleanedEmail.toLowerCase();
      const samePhone =
        normalizedPhone.length >= 6 &&
        m.phone.replace(/\D/g, '') === normalizedPhone;
      const sameName =
        m.name.trim().toLowerCase() === cleanedName.toLowerCase();
      return sameEmail || samePhone || sameName;
    });

    if (unassignedMatch) {
      const salt = unassignedMatch.passwordSalt || generateSaltHex(12);
      const nextPassword =
        passwordDraft.trim().length > 0
          ? passwordDraft
          : unassignedMatch.password ?? '';
      const nextPasswordHash =
        passwordDraft.trim().length > 0
          ? await hashSecretWithSalt(passwordDraft, salt)
          : unassignedMatch.passwordHash;
      const nextPinHash =
        cleanedPin.length > 0
          ? await hashSecretWithSalt(cleanedPin, salt)
          : unassignedMatch.pinHash;
      const linkedMember: StaffMember = {
        ...unassignedMatch,
        name: cleanedName,
        role: roleDraft,
        phone: cleanedPhone || unassignedMatch.phone,
        email: cleanedEmail || unassignedMatch.email,
        pin: cleanedPin || unassignedMatch.pin,
        password: nextPassword,
        hasPassword: Boolean(nextPassword || nextPasswordHash || unassignedMatch.hasPassword),
        passwordHash: nextPasswordHash,
        passwordSalt: salt,
        hasPin: Boolean(cleanedPin || nextPinHash || unassignedMatch.hasPin),
        pinHash: nextPinHash,
        avatarDataUrl: avatarDraft || unassignedMatch.avatarDataUrl,
        isActive: true,
        merchantId: roleDraft === 'owner' ? '' : targetMId,
        assignedBranchId: roleDraft === 'owner' ? '' : branchDraft,
      };
      onSaveStaffList(
        staffList.map((m) => (m.id === unassignedMatch.id ? linkedMember : m)),
      );
      if (onSyncStaffInvite) {
        void onSyncStaffInvite(linkedMember);
      }
      const targetMerchantName =
        merchants.find((m) => m.id === targetMId)?.name ?? 'Merchant';
      onNotify(
        roleDraft === 'owner'
          ? `Akun "${cleanedName}" ditetapkan sebagai Owner`
          : `Akun "${cleanedName}" ditempatkan ke ${targetMerchantName} (${getRoleLabel(roleDraft)})`,
        'success',
      );
      setModalOpen(false);
      return;
    }

    if (passwordDraft.trim().length === 0) {
      onNotify(
        'Kata sandi login wajib dibuat agar staff dapat masuk ke akun',
        'error',
      );
      return;
    }

    const salt = generateSaltHex(12);
    const passwordHash = await hashSecretWithSalt(passwordDraft, salt);
    const pinHash =
      cleanedPin.length > 0
        ? await hashSecretWithSalt(cleanedPin, salt)
        : undefined;

    const newMember: StaffMember = {
      id: crypto.randomUUID(),
      name: cleanedName,
      role: roleDraft,
      phone: cleanedPhone,
      email: cleanedEmail,
      pin: cleanedPin,
      password: passwordDraft,
      hasPassword: true,
      passwordHash,
      passwordSalt: salt,
      hasPin: Boolean(pinHash),
      pinHash,
      avatarDataUrl: avatarDraft,
      isActive: true,
      createdAt: new Date().toISOString(),
      merchantId: roleDraft === 'owner' ? '' : targetMId,
      assignedBranchId: roleDraft === 'owner' ? '' : branchDraft,
    };
    onSaveStaffList([...staffList, newMember]);
    if (onSyncStaffInvite) {
      void onSyncStaffInvite(newMember);
    }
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
    if (!canManageTargetMember(member)) {
      onNotify(
        'Hanya Owner yang dapat mengubah status Owner atau Manager',
        'error',
      );
      return;
    }
    if (member.role === 'owner' && totalOwnerCount <= 1 && member.isActive) {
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
    if (!canManageTargetMember(member)) {
      onNotify('Hanya Owner yang dapat menghapus akun Owner atau Manager', 'error');
      return;
    }
    if (member.role === 'owner' && totalOwnerCount <= 1) {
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

  const handleToggleRolePermission = (
    role: ManagedRole,
    key: RoleAccessKey,
  ) => {
    if (!isOwner) return;
    const currentSet = rolePermissions[role] ?? DEFAULT_ROLE_PERMISSIONS[role];
    onSaveRolePermissions({
      ...rolePermissions,
      [role]: {
        ...currentSet,
        [key]: !currentSet[key],
      },
    });
  };

  const roleChoicesForModal = isOwner
    ? STAFF_ROLE_OPTIONS
    : STAFF_ROLE_OPTIONS.filter(
        (opt) => opt.id === 'admin' || opt.id === 'kasir',
      );

  const modalBranches = getBranchesForMerchantId(
    merchantDraft || currentMerchantId,
  );
  const editRoleBranches = getBranchesForMerchantId(
    merchantEditDraft || currentMerchantId,
  );

  return (
    <div className="space-y-4">
      {/* Info Merchant & Filter Cakupan (Owner Bisa Kontrol Semua Merchant) */}
      {activeMerchant && (
        <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-muted">
                {isOwner && merchantFilter === 'all'
                  ? 'Cakupan Kontrol Owner'
                  : 'Merchant Aktif'}
              </p>
              <p className="truncate text-sm font-bold text-ink">
                {isOwner && merchantFilter === 'all'
                  ? `Semua Merchant (${merchants.length} Toko)`
                  : activeMerchant.name}
              </p>
            </div>
            <span className="shrink-0 rounded-lg border border-accent/35 bg-accent/10 px-2 py-1 text-[11px] font-bold tracking-wide text-accent">
              {isOwner && merchantFilter === 'all'
                ? 'FULL CONTROL'
                : activeMerchant.code}
            </span>
          </div>

          {isOwner && merchants.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setMerchantFilter('all')}
                className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  merchantFilter === 'all'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                }`}
              >
                Semua Merchant
              </button>
              {merchants.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMerchantFilter(m.id)}
                  className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                    merchantFilter === m.id
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          )}

          {isOwner && (
            <div className="flex items-center justify-between gap-2 border-t border-line/10 pt-2.5">
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-ink-2">
                <IoShieldCheckmarkOutline
                  className="h-3.5 w-3.5 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span className="truncate">Kontrol Hak Akses Peran</span>
              </span>
              <button
                type="button"
                onClick={() => setPermissionsModalOpen(true)}
                className="inline-flex min-h-[28px] shrink-0 cursor-pointer items-center rounded-lg border border-accent/35 bg-accent/10 px-2.5 text-[11px] font-bold text-accent transition-colors hover:bg-accent/20"
              >
                Atur
              </button>
            </div>
          )}
        </div>
      )}

      {/* Employee Baru Menunggu Penempatan */}
      {unassignedEmployees.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 backdrop-blur-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink">
              Pendaftar Employee Menunggu Penempatan
            </span>
            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
              {unassignedEmployees.length} Akun
            </span>
          </div>
          <div className="space-y-2">
            {unassignedEmployees.map((emp) => (
              <div
                key={emp.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line/15 bg-surface/80 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink">
                    {emp.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                    {[emp.phone, emp.email].filter(Boolean).join(' · ') ||
                      'Belum ada kontak'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEditFullModal(emp)}
                  className="min-h-[34px] shrink-0 cursor-pointer rounded-xl bg-accent px-3 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
                >
                  Tempatkan
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header List Akun Aktif */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
          Daftar Akun Staff
        </span>
        <div className="flex items-center gap-2">
          {isOwner && inactiveStaffCount > 0 && (
            <button
              type="button"
              onClick={handleActivateAllStaff}
              className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-lg bg-accent/15 px-2.5 text-[11px] font-bold text-accent transition-colors hover:bg-accent/25"
            >
              <IoCheckmarkDoneOutline
                className="h-3.5 w-3.5"
                aria-hidden="true"
              />
              <span>Aktifkan Semua</span>
            </button>
          )}
          <span className="text-xs text-ink-muted tabular-nums">
            <span className="font-semibold text-ink">
              {scopedStaffList.length}
            </span>{' '}
            Akun
          </span>
        </div>
      </div>

      {/* Daftar Staff */}
      <div className="space-y-2.5 pb-16">
        {orderedStaffList.map((member) => {
          const isCurrent = member.id === activeStaffId;
          const isTargetOwner = member.role === 'owner';
          const canManageThis = canManageTargetMember(member);
          const canDelete =
            canManageThis &&
            !(isTargetOwner && totalOwnerCount <= 1) &&
            !isCurrent;
          const canToggle =
            canManageThis &&
            !isCurrent &&
            !(isTargetOwner && totalOwnerCount <= 1);
          const memberMerchant =
            merchants.find((m) => m.id === member.merchantId) ?? activeMerchant;
          const memberBranches = memberMerchant?.branches ?? [];
          const branchBadgeLabel =
            member.role === 'owner' && !member.assignedBranchId
              ? 'Semua Cabang'
              : memberBranches.find((b) => b.id === member.assignedBranchId)
                  ?.name ?? 'Semua Cabang';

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
              className={`rounded-2xl border p-3.5 backdrop-blur-[10px] backdrop-saturate-150 transition-colors ${
                isCurrent
                  ? 'border-accent/55 bg-accent/[0.07]'
                  : 'border-line/15 bg-surface/65'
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
                        isTargetOwner
                          ? 'border-accent/40 bg-accent/15 text-accent'
                          : 'border-line/15 bg-line/[0.05] text-ink-3'
                      }`}
                    >
                      {isTargetOwner ? (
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
                      <span className="inline-flex shrink-0 items-center rounded-md border border-line/15 bg-canvas/50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-3">
                        {isTargetOwner
                          ? 'Pemilik Usaha'
                          : isOwner && merchantFilter === 'all' && memberMerchant
                            ? `${memberMerchant.name} · ${branchBadgeLabel}`
                            : branchBadgeLabel}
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

                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      {(member.password || member.hasPassword) && (
                        <p className="inline-flex items-center gap-1 text-[10px] text-ink-subtle">
                          <IoLockClosedOutline
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>Sandi Aktif</span>
                        </p>
                      )}
                      {(member.pin || member.hasPin) && (
                        <p className="inline-flex items-center gap-1 text-[10px] text-ink-subtle">
                          <IoKeyOutline
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>PIN Aktif</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Toggle Aktif/Nonaktif + Hapus */}
                {canManageThis && (!isTargetOwner || isOwner) && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {canToggle && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={member.isActive}
                        aria-label={`${member.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${member.name}`}
                        onClick={() => handleToggleStaffActive(member)}
                        className="flex min-h-[38px] cursor-pointer items-center justify-center rounded-lg px-1"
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
                    )}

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

              {/* Aksi Akun: Edit Data Lengkap & Edit Akses */}
              {canManageThis && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line/10 pt-2.5">
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => openEditFullModal(member)}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-canvas/50 px-3 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-accent/45 hover:text-accent"
                    >
                      <IoCreateOutline
                        className="h-3.5 w-3.5 text-accent"
                        aria-hidden="true"
                      />
                      <span>Edit Data</span>
                    </button>
                  )}

                  {(!isTargetOwner || isOwner) && (
                    <button
                      type="button"
                      onClick={() => openRoleModal(member)}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-canvas/50 px-3 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-accent/45 hover:text-accent"
                    >
                      <IoShieldCheckmarkOutline
                        className="h-3.5 w-3.5 text-accent"
                        aria-hidden="true"
                      />
                      <span>Edit Akses</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Tambah / Edit Data Lengkap Staff */}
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
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/90 p-5 backdrop-blur-[14px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <h2
                  id="staff-modal-title"
                  className="text-base font-bold text-ink"
                >
                  {editingMemberId ? 'Edit Data Staff' : 'Tambah Akun Staff'}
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
                    Username
                  </label>
                  <input
                    id="staff-name"
                    type="text"
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Masukkan username staff"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink-3">
                    Akses (Jabatan)
                  </span>
                  <div
                    className={`grid gap-2 ${
                      roleChoicesForModal.length === 4
                        ? 'grid-cols-2 sm:grid-cols-4'
                        : 'grid-cols-2'
                    }`}
                  >
                    {roleChoicesForModal.map((opt) => {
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

                {(isOwner || !editingMemberId) && (
                  <div>
                    <label
                      htmlFor="staff-password"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      {editingMemberId
                        ? 'Kata Sandi Baru (kosongkan jika tetap)'
                        : 'Kata Sandi Login'}
                    </label>
                    <div className="relative">
                      <input
                        id="staff-password"
                        type={showPasswordDraft ? 'text' : 'password'}
                        value={passwordDraft}
                        onChange={(e) => setPasswordDraft(e.target.value)}
                        placeholder={
                          editingMemberId
                            ? 'Isi untuk mengganti sandi staff'
                            : 'Wajib untuk akun baru (opsional jika akun Employee sudah daftar)'
                        }
                        className="h-11 w-full rounded-xl border border-line/15 bg-canvas pl-3.5 pr-11 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswordDraft((p) => !p)}
                        aria-label={
                          showPasswordDraft
                            ? 'Sembunyikan kata sandi'
                            : 'Tampilkan kata sandi'
                        }
                        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted hover:text-ink"
                      >
                        {showPasswordDraft ? (
                          <IoEyeOffOutline
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        ) : (
                          <IoEyeOutline
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {isOwner && merchants.length > 1 && roleDraft !== 'owner' && (
                  <ThemedCustomDropdown
                    id="staff-merchant-dropdown"
                    label="Penempatan Toko / Merchant"
                    value={merchantDraft || currentMerchantId}
                    options={merchantDropdownOptions}
                    onChange={(nextMId) => {
                      setMerchantDraft(nextMId);
                      const nextBranches = getBranchesForMerchantId(nextMId);
                      setBranchDraft(nextBranches[0]?.id ?? '');
                    }}
                  />
                )}

                {modalBranches.length > 0 && roleDraft !== 'owner' && (
                  <ThemedCustomDropdown
                    id="staff-branch-dropdown"
                    label="Penempatan Cabang / Toko"
                    value={branchDraft}
                    options={getBranchDropdownOptions(
                      merchantDraft || currentMerchantId,
                    )}
                    onChange={setBranchDraft}
                  />
                )}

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
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/90 p-5 backdrop-blur-[14px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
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
                {roleChoicesForModal.map((opt) => {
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
                          : 'border-line/15 bg-canvas/50 hover:border-line/30'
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

                {isOwner && merchants.length > 1 && roleEditDraft !== 'owner' && (
                  <div className="pt-1.5">
                    <ThemedCustomDropdown
                      id="staff-edit-merchant-dropdown"
                      label="Penempatan Toko / Merchant"
                      value={merchantEditDraft || currentMerchantId}
                      options={merchantDropdownOptions}
                      onChange={(nextMId) => {
                        setMerchantEditDraft(nextMId);
                        const nextBranches = getBranchesForMerchantId(nextMId);
                        setBranchEditDraft(nextBranches[0]?.id ?? '');
                      }}
                    />
                  </div>
                )}

                {editRoleBranches.length > 0 && roleEditDraft !== 'owner' && (
                  <div className="pt-1.5">
                    <ThemedCustomDropdown
                      id="staff-edit-branch-dropdown"
                      label="Penempatan Cabang / Toko"
                      value={branchEditDraft}
                      options={getBranchDropdownOptions(
                        merchantEditDraft || currentMerchantId,
                      )}
                      onChange={setBranchEditDraft}
                    />
                  </div>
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

      {/* Modal Kontrol Hak Akses Peran (Owner Only) */}
      <AnimatePresence>
        {permissionsModalOpen && isOwner && (
          <motion.div
            key="owner-permissions-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-permissions-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPermissionsModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/90 p-5 backdrop-blur-[14px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-line/10 pb-3">
                <div className="flex items-center gap-2">
                  <IoShieldCheckmarkOutline
                    className="h-5 w-5 text-accent"
                    aria-hidden="true"
                  />
                  <h2
                    id="owner-permissions-title"
                    className="text-base font-bold text-ink"
                  >
                    Kontrol Hak Akses
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPermissionsModalOpen(false)}
                  aria-label="Tutup kontrol hak akses"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-[11px] text-ink">
                <span className="font-bold text-accent">Owner</span> memiliki
                kontrol penuh atas seluruh fitur dan tidak dapat dibatasi. Atur
                akses untuk peran di bawah ini:
              </div>

              {/* Role Tabs: Manager / Admin / Kasir */}
              <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-line/15 bg-canvas/55 p-1">
                {(['manager', 'admin', 'kasir'] as ManagedRole[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setPermRoleTab(role)}
                    className={`min-h-[36px] cursor-pointer rounded-lg text-xs font-bold transition-colors ${
                      permRoleTab === role
                        ? 'bg-accent text-on-accent'
                        : 'text-ink-2 hover:bg-line/[0.06]'
                    }`}
                  >
                    {getRoleLabel(role)}
                  </button>
                ))}
              </div>

              <div className="mt-3.5 space-y-2">
                {ROLE_ACCESS_ITEMS.map((item) => {
                  const enabled =
                    rolePermissions[permRoleTab]?.[item.key] ??
                    DEFAULT_ROLE_PERMISSIONS[permRoleTab][item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-line/15 bg-canvas/45 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          {item.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${item.label} untuk ${getRoleLabel(permRoleTab)}`}
                        onClick={() =>
                          handleToggleRolePermission(permRoleTab, item.key)
                        }
                        className="flex min-h-[34px] shrink-0 cursor-pointer items-center justify-center rounded-lg px-1"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                            enabled ? 'bg-accent' : 'bg-line/20'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                              enabled
                                ? 'translate-x-[18px] bg-on-accent'
                                : 'translate-x-[3px] bg-ink-3'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveRolePermissions(DEFAULT_ROLE_PERMISSIONS);
                    onNotify('Hak akses peran dikembalikan ke standar', 'info');
                  }}
                  className="min-h-[40px] cursor-pointer rounded-xl border border-line/15 px-3.5 py-2 text-xs font-semibold text-ink-2 hover:bg-line/[0.06]"
                >
                  Reset Standar
                </button>
                <button
                  type="button"
                  onClick={() => setPermissionsModalOpen(false)}
                  className="min-h-[40px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent hover:bg-accent-hover"
                >
                  Selesai
                </button>
              </div>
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
              if (e.target === e.currentTarget) onCloseRoleInfo?.();
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="w-full max-w-md rounded-2xl border border-line/15 bg-surface/90 p-5 backdrop-blur-[14px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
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
                  onClick={() => onCloseRoleInfo?.()}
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
                      className="rounded-xl border border-line/10 bg-canvas/45 p-3"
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
                  onClick={() => onCloseRoleInfo?.()}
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
