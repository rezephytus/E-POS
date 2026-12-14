import {useEffect, useMemo, useState} from 'react';
import {
  IoBanOutline,
  IoCheckmarkDoneOutline,
  IoChevronDown,
  IoFlameOutline,
  IoLocationOutline,
  IoLockClosedOutline,
  IoPricetagOutline,
  IoRestaurantOutline,
  IoSearchOutline,
  IoStorefrontOutline,
} from 'react-icons/io5';
import {
  CATEGORY_BADGE_PALETTE,
  UNASSIGNED_BADGE_CLASS,
  getProductUnitShortLabel,
  getPromotionStatus,
  isFnbMeasurementUnit,
  isProductSoldInBranch,
  setProductAvailabilityForScope,
  type CategoryItem,
  type MerchantAccount,
  type ProductItem,
  type ProductPromotion,
  type ProductRecipe,
  type StaffRole,
} from '../data/masterDataStore.ts';
import ProductPromotionsPanel from './ProductPromotionsPanel.tsx';
import ProductRecipesPanel from './ProductRecipesPanel.tsx';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsProductManagementSectionProps {
  merchants: MerchantAccount[];
  activeMerchantId: string;
  activeBranchId: string;
  activeRole: StaffRole;
  products: ProductItem[];
  categories: CategoryItem[];
  promotions?: ProductPromotion[];
  onSavePromotions?: (next: ProductPromotion[]) => void;
  recipes?: ProductRecipe[];
  onSaveRecipes?: (next: ProductRecipe[]) => void;
  onSaveMerchants: (next: MerchantAccount[]) => void;
  onSelectMerchant?: (merchantId: string) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
  lockToActiveMerchant?: boolean;
}

type ProductManagementSubTab = 'availability' | 'promotions' | 'recipes';

