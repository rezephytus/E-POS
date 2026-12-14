import {useMemo, useState, type FormEvent} from 'react';
import {
  IoAdd,
  IoCalendarOutline,
  IoClose,
  IoCreateOutline,
  IoFlameOutline,
  IoPricetagsOutline,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  PRESET_PROMO_EVENTS,
  getPromotionStatus,
  type CategoryItem,
  type MerchantAccount,
  type ProductItem,
  type ProductPromotion,
  type PromotionDiscountType,
  type PromotionScheduleMode,
  type PromotionTargetType,
  type StaffRole,
} from '../data/masterDataStore.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface ProductPromotionsPanelProps {
  promotions: ProductPromotion[];
  onSavePromotions: (next: ProductPromotion[]) => void;
  products: ProductItem[];
  categories: CategoryItem[];
  merchants: MerchantAccount[];
  activeMerchantId: string;
  activeRole: StaffRole;
  lockToActiveMerchant?: boolean;
  onNotify: (message: string, tone?: ToastTone) => void;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function ProductPromotionsPanel({
  promotions,
  onSavePromotions,
  products,
  categories,
  merchants,
  activeMerchantId,
  activeRole,
  lockToActiveMerchant = false,
  onNotify,
}: ProductPromotionsPanelProps) {
  const isOwner = activeRole === 'owner';
  const activeMerchant =
    merchants.find((m) => m.id === activeMerchantId) ?? merchants[0] ?? null;

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [nameDraft, setNameDraft] = useState('');
  const [scheduleMode, setScheduleMode] =
    useState<PromotionScheduleMode>('event');
  const [eventPresetId, setEventPresetId] = useState('custom');
  const [customEventName, setCustomEventName] = useState('');
  const [startDate, setStartDate] = useState(todayIsoDate);
  const [endDate, setEndDate] = useState(() => addDaysIsoDate(7));
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [discountType, setDiscountType] =
    useState<PromotionDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('10');
  const [targetType, setTargetType] = useState<PromotionTargetType>('all');
  const [targetProductIds, setTargetProductIds] = useState<string[]>([]);
  const [targetCategoryIds, setTargetCategoryIds] = useState<string[]>([]);
  const [productPickerQuery, setProductPickerQuery] = useState('');
  const [scopeMerchantId, setScopeMerchantId] = useState<string>(() =>
    isOwner && !lockToActiveMerchant ? 'all' : (activeMerchant?.id ?? 'all'),
  );
  const [scopeBranchId, setScopeBranchId] = useState<string>('all');

  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryItem>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const scopedMerchantObj = useMemo(
    () => merchants.find((m) => m.id === scopeMerchantId) ?? null,
    [merchants, scopeMerchantId],
  );

  const pickerProducts = useMemo(() => {
    const q = productPickerQuery.trim().toLowerCase();
    return products
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'id', {sensitivity: 'base'}));
  }, [products, productPickerQuery]);

  const resetForm = () => {
    setEditingId(null);
    setNameDraft('');
    setScheduleMode('event');
    setEventPresetId('custom');
    setCustomEventName('');
    setStartDate(todayIsoDate());
    setEndDate(addDaysIsoDate(7));
    setStartTime('');
    setEndTime('');
    setDiscountType('percent');
    setDiscountValue('10');
    setTargetType('all');
    setTargetProductIds([]);
    setTargetCategoryIds([]);
    setProductPickerQuery('');
    setScopeMerchantId(
      isOwner && !lockToActiveMerchant ? 'all' : (activeMerchant?.id ?? 'all'),
    );
    setScopeBranchId('all');
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEditForm = (promo: ProductPromotion) => {
    setEditingId(promo.id);
    setNameDraft(promo.name);
    setScheduleMode(promo.scheduleMode);
    setEventPresetId(promo.eventPresetId ?? 'custom');
    setCustomEventName(promo.eventName ?? '');
    setStartDate(promo.startDate || todayIsoDate());
    setEndDate(promo.endDate || '');
    setStartTime(promo.startTime ?? '');
    setEndTime(promo.endTime ?? '');
    setDiscountType(promo.discountType);
    setDiscountValue(String(promo.discountValue));
    setTargetType(promo.targetType);
    setTargetProductIds(promo.targetProductIds);
    setTargetCategoryIds(promo.targetCategoryIds);
    setScopeMerchantId(promo.merchantId);
    setScopeBranchId(promo.branchId);
    setFormOpen(true);
  };

  const toggleProductSelection = (productId: string) => {
    setTargetProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId],
    );
  };

  const toggleCategorySelection = (categoryId: string) => {
    setTargetCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId],
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedName = nameDraft.trim();
    if (!cleanedName) {
      onNotify('Nama promosi wajib diisi', 'error');
      return;
    }

    const parsedDiscount = Math.max(0, Number(discountValue) || 0);
    if (parsedDiscount <= 0) {
      onNotify('Nilai diskon harus lebih dari 0', 'error');
      return;
    }
    if (discountType === 'percent' && parsedDiscount > 100) {
      onNotify('Diskon persentase maksimal 100%', 'error');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      onNotify('Tanggal selesai tidak boleh lebih awal dari tanggal mulai', 'error');
      return;
    }
    if (targetType === 'products' && targetProductIds.length === 0) {
      onNotify('Pilih minimal 1 produk untuk promosi ini', 'error');
      return;
    }
    if (targetType === 'categories' && targetCategoryIds.length === 0) {
      onNotify('Pilih minimal 1 kategori untuk promosi ini', 'error');
      return;
    }

    const presetLabel =
      PRESET_PROMO_EVENTS.find((ev) => ev.id === eventPresetId)?.label ?? '';
    const resolvedEventName =
      scheduleMode === 'event'
        ? eventPresetId === 'custom'
          ? customEventName.trim() || cleanedName
          : presetLabel
        : undefined;

    if (editingId) {
      onSavePromotions(
        promotions.map((item) =>
          item.id === editingId
            ? {
                ...item,
                name: cleanedName,
                scheduleMode,
                eventPresetId:
                  scheduleMode === 'event' ? eventPresetId : undefined,
                eventName: resolvedEventName,
                startDate,
                endDate,
                startTime: startTime || undefined,
                endTime: endTime || undefined,
                discountType,
                discountValue: parsedDiscount,
                targetType,
                targetProductIds:
                  targetType === 'products' ? targetProductIds : [],
                targetCategoryIds:
                  targetType === 'categories' ? targetCategoryIds : [],
                merchantId: scopeMerchantId,
                branchId: scopeMerchantId === 'all' ? 'all' : scopeBranchId,
              }
            : item,
        ),
      );
      onNotify(`Promosi "${cleanedName}" diperbarui`, 'success');
    } else {
      const created: ProductPromotion = {
        id: `promo-${crypto.randomUUID().slice(0, 8)}`,
        name: cleanedName,
        scheduleMode,
        eventPresetId: scheduleMode === 'event' ? eventPresetId : undefined,
        eventName: resolvedEventName,
        startDate,
        endDate,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
        discountType,
        discountValue: parsedDiscount,
        targetType,
        targetProductIds: targetType === 'products' ? targetProductIds : [],
        targetCategoryIds:
          targetType === 'categories' ? targetCategoryIds : [],
        merchantId: scopeMerchantId,
        branchId: scopeMerchantId === 'all' ? 'all' : scopeBranchId,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      onSavePromotions([created, ...promotions]);
      onNotify(`Promosi "${cleanedName}" ditambahkan`, 'success');
    }

    setFormOpen(false);
    resetForm();
  };

  const handleToggleActive = (promo: ProductPromotion) => {
    const nextActive = !promo.isActive;
    onSavePromotions(
      promotions.map((p) =>
        p.id === promo.id ? {...p, isActive: nextActive} : p,
      ),
    );
    onNotify(
      `Promosi "${promo.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
      'info',
    );
  };

  const handleDelete = (promo: ProductPromotion) => {
    onSavePromotions(promotions.filter((p) => p.id !== promo.id));
    onNotify(`Promosi "${promo.name}" dihapus`, 'info');
  };

  const activeRunningCount = promotions.filter(
    (p) => getPromotionStatus(p) === 'active',
  ).length;

  return (
    <div className="space-y-4">
      {/* Header Promosi */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <IoFlameOutline
              className="h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Promosi &amp; Event
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {activeRunningCount} promosi aktif berjalan · Potongan harga otomatis
            tampil di Kasir.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
          className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
            formOpen
              ? 'border border-line/15 bg-canvas/60 text-ink-2 hover:text-ink'
              : 'bg-accent text-on-accent hover:bg-accent-hover'
          }`}
        >
          {formOpen ? (
            <>
              <IoClose className="h-4 w-4" aria-hidden="true" />
              <span>Tutup</span>
            </>
          ) : (
            <>
              <IoAdd className="h-4 w-4" aria-hidden="true" />
              <span>Buat Promosi</span>
            </>
          )}
        </button>
      </div>

      {/* Form Tambah / Edit Promosi */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-accent/35 bg-surface/75 p-4 backdrop-blur-[10px]"
        >
          <div className="flex items-center justify-between border-b border-line/10 pb-2.5">
            <span className="text-sm font-bold text-ink">
              {editingId ? 'Ubah Promosi' : 'Promosi Baru'}
            </span>
          </div>

          <div>
            <label
              htmlFor="promo-name"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Nama Promosi
            </label>
            <input
              id="promo-name"
              type="text"
              required
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Contoh: Diskon Spesial Akhir Pekan"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          {/* Mode Jadwal: Event vs Rentang Waktu */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-ink-3">
              Dasar Promosi
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setScheduleMode('event')}
                className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  scheduleMode === 'event'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                }`}
              >
                <IoSparklesOutline className="h-4 w-4" aria-hidden="true" />
                <span>Berdasarkan Event</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleMode('date-range')}
                className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  scheduleMode === 'date-range'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                }`}
              >
                <IoCalendarOutline className="h-4 w-4" aria-hidden="true" />
                <span>Rentang Waktu</span>
              </button>
            </div>

            {scheduleMode === 'event' && (
              <div className="space-y-2.5 rounded-xl border border-line/12 bg-canvas/40 p-3">
                <span className="block text-[11px] font-semibold text-ink-3">
                  Pilih Event atau Tentukan Sendiri
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_PROMO_EVENTS.map((ev) => {
                    const selected = eventPresetId === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setEventPresetId(ev.id)}
                        className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                          selected
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/15 bg-surface/65 text-ink-2 hover:border-line/30'
                        }`}
                      >
                        {ev.label}
                      </button>
                    );
                  })}
                </div>
                {eventPresetId === 'custom' && (
                  <input
                    type="text"
                    value={customEventName}
                    onChange={(e) => setCustomEventName(e.target.value)}
                    placeholder="Tulis nama event pilihan Anda (mis. Turnamen Badminton Cup)"
                    className="h-10 w-full rounded-xl border border-line/15 bg-surface px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="promo-start-date"
                  className="mb-1 block text-[11px] font-medium text-ink-muted"
                >
                  Tanggal Mulai
                </label>
                <input
                  id="promo-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="promo-end-date"
                  className="mb-1 block text-[11px] font-medium text-ink-muted"
                >
                  Tanggal Selesai
                </label>
                <input
                  id="promo-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="promo-start-time"
                  className="mb-1 block text-[11px] font-medium text-ink-muted"
                >
                  Jam Mulai (Opsional)
                </label>
                <input
                  id="promo-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="promo-end-time"
                  className="mb-1 block text-[11px] font-medium text-ink-muted"
                >
                  Jam Selesai (Opsional)
                </label>
                <input
                  id="promo-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Nilai Diskon */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="mb-1 block text-xs font-medium text-ink-3">
                Jenis Potongan
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-line/15 bg-canvas/55 p-1">
                <button
                  type="button"
                  onClick={() => setDiscountType('percent')}
                  className={`h-8 cursor-pointer rounded-lg text-xs font-bold transition-colors ${
                    discountType === 'percent'
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-3 hover:text-ink'
                  }`}
                >
                  Persen (%)
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('fixed')}
                  className={`h-8 cursor-pointer rounded-lg text-xs font-bold transition-colors ${
                    discountType === 'fixed'
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-3 hover:text-ink'
                  }`}
                >
                  Nominal (Rp)
                </button>
              </div>
            </div>
            <div>
              <label
                htmlFor="promo-discount-value"
                className="mb-1 block text-xs font-medium text-ink-3"
              >
                {discountType === 'percent'
                  ? 'Besar Diskon (%)'
                  : 'Potongan Harga (Rp)'}
              </label>
              <input
                id="promo-discount-value"
                type="number"
                min={1}
                max={discountType === 'percent' ? 100 : undefined}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs font-semibold tabular-nums text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Target Produk */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-3">
              Berlaku Untuk
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {id: 'all', label: 'Semua Produk'},
                  {id: 'categories', label: 'Kategori'},
                  {id: 'products', label: 'Produk Pilihan'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTargetType(opt.id)}
                  className={`min-h-[34px] cursor-pointer rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                    targetType === opt.id
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {targetType === 'categories' && (
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-line/12 bg-canvas/45 p-2.5">
                {categories.map((cat) => {
                  const selected = targetCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategorySelection(cat.id)}
                      className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold capitalize transition-colors ${
                        selected
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/15 bg-surface/65 text-ink-2'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            )}

            {targetType === 'products' && (
              <div className="space-y-2 rounded-xl border border-line/12 bg-canvas/45 p-2.5">
                <input
                  type="text"
                  value={productPickerQuery}
                  onChange={(e) => setProductPickerQuery(e.target.value)}
                  placeholder="Cari produk untuk promo..."
                  className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {pickerProducts.map((prod) => {
                    const selected = targetProductIds.includes(prod.id);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => toggleProductSelection(prod.id)}
                        className={`min-h-[28px] cursor-pointer rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                          selected
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/15 bg-surface/65 text-ink-2'
                        }`}
                      >
                        {prod.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Scope Toko & Cabang */}
          {(isOwner || (activeMerchant && activeMerchant.branches.length > 1)) && (
            <div className="space-y-2 rounded-xl border border-line/12 bg-canvas/40 p-3">
              <span className="block text-[11px] font-semibold text-ink-3">
                Berlaku di Toko &amp; Cabang
              </span>
              {!lockToActiveMerchant && isOwner && merchants.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setScopeMerchantId('all');
                      setScopeBranchId('all');
                    }}
                    className={`min-h-[28px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold ${
                      scopeMerchantId === 'all'
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/15 bg-surface/65 text-ink-2'
                    }`}
                  >
                    Semua Usaha
                  </button>
                  {merchants.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setScopeMerchantId(m.id);
                        setScopeBranchId('all');
                      }}
                      className={`min-h-[28px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold ${
                        scopeMerchantId === m.id
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/15 bg-surface/65 text-ink-2'
                      }`}
                    >
                      {m.name}
                    </button>
                  ))}
                </div>
              )}

              {scopedMerchantObj && scopedMerchantObj.branches.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScopeBranchId('all')}
                    className={`min-h-[28px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold ${
                      scopeBranchId === 'all'
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/15 bg-surface/65 text-ink-2'
                    }`}
                  >
                    Semua Cabang
                  </button>
                  {scopedMerchantObj.branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setScopeBranchId(b.id)}
                      className={`min-h-[28px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold ${
                        scopeBranchId === b.id
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/15 bg-surface/65 text-ink-2'
                      }`}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="min-h-[38px] cursor-pointer rounded-xl border border-line/15 px-3.5 text-xs font-medium text-ink-2 hover:bg-line/[0.06]"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[38px] cursor-pointer rounded-xl bg-accent px-4 text-xs font-bold text-on-accent hover:bg-accent-hover"
            >
              {editingId ? 'Simpan Perubahan' : 'Aktifkan Promosi'}
            </button>
          </div>
        </form>
      )}

      {/* Daftar Promosi */}
      {promotions.length === 0 ? (
        <div className="rounded-2xl border border-line/15 bg-surface/65 p-6 text-center backdrop-blur-[10px]">
          <IoPricetagsOutline
            className="mx-auto mb-2 h-8 w-8 text-accent/70"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-ink">Belum ada promosi</p>
          <p className="mt-1 text-xs text-ink-muted">
            Buat promo berdasarkan event khusus atau rentang tanggal &amp; jam
            tertentu.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {promotions.map((promo) => {
            const liveStatus = getPromotionStatus(promo);
            const statusMeta =
              liveStatus === 'active'
                ? {
                    label: 'Sedang Berjalan',
                    cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                  }
                : liveStatus === 'scheduled'
                  ? {
                      label: 'Terjadwal',
                      cls: 'bg-accent/15 text-accent',
                    }
                  : liveStatus === 'expired'
                    ? {
                        label: 'Berakhir',
                        cls: 'bg-line/10 text-ink-muted',
                      }
                    : {
                        label: 'Nonaktif',
                        cls: 'bg-rose-500/15 text-rose-500',
                      };

            const discountLabel =
              promo.discountType === 'percent'
                ? `Diskon ${promo.discountValue}%`
                : `Potongan ${formatRupiah(promo.discountValue)}`;

            const targetSummary =
              promo.targetType === 'all'
                ? 'Semua produk'
                : promo.targetType === 'categories'
                  ? promo.targetCategoryIds
                      .map((cid) => categoryMap.get(cid)?.name)
                      .filter(Boolean)
                      .join(', ') || 'Kategori'
                  : promo.targetProductIds.length <= 2
                    ? promo.targetProductIds
                        .map((pid) => productMap.get(pid)?.name)
                        .filter(Boolean)
                        .join(', ')
                    : `${promo.targetProductIds.length} produk pilihan`;

            const merchantLabel =
              promo.merchantId === 'all'
                ? 'Semua Usaha'
                : (merchants.find((m) => m.id === promo.merchantId)?.name ??
                  'Toko');

            return (
              <div
                key={promo.id}
                className={`rounded-2xl border p-3.5 backdrop-blur-[10px] transition-colors ${
                  liveStatus === 'active'
                    ? 'border-accent/45 bg-surface/75'
                    : 'border-line/15 bg-surface/55'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink">
                        {promo.name}
                      </p>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${statusMeta.cls}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="shrink-0 rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold leading-none text-accent">
                        {discountLabel}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-ink-muted">
                      {promo.scheduleMode === 'event' && promo.eventName && (
                        <span className="font-semibold text-ink-2">
                          Event: {promo.eventName}
                        </span>
                      )}
                      <span>
                        {promo.startDate || 'Sekarang'}
                        {promo.endDate ? ` s/d ${promo.endDate}` : ' (Tanpa batas)'}
                        {promo.startTime || promo.endTime
                          ? ` · ${promo.startTime || '00:00'}–${promo.endTime || '23:59'}`
                          : ''}
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] text-ink-3">
                      Target: {targetSummary} · {merchantLabel}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={promo.isActive}
                      onClick={() => handleToggleActive(promo)}
                      aria-label={`${promo.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${promo.name}`}
                      className="flex min-h-[34px] cursor-pointer items-center justify-center rounded-lg px-1"
                    >
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          promo.isActive ? 'bg-accent' : 'bg-line/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                            promo.isActive
                              ? 'translate-x-[18px] bg-on-accent'
                              : 'translate-x-[3px] bg-ink-3'
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(promo)}
                      aria-label={`Ubah ${promo.name}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-ink"
                    >
                      <IoCreateOutline className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(promo)}
                      aria-label={`Hapus ${promo.name}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
