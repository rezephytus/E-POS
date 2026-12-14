import {AnimatePresence, motion} from 'motion/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from 'react';
import {createPortal} from 'react-dom';
import {
  IoAdd,
  IoArrowBack,
  IoArrowDown,
  IoArrowUndoOutline,
  IoArrowUp,
  IoBanOutline,
  IoCartOutline,
  IoCheckmark,
  IoChevronDown,
  IoChevronUp,
  IoClose,
  IoCreateOutline,
  IoEllipsisVertical,
  IoMoveOutline,
  IoPricetagOutline,
  IoRemove,
  IoReorderThreeOutline,
  IoSearchOutline,
  IoSwapVerticalOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  CATEGORY_BADGE_PALETTE,
  UNASSIGNED_BADGE_CLASS,
  getProductUnitShortLabel,
  groupTransactionsByRef,
  isFnbMeasurementUnit,
  resolveProductPromoPrice,
  type CategoryItem,
  type GroupedTransaction,
  type PayLaterOrder,
  type ProductItem,
  type ProductPromotion,
  type ProductTransaction,
  type TransactionFilter,
} from '../data/masterDataStore.ts';
import ProductTransactionHistoryPage from './ProductTransactionHistoryPage.tsx';
import type {ToastOptions, ToastTone} from './ToastContainer.tsx';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';

export type HomeSortOption =
  | 'custom'
  | 'az'
  | 'za'
  | 'category'
  | 'price-asc'
  | 'price-desc';

function ClearCartBrushIcon({className = 'h-5 w-5'}: {className?: string}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* Handle */}
      <path d="M10 2.5h4v5.5h-4z" />
      {/* Ferrule */}
      <path d="M5.5 8h13v3.5h-13z" />
      {/* Wide brush bristles */}
      <path d="M5.5 11.5L4 21h16l-1.5-9.5" />
      <path d="M9 14.5v6.5" />
      <path d="M12 14v7" />
      <path d="M15 14.5v6.5" />
    </svg>
  );
}

const HOME_SORT_OPTIONS: ReadonlyArray<{id: HomeSortOption; label: string}> = [
  {id: 'custom', label: 'Urutan Kustom'},
  {id: 'az', label: 'A - Z'},
  {id: 'za', label: 'Z - A'},
  {id: 'category', label: 'Kategori'},
  {id: 'price-asc', label: 'Harga Termurah'},
  {id: 'price-desc', label: 'Harga Termahal'},
];

export function sortHomeProducts(
  products: ProductItem[],
  sortBy: HomeSortOption,
  categoryMap: Map<string, string>,
  customOrder: string[],
): ProductItem[] {
  const list = [...products];
  if (sortBy === 'custom') {
    const orderIndex = new Map<string, number>();
    customOrder.forEach((id, idx) => orderIndex.set(id, idx));
    return list.sort((a, b) => {
      const idxA = orderIndex.get(a.id);
      const idxB = orderIndex.get(b.id);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    });
  }
  if (sortBy === 'az') {
    return list.sort((a, b) =>
      a.name.localeCompare(b.name, 'id', {sensitivity: 'base'}),
    );
  }
  if (sortBy === 'za') {
    return list.sort((a, b) =>
      b.name.localeCompare(a.name, 'id', {sensitivity: 'base'}),
    );
  }
  if (sortBy === 'category') {
    return list.sort((a, b) => {
      const catA = categoryMap.get(a.categoryId) ?? 'Tanpa Kategori';
      const catB = categoryMap.get(b.categoryId) ?? 'Tanpa Kategori';
      const catCmp = catA.localeCompare(catB, 'id', {sensitivity: 'base'});
      if (catCmp !== 0) return catCmp;
      return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    });
  }
  if (sortBy === 'price-asc') {
    return list.sort((a, b) => {
      if (a.price !== b.price) return a.price - b.price;
      return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
    });
  }
  return list.sort((a, b) => {
    if (a.price !== b.price) return b.price - a.price;
    return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
  });
}

interface HomeHeaderProps {
  products: ProductItem[];
  categories: CategoryItem[];
  transactions: ProductTransaction[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategoryId: string;
  onCategoryChange: (categoryId: string) => void;
  sortBy: HomeSortOption;
  onSortChange: (sort: HomeSortOption) => void;
  reorderMode: boolean;
  onToggleReorderMode: () => void;
  showHistory: boolean;
  onToggleHistory: () => void;
  cartOpen: boolean;
  cartCount?: number;
  onToggleCart: () => void;
}

function isSameLocalDay(isoDate: string, target: Date): boolean {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === target.getFullYear() &&
    d.getMonth() === target.getMonth() &&
    d.getDate() === target.getDate()
  );
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function HomeHeader({
  products,
  categories,
  transactions,
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onCategoryChange,
  sortBy,
  onSortChange,
  reorderMode,
  onToggleReorderMode,
  showHistory,
  onToggleHistory,
  cartOpen,
  cartCount = 0,
  onToggleCart,
}: HomeHeaderProps) {
  const [lang] = useAppLanguage();
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [sortMenuRect, setSortMenuRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;

    const updateRect = () => {
      const el = sortMenuRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setSortMenuRect({
        top: rect.bottom,
        left: rect.left,
        width: rect.width,
      });
    };

    updateRect();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        sortMenuRef.current?.contains(target) ||
        target?.closest('[data-dropdown-portal="home-sort"]')
      ) {
        return;
      }
      setSortMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [sortMenuOpen]);