type AvailabilityFilter = 'semua' | 'dijual' | 'tidak-dijual';

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function SettingsProductManagementSection({
  merchants,
  activeMerchantId,
  activeBranchId,
  activeRole,
  products,
  categories,
  promotions = [],
  onSavePromotions,
  recipes = [],
  onSaveRecipes,
  onSaveMerchants,
  onSelectMerchant,
  onNotify,
  lockToActiveMerchant = false,
}: SettingsProductManagementSectionProps) {
  const isOwner = activeRole === 'owner';
  const activeMerchant =
    merchants.find((m) => m.id === activeMerchantId) ?? merchants[0] ?? null;

  const hasFnbProducts = useMemo(
    () =>
      products.some(
        (p) => p.isActive !== false && isFnbMeasurementUnit(p.unitType),
      ),
    [products],
  );
  const [pmSubTab, setPmSubTab] = useState<ProductManagementSubTab>(() =>
    hasFnbProducts ? 'recipes' : 'availability',
  );
  const [targetMerchantId, setTargetMerchantId] = useState<string>(() => {
    if (!isOwner || lockToActiveMerchant) {
      return activeMerchant?.id ?? '';
    }
    return merchants.length > 1 ? 'all' : (activeMerchant?.id ?? '');
  });
  const [targetBranchId, setTargetBranchId] = useState<string>(() =>
    lockToActiveMerchant && activeBranchId ? activeBranchId : 'all',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState<AvailabilityFilter>('semua');
  const [expandedProductId, setExpandedProductId] = useState<string | null>(
    null,
  );

  const activePromoCount = useMemo(
    () => promotions.filter((p) => getPromotionStatus(p) === 'active').length,
    [promotions],
  );

  useEffect(() => {
    if (lockToActiveMerchant) {
      setTargetMerchantId(activeMerchant?.id ?? '');
    } else if (
      targetMerchantId !== 'all' &&
      !merchants.some((m) => m.id === targetMerchantId)
    ) {
      setTargetMerchantId(activeMerchant?.id ?? 'all');
    }
  }, [lockToActiveMerchant, activeMerchant?.id, merchants, targetMerchantId]);

  const scopedMerchant = useMemo(() => {
    if (targetMerchantId === 'all') return null;
    return (
      merchants.find((m) => m.id === targetMerchantId) ?? activeMerchant ?? null
    );
  }, [targetMerchantId, merchants, activeMerchant]);

  useEffect(() => {
    if (!scopedMerchant) {
      setTargetBranchId('all');
      return;
    }
    if (
      targetBranchId !== 'all' &&
      !scopedMerchant.branches.some((b) => b.id === targetBranchId)
    ) {
      setTargetBranchId('all');
    }
  }, [scopedMerchant, targetBranchId]);

  const visibleMerchants = useMemo(() => {
    if (isOwner && !lockToActiveMerchant) return merchants;
    return activeMerchant ? [activeMerchant] : merchants;
  }, [isOwner, lockToActiveMerchant, merchants, activeMerchant]);

  const categoryMetaMap = useMemo(() => {
    const map = new Map<string, {name: string; badgeClass: string}>();
    categories.forEach((cat, idx) => {
      map.set(cat.id, {
        name: cat.name,
        badgeClass:
          CATEGORY_BADGE_PALETTE[idx % CATEGORY_BADGE_PALETTE.length],
      });
    });
    return map;
  }, [categories]);

  const isSoldInCurrentTarget = (productId: string): boolean => {
    if (targetMerchantId === 'all') {
      return visibleMerchants.some((m) => isProductSoldInBranch(productId, m));
    }
    if (!scopedMerchant) return true;
    return isProductSoldInBranch(
      productId,
      scopedMerchant,
      targetBranchId === 'all' ? '' : targetBranchId,
    );
  };

  const countBranchesSellingProduct = (
    productId: string,
    merchantList: MerchantAccount[],
  ): {sold: number; total: number} => {
    let sold = 0;
    let total = 0;
    for (const m of merchantList) {
      if (m.branches.length === 0) {
        total += 1;
        if (isProductSoldInBranch(productId, m)) sold += 1;
      } else {
        for (const b of m.branches) {
          total += 1;
          if (isProductSoldInBranch(productId, m, b.id)) sold += 1;
        }
      }
    }
    return {sold, total};
  };

  const sortedCatalog = useMemo(
    () =>
      products
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id', {sensitivity: 'base'})),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedCatalog.filter((product) => {
      if (selectedCategoryId && product.categoryId !== selectedCategoryId) {
        return false;
      }
      const soldHere = isSoldInCurrentTarget(product.id);
      if (statusFilter === 'dijual' && !soldHere) return false;
      if (statusFilter === 'tidak-dijual' && soldHere) return false;
      if (!q) return true;
      const catName = (
        categoryMetaMap.get(product.categoryId)?.name ?? ''
      ).toLowerCase();
      return product.name.toLowerCase().includes(q) || catName.includes(q);
    });
  }, [
    sortedCatalog,
    selectedCategoryId,
    statusFilter,
    searchQuery,
    categoryMetaMap,
    targetMerchantId,
    targetBranchId,
    scopedMerchant,
    visibleMerchants,
  ]);

  const soldInTargetCount = useMemo(
    () => sortedCatalog.filter((p) => isSoldInCurrentTarget(p.id)).length,
    [
      sortedCatalog,
      targetMerchantId,
      targetBranchId,
      scopedMerchant,
      visibleMerchants,
    ],
  );

  const targetScopeLabel = useMemo(() => {
    if (targetMerchantId === 'all') {
      return `Semua Usaha (${visibleMerchants.length} Toko)`;
    }
    if (!scopedMerchant) return 'Toko';
    if (targetBranchId === 'all') {
      return scopedMerchant.branches.length > 1
        ? `${scopedMerchant.name} · Semua Cabang`
        : scopedMerchant.name;
    }
    const branchName =
      scopedMerchant.branches.find((b) => b.id === targetBranchId)?.name ??
      'Cabang';
    return `${scopedMerchant.name} · ${branchName}`;
  }, [targetMerchantId, visibleMerchants.length, scopedMerchant, targetBranchId]);

  const handleToggleProductInTarget = (product: ProductItem) => {
    const currentlySold = isSoldInCurrentTarget(product.id);
    const nextSold = !currentlySold;
    const mId = targetMerchantId === 'all' ? null : (scopedMerchant?.id ?? null);
    const bId =
      targetMerchantId === 'all' || targetBranchId === 'all'
        ? null
        : targetBranchId;

    onSaveMerchants(
      setProductAvailabilityForScope(merchants, mId, bId, [product.id], nextSold),
    );
    onNotify(
      `${product.name} ${nextSold ? 'dijual' : 'tidak dijual'} di ${targetScopeLabel}`,
      nextSold ? 'success' : 'info',
    );
  };

  const handleBatchToggle = (sold: boolean) => {
    const targetIds = filteredProducts.map((p) => p.id);
    if (targetIds.length === 0) return;
    const mId = targetMerchantId === 'all' ? null : (scopedMerchant?.id ?? null);
    const bId =
      targetMerchantId === 'all' || targetBranchId === 'all'
        ? null
        : targetBranchId;

    onSaveMerchants(
      setProductAvailabilityForScope(merchants, mId, bId, targetIds, sold),
    );
    onNotify(
      `${targetIds.length} produk diatur menjadi ${sold ? 'dijual' : 'tidak dijual'} di ${targetScopeLabel}`,
      sold ? 'success' : 'info',
    );
  };

  if (merchants.length === 0) {
    return (
      <div className="rounded-2xl border border-line/15 bg-surface/65 p-5 text-center text-xs text-ink-muted backdrop-blur-[10px]">
        Belum ada data toko / usaha.
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Sub-Menu Product Management: Recipe di depan bila Trigger F&B aktif */}
      {!lockToActiveMerchant && (() => {
        const availabilityTab = (
          <button
            key="availability"
            type="button"
            onClick={() => setPmSubTab('availability')}
            className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              pmSubTab === 'availability'
                ? 'bg-accent text-on-accent'
                : 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
            }`}
          >
            <IoPricetagOutline className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Produk</span>
          </button>
        );

        const promotionsTab = (
          <button
            key="promotions"
            type="button"
            onClick={() => setPmSubTab('promotions')}
            className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              pmSubTab === 'promotions'
                ? 'bg-accent text-on-accent'
                : 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
            }`}
          >
            <IoFlameOutline className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Promosi</span>
            {activePromoCount > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  pmSubTab === 'promotions'
                    ? 'bg-on-accent/20 text-on-accent'
                    : 'bg-accent/15 text-accent'
                }`}
              >
                {activePromoCount}
              </span>
            )}
          </button>
        );

        const recipesTab = (
          <button
            key="recipes"
            type="button"
            onClick={() => setPmSubTab('recipes')}
            className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors ${
              pmSubTab === 'recipes'
                ? 'bg-accent text-on-accent'
                : hasFnbProducts
                  ? 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
                  : 'text-ink-muted opacity-80 hover:bg-line/[0.04]'
            }`}
          >
            {hasFnbProducts ? (
              <IoRestaurantOutline
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <IoLockClosedOutline
                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                aria-hidden="true"
              />
            )}
            <span className="truncate">Recipe</span>
            {hasFnbProducts && recipes.length > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  pmSubTab === 'recipes'
                    ? 'bg-on-accent/20 text-on-accent'
                    : 'bg-line/10 text-ink-muted'
                }`}
              >
                {recipes.length}
              </span>
            )}
          </button>
        );

        const orderedTabs = hasFnbProducts
          ? [recipesTab, availabilityTab, promotionsTab]
          : [availabilityTab, promotionsTab, recipesTab];

        return (
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-line/15 bg-surface/65 p-1.5 backdrop-blur-[10px]">
            {orderedTabs}
          </div>
        );
      })()}

      {!lockToActiveMerchant && pmSubTab === 'promotions' && onSavePromotions ? (
        <ProductPromotionsPanel
          promotions={promotions}
          onSavePromotions={onSavePromotions}
          products={products}
          categories={categories}
          merchants={merchants}
          activeMerchantId={activeMerchantId}
          activeRole={activeRole}
          lockToActiveMerchant={lockToActiveMerchant}
          onNotify={onNotify}
        />
      ) : !lockToActiveMerchant && pmSubTab === 'recipes' && onSaveRecipes ? (
        <ProductRecipesPanel
          recipes={recipes}
          onSaveRecipes={onSaveRecipes}
          products={products}
          onNotify={onNotify}
        />
      ) : (
        <>
      {/* Target Usaha & Cabang */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <IoStorefrontOutline
                className="h-4 w-4 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                Target Penjualan Produk
              </span>
            </div>
            <p className="mt-1 truncate text-sm font-bold text-ink">
              {targetScopeLabel}
            </p>
          </div>
          <span className="shrink-0 rounded-lg border border-accent/35 bg-accent/10 px-2 py-1 text-[11px] font-bold text-accent tabular-nums">
            {soldInTargetCount}/{sortedCatalog.length} Dijual
          </span>
        </div>

        {/* Pilihan Merchant / Usaha */}
        {(visibleMerchants.length > 1 || !lockToActiveMerchant) &&
          visibleMerchants.length > 1 && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-ink-muted">
                Pilih Usaha / Toko
              </span>
              <div className="flex flex-wrap gap-1.5">
                {!lockToActiveMerchant && isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetMerchantId('all');
                      setTargetBranchId('all');
                    }}
                    className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                      targetMerchantId === 'all'
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                    }`}
                  >
                    Semua Usaha ({visibleMerchants.length})
                  </button>
                )}
                {visibleMerchants.map((m) => {
                  const selected = targetMerchantId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTargetMerchantId(m.id);
                        setTargetBranchId('all');
                        if (lockToActiveMerchant && onSelectMerchant) {
                          onSelectMerchant(m.id);
                        }
                      }}
                      className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        {/* Pilihan Cabang di dalam Toko terpilih */}
        {scopedMerchant && scopedMerchant.branches.length > 1 && (
          <div className="space-y-1.5 border-t border-line/10 pt-2.5">
            <span className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <IoLocationOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pilih Cabang di {scopedMerchant.name}</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTargetBranchId('all')}
                className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  targetBranchId === 'all'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                }`}
              >
                Seluruh Cabang ({scopedMerchant.branches.length})
              </button>
              {scopedMerchant.branches.map((branch) => {
                const selected = targetBranchId === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setTargetBranchId(branch.id)}
                    className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                    }`}
                  >
                    {branch.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Pencarian, Filter & Aksi Massal */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-3.5 backdrop-blur-[10px] backdrop-saturate-150">
        <div className="relative">
          <IoSearchOutline
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk atau kategori..."
            className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 pl-10 pr-3.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>

        {categories.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('')}
              className={`min-h-[30px] shrink-0 cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                selectedCategoryId === ''
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
              }`}
            >
              Semua Kategori
            </button>
            {categories.map((cat) => {
              const selected = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`min-h-[30px] shrink-0 cursor-pointer rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/10 pt-2.5">
          <div className="inline-flex rounded-lg border border-line/15 bg-canvas p-0.5">
            {(
              [
                {id: 'semua', label: 'Semua'},
                {id: 'dijual', label: 'Dijual'},
                {id: 'tidak-dijual', label: 'Tidak Dijual'},
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`min-h-[28px] cursor-pointer rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {filteredProducts.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleBatchToggle(true)}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2.5 text-[11px] font-bold text-accent transition-colors hover:bg-accent/20"
              >
                <IoCheckmarkDoneOutline className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jual Semua</span>
              </button>
              <button
                type="button"
                onClick={() => handleBatchToggle(false)}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-500 transition-colors hover:bg-rose-500/20"
              >
                <IoBanOutline className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hentikan Semua</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Daftar Produk */}
      {sortedCatalog.length === 0 ? (
        <div className="rounded-2xl border border-line/15 bg-surface/65 p-6 text-center backdrop-blur-[10px]">
          <IoPricetagOutline
            className="mx-auto mb-2 h-8 w-8 text-accent/70"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-ink">Belum ada produk</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tambahkan produk terlebih dahulu di menu Master Data.
          </p>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-line/15 bg-surface/65 p-6 text-center text-xs text-ink-muted backdrop-blur-[10px]">
          Tidak ada produk yang cocok dengan filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredProducts.map((product) => {
            const isSold = isSoldInCurrentTarget(product.id);
            const isGloballyInactive = product.isActive === false;
            const catMeta = categoryMetaMap.get(product.categoryId);
            const isExpanded = expandedProductId === product.id;
            const coverage = countBranchesSellingProduct(
              product.id,
              visibleMerchants,
            );

            return (
              <div
                key={product.id}
                className={`rounded-2xl border transition-colors backdrop-blur-[10px] backdrop-saturate-150 ${
                  isSold
                    ? 'border-accent/45 bg-surface/75'
                    : 'border-line/15 bg-surface/50 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-ink">
                        {product.name}
                      </p>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                          catMeta?.badgeClass ?? UNASSIGNED_BADGE_CLASS
                        }`}
                      >
                        {catMeta?.name ?? 'Tanpa Kategori'}
                      </span>
                      {isGloballyInactive && (
                        <span className="shrink-0 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-rose-500">
                          Nonaktif Global
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted tabular-nums">
                      <span className="font-semibold text-ink-2">
                        {formatRupiah(product.price)}
                      </span>
                      <span>
                        Stok: {product.stock}{' '}
                        {getProductUnitShortLabel(product.unitType)}
                      </span>
                      {isFnbMeasurementUnit(product.unitType) && (
                        <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                          F&amp;B
                        </span>
                      )}
                      {coverage.total > 1 && (
                        <span
                          className={
                            coverage.sold > 0 ? 'text-accent' : 'text-ink-muted'
                          }
                        >
                          Dijual di {coverage.sold}/{coverage.total} cabang
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isSold}
                      aria-label={`${isSold ? 'Hentikan' : 'Jual'} ${product.name} di ${targetScopeLabel}`}
                      onClick={() => handleToggleProductInTarget(product)}
                      className="flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg px-1"
                    >
                      <span
                        className={`text-[11px] font-semibold ${
                          isSold ? 'text-accent' : 'text-ink-muted'
                        }`}
                      >
                        {isSold ? 'Dijual' : 'Off'}
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                          isSold ? 'bg-accent' : 'bg-line/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                            isSold
                              ? 'translate-x-[18px] bg-on-accent'
                              : 'translate-x-[3px] bg-ink-3'
                          }`}
                        />
                      </span>
                    </button>

                    {(visibleMerchants.length > 1 ||
                      visibleMerchants.some((m) => m.branches.length > 1)) && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedProductId(isExpanded ? null : product.id)
                        }
                        aria-expanded={isExpanded}
                        aria-label={`Atur cabang untuk ${product.name}`}
                        title="Atur per Toko & Cabang"
                        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                          isExpanded
                            ? 'border-accent/45 bg-accent/15 text-accent'
                            : 'border-line/15 bg-canvas/50 text-ink-muted hover:text-ink'
                        }`}
                      >
                        <IoChevronDown
                          className={`h-4 w-4 transition-transform duration-150 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>

                {/* Pengaturan Rinci per Toko & Cabang */}
                {isExpanded && (
                  <div className="space-y-2.5 border-t border-line/10 bg-canvas/35 px-3.5 py-3">
                    <p className="text-[11px] font-semibold text-ink-3">
                      Atur Ketersediaan "{product.name}" per Toko &amp; Cabang
                    </p>
                    <div className="space-y-2">
                      {visibleMerchants.map((merchant) => {
                        const merchantHasProduct = isProductSoldInBranch(
                          product.id,
                          merchant,
                        );
                        return (
                          <div
                            key={merchant.id}
                            className="space-y-1.5 rounded-xl border border-line/12 bg-surface/65 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-ink">
                                  {merchant.name}
                                </p>
                                <p className="text-[10px] text-ink-muted">
                                  {merchant.code} · {merchant.branches.length}{' '}
                                  cabang
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={merchantHasProduct}
                                onClick={() => {
                                  const nextSold = !merchantHasProduct;
                                  onSaveMerchants(
                                    setProductAvailabilityForScope(
                                      merchants,
                                      merchant.id,
                                      null,
                                      [product.id],
                                      nextSold,
                                    ),
                                  );
                                  onNotify(
                                    `${product.name} ${nextSold ? 'dijual' : 'dihentikan'} di seluruh ${merchant.name}`,
                                    nextSold ? 'success' : 'info',
                                  );
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold"
                              >
                                <span
                                  className={
                                    merchantHasProduct
                                      ? 'text-accent'
                                      : 'text-ink-muted'
                                  }
                                >
                                  {merchantHasProduct ? 'Semua Cabang' : 'Off'}
                                </span>
                                <span
                                  className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                    merchantHasProduct
                                      ? 'bg-accent'
                                      : 'bg-line/20'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                                      merchantHasProduct
                                        ? 'translate-x-[14px] bg-on-accent'
                                        : 'translate-x-[2px] bg-ink-3'
                                    }`}
                                  />
                                </span>
                              </button>
                            </div>

                            {merchant.branches.length > 0 && (
                              <div className="grid grid-cols-1 gap-1 border-t border-line/10 pt-1.5 sm:grid-cols-2">
                                {merchant.branches.map((branch) => {
                                  const branchSold = isProductSoldInBranch(
                                    product.id,
                                    merchant,
                                    branch.id,
                                  );
                                  return (
                                    <button
                                      key={branch.id}
                                      type="button"
                                      role="switch"
                                      aria-checked={branchSold}
                                      onClick={() => {
                                        const nextSold = !branchSold;
                                        onSaveMerchants(
                                          setProductAvailabilityForScope(
                                            merchants,
                                            merchant.id,
                                            branch.id,
                                            [product.id],
                                            nextSold,
                                          ),
                                        );
                                      }}
                                      className={`flex min-h-[32px] cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-left transition-colors ${
                                        branchSold
                                          ? 'border-accent/40 bg-accent/[0.08] text-ink'
                                          : 'border-line/12 bg-canvas/45 text-ink-muted'
                                      }`}
                                    >
                                      <span className="truncate text-[11px] font-medium">
                                        {branch.name}
                                      </span>
                                      <span
                                        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                          branchSold
                                            ? 'bg-accent'
                                            : 'bg-line/20'
                                        }`}
                                      >
                                        <span
                                          className={`inline-block h-3 w-3 transform rounded-full transition-transform ${
                                            branchSold
                                              ? 'translate-x-[14px] bg-on-accent'
                                              : 'translate-x-[2px] bg-ink-3'
                                          }`}
                                        />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
