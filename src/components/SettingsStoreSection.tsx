import {useEffect, useState, type FormEvent} from 'react';
import {
  IoAdd,
  IoCheckmark,
  IoCheckmarkDoneOutline,
  IoClose,
  IoCreateOutline,
  IoLocationOutline,
  IoPricetagOutline,
  IoStorefrontOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  DEFAULT_MERCHANT_ID,
  generateMerchantCode,
  isProductSoldInBranch,
  type CategoryItem,
  type MerchantAccount,
  type MerchantBranch,
  type ProductItem,
  type StaffMember,
  type StaffRole,
} from '../data/masterDataStore.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import SettingsProductManagementSection from './SettingsProductManagementSection.tsx';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsStoreSectionProps {
  merchants: MerchantAccount[];
  activeMerchantId: string;
  activeBranchId: string;
  activeRole: StaffRole;
  staffList: StaffMember[];
  products: ProductItem[];
  categories: CategoryItem[];
  onSaveMerchants: (next: MerchantAccount[]) => void;
  onSaveStaffList: (nextList: StaffMember[], nextActiveId?: string) => void;
  onSelectMerchant: (merchantId: string) => void;
  onSelectBranch: (branchId: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

export default function SettingsStoreSection({
  merchants,
  activeMerchantId,
  activeBranchId,
  activeRole,
  staffList,
  products,
  categories,
  onSaveMerchants,
  onSaveStaffList,
  onSelectMerchant,
  onSelectBranch,
  onRequestConfirm,
  onNotify,
}: SettingsStoreSectionProps) {
  const isOwner = activeRole === 'owner';
  const activeMerchant =
    merchants.find((m) => m.id === activeMerchantId) ?? merchants[0] ?? null;
  const branches = activeMerchant?.branches ?? [];

  const [storeTab, setStoreTab] = useState<'toko' | 'produk'>('toko');
  const [storeNameDraft, setStoreNameDraft] = useState(
    activeMerchant?.name ?? '',
  );
  const [newMerchantName, setNewMerchantName] = useState('');
  const [showAddMerchant, setShowAddMerchant] = useState(false);

  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');

  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchAddress, setEditBranchAddress] = useState('');

  useEffect(() => {
    setStoreNameDraft(activeMerchant?.name ?? '');
    setEditingBranchId(null);
  }, [activeMerchant?.id, activeMerchant?.name]);

  if (!activeMerchant) {
    return (
      <div className="rounded-2xl border border-line/15 bg-surface/65 p-5 text-center text-xs text-ink-muted backdrop-blur-[10px]">
        Belum ada data usaha / merchant.
      </div>
    );
  }

  const trimmedStoreName = storeNameDraft.trim();
  const isStoreNameDirty =
    trimmedStoreName.length > 0 && trimmedStoreName !== activeMerchant.name;

  const activeBranchCount = branches.filter((b) => b.isActive !== false).length;
  const hasInactiveBranch = activeBranchCount < branches.length;
  const hasAnyInactiveStoreOrBranch = merchants.some(
    (m) => m.isActive === false || m.branches.some((b) => b.isActive === false),
  );

  const handleActivateAllStoresAndBranches = () => {
    onSaveMerchants(
      merchants.map((m) => ({
        ...m,
        isActive: true,
        branches: m.branches.map((b) => ({...b, isActive: true})),
      })),
    );
    onNotify('Semua toko dan cabang diaktifkan', 'success');
  };

  const handleActivateAllBranchesInMerchant = () => {
    onSaveMerchants(
      merchants.map((m) =>
        m.id === activeMerchant.id
          ? {
              ...m,
              isActive: true,
              branches: m.branches.map((b) => ({...b, isActive: true})),
            }
          : m,
      ),
    );
    if (isOwner) {
      onSelectBranch('');
    }
    onNotify(`Semua cabang di ${activeMerchant.name} diaktifkan`, 'success');
  };

  const handleToggleMerchantActive = (merchant: MerchantAccount) => {
    if (!isOwner) return;
    const nextActive = merchant.isActive === false;
    onSaveMerchants(
      merchants.map((m) =>
        m.id === merchant.id ? {...m, isActive: nextActive} : m,
      ),
    );
    onNotify(
      `Toko "${merchant.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      'info',
    );
  };

  const handleToggleBranchActive = (branch: MerchantBranch) => {
    const nextActive = branch.isActive === false;
    onSaveMerchants(
      merchants.map((m) =>
        m.id === activeMerchant.id
          ? {
              ...m,
              branches: m.branches.map((b) =>
                b.id === branch.id ? {...b, isActive: nextActive} : b,
              ),
            }
          : m,
      ),
    );
    onNotify(
      `Cabang "${branch.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      'info',
    );
  };

  const handleSaveStoreName = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedStoreName) {
      onNotify('Nama usaha / toko tidak boleh kosong', 'error');
      return;
    }
    onSaveMerchants(
      merchants.map((m) =>
        m.id === activeMerchant.id
          ? {
              ...m,
              name: trimmedStoreName,
              code: m.code || generateMerchantCode(trimmedStoreName, merchants),
            }
          : m,
      ),
    );
    onNotify(`Nama toko diperbarui menjadi "${trimmedStoreName}"`, 'success');
  };

  const handleAddMerchant = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const cleaned = newMerchantName.trim();
    if (!cleaned) {
      onNotify('Nama usaha / toko tidak boleh kosong', 'error');
      return;
    }
    if (
      merchants.some(
        (m) => m.name.trim().toLowerCase() === cleaned.toLowerCase(),
      )
    ) {
      onNotify('Nama usaha / toko sudah ada', 'error');
      return;
    }

    const nowIso = new Date().toISOString();
    const newBranchId = `branch-${crypto.randomUUID().slice(0, 8)}`;
    const newMerchantId = `merchant-${crypto.randomUUID().slice(0, 8)}`;
    const newMerchant: MerchantAccount = {
      id: newMerchantId,
      name: cleaned,
      code: generateMerchantCode(cleaned, merchants),
      isActive: true,
      disabledProductIds: [],
      branches: [
        {
          id: newBranchId,
          name: 'Cabang Pusat',
          isActive: true,
          disabledProductIds: [],
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
    };

    onSaveMerchants([...merchants, newMerchant]);
    onSelectMerchant(newMerchantId);
    onSelectBranch(newBranchId);
    setNewMerchantName('');
    setShowAddMerchant(false);
    onNotify(
      `Toko "${cleaned}" (${newMerchant.code}) berhasil ditambahkan`,
      'success',
    );
  };

  const handleDeleteMerchant = (merchant: MerchantAccount) => {
    if (!isOwner || merchants.length <= 1) return;
    onRequestConfirm({
      title: 'Hapus Toko / Merchant?',
      message: `Toko "${merchant.name}" beserta seluruh cabangnya akan dihapus. Staff yang terdaftar akan dipindahkan statusnya.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        const remaining = merchants.filter((m) => m.id !== merchant.id);
        onSaveMerchants(remaining);
        const affectedStaff = staffList.some(
          (s) => s.merchantId === merchant.id,
        );
        if (affectedStaff) {
          onSaveStaffList(
            staffList.map((s) =>
              s.merchantId === merchant.id
                ? {...s, merchantId: '', assignedBranchId: ''}
                : s,
            ),
          );
        }
        if (activeMerchant.id === merchant.id && remaining[0]) {
          onSelectMerchant(remaining[0].id);
          if (remaining[0].branches[0]) {
            onSelectBranch(remaining[0].branches[0].id);
          }
        }
        onNotify(`Toko "${merchant.name}" dihapus`, 'info');
      },
    });
  };

  const handleAddBranch = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = newBranchName.trim();
    const cleanedAddress = newBranchAddress.trim();
    if (!cleanedName) {
      onNotify('Nama cabang tidak boleh kosong', 'error');
      return;
    }
    if (
      branches.some(
        (b) => b.name.trim().toLowerCase() === cleanedName.toLowerCase(),
      )
    ) {
      onNotify('Nama cabang sudah ada di toko ini', 'error');
      return;
    }

    const created: MerchantBranch = {
      id: `branch-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanedName,
      address: cleanedAddress || undefined,
      isActive: true,
      disabledProductIds: [],
      createdAt: new Date().toISOString(),
    };

    onSaveMerchants(
      merchants.map((m) =>
        m.id === activeMerchant.id
          ? {...m, branches: [...m.branches, created]}
          : m,
      ),
    );
    setNewBranchName('');
    setNewBranchAddress('');
    onNotify(`Cabang "${cleanedName}" ditambahkan`, 'success');
  };

  const startEditBranch = (branch: MerchantBranch) => {
    setEditingBranchId(branch.id);
    setEditBranchName(branch.name);
    setEditBranchAddress(branch.address ?? '');
  };

  const handleSaveEditBranch = (branchId: string) => {
    const cleanedName = editBranchName.trim();
    const cleanedAddress = editBranchAddress.trim();
    if (!cleanedName) {
      onNotify('Nama cabang tidak boleh kosong', 'error');
      return;
    }
    if (
      branches.some(
        (b) =>
          b.id !== branchId &&
          b.name.trim().toLowerCase() === cleanedName.toLowerCase(),
      )
    ) {
      onNotify('Nama cabang sudah digunakan', 'error');
      return;
    }

    onSaveMerchants(
      merchants.map((m) =>
        m.id === activeMerchant.id
          ? {
              ...m,
              branches: m.branches.map((b) =>
                b.id === branchId
                  ? {
                      ...b,
                      name: cleanedName,
                      address: cleanedAddress || undefined,
                    }
                  : b,
              ),
            }
          : m,
      ),
    );
    setEditingBranchId(null);
    onNotify(`Cabang "${cleanedName}" diperbarui`, 'success');
  };

  const handleDeleteBranch = (branch: MerchantBranch) => {
    if (branches.length <= 1) {
      onNotify('Minimal harus ada 1 cabang utama di toko ini', 'error');
      return;
    }
    onRequestConfirm({
      title: 'Hapus Cabang Toko?',
      message: `Cabang "${branch.name}" akan dihapus dari ${activeMerchant.name}. Staff di cabang ini akan dialihkan ke semua cabang.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        const remainingBranches = branches.filter((b) => b.id !== branch.id);
        onSaveMerchants(
          merchants.map((m) =>
            m.id === activeMerchant.id
              ? {...m, branches: remainingBranches}
              : m,
          ),
        );
        const hasStaffInDeletedBranch = staffList.some(
          (s) =>
            (s.merchantId || DEFAULT_MERCHANT_ID) === activeMerchant.id &&
            s.assignedBranchId === branch.id,
        );
        if (hasStaffInDeletedBranch) {
          onSaveStaffList(
            staffList.map((s) =>
              (s.merchantId || DEFAULT_MERCHANT_ID) === activeMerchant.id &&
              s.assignedBranchId === branch.id
                ? {...s, assignedBranchId: ''}
                : s,
            ),
          );
        }
        if (activeBranchId === branch.id && remainingBranches[0]) {
          onSelectBranch(remainingBranches[0].id);
        }
        onNotify(`Cabang "${branch.name}" dihapus`, 'info');
      },
    });
  };

  const activeCatalogProducts = products.filter((p) => p.isActive !== false);
  const soldInActiveScopeCount = activeCatalogProducts.filter((p) =>
    isProductSoldInBranch(p.id, activeMerchant, activeBranchId),
  ).length;

  return (
    <div className="space-y-4 pb-10">
      {/* Switcher Bagian Toko & Cabang / Produk Dijual */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line/15 bg-surface/65 p-1.5 backdrop-blur-[10px]">
        <button
          type="button"
          onClick={() => setStoreTab('toko')}
          className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
            storeTab === 'toko'
              ? 'bg-accent text-on-accent'
              : 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
          }`}
        >
          <IoStorefrontOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Toko & Cabang</span>
        </button>
        <button
          type="button"
          onClick={() => setStoreTab('produk')}
          className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
            storeTab === 'produk'
              ? 'bg-accent text-on-accent'
              : 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
          }`}
        >
          <IoPricetagOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Produk Dijual</span>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              storeTab === 'produk'
                ? 'bg-on-accent/20 text-on-accent'
                : 'bg-line/10 text-ink-muted'
            }`}
          >
            {soldInActiveScopeCount}/{activeCatalogProducts.length}
          </span>
        </button>
      </div>

      {storeTab === 'produk' ? (
        <SettingsProductManagementSection
          merchants={merchants}
          activeMerchantId={activeMerchant.id}
          activeBranchId={activeBranchId}
          activeRole={activeRole}
          products={products}
          categories={categories}
          onSaveMerchants={onSaveMerchants}
          onSelectMerchant={onSelectMerchant}
          onNotify={onNotify}
          lockToActiveMerchant
        />
      ) : (
        <>
          {/* Banner Kontrol Penuh Owner (Multi-Toko) */}
          {isOwner && merchants.length > 1 && hasAnyInactiveStoreOrBranch && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-accent/35 bg-accent/10 p-3.5 backdrop-blur-[10px]">
          <div className="min-w-0">
            <p className="text-xs font-bold text-ink">
              Ada toko atau cabang yang sedang nonaktif
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Sebagai Owner, Anda dapat mengaktifkan semuanya sekaligus.
            </p>
          </div>
          <button
            type="button"
            onClick={handleActivateAllStoresAndBranches}
            className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <IoCheckmarkDoneOutline className="h-4 w-4" aria-hidden="true" />
            <span>Aktifkan Semua</span>
          </button>
        </div>
      )}

      {/* Informasi Usaha / Merchant */}
      <div className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoStorefrontOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Identitas Usaha / Toko
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-accent/35 bg-accent/10 px-2 py-0.5 text-[11px] font-bold tracking-wide text-accent">
              {activeMerchant.code}
            </span>
            {isOwner && (
              <button
                type="button"
                role="switch"
                aria-checked={activeMerchant.isActive !== false}
                aria-label={`${activeMerchant.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'} toko ${activeMerchant.name}`}
                onClick={() => handleToggleMerchantActive(activeMerchant)}
                className="flex min-h-[32px] cursor-pointer items-center justify-center rounded-lg px-0.5"
              >
                <span
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                    activeMerchant.isActive !== false
                      ? 'bg-accent'
                      : 'bg-line/20'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                      activeMerchant.isActive !== false
                        ? 'translate-x-[18px] bg-on-accent'
                        : 'translate-x-[3px] bg-ink-3'
                    }`}
                  />
                </span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveStoreName}>
          <label
            htmlFor="store-merchant-name"
            className="mb-1.5 block text-xs font-medium text-ink-3"
          >
            Nama Usaha / Toko
          </label>
          <div className="flex items-center gap-2">
            <input
              id="store-merchant-name"
              type="text"
              required
              value={storeNameDraft}
              onChange={(e) => setStoreNameDraft(e.target.value)}
              placeholder="Contoh: Toko Maju Jaya"
              className="h-11 flex-1 rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={!isStoreNameDirty}
              className="min-h-[44px] shrink-0 cursor-pointer rounded-xl bg-accent px-4 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              Simpan
            </button>
          </div>
        </form>

        {/* Daftar Merchant & Tambah Merchant (Owner Control) */}
        {isOwner && (
          <div className="space-y-2.5 border-t border-line/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-ink-muted">
                Daftar Usaha / Merchant ({merchants.length})
              </span>
              <button
                type="button"
                onClick={() => setShowAddMerchant((prev) => !prev)}
                className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                  showAddMerchant
                    ? 'border border-line/15 bg-canvas/60 text-ink-2 hover:border-rose-500/35 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400'
                    : 'bg-accent/15 text-accent hover:bg-accent/25'
                }`}
              >
                {showAddMerchant ? (
                  <IoClose className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <IoAdd className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{showAddMerchant ? 'Tutup' : 'Tambah Toko'}</span>
              </button>
            </div>

            {showAddMerchant && (
              <form
                onSubmit={handleAddMerchant}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newMerchantName}
                  onChange={(e) => setNewMerchantName(e.target.value)}
                  placeholder="Nama toko / usaha baru..."
                  className="h-10 flex-1 rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newMerchantName.trim()}
                  className="min-h-[40px] shrink-0 cursor-pointer rounded-xl bg-accent px-3.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Buat
                </button>
              </form>
            )}

            {merchants.length > 1 && (
              <div className="space-y-1.5">
                {merchants.map((merchant) => {
                  const isSelected = merchant.id === activeMerchant.id;
                  const isMerchantActive = merchant.isActive !== false;
                  return (
                    <div
                      key={merchant.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                        isSelected
                          ? 'border-accent/55 bg-accent/[0.08]'
                          : 'border-line/15 bg-canvas/45'
                      } ${isMerchantActive ? 'opacity-100' : 'opacity-65'}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMerchant(merchant.id);
                          onNotify(
                            `Beralih ke toko "${merchant.name}"`,
                            'info',
                          );
                        }}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-ink">
                            {merchant.name}
                          </span>
                          <span className="shrink-0 rounded bg-line/[0.07] px-1.5 py-0.5 text-[10px] font-semibold text-ink-3">
                            {merchant.code}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-ink-muted">
                          {merchant.branches.length} cabang ·{' '}
                          {isMerchantActive ? 'Toko Aktif' : 'Toko Nonaktif'}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isMerchantActive}
                          aria-label={`${isMerchantActive ? 'Nonaktifkan' : 'Aktifkan'} ${merchant.name}`}
                          onClick={() => handleToggleMerchantActive(merchant)}
                          className="flex min-h-[32px] cursor-pointer items-center justify-center rounded-lg px-0.5"
                        >
                          <span
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                              isMerchantActive ? 'bg-accent' : 'bg-line/20'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                                isMerchantActive
                                  ? 'translate-x-[18px] bg-on-accent'
                                  : 'translate-x-[3px] bg-ink-3'
                              }`}
                            />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteMerchant(merchant)}
                          aria-label={`Hapus ${merchant.name}`}
                          className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <IoTrashOutline
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Daftar Cabang / Toko */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoLocationOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Cabang / Toko
            </span>
          </div>
          <span className="text-xs text-ink-muted tabular-nums">
            <span className="font-semibold text-ink">
              {activeBranchCount}/{branches.length}
            </span>{' '}
            Aktif
          </span>
        </div>

        <div className="space-y-2.5">
          {(isOwner || hasInactiveBranch) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleActivateAllBranchesInMerchant}
                className="inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 px-3 text-[11px] font-bold text-accent transition-colors hover:bg-accent/20"
              >
                <IoCheckmarkDoneOutline
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                />
                <span>Aktifkan Semua</span>
              </button>
            </div>
          )}

          {branches.map((branch) => {
            const isBranchOperational = branch.isActive !== false;
            const isEditing = editingBranchId === branch.id;
            const staffCountInBranch = staffList.filter(
              (s) =>
                s.role !== 'owner' &&
                (s.merchantId || DEFAULT_MERCHANT_ID) === activeMerchant.id &&
                s.assignedBranchId === branch.id,
            ).length;

            return (
              <div
                key={branch.id}
                className={`rounded-2xl border p-3.5 transition-colors ${
                  isBranchOperational
                    ? 'border-accent/55 bg-accent/[0.07] opacity-100'
                    : 'border-line/15 bg-canvas/45 opacity-65'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editBranchName}
                      onChange={(e) => setEditBranchName(e.target.value)}
                      placeholder="Nama cabang"
                      className="h-10 w-full rounded-xl border border-line/15 bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editBranchAddress}
                      onChange={(e) => setEditBranchAddress(e.target.value)}
                      placeholder="Alamat / keterangan cabang (opsional)"
                      className="h-10 w-full rounded-xl border border-line/15 bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingBranchId(null)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-line/15 px-3 text-xs font-medium text-ink-2 hover:bg-line/[0.06]"
                      >
                        <IoClose className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Batal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditBranch(branch.id)}
                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl bg-accent px-3 text-xs font-bold text-on-accent hover:bg-accent-hover"
                      >
                        <IoCheckmark
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>Simpan</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-ink">
                          {branch.name}
                        </p>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            isBranchOperational
                              ? 'bg-accent/15 text-accent'
                              : 'bg-line/10 text-ink-muted'
                          }`}
                        >
                          {isBranchOperational ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-ink-muted">
                        {branch.address ? `${branch.address} · ` : ''}
                        {staffCountInBranch} staff ditempatkan
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isBranchOperational}
                        aria-label={`${isBranchOperational ? 'Nonaktifkan' : 'Aktifkan'} cabang ${branch.name}`}
                        onClick={() => handleToggleBranchActive(branch)}
                        className="flex min-h-[34px] cursor-pointer items-center justify-center rounded-lg px-1"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                            isBranchOperational ? 'bg-accent' : 'bg-line/20'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                              isBranchOperational
                                ? 'translate-x-[18px] bg-on-accent'
                                : 'translate-x-[3px] bg-ink-3'
                            }`}
                          />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => startEditBranch(branch)}
                        aria-label={`Ubah ${branch.name}`}
                        className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                      >
                        <IoCreateOutline
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                      </button>
                      {branches.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBranch(branch)}
                          aria-label={`Hapus ${branch.name}`}
                          className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <IoTrashOutline
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Tambah Cabang Baru */}
        <form
          onSubmit={handleAddBranch}
          className="space-y-2.5 border-t border-line/10 pt-3.5"
        >
          <p className="text-xs font-semibold text-ink-2">
            Tambah Cabang Baru
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              placeholder="Nama cabang baru (contoh: Cabang Barat)"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <input
              type="text"
              value={newBranchAddress}
              onChange={(e) => setNewBranchAddress(e.target.value)}
              placeholder="Alamat / catatan (opsional)"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!newBranchName.trim()}
            className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-accent/15 px-3.5 text-xs font-bold text-accent transition-colors hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <IoAdd className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Cabang</span>
          </button>
        </form>
      </div>
        </>
      )}
    </div>
  );
}