  const sortLabelById = (id: HomeSortOption): string => {
    if (lang !== 'en') {
      return HOME_SORT_OPTIONS.find((opt) => opt.id === id)?.label ?? 'Urutan Kustom';
    }
    switch (id) {
      case 'custom':
        return 'Custom Order';
      case 'az':
        return 'A - Z';
      case 'za':
        return 'Z - A';
      case 'category':
        return 'Category';
      case 'price-asc':
        return 'Lowest Price';
      case 'price-desc':
        return 'Highest Price';
    }
  };
  const selectedSortLabel = sortLabelById(sortBy);
  const dailySummary = useMemo(() => {
    const today = new Date();
    const productPriceMap = new Map<string, number>();
    for (const p of products) {
      productPriceMap.set(p.id, p.price);
    }

    let soldQty = 0;
    let revenue = 0;
    const transactionRefs = new Set<string>();

    for (const trx of transactions) {
      if (trx.type !== 'keluar') continue;
      if (!isSameLocalDay(trx.date, today)) continue;

      soldQty += trx.qty;
      revenue += trx.qty * (productPriceMap.get(trx.productId) ?? 0);
      transactionRefs.add(trx.refCode || trx.id);
    }

    return {
      soldQty,
      transactionCount: transactionRefs.size,
      revenue,
    };
  }, [products, transactions]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-2.5 sm:px-6">
      {/* 3 Cards Ringkasan Harian */}
      <div className="mb-2.5 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-line/15 bg-surface/65 px-3 py-2.5 backdrop-blur-[10px] backdrop-saturate-150">
          <span className="block truncate text-[11px] font-black text-accent">
            {pickLang(lang, 'Terjual', 'Sold')}
          </span>
          <span className="mt-0.5 block truncate text-sm font-bold tabular-nums text-ink">
            {dailySummary.soldQty}
          </span>
        </div>

        <div className="rounded-xl border border-line/15 bg-surface/65 px-3 py-2.5 backdrop-blur-[10px] backdrop-saturate-150">
          <span className="block truncate text-[11px] font-black text-accent">
            {pickLang(lang, 'Transaksi', 'Orders')}
          </span>
          <span className="mt-0.5 block truncate text-sm font-bold tabular-nums text-ink">
            {dailySummary.transactionCount}
          </span>
        </div>

        <div className="rounded-xl border border-line/15 bg-surface/65 px-3 py-2.5 backdrop-blur-[10px] backdrop-saturate-150">
          <span className="block truncate text-[11px] font-black text-accent">
            {pickLang(lang, 'Pendapatan', 'Revenue')}
          </span>
          <span className="mt-0.5 block truncate text-sm font-bold tabular-nums text-ink">
            {formatRupiah(dailySummary.revenue)}
          </span>
        </div>
      </div>

      {/* Searchbar, Riwayat & Cart */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <IoSearchOutline
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={pickLang(lang, 'Cari produk...', 'Search products...')}
            aria-label={pickLang(lang, 'Cari produk', 'Search products')}
            className="h-10 w-full rounded-xl border border-line/15 bg-surface/65 pl-9 pr-8 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={pickLang(lang, 'Hapus pencarian', 'Clear search')}
              className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.08] hover:text-ink"
            >
              <IoClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleHistory}
          aria-pressed={showHistory}
          className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            showHistory
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/15 bg-surface/65 text-ink-2 hover:border-line/25 hover:text-ink'
          }`}
        >
          <IoTimeOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{pickLang(lang, 'Riwayat', 'History')}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCart}
          aria-label="Keranjang"
          title="Keranjang"
          aria-pressed={cartOpen}
          className={`relative inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            cartOpen || cartCount > 0
              ? 'border-accent bg-accent/15 text-accent hover:bg-accent/20'
              : 'border-line/15 bg-surface/65 text-ink-2 hover:border-line/25 hover:text-ink'
          }`}
        >
          <IoCartOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          {cartCount > 0 && (
            <span className="absolute -right-1 -top-1 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold tabular-nums text-on-accent">
              {cartCount}
            </span>
          )}
        </button>
      </div>

      {/* Row 2: Sort Dropdown & Custom Layout */}
      <div className="mt-2 flex items-center gap-2">
        <div ref={sortMenuRef} className="relative min-w-0 flex-1">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={sortMenuOpen}
            onClick={() => setSortMenuOpen((prev) => !prev)}
            className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 border px-3 text-xs font-medium transition-colors focus:outline-none ${
              sortMenuOpen
                ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                : 'rounded-xl border-line/15 bg-surface/65 text-ink-2 backdrop-blur-[10px] backdrop-saturate-150 hover:border-line/25'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <IoSwapVerticalOutline
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span className="truncate">{selectedSortLabel}</span>
            </span>
            <IoChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                sortMenuOpen ? 'rotate-180 text-accent' : 'text-ink-muted'
              }`}
              aria-hidden="true"
            />
          </button>

          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {sortMenuOpen && sortMenuRect && (
                  <motion.div
                    key="home-sort-filter"
                    data-dropdown-portal="home-sort"
                    role="listbox"
                    aria-label="Urutkan produk"
                    style={{
                      top: sortMenuRect.top,
                      left: sortMenuRect.left,
                      width: sortMenuRect.width,
                    }}
                    initial={{opacity: 0, height: 0}}
                    animate={{opacity: 1, height: 'auto'}}
                    exit={{opacity: 0, height: 0}}
                    transition={{
                      height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                      opacity: {duration: 0.16, ease: 'easeOut'},
                    }}
                    className="fixed z-[65] overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.85)]"
                  >
                    <div className="max-h-60 overflow-y-auto p-1.5">
                      {HOME_SORT_OPTIONS.map((opt) => {
                        const isSelected = sortBy === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onSortChange(opt.id);
                              setSortMenuOpen(false);
                            }}
                            className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-accent/15 font-semibold text-accent'
                                : 'text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {isSelected && (
                              <IoCheckmark
                                className="h-3.5 w-3.5 shrink-0 text-accent"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>,
              document.body,
            )}
        </div>

        <button
          type="button"
          onClick={() => {
            setSortMenuOpen(false);
            onToggleReorderMode();
          }}
          aria-pressed={reorderMode}
          aria-label={reorderMode ? 'Selesai atur urutan' : 'Custom Layout'}
          className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            reorderMode
              ? 'border-accent bg-accent text-on-accent'
              : 'border-line/15 bg-surface/65 text-ink-2 hover:border-line/25 hover:text-ink'
          }`}
        >
          {reorderMode ? (
            <>
              <IoCheckmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Selesai</span>
            </>
          ) : (
            <>
              <IoMoveOutline
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span>Custom Layout</span>
            </>
          )}
        </button>
      </div>

      {/* Row 3: Kategori 1 Baris */}
      <div
        role="tablist"
        aria-label="Filter kategori produk"
        className="mt-2 flex flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategoryId === ''}
          onClick={() => onCategoryChange('')}
          className={`inline-flex h-9 shrink-0 cursor-pointer items-center rounded-xl border px-3 text-xs font-semibold whitespace-nowrap backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            selectedCategoryId === ''
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/15 bg-surface/65 text-ink-3 hover:border-line/25 hover:text-ink'
          }`}
        >
          Semua
        </button>
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onCategoryChange(cat.id)}
              className={`inline-flex h-9 shrink-0 cursor-pointer items-center rounded-xl border px-3 text-xs font-semibold capitalize whitespace-nowrap backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isSelected
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/15 bg-surface/65 text-ink-3 hover:border-line/25 hover:text-ink'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function HomePayLaterHeader({onBack}: {onBack: () => void}) {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-2 sm:px-6">
      <div className="desktop-back-only flex h-9 items-center">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoArrowBack className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali</span>
        </button>
      </div>
      <div className="flex h-9 items-center">
        <h2 className="truncate text-base font-bold text-ink">Keranjang</h2>
      </div>
    </div>
  );
}

export interface CartItem {
  productId: string;
  qty: number;
}

interface HomeViewProps {
  categories: CategoryItem[];
  products: ProductItem[];
  setProducts: Dispatch<SetStateAction<ProductItem[]>>;
  transactions: ProductTransaction[];
  searchQuery: string;
  selectedCategoryId: string;
  sortBy: HomeSortOption;
  customOrder: string[];
  reorderMode: boolean;
  onMoveProduct: (fromId: string, toId: string) => void;
  showHistory: boolean;
  onCloseHistory: () => void;
  selectedProductId: string | null;
  onSelectProduct: (id: string | null) => void;
  historyFilter: TransactionFilter;
  onHistoryFilterChange: (filter: TransactionFilter) => void;
  cartItems: CartItem[];
  onAddToCart: (productId: string) => void;
  onUpdateCartQty: (productId: string, delta: number) => void;
  onClearCart: () => void;
  onCheckoutCart: () => void;
  payLaterOrders: PayLaterOrder[];
  payLaterName: string;
  onPayLaterNameChange: (name: string) => void;
  onSavePayLater: (customerName: string) => void;
  onSelectPayLaterOrder: (order: PayLaterOrder) => void;
  onDeletePayLater: (orderId: string) => void;
  cartOpen: boolean;
  onCloseCart: () => void;
  disabledProductIds?: string[];
  promotions?: ProductPromotion[];
  activeMerchantId?: string;
  activeBranchId?: string;
  onCancelTransaction: (transactionId: string) => void;
  onReverseTransaction: (transactionId: string) => void;
  onDeleteTransaction: (transactionId: string) => void;
  onCancelTransactionGroup: (group: GroupedTransaction) => void;
  onReverseTransactionGroup: (group: GroupedTransaction) => void;
  onDeleteTransactionGroup: (group: GroupedTransaction) => void;
  onNotify: (message: string, tone?: ToastTone, options?: ToastOptions) => void;
}

function formatTransactionDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function HomeView({
  categories,
  products,
  setProducts,
  transactions,
  searchQuery,
  selectedCategoryId,
  sortBy,
  customOrder,
  reorderMode,
  onMoveProduct,
  showHistory,
  onCloseHistory,
  selectedProductId,
  onSelectProduct,
  historyFilter,
  onHistoryFilterChange,
  cartItems,
  onAddToCart,
  onUpdateCartQty,
  onClearCart,
  onCheckoutCart,
  payLaterOrders,
  payLaterName,
  onPayLaterNameChange,
  onSavePayLater,
  onSelectPayLaterOrder,
  onDeletePayLater,
  cartOpen,
  onCloseCart,
  disabledProductIds,
  promotions = [],
  activeMerchantId = '',
  activeBranchId = '',
  onCancelTransaction,
  onReverseTransaction,
  onDeleteTransaction,
  onCancelTransactionGroup,
  onReverseTransactionGroup,
  onDeleteTransactionGroup,
  onNotify,
}: HomeViewProps) {
  // Card 3-dot menu state
  const [openMenuProductId, setOpenMenuProductId] = useState<string | null>(
    null,
  );
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    right: number;
    openUp: boolean;
  } | null>(null);

  // Edit Harga modal state
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(
    null,
  );
  const [prodPrice, setProdPrice] = useState('');

  // Floating cart dropdown & Keranjang item dropdown state
  const [floatingCartExpanded, setFloatingCartExpanded] = useState(false);
  const [expandedOrderIds, setExpandedOrderIds] = useState<string[]>([]);
  const [expandedHistoryGroupKeys, setExpandedHistoryGroupKeys] = useState<
    string[]
  >([]);

  // Reorder state (drag handle + 2-tap fallback)
  const [selectedReorderId, setSelectedReorderId] = useState<string | null>(
    null,
  );
  const [draggingProductId, setDraggingProductId] = useState<string | null>(
    null,
  );
  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    active: boolean;
    lastTargetId: string | null;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!reorderMode) {
      setSelectedReorderId(null);
      setDraggingProductId(null);
      dragStateRef.current = null;
      suppressClickRef.current = false;
      return;
    }
    setOpenMenuProductId(null);
    setMenuPosition(null);
  }, [reorderMode]);

  useEffect(() => {
    if (cartItems.length === 0) {
      setFloatingCartExpanded(false);
    }
  }, [cartItems.length]);

  // Close 3-dot menu on outside click, Escape, or scroll
  useEffect(() => {
    if (!openMenuProductId) return;

    const closeMenu = () => {
      setOpenMenuProductId(null);
      setMenuPosition(null);
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-home-card-menu="true"]')) return;
      closeMenu();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('resize', closeMenu);
    };
  }, [openMenuProductId]);

  // Lock background scroll for any open modal on Home
  const anyModalOpen = editingProduct !== null;

  useEffect(() => {
    if (!anyModalOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && editingProduct) {
        setEditingProduct(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [anyModalOpen, editingProduct]);

  useEffect(() => {
    if (!showHistory) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseHistory();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showHistory, onCloseHistory]);

  useEffect(() => {
    if (!cartOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseCart();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [cartOpen, onCloseCart]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c, index) => {
      map.set(
        c.id,
        CATEGORY_BADGE_PALETTE[index % CATEGORY_BADGE_PALETTE.length],
      );
    });
    return map;
  }, [categories]);

  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const promoPriceMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof resolveProductPromoPrice>
    >();
    const now = new Date();
    for (const p of products) {
      map.set(
        p.id,
        resolveProductPromoPrice(
          p,
          promotions,
          activeMerchantId,
          activeBranchId,
          now,
        ),
      );
    }
    return map;
  }, [products, promotions, activeMerchantId, activeBranchId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const selectedProductTransactions = useMemo(() => {
    if (!selectedProduct) return [];
    return transactions.filter((t) => t.productId === selectedProduct.id);
  }, [selectedProduct, transactions]);

  const disabledProductIdSet = useMemo(
    () => new Set(disabledProductIds ?? []),
    [disabledProductIds],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (p.isActive === false || disabledProductIdSet.has(p.id)) return false;
      if (selectedCategoryId && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const catName = (categoryMap.get(p.categoryId) ?? '').toLowerCase();
      return p.name.toLowerCase().includes(q) || catName.includes(q);
    });
    return sortHomeProducts(filtered, sortBy, categoryMap, customOrder);
  }, [
    products,
    disabledProductIdSet,
    searchQuery,
    selectedCategoryId,
    sortBy,
    categoryMap,
    customOrder,
  ]);

  const groupedHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allGroups = groupTransactionsByRef(transactions, productMap);
    return allGroups.filter((grp) => {
      if (historyFilter !== 'semua' && grp.type !== historyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        grp.refCode.toLowerCase().includes(q) ||
        grp.note.toLowerCase().includes(q) ||
        grp.items.some((item) => item.productName.toLowerCase().includes(q))
      );
    });
  }, [transactions, historyFilter, productMap, searchQuery]);

  const activeMenuProduct = useMemo(
    () =>
      openMenuProductId ? (productMap.get(openMenuProductId) ?? null) : null,
    [openMenuProductId, productMap],
  );

  const resolvedCartItems = useMemo(() => {
    const items: Array<{product: ProductItem; qty: number}> = [];
    for (const entry of cartItems) {
      const product = productMap.get(entry.productId);
      if (product && entry.qty > 0) {
        items.push({product, qty: entry.qty});
      }
    }
    return items;
  }, [cartItems, productMap]);

  const showFloatingCart =
    !showHistory &&
    !cartOpen &&
    !selectedProduct &&
    !reorderMode &&
    resolvedCartItems.length > 0;

  useHardwareBack(
    showFloatingCart && floatingCartExpanded,
    () => setFloatingCartExpanded(false),
    10,
  );
  useHardwareBack(editingProduct !== null, () => setEditingProduct(null), 20);
  useHardwareBack(
    openMenuProductId !== null,
    () => {
      setOpenMenuProductId(null);
      setMenuPosition(null);
    },
    25,
  );

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of resolvedCartItems) {
      map.set(item.product.id, item.qty);
    }
    return map;
  }, [resolvedCartItems]);

  const totalCartQty = useMemo(
    () => resolvedCartItems.reduce((sum, item) => sum + item.qty, 0),
    [resolvedCartItems],
  );

  const totalCartAmount = useMemo(
    () =>
      resolvedCartItems.reduce((sum, item) => {
        const effectivePrice =
          promoPriceMap.get(item.product.id)?.finalPrice ?? item.product.price;
        return sum + effectivePrice * item.qty;
      }, 0),
    [resolvedCartItems, promoPriceMap],
  );

  const openEditPriceModal = (product: ProductItem) => {
    setOpenMenuProductId(null);
    setMenuPosition(null);
    setEditingProduct(product);
    setProdPrice(product.price > 0 ? String(product.price) : '');
  };

  const handleSaveEditPrice = (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    const parsedPrice = Math.max(0, Number(prodPrice) || 0);
    const nowIso = new Date().toISOString();
    setProducts((prev) =>
      prev.map((item) => {
        if (item.id !== editingProduct.id) return item;
        const priceChanged = parsedPrice !== item.price;
        const nextHistory = priceChanged
          ? [
              ...(item.priceHistory ?? []),
              {
                id: crypto.randomUUID(),
                oldPrice: item.price,
                newPrice: parsedPrice,
                changedAt: nowIso,
              },
            ]
          : item.priceHistory;
        return {
          ...item,
          price: parsedPrice,
          ...(nextHistory ? {priceHistory: nextHistory} : {}),
        };
      }),
    );
    onNotify(
      `Harga "${editingProduct.name}" diperbarui (${formatRupiah(parsedPrice)})`,
      'success',
    );
    setEditingProduct(null);
  };

  const handleReorderPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const state = dragStateRef.current;
    if (!state) return;

    if (!state.active) {
      const dist = Math.hypot(
        e.clientX - state.startX,
        e.clientY - state.startY,
      );
      if (dist < 6) return;
      state.active = true;
      suppressClickRef.current = true;
      setDraggingProductId(state.id);
      setSelectedReorderId(null);
    }

    const elements = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of elements) {
      const card = el.closest<HTMLElement>('[data-reorder-product-id]');
      const targetId = card?.dataset.reorderProductId;
      if (
        targetId &&
        targetId !== state.id &&
        targetId !== state.lastTargetId
      ) {
        state.lastTargetId = targetId;
        onMoveProduct(state.id, targetId);
        break;
      }
    }

    if (e.clientY < 270) {
      window.scrollBy({top: -12});
    } else if (e.clientY > window.innerHeight - 96) {
      window.scrollBy({top: 12});
    }
  };

  const handleReorderPointerEnd = () => {
    dragStateRef.current = null;
    setDraggingProductId(null);
  };

  return (
    <section
      aria-label="Home"
      className={`mx-auto w-full max-w-2xl px-4 sm:px-6 ${
        showFloatingCart ? 'pb-40' : 'pb-20'
      }`}
    >
      <div
        className={
          selectedProduct
            ? 'pt-[196px]'
            : cartOpen
              ? 'pt-[88px]'
              : showHistory
                ? 'pt-[126px]'
                : 'pt-[216px]'
        }
      >
        <AnimatePresence mode="wait" initial={false}>
          {selectedProduct ? (
            <motion.div
              key={`home-product-history-${selectedProduct.id}`}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
            >
              <ProductTransactionHistoryPage
                productName={selectedProduct.name}
                categoryName={
                  categoryMap.get(selectedProduct.categoryId) ??
                  'Tanpa Kategori'
                }
                categoryBadgeClass={
                  categoryColorMap.get(selectedProduct.categoryId) ??
                  UNASSIGNED_BADGE_CLASS
                }
                transactions={selectedProductTransactions}
                onBack={() => onSelectProduct(null)}
                filter={historyFilter}
                onFilterChange={onHistoryFilterChange}
                hideInlineTabs={true}
                hideTopHeader={true}
                hideSummary={true}
                onCancelTransaction={onCancelTransaction}
                onReverseTransaction={onReverseTransaction}
                onDeleteTransaction={onDeleteTransaction}
              />
            </motion.div>
          ) : cartOpen ? (
            <motion.div
              key="home-pay-later"
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
              className="pt-2"
            >
              {payLaterOrders.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                  <IoCartOutline
                    className="mb-3 h-9 w-9 text-accent/70"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-ink-muted">
                    Belum ada pesanan di keranjang.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {payLaterOrders.map((order) => {
                    const orderTotal = order.items.reduce(
                      (sum, item) => sum + item.price * item.qty,
                      0,
                    );
                    const orderQty = order.items.reduce(
                      (sum, item) => sum + item.qty,
                      0,
                    );
                    const isExpanded = expandedOrderIds.includes(order.id);

                    return (
                      <li
                        key={order.id}
                        className={`overflow-hidden rounded-xl border transition-colors ${
                          isExpanded
                            ? 'border-accent bg-accent/[0.11]'
                            : 'border-transparent bg-accent/[0.07] hover:bg-accent/[0.11]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 px-3.5 py-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectPayLaterOrder(order)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg py-0.5 text-left active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-ink">
                                {order.customerName}
                              </p>
                              <p className="mt-1 text-xs tabular-nums text-ink-3">
                                {orderQty} produk
                              </p>
                            </div>

                            <span className="shrink-0 text-sm font-bold tabular-nums text-accent">
                              {formatRupiah(orderTotal)}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedOrderIds((prev) =>
                                prev.includes(order.id)
                                  ? prev.filter((id) => id !== order.id)
                                  : [...prev, order.id],
                              )
                            }
                            aria-expanded={isExpanded}
                            aria-label={`Rincian produk ${order.customerName}`}
                            title="Rincian produk"
                            className="flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.08] hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <IoChevronDown
                              className={`h-4 w-4 transition-transform duration-150 ${
                                isExpanded ? 'rotate-180 text-accent' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeletePayLater(order.id)}
                            aria-label={`Hapus keranjang ${order.customerName}`}
                            title="Hapus"
                            className="flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                          >
                            <IoTrashOutline
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              key={`keranjang-detail-${order.id}`}
                              initial={{opacity: 0, height: 0}}
                              animate={{opacity: 1, height: 'auto'}}
                              exit={{opacity: 0, height: 0}}
                              transition={{
                                duration: 0.16,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="overflow-hidden border-t border-line/10"
                            >
                              <ul className="divide-y divide-line/10 px-3.5 py-1.5">
                                {order.items.map((item, idx) => (
                                  <li
                                    key={`${order.id}-${item.productId}-${idx}`}
                                    className="flex items-center justify-between gap-3 py-1.5"
                                  >
                                    <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                                      <span className="truncate text-xs font-medium text-ink">
                                        {item.productName}
                                      </span>
                                      <span className="shrink-0 text-xs font-bold tabular-nums text-ink-3">
                                        {item.qty}x
                                      </span>
                                    </div>
                                    <span className="shrink-0 text-xs font-semibold tabular-nums text-accent">
                                      {formatRupiah(item.price * item.qty)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.div>
          ) : showHistory ? (
            <motion.div
              key="home-history"
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
              className="pt-2"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={historyFilter}
                  initial={{opacity: 0, y: 4}}
                  animate={{opacity: 1, y: 0, transition: {duration: 0.14, ease: [0.22, 1, 0.36, 1]}}}
                  exit={{opacity: 0, y: -3, transition: {duration: 0.07, ease: 'easeIn'}}}
                >
                  {groupedHistory.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                      <IoTimeOutline
                        className="mb-3 h-9 w-9 text-accent/70"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium text-ink-muted">
                        Belum ada riwayat transaksi
                        {historyFilter !== 'semua'
                          ? ` ${historyFilter}`
                          : ''}
                        .
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {groupedHistory.map((grp) => {
                        const meta =
                          grp.type === 'masuk'
                            ? {
                                label: 'Masuk',
                                badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                                qtyClass: 'text-emerald-700 dark:text-emerald-300',
                                qtyPrefix: '+',
                                Icon: IoArrowDown,
                              }
                            : grp.type === 'keluar'
                              ? {
                                  label: 'Keluar',
                                  badgeClass: 'bg-accent/20 text-accent-soft',
                                  qtyClass: 'text-accent-soft',
                                  qtyPrefix: '-',
                                  Icon: IoArrowUp,
                                }
                              : {
                                  label: 'Batal',
                                  badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                                  qtyClass: 'text-rose-700 dark:text-rose-300',
                                  qtyPrefix: '',
                                  Icon: IoBanOutline,
                                };
                        const TypeIcon = meta.Icon;
                        const isCancelled = grp.type === 'batal';
                        const isExpanded = expandedHistoryGroupKeys.includes(
                          grp.groupKey,
                        );
                        const toggleExpand = () =>
                          setExpandedHistoryGroupKeys((prev) =>
                            prev.includes(grp.groupKey)
                              ? prev.filter((k) => k !== grp.groupKey)
                              : [...prev, grp.groupKey],
                          );

                        return (
                          <li
                            key={grp.groupKey}
                            className="rounded-xl bg-accent/[0.07] px-3.5 py-3"
                          >
                            <div className="flex items-start justify-between gap-2.5">
                              <button
                                type="button"
                                onClick={toggleExpand}
                                aria-expanded={isExpanded}
                                className="min-w-0 flex-1 cursor-pointer text-left focus:outline-none"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.badgeClass}`}
                                  >
                                    <TypeIcon
                                      className="h-3 w-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{meta.label}</span>
                                  </span>
                                  <span className="text-xs font-bold text-ink">
                                    {grp.refCode}
                                  </span>
                                  <span className="text-[11px] text-ink-muted">
                                    {formatTransactionDate(grp.date)}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-xs text-ink-3">
                                  {grp.note} · {grp.items.length} produk (
                                  {meta.qtyPrefix}
                                  {grp.totalQty} pcs)
                                </p>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                <span
                                  className={`text-sm font-bold tabular-nums ${
                                    isCancelled
                                      ? 'text-rose-700 dark:text-rose-300 line-through'
                                      : meta.qtyClass
                                  }`}
                                >
                                  {grp.type === 'masuk'
                                    ? `+${grp.totalQty} pcs`
                                    : formatRupiah(grp.totalAmount)}
                                </span>
                                {isCancelled ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onReverseTransactionGroup(grp)
                                      }
                                      aria-label="Kembalikan transaksi"
                                      title="Kembalikan transaksi"
                                      className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-accent transition-colors hover:bg-accent/15 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                    >
                                      <IoArrowUndoOutline
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onDeleteTransactionGroup(grp)
                                      }
                                      aria-label="Hapus riwayat transaksi"
                                      title="Hapus permanen"
                                      className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                    >
                                      <IoTrashOutline
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onCancelTransactionGroup(grp)
                                    }
                                    aria-label="Batalkan transaksi"
                                    title="Batalkan transaksi"
                                    className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                  >
                                    <IoTrashOutline
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={toggleExpand}
                                  aria-label={
                                    isExpanded
                                      ? 'Tutup rincian transaksi'
                                      : 'Lihat rincian transaksi'
                                  }
                                  className="flex min-h-[36px] min-w-[30px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:text-ink"
                                >
                                  <IoChevronDown
                                    className={`h-4 w-4 transition-transform duration-150 ${
                                      isExpanded
                                        ? 'rotate-180 text-accent'
                                        : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <ul className="mt-2.5 divide-y divide-line/[0.06] border-t border-line/10 pt-2 text-xs">
                                {grp.items.map((entry) => (
                                  <li
                                    key={entry.transaction.id}
                                    className="flex items-center justify-between gap-2 py-1.5"
                                  >
                                    <span className="min-w-0 flex-1 truncate capitalize text-ink-2">
                                      {entry.productName}{' '}
                                      <span className="tabular-nums text-ink-muted">
                                        ×{entry.transaction.qty}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-semibold tabular-nums text-ink-3">
                                      {grp.type === 'masuk'
                                        ? `+${entry.transaction.qty} pcs`
                                        : formatRupiah(entry.lineTotal)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </motion.div>
              </AnimatePresence>
            </motion.div>
          ) : (
            <motion.div
              key="home-main"
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
            >
              {filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                  <IoPricetagOutline
                    className="mb-3 h-9 w-9 text-accent/70"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink">
                    {products.filter((p) => p.isActive !== false).length === 0
                      ? 'Belum ada produk aktif'
                      : products.filter(
                            (p) =>
                              p.isActive !== false &&
                              !disabledProductIdSet.has(p.id),
                          ).length === 0
                        ? 'Belum ada produk dijual di cabang ini'
                        : 'Produk tidak ditemukan'}
                  </h2>
                  <p className="mt-1 max-w-sm text-sm text-ink-muted">
                    {products.filter((p) => p.isActive !== false).length === 0
                      ? 'Tambahkan atau aktifkan produk melalui menu Master Data.'
                      : products.filter(
                            (p) =>
                              p.isActive !== false &&
                              !disabledProductIdSet.has(p.id),
                          ).length === 0
                        ? 'Atur produk yang dijual di toko atau cabang ini melalui Product Management atau Store Management.'
                        : 'Coba ubah kata kunci pencarian.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                  {filteredProducts.map((product) => {
                    const isMenuOpen = openMenuProductId === product.id;
                    const inCartQty = cartQtyMap.get(product.id) ?? 0;
                    const isOutOfStock = product.stock <= 0;
                    const isDragging =
                      reorderMode && draggingProductId === product.id;
                    const isReorderSelected =
                      reorderMode && selectedReorderId === product.id;

                    return (
                      <motion.article
                        key={product.id}
                        layout={reorderMode}
                        transition={{
                          layout: {
                            type: 'spring',
                            stiffness: 460,
                            damping: 34,
                          },
                        }}
                        data-reorder-product-id={product.id}
                        onPointerMove={
                          reorderMode ? handleReorderPointerMove : undefined
                        }
                        onPointerUp={
                          reorderMode ? handleReorderPointerEnd : undefined
                        }
                        onPointerCancel={
                          reorderMode ? handleReorderPointerEnd : undefined
                        }
                        className={`relative flex min-h-[96px] flex-col rounded-xl border transition-colors ${
                          isDragging
                            ? 'z-20 scale-[1.03] border-accent bg-accent/20 shadow-[0_12px_28px_color-mix(in_oklab,var(--epos-accent)_28%,transparent)] select-none'
                            : isReorderSelected
                              ? 'border-accent bg-accent/15 ring-2 ring-accent/60 select-none'
                              : reorderMode
                                ? 'border-dashed border-accent/45 bg-accent/[0.07] hover:border-accent select-none'
                                : isOutOfStock
                                  ? 'border-line/10 bg-surface/45 opacity-60'
                                  : inCartQty > 0
                                    ? 'border-accent/55 bg-accent/[0.12]'
                                    : 'border-line/10 bg-accent/[0.07] hover:border-accent/35 hover:bg-accent/[0.12]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-disabled={!reorderMode && isOutOfStock}
                          onPointerDown={(e) => {
                            if (!reorderMode || e.pointerType !== 'mouse') return;
                            dragStateRef.current = {
                              id: product.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              active: false,
                              lastTargetId: null,
                            };
                            e.currentTarget.setPointerCapture(e.pointerId);
                          }}
                          onClick={() => {
                            if (reorderMode) {
                              if (suppressClickRef.current) {
                                suppressClickRef.current = false;
                                return;
                              }
                              if (!selectedReorderId) {
                                setSelectedReorderId(product.id);
                              } else if (selectedReorderId === product.id) {
                                setSelectedReorderId(null);
                              } else {
                                onMoveProduct(selectedReorderId, product.id);
                                setSelectedReorderId(null);
                              }
                              return;
                            }
                            if (isOutOfStock) {
                              onNotify(
                                `Stock "${product.name}" sedang habis, lakukan re-stock segera`,
                                'error',
                              );
                              return;
                            }
                            onAddToCart(product.id);
                          }}
                          aria-label={
                            reorderMode
                              ? `Pindah urutan ${product.name}`
                              : isOutOfStock
                                ? `${product.name} (Stock habis)`
                                : `Tambah ${product.name} ke keranjang`
                          }
                          className={`flex flex-1 flex-col justify-between gap-2 rounded-xl p-2.5 text-left transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:p-3 ${
                            reorderMode
                              ? 'cursor-pointer'
                              : isOutOfStock
                                ? 'cursor-not-allowed'
                                : 'cursor-pointer active:scale-[0.98]'
                          }`}
                        >
                          <div className="min-w-0 pr-5">
                            <h3
                              className={`line-clamp-3 break-words text-xs font-semibold leading-snug sm:text-sm ${
                                !reorderMode && isOutOfStock
                                  ? 'text-ink-muted'
                                  : 'text-ink'
                              }`}
                            >
                              {product.name}
                            </h3>
                            {(() => {
                              const promoInfo = promoPriceMap.get(product.id);
                              const appliedPromo =
                                promoInfo && promoInfo.discountAmount > 0
                                  ? promoInfo.appliedPromo
                                  : null;
                              if (!appliedPromo) return null;
                              const badgeLabel =
                                (appliedPromo.eventName ?? '').trim() ||
                                appliedPromo.name;
                              return (
                                <p className="mt-1 truncate text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                  {appliedPromo.discountType === 'percent'
                                    ? `-${appliedPromo.discountValue}%`
                                    : 'PROMO'}{' '}
                                  · {badgeLabel}
                                </p>
                              );
                            })()}
                          </div>
                          {(() => {
                            const promoInfo = promoPriceMap.get(product.id);
                            const hasPromo =
                              promoInfo && promoInfo.discountAmount > 0;
                            const unitSuffix = isFnbMeasurementUnit(
                              product.unitType,
                            )
                              ? `/${getProductUnitShortLabel(product.unitType)}`
                              : '';
                            return (
                              <div className="flex items-end justify-between gap-1">
                                <div className="min-w-0">
                                  {hasPromo && (
                                    <p className="truncate text-[10px] tabular-nums text-ink-muted line-through">
                                      {formatRupiah(promoInfo.originalPrice)}
                                    </p>
                                  )}
                                  <p
                                    className={`truncate whitespace-nowrap text-xs font-bold tabular-nums sm:text-sm ${
                                      !reorderMode && isOutOfStock
                                        ? 'text-ink-muted'
                                        : 'text-accent'
                                    }`}
                                  >
                                    {formatRupiah(
                                      hasPromo
                                        ? promoInfo.finalPrice
                                        : product.price,
                                    )}
                                    {unitSuffix && (
                                      <span className="ml-0.5 text-[10px] font-medium text-ink-muted">
                                        {unitSuffix}
                                      </span>
                                    )}
                                  </p>
                                </div>
                                {!reorderMode && isOutOfStock ? (
                                  <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-rose-500 dark:text-rose-400">
                                    Habis
                                  </span>
                                ) : (
                                  !reorderMode &&
                                  inCartQty > 0 && (
                                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-accent">
                                      ×{inCartQty}
                                    </span>
                                  )
                                )}
                              </div>
                            );
                          })()}
                        </button>

                        {!reorderMode && inCartQty > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateCartQty(product.id, -1);
                            }}
                            aria-label={`Kurangi ${product.name} dari keranjang`}
                            title="Kurangi 1"
                            className="absolute -left-1.5 -top-1.5 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-rose-500/70 bg-surface text-rose-600 dark:text-rose-400 shadow-[0_2px_8px_rgba(0,0,0,0.2)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.85)] transition-colors hover:border-rose-500 dark:hover:border-rose-400 hover:bg-rose-500 hover:text-white active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 after:absolute after:-inset-1.5"
                          >
                            <IoRemove
                              className="h-3.5 w-3.5 [&_path]:[stroke-width:44]"
                              aria-hidden="true"
                            />
                          </button>
                        )}

                        {reorderMode ? (
                          <button
                            type="button"
                            data-reorder-handle="true"
                            aria-label={`Seret ${product.name}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              dragStateRef.current = {
                                id: product.id,
                                startX: e.clientX,
                                startY: e.clientY,
                                active: true,
                                lastTargetId: null,
                              };
                              suppressClickRef.current = true;
                              setDraggingProductId(product.id);
                              setSelectedReorderId(null);
                              e.currentTarget.setPointerCapture(e.pointerId);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (suppressClickRef.current) {
                                suppressClickRef.current = false;
                              }
                            }}
                            className="absolute right-1 top-1 z-10 flex h-8 w-8 touch-none cursor-grab items-center justify-center rounded-lg text-accent transition-colors hover:bg-accent/15 active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <IoReorderThreeOutline
                              className="h-4.5 w-4.5"
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-home-card-menu="true"
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            aria-label={`Menu aksi ${product.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isMenuOpen) {
                                setOpenMenuProductId(null);
                                setMenuPosition(null);
                                return;
                              }
                              const rect =
                                e.currentTarget.getBoundingClientRect();
                              const spaceBelow =
                                window.innerHeight - rect.bottom;
                              const openUp =
                                spaceBelow < 168 && rect.top > 168;
                              setMenuPosition({
                                top: openUp ? rect.top : rect.bottom,
                                right: Math.max(
                                  12,
                                  window.innerWidth - rect.right,
                                ),
                                openUp,
                              });
                              setOpenMenuProductId(product.id);
                            }}
                            className={`absolute right-1.5 top-1.5 z-10 flex h-7 w-7 cursor-pointer items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                              isMenuOpen
                                ? menuPosition?.openUp
                                  ? 'rounded-t-none rounded-b-lg border-x border-b border-accent bg-surface-elevated/65 text-accent backdrop-blur-[10px] backdrop-saturate-150'
                                  : 'rounded-t-lg rounded-b-none border-x border-t border-accent bg-surface-elevated/65 text-accent backdrop-blur-[10px] backdrop-saturate-150'
                                : 'rounded-lg text-ink-muted hover:bg-line/[0.08] hover:text-ink'
                            }`}
                          >
                            <IoEllipsisVertical
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </motion.article>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Cart di atas Bottom Navbar */}
      <AnimatePresence>
        {showFloatingCart && (
          <motion.div
            key="home-floating-cart"
            initial={{opacity: 0, y: 16}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: 16}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+max(0px,calc(env(safe-area-inset-bottom)-14px)))] z-[55]"
          >
            <div className="mx-auto max-w-2xl px-4 sm:px-6">
              <div className="pointer-events-auto overflow-hidden rounded-2xl border border-accent/40 bg-surface-elevated/55 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_12px_36px_rgba(0,0,0,0.22)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.92)]">
                {/* Dropdown Detail Produk */}
                <AnimatePresence initial={false}>
                  {floatingCartExpanded && (
                    <motion.div
                      key="floating-cart-dropdown"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
                      className="overflow-hidden border-b border-line/10"
                    >
                      <div className="flex items-center gap-2 border-b border-line/10 px-3 py-2.5 sm:px-3.5">
                        <input
                          type="text"
                          value={payLaterName}
                          onChange={(e) => onPayLaterNameChange(e.target.value)}
                          placeholder="Nama (Bayar Nanti)"
                          aria-label="Nama pelanggan untuk bayar nanti"
                          className="h-9 min-w-0 flex-1 rounded-lg border border-line/15 bg-canvas/55 px-2.5 text-xs text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                        />
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSavePayLater(payLaterName)}
                            aria-label="Simpan ke Bayar Nanti"
                            title="Bayar Nanti"
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-accent/40 bg-accent/15 text-accent transition-colors hover:bg-accent/25 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <IoCartOutline
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFloatingCartExpanded(false);
                              onClearCart();
                            }}
                            aria-label="Kosongkan keranjang"
                            title="Kosongkan"
                            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400 transition-colors hover:bg-rose-500/20 hover:text-rose-700 dark:hover:text-rose-300 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                          >
                            <ClearCartBrushIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </div>

                      <ul className="max-h-[max(120px,min(38vh,calc(100dvh-28rem)))] divide-y divide-line/10 overflow-y-auto overscroll-contain px-3.5">
                        {resolvedCartItems.map(({product, qty}) => {
                          const promoInfo = promoPriceMap.get(product.id);
                          const unitFinal =
                            promoInfo?.finalPrice ?? product.price;
                          const hasPromo =
                            promoInfo && promoInfo.discountAmount > 0;
                          return (
                            <li
                              key={product.id}
                              className="flex items-center justify-between gap-2.5 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-ink sm:text-sm">
                                  {product.name}
                                </p>
                                {hasPromo && promoInfo.appliedPromo && (
                                  <p className="truncate text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                    Promo:{' '}
                                    {promoInfo.appliedPromo.eventName ||
                                      promoInfo.appliedPromo.name}
                                  </p>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-2.5">
                                <div className="text-right">
                                  {hasPromo && (
                                    <p className="text-[10px] tabular-nums text-ink-muted line-through">
                                      {formatRupiah(
                                        promoInfo.originalPrice * qty,
                                      )}
                                    </p>
                                  )}
                                  <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-accent">
                                    {formatRupiah(unitFinal * qty)}
                                  </span>
                                </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onUpdateCartQty(product.id, -1)}
                                  aria-label={`Kurangi jumlah ${product.name}`}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line/15 bg-line/[0.04] text-ink-2 transition-colors hover:bg-line/10 hover:text-ink active:scale-95"
                                >
                                  <IoRemove
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </button>
                                <span className="min-w-[26px] text-center text-xs font-bold tabular-nums text-ink sm:text-sm">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateCartQty(product.id, 1)}
                                  aria-label={`Tambah jumlah ${product.name}`}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-accent/40 bg-accent/15 text-accent transition-colors hover:bg-accent/25 active:scale-95"
                                >
                                  <IoAdd
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Bar Ringkasan Cart */}
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-3.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSavePayLater(payLaterName)}
                      aria-label="Tambahkan ke Bayar Nanti"
                      title="Tambahkan ke Bayar Nanti"
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-accent/35 bg-accent/15 text-accent transition-colors hover:bg-accent/25 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <IoCartOutline
                        className="h-4.5 w-4.5"
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      aria-expanded={floatingCartExpanded}
                      onClick={() => setFloatingCartExpanded((prev) => !prev)}
                      className="flex min-h-[40px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-line/[0.05] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-ink-muted tabular-nums">
                          {totalCartQty} barang
                        </p>
                        <p className="truncate text-sm font-bold tabular-nums text-ink">
                          {formatRupiah(totalCartAmount)}
                        </p>
                      </div>
                      <IoChevronUp
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          floatingCartExpanded
                            ? 'rotate-180 text-accent'
                            : 'text-ink-muted'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onCheckoutCart}
                    className="min-h-[40px] shrink-0 cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.98] sm:px-5 sm:text-sm"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portaled 3-Dot Action Menu */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {activeMenuProduct && menuPosition && (
              <div
                key={`home-card-menu-${activeMenuProduct.id}`}
                style={{
                  top: menuPosition.top,
                  right: menuPosition.right,
                  transform: menuPosition.openUp
                    ? 'translateY(-100%)'
                    : undefined,
                }}
                className="fixed z-[70] w-36"
              >
                <motion.div
                  data-home-card-menu="true"
                  role="menu"
                  aria-label={`Menu ${activeMenuProduct.name}`}
                  initial={{opacity: 0, height: 0}}
                  animate={{opacity: 1, height: 'auto'}}
                  exit={{opacity: 0, height: 0}}
                  transition={{
                    height: {duration: 0.2, ease: [0.22, 1, 0.36, 1]},
                    opacity: {duration: 0.14, ease: 'easeOut'},
                  }}
                  className={`overflow-hidden border border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_12px_32px_rgba(0,0,0,0.18)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.9)] ${
                    menuPosition.openUp
                      ? 'rounded-tl-xl rounded-tr-xl rounded-bl-xl rounded-br-none'
                      : 'rounded-tl-xl rounded-tr-none rounded-b-xl'
                  }`}
                >
                  <div className="p-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openEditPriceModal(activeMenuProduct)}
                      className="flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-2 transition-colors hover:bg-line/[0.06] hover:text-ink"
                    >
                      <IoCreateOutline
                        className="h-4 w-4 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                      <span>Edit Harga</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuProductId(null);
                        setMenuPosition(null);
                        onSelectProduct(activeMenuProduct.id);
                      }}
                      className="flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-2 transition-colors hover:bg-line/[0.06] hover:text-ink"
                    >
                      <IoTimeOutline
                        className="h-4 w-4 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                      <span>Riwayat</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Modal Edit Harga */}
      <AnimatePresence>
        {editingProduct && (
          <motion.div
            key="home-edit-price-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-edit-price-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setEditingProduct(null);
              }
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center overscroll-none bg-black/30 dark:bg-black/45 p-4 backdrop-blur-[10px]"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/68 p-5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <div className="min-w-0">
                  <h2
                    id="home-edit-price-title"
                    className="text-base font-bold text-ink"
                  >
                    Edit Harga
                  </h2>
                  <p className="mt-0.5 truncate text-xs font-medium text-accent">
                    {editingProduct.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  aria-label="Tutup modal edit harga"
                  className="flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveEditPrice} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="home-prod-price"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Harga Jual (Rp)
                  </label>
                  <input
                    id="home-prod-price"
                    type="number"
                    min={0}
                    required
                    autoFocus
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="0"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm font-semibold tabular-nums text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="min-h-[44px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-line/[0.06]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-hover"
                  >
                    Simpan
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
