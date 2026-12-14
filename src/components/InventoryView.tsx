import {AnimatePresence, motion} from 'motion/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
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
  IoCheckmark,
  IoChevronDown,
  IoClose,
  IoCubeOutline,
  IoDownloadOutline,
  IoFunnelOutline,
  IoSearchOutline,
  IoSwapVerticalOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  CATEGORY_BADGE_PALETTE,
  UNASSIGNED_BADGE_CLASS,
  generateInvoiceCode,
  type CategoryItem,
  type ProductItem,
  type ProductTransaction,
  type TransactionFilter,
} from '../data/masterDataStore.ts';
import CustomDatePicker from './CustomDatePicker.tsx';
import ProductTransactionHistoryPage, {
  HistoryFilterTabs,
  TransactionSummaryCards,
} from './ProductTransactionHistoryPage.tsx';
import type {
  ToastDetailItem,
  ToastOptions,
  ToastTone,
} from './ToastContainer.tsx';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';

export type InventorySortOption =
  | 'az'
  | 'za'
  | 'oldest'
  | 'newest'
  | 'stock-desc'
  | 'stock-asc';

const SORT_OPTIONS: ReadonlyArray<{id: InventorySortOption; label: string}> = [
  {id: 'az', label: 'A - Z'},
  {id: 'za', label: 'Z - A'},
  {id: 'oldest', label: 'Terlama ke Terbaru'},
  {id: 'newest', label: 'Terbaru ke Terlama'},
  {id: 'stock-desc', label: 'Stock Banyak ke Sedikit'},
  {id: 'stock-asc', label: 'Stock Sedikit ke Banyak'},
];

interface StockEntryRow {
  rowId: string;
  productId: string;
  searchText: string;
  isFiltering: boolean;
  qty: string;
}

interface InventoryHeaderProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategoryId: string;
  onCategoryChange: (categoryId: string) => void;
  sortBy: InventorySortOption;
  onSortChange: (sort: InventorySortOption) => void;
  categories: CategoryItem[];
  showAllHistory: boolean;
  onToggleAllHistory: () => void;
  onOpenExport: () => void;
}

export function InventoryHeader({
  searchQuery,
  onSearchChange,
  selectedCategoryId,
  onCategoryChange,
  sortBy,
  onSortChange,
  categories,
  showAllHistory,
  onToggleAllHistory,
  onOpenExport,
}: InventoryHeaderProps) {
  const [lang] = useAppLanguage();
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [catMenuRect, setCatMenuRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [sortMenuRect, setSortMenuRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const catMenuRef = useRef<HTMLDivElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!catMenuOpen && !sortMenuOpen) return;

    const updateRects = () => {
      if (catMenuOpen && catMenuRef.current) {
        const rect = catMenuRef.current.getBoundingClientRect();
        setCatMenuRect({
          top: rect.bottom,
          left: rect.left,
          width: rect.width,
        });
      }
      if (sortMenuOpen && sortMenuRef.current) {
        const rect = sortMenuRef.current.getBoundingClientRect();
        setSortMenuRect({
          top: rect.bottom,
          left: rect.left,
          width: rect.width,
        });
      }
    };

    updateRects();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        catMenuRef.current &&
        !catMenuRef.current.contains(target) &&
        !target?.closest('[data-dropdown-portal="inv-category"]')
      ) {
        setCatMenuOpen(false);
      }
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(target) &&
        !target?.closest('[data-dropdown-portal="inv-sort"]')
      ) {
        setSortMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCatMenuOpen(false);
        setSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateRects);
    window.addEventListener('scroll', updateRects, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updateRects);
      window.removeEventListener('scroll', updateRects, true);
    };
  }, [catMenuOpen, sortMenuOpen]);

  const selectedCategoryLabel = useMemo(() => {
    const allLabel = pickLang(lang, 'Semua Kategori', 'All Categories');
    if (!selectedCategoryId) return allLabel;
    return (
      categories.find((c) => c.id === selectedCategoryId)?.name ?? allLabel
    );
  }, [categories, selectedCategoryId, lang]);

  const selectedSortLabel =
    SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label ?? 'A - Z';

  return (
    <div className="mx-auto max-w-2xl px-4 pb-2.5 sm:px-6">
      {/* Row 1: Search Bar, Eksport & Riwayat */}
      <div className="flex items-center gap-1.5 sm:gap-2">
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
          onClick={onOpenExport}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-surface/65 px-2.5 text-xs font-semibold whitespace-nowrap text-ink-2 backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3"
        >
          <IoDownloadOutline
            className="h-4 w-4 shrink-0 text-accent"
            aria-hidden="true"
          />
          <span>{pickLang(lang, 'Eksport', 'Export')}</span>
        </button>

        <button
          type="button"
          onClick={onToggleAllHistory}
          aria-pressed={showAllHistory}
          className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold whitespace-nowrap backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-3 ${
            showAllHistory
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/15 bg-surface/65 text-ink-2 hover:border-line/25 hover:text-ink'
          }`}
        >
          <IoTimeOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{pickLang(lang, 'Riwayat', 'History')}</span>
        </button>
      </div>

      {/* Row 2: Filter Kategori & Sort */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {/* Filter Kategori */}
        <div ref={catMenuRef} className="relative min-w-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={catMenuOpen}
            onClick={() => {
              setSortMenuOpen(false);
              setCatMenuOpen((prev) => !prev);
            }}
            className={`flex h-9 w-full cursor-pointer items-center justify-between gap-2 border px-3 text-xs font-medium transition-colors focus:outline-none ${
              catMenuOpen
                ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                : 'rounded-xl border-line/15 bg-surface/65 text-ink-2 backdrop-blur-[10px] backdrop-saturate-150 hover:border-line/25'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <IoFunnelOutline
                className="h-3.5 w-3.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <span className="truncate capitalize">{selectedCategoryLabel}</span>
            </span>
            <IoChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                catMenuOpen ? 'rotate-180 text-accent' : 'text-ink-muted'
              }`}
              aria-hidden="true"
            />
          </button>

          {typeof document !== 'undefined' &&
            createPortal(
              <AnimatePresence>
                {catMenuOpen && catMenuRect && (
                  <motion.div
                    key="inv-category-filter"
                    data-dropdown-portal="inv-category"
                    role="listbox"
                    aria-label="Filter kategori"
                    style={{
                      top: catMenuRect.top,
                      left: catMenuRect.left,
                      width: catMenuRect.width,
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
                    <div className="max-h-56 overflow-y-auto p-1.5">
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedCategoryId === ''}
                        onClick={() => {
                          onCategoryChange('');
                          setCatMenuOpen(false);
                        }}
                        className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selectedCategoryId === ''
                            ? 'bg-accent/15 font-semibold text-accent'
                            : 'text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                        }`}
                      >
                        <span className="truncate">Semua Kategori</span>
                        {selectedCategoryId === '' && (
                          <IoCheckmark
                            className="h-3.5 w-3.5 shrink-0 text-accent"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                      {categories.map((cat) => {
                        const isSelected = selectedCategoryId === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              onCategoryChange(cat.id);
                              setCatMenuOpen(false);
                            }}
                            className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-accent/15 font-semibold text-accent'
                                : 'text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                            }`}
                          >
                            <span className="truncate capitalize">
                              {cat.name}
                            </span>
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

        {/* Filter Sort */}
        <div ref={sortMenuRef} className="relative min-w-0">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={sortMenuOpen}
            onClick={() => {
              setCatMenuOpen(false);
              setSortMenuOpen((prev) => !prev);
            }}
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
                    key="inv-sort-filter"
                    data-dropdown-portal="inv-sort"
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
                      {SORT_OPTIONS.map((opt) => {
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
      </div>
    </div>
  );
}

interface InventoryHistoryHeaderProps {
  selectedProduct: ProductItem | null;
  categories: CategoryItem[];
  transactions?: ProductTransaction[];
  historyFilter: TransactionFilter;
  onHistoryFilterChange: (filter: TransactionFilter) => void;
  onBack: () => void;
  tabLayoutId?: string;
}

export function InventoryHistoryHeader({
  selectedProduct,
  categories,
  transactions = [],
  historyFilter,
  onHistoryFilterChange,
  onBack,
  tabLayoutId = 'fixed-inventory-history-indicator',
}: InventoryHistoryHeaderProps) {
  const categoryInfo = useMemo(() => {
    if (!selectedProduct) return null;
    const catIndex = categories.findIndex(
      (c) => c.id === selectedProduct.categoryId,
    );
    return {
      name:
        catIndex >= 0 ? categories[catIndex].name : 'Tanpa Kategori',
      badgeClass:
        catIndex >= 0
          ? CATEGORY_BADGE_PALETTE[catIndex % CATEGORY_BADGE_PALETTE.length]
          : UNASSIGNED_BADGE_CLASS,
    };
  }, [categories, selectedProduct]);

  const transactionSummary = useMemo(() => {
    if (!selectedProduct) return null;
    let masuk = 0;
    let keluar = 0;
    let batal = 0;
    for (const trx of transactions) {
      if (trx.productId !== selectedProduct.id) continue;
      if (trx.type === 'masuk') masuk += trx.qty;
      else if (trx.type === 'keluar') keluar += trx.qty;
      else if (trx.type === 'batal') batal += trx.qty;
    }
    return {masuk, keluar, batal};
  }, [selectedProduct, transactions]);

  return (
    <div>
      {selectedProduct && categoryInfo ? (
        <div className="mx-auto max-w-2xl px-4 pb-1 sm:px-6">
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
          <div className="flex h-9 items-center justify-between gap-3">
            <h2 className="min-w-0 flex-1 truncate text-base font-bold capitalize text-ink">
              {selectedProduct.name}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded-md px-2.5 py-1 text-xs font-semibold capitalize leading-none whitespace-nowrap ${categoryInfo.badgeClass}`}
            >
              {categoryInfo.name}
            </span>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl px-4 pb-1 sm:px-6">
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
            <h2 className="truncate text-base font-bold text-ink">
              Riwayat Transaksi
            </h2>
          </div>
        </div>
      )}

      <HistoryFilterTabs
        filter={historyFilter}
        onFilterChange={onHistoryFilterChange}
        layoutId={tabLayoutId}
      />

      {transactionSummary && (
        <div className="mx-auto max-w-2xl px-4 pt-2 pb-2 sm:px-6">
          <TransactionSummaryCards
            masuk={transactionSummary.masuk}
            keluar={transactionSummary.keluar}
            batal={transactionSummary.batal}
          />
        </div>
      )}
    </div>
  );
}

interface InventoryViewProps {
  categories: CategoryItem[];
  products: ProductItem[];
  setProducts: Dispatch<SetStateAction<ProductItem[]>>;
  transactions: ProductTransaction[];
  setTransactions: Dispatch<SetStateAction<ProductTransaction[]>>;
  searchQuery: string;
  selectedCategoryId: string;
  sortBy: InventorySortOption;
  selectedProductId: string | null;
  onSelectProduct: (id: string | null) => void;
  showAllHistory: boolean;
  onCloseAllHistory: () => void;
  historyFilter: TransactionFilter;
  onHistoryFilterChange: (filter: TransactionFilter) => void;
  onCancelTransaction: (transactionId: string) => void;
  onReverseTransaction: (transactionId: string) => void;
  onDeleteTransaction: (transactionId: string) => void;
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

function getTodayDateInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function InventoryView({
  categories,
  products,
  setProducts,
  transactions,
  setTransactions,
  searchQuery,
  selectedCategoryId,
  sortBy,
  selectedProductId,
  onSelectProduct,
  showAllHistory,
  onCloseAllHistory,
  historyFilter,
  onHistoryFilterChange,
  onCancelTransaction,
  onReverseTransaction,
  onDeleteTransaction,
  onNotify,
}: InventoryViewProps) {
  // Stock masuk / keluar modal state
  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<'masuk' | 'keluar'>('masuk');
  const [entryDate, setEntryDate] = useState(getTodayDateInputValue);
  const [stockRows, setStockRows] = useState<StockEntryRow[]>([]);
  const [openRowDropdownId, setOpenRowDropdownId] = useState<string | null>(
    null,
  );
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);
  const rowsContainerRef = useRef<HTMLDivElement>(null);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useHardwareBack(
    stockModalOpen,
    () => {
      setOpenRowDropdownId(null);
      setDropdownRect(null);
      setStockModalOpen(false);
    },
    20,
  );
  useHardwareBack(
    stockModalOpen && openRowDropdownId !== null,
    () => {
      setStockRows((prev) =>
        prev.map((row) => {
          if (row.rowId !== openRowDropdownId) return row;
          const prod = products.find((p) => p.id === row.productId);
          return {
            ...row,
            searchText: prod?.name ?? '',
            isFiltering: false,
          };
        }),
      );
      setOpenRowDropdownId(null);
      setDropdownRect(null);
    },
    30,
  );

  useEffect(() => {
    if (!stockModalOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [stockModalOpen]);

  useEffect(() => {
    if (!showAllHistory) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseAllHistory();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showAllHistory, onCloseAllHistory]);

  useEffect(() => {
    if (!openRowDropdownId) return;

    const closeAndSync = () => {
      setStockRows((prev) =>
        prev.map((row) => {
          if (row.rowId !== openRowDropdownId) return row;
          const prod = products.find((p) => p.id === row.productId);
          return {
            ...row,
            searchText: prod?.name ?? '',
            isFiltering: false,
          };
        }),
      );
      setOpenRowDropdownId(null);
      setDropdownRect(null);
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-stock-product-dropdown="true"]')) {
        closeAndSync();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAndSync();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openRowDropdownId, products]);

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

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  const selectedProductTransactions = useMemo(() => {
    if (!selectedProduct) return [];
    return transactions.filter((t) => t.productId === selectedProduct.id);
  }, [selectedProduct, transactions]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (selectedCategoryId && p.categoryId !== selectedCategoryId) {
        return false;
      }
      if (q) {
        const catName = (categoryMap.get(p.categoryId) ?? '').toLowerCase();
        return (
          p.name.toLowerCase().includes(q) || catName.includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'az':
          return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
        case 'za':
          return b.name.localeCompare(a.name, 'id', {sensitivity: 'base'});
        case 'oldest':
          return (
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
          );
        case 'newest':
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case 'stock-desc':
          return b.stock - a.stock;
        case 'stock-asc':
          return a.stock - b.stock;
      }
    });
  }, [products, searchQuery, selectedCategoryId, sortBy, categoryMap]);

  const filteredAllHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...transactions]
      .filter((trx) => {
        if (historyFilter !== 'semua' && trx.type !== historyFilter) {
          return false;
        }
        const prod = productMap.get(trx.productId);
        if (selectedCategoryId && prod?.categoryId !== selectedCategoryId) {
          return false;
        }
        if (q) {
          const prodName = (prod?.name ?? '').toLowerCase();
          return (
            prodName.includes(q) ||
            trx.refCode.toLowerCase().includes(q) ||
            trx.note.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [
    transactions,
    historyFilter,
    productMap,
    selectedCategoryId,
    searchQuery,
  ]);

  const openStockMasukModal = () => {
    setEntryType('masuk');
    setEntryDate(getTodayDateInputValue());
    setStockRows([
      {
        rowId: crypto.randomUUID(),
        productId: '',
        searchText: '',
        isFiltering: false,
        qty: '',
      },
    ]);
    setOpenRowDropdownId(null);
    setDropdownRect(null);
    setStockModalOpen(true);
  };

  const handleAddStockRow = (afterRowId?: string) => {
    setStockRows((prev) => {
      const newRow: StockEntryRow = {
        rowId: crypto.randomUUID(),
        productId: '',
        searchText: '',
        isFiltering: false,
        qty: '',
      };
      if (!afterRowId) {
        return [...prev, newRow];
      }
      const index = prev.findIndex((r) => r.rowId === afterRowId);
      if (index === -1) return [...prev, newRow];
      const next = [...prev];
      next.splice(index + 1, 0, newRow);
      return next;
    });

    window.requestAnimationFrame(() => {
      const el = rowsContainerRef.current;
      if (el) {
        el.scrollTo({top: el.scrollHeight, behavior: 'smooth'});
      }
    });
  };

  const handleRemoveStockRow = (rowId: string) => {
    setStockRows((prev) =>
      prev.length > 1 ? prev.filter((row) => row.rowId !== rowId) : prev,
    );
    if (openRowDropdownId === rowId) {
      setOpenRowDropdownId(null);
      setDropdownRect(null);
    }
  };

  const handleUpdateStockRow = (
    rowId: string,
    patch: Partial<
      Pick<StockEntryRow, 'productId' | 'searchText' | 'isFiltering' | 'qty'>
    >,
  ) => {
    setStockRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? {...row, ...patch} : row)),
    );
  };

  const openDropdownForElement = (rowId: string, anchorEl: HTMLElement) => {
    const rect = anchorEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 220 && rect.top > 220;
    setDropdownRect({
      top: openUp ? rect.top : rect.bottom,
      left: rect.left,
      width: rect.width,
      openUp,
    });
    setOpenRowDropdownId(rowId);
  };

  const handleSaveStockMasuk = (e: FormEvent) => {
    e.preventDefault();
    const seenIds = new Set<string>();
    const validEntries: Array<{productId: string; qty: number}> = [];
    for (const row of stockRows) {
      const qty = Math.floor(Number(row.qty) || 0);
      if (!row.productId || qty <= 0 || seenIds.has(row.productId)) continue;
      seenIds.add(row.productId);
      validEntries.push({productId: row.productId, qty});
    }

    if (validEntries.length === 0) return;

    const now = new Date();
    const [year, month, day] = entryDate.split('-').map(Number);
    const entryTimestamp =
      year && month && day
        ? new Date(
            year,
            month - 1,
            day,
            now.getHours(),
            now.getMinutes(),
            now.getSeconds(),
          ).toISOString()
        : now.toISOString();

    const qtyByProduct = new Map<string, number>();
    for (const item of validEntries) {
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.qty,
      );
    }

    const isOut = entryType === 'keluar';

    setProducts((prev) =>
      prev.map((product) => {
        const delta = qtyByProduct.get(product.id);
        if (!delta) return product;
        return {
          ...product,
          stock: isOut
            ? Math.max(0, product.stock - delta)
            : product.stock + delta,
        };
      }),
    );

    const sharedRefCode = generateInvoiceCode(
      entryType,
      entryTimestamp,
      transactions,
    );
    const noteText = isOut
      ? 'Stock keluar inventory'
      : 'Stock masuk inventory';
    const newTransactions: ProductTransaction[] = validEntries.map((item) => ({
      id: crypto.randomUUID(),
      productId: item.productId,
      type: entryType,
      qty: item.qty,
      date: entryTimestamp,
      note: noteText,
      refCode: sharedRefCode,
    }));

    const detailItems: ToastDetailItem[] = validEntries.map((item) => ({
      name: productMap.get(item.productId)?.name ?? 'Produk',
      qty: item.qty,
    }));
    const totalQty = validEntries.reduce((sum, item) => sum + item.qty, 0);
    const firstItem = detailItems[0];
    const extraCount = detailItems.length - 1;
    const prefix = isOut ? 'Transaksi Keluar' : 'Transaksi Masuk';

    setTransactions((prev) => [...newTransactions, ...prev]);
    onNotify(
      `${prefix} : ${firstItem.name} ${firstItem.qty}${extraCount > 0 ? ` (+${extraCount})` : ''}`,
      isOut ? 'info' : 'success',
      {
        kind: entryType,
        detail: {
          title: isOut ? 'Detail Transaksi Keluar' : 'Detail Transaksi Masuk',
          kind: entryType,
          refCode: sharedRefCode,
          subtitle: noteText,
          totalQty,
          items: detailItems,
        },
      },
    );
    setOpenRowDropdownId(null);
    setDropdownRect(null);
    setStockModalOpen(false);
  };

  const subViewKey = selectedProduct
    ? `product-history-${selectedProduct.id}`
    : showAllHistory
      ? 'all-history'
      : 'inventory-list';

  return (
    <section
      aria-label="Inventory"
      className="mx-auto w-full max-w-2xl px-4 pb-20 sm:px-6"
    >
      <div
        className={
          selectedProduct
            ? 'pt-[196px]'
            : showAllHistory
              ? 'pt-[122px]'
              : 'pt-[96px]'
        }
      >
        <AnimatePresence mode="wait" initial={false}>
          {selectedProduct ? (
            <motion.div
              key={subViewKey}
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
          ) : showAllHistory ? (
            <motion.div
              key={subViewKey}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
            >
              <div className="pt-2">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={historyFilter}
                    initial={{opacity: 0, y: 4}}
                    animate={{opacity: 1, y: 0, transition: {duration: 0.14, ease: [0.22, 1, 0.36, 1]}}}
                    exit={{opacity: 0, y: -3, transition: {duration: 0.07, ease: 'easeIn'}}}
                  >
                    {filteredAllHistory.length === 0 ? (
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
                        {filteredAllHistory.map((trx) => {
                          const prod = productMap.get(trx.productId);
                          const categoryName = prod
                            ? (categoryMap.get(prod.categoryId) ??
                              'Tanpa Kategori')
                            : 'Produk Dihapus';
                          const badgeColorClass = prod
                            ? (categoryColorMap.get(prod.categoryId) ??
                              UNASSIGNED_BADGE_CLASS)
                            : UNASSIGNED_BADGE_CLASS;

                          const meta =
                            trx.type === 'masuk'
                              ? {
                                  label: 'Masuk',
                                  badgeClass:
                                    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                                  qtyClass:
                                    'text-emerald-700 dark:text-emerald-300',
                                  qtyPrefix: '+',
                                  Icon: IoArrowDown,
                                }
                              : trx.type === 'keluar'
                                ? {
                                    label: 'Keluar',
                                    badgeClass:
                                      'bg-accent/15 text-accent-soft',
                                    qtyClass: 'text-accent-soft',
                                    qtyPrefix: '-',
                                    Icon: IoArrowUp,
                                  }
                                : {
                                    label: 'Batal',
                                    badgeClass:
                                      'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                                    qtyClass: 'text-rose-700 dark:text-rose-300',
                                    qtyPrefix: '',
                                    Icon: IoBanOutline,
                                  };
                          const TypeIcon = meta.Icon;
                          const isCancelled = trx.type === 'batal';

                          return (
                            <li
                              key={trx.id}
                              className="flex items-center justify-between gap-3 rounded-xl bg-accent/[0.07] px-3.5 py-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-semibold capitalize text-ink">
                                    {prod?.name ?? 'Produk'}
                                  </span>
                                  <span
                                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize leading-none whitespace-nowrap ${badgeColorClass}`}
                                  >
                                    {categoryName}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-xs text-ink-3">
                                  {trx.note}
                                </p>
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.badgeClass}`}
                                  >
                                    <TypeIcon
                                      className="h-3 w-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{meta.label}</span>
                                  </span>
                                  <span className="text-[11px] font-medium text-ink-muted">
                                    {trx.refCode}
                                  </span>
                                  <span className="text-[11px] text-ink-subtle">
                                    {formatTransactionDate(trx.date)}
                                  </span>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`text-sm font-bold tabular-nums ${meta.qtyClass}`}
                                >
                                  {meta.qtyPrefix}
                                  {trx.qty} pcs
                                </span>
                                {isCancelled ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onReverseTransaction(trx.id)
                                      }
                                      aria-label="Kembalikan transaksi"
                                      title="Kembalikan transaksi"
                                      className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-accent transition-colors hover:bg-accent/15 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                    >
                                      <IoArrowUndoOutline
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onDeleteTransaction(trx.id)
                                      }
                                      aria-label="Hapus riwayat transaksi"
                                      title="Hapus permanen"
                                      className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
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
                                    onClick={() => onCancelTransaction(trx.id)}
                                    aria-label="Batalkan transaksi"
                                    title="Batalkan transaksi"
                                    className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                  >
                                    <IoTrashOutline
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={subViewKey}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0, transition: {duration: 0.15, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, y: -4, transition: {duration: 0.08, ease: 'easeIn'}}}
            >
              {filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                  <IoCubeOutline
                    className="mb-3 h-9 w-9 text-accent/70"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink">
                    {products.length === 0
                      ? 'Belum ada produk'
                      : 'Produk tidak ditemukan'}
                  </h2>
                  <p className="mt-1 max-w-sm text-sm text-ink-muted">
                    {products.length === 0
                      ? 'Tambahkan produk terlebih dahulu di menu Master Data.'
                      : 'Coba ubah kata kunci pencarian atau filter kategori.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredProducts.map((product) => {
                    const categoryName =
                      categoryMap.get(product.categoryId) ?? 'Tanpa Kategori';
                    const badgeColorClass =
                      categoryColorMap.get(product.categoryId) ??
                      UNASSIGNED_BADGE_CLASS;
                    const isActive = product.isActive !== false;

                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className={`flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-accent/[0.07] px-3.5 py-3 text-left transition-colors hover:bg-accent/[0.12] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isActive ? 'opacity-100' : 'opacity-50'
                        }`}
                      >
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-ink">
                          {product.name}
                        </p>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold capitalize leading-none whitespace-nowrap ${badgeColorClass}`}
                          >
                            {categoryName}
                          </span>
                          <span className="min-w-[3.25rem] text-right text-sm font-bold tabular-nums text-ink whitespace-nowrap">
                            {product.stock} pcs
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modal Stock Masuk */}
      <AnimatePresence>
        {stockModalOpen && (
          <motion.div
            key="stock-masuk-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-masuk-modal-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOpenRowDropdownId(null);
                setStockModalOpen(false);
              }
            }}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-line/15 bg-surface/68 p-4 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)] sm:p-5"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <h2
                  id="stock-masuk-modal-title"
                  className="text-base font-bold text-ink"
                >
                  {entryType === 'masuk' ? 'Stock Masuk' : 'Stock Keluar'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setOpenRowDropdownId(null);
                    setDropdownRect(null);
                    setStockModalOpen(false);
                  }}
                  aria-label="Tutup modal stock"
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form
                onSubmit={handleSaveStockMasuk}
                className="mt-4 flex min-h-0 flex-1 flex-col space-y-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      id="stock-entry-date-label"
                      htmlFor="stock-entry-date"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      {entryType === 'masuk'
                        ? 'Tanggal Masuk'
                        : 'Tanggal Keluar'}
                    </label>
                    <CustomDatePicker
                      id="stock-entry-date"
                      labelId="stock-entry-date-label"
                      value={entryDate}
                      onChange={setEntryDate}
                    />
                  </div>

                  <div>
                    <span
                      id="stock-entry-type-label"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Keterangan
                    </span>
                    <div
                      role="radiogroup"
                      aria-labelledby="stock-entry-type-label"
                      className="grid h-10 grid-cols-2 gap-1.5 rounded-xl border border-line/15 bg-canvas/55 p-1"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={entryType === 'masuk'}
                        onClick={() => setEntryType('masuk')}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          entryType === 'masuk'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <IoArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>In</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={entryType === 'keluar'}
                        onClick={() => setEntryType('keluar')}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          entryType === 'keluar'
                            ? 'bg-accent/15 text-accent'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <IoArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Out</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col">
                  {/* Header kolom 1 baris */}
                  <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wide text-ink-muted sm:gap-2 sm:px-2.5 sm:text-[11px]">
                    <span className="min-w-0 flex-1">Nama Barang</span>
                    <span className="w-10 shrink-0 text-center sm:w-14">
                      Awal
                    </span>
                    <span className="w-12 shrink-0 text-center sm:w-20">
                      {entryType === 'masuk' ? 'Masuk' : 'Keluar'}
                    </span>
                    <span className="w-10 shrink-0 text-center sm:w-14">
                      Total
                    </span>
                    <span
                      className="w-10 shrink-0"
                      aria-hidden="true"
                    />
                  </div>

                  <div
                    ref={rowsContainerRef}
                    onScroll={() => {
                      if (openRowDropdownId) {
                        setOpenRowDropdownId(null);
                        setDropdownRect(null);
                      }
                    }}
                    className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-0.5"
                  >
                    <AnimatePresence initial={false}>
                      {stockRows.map((row, idx) => {
                        const selectedProd = productMap.get(row.productId);
                        const isDropdownOpen = openRowDropdownId === row.rowId;
                        const stockAwal = selectedProd ? selectedProd.stock : null;
                        const inputQty = Math.max(
                          0,
                          Math.floor(Number(row.qty) || 0),
                        );
                        const totalStock =
                          stockAwal !== null
                            ? entryType === 'masuk'
                              ? stockAwal + inputQty
                              : Math.max(0, stockAwal - inputQty)
                            : null;
                        const isRemoveRowAction =
                          stockRows.length > 1 && idx < stockRows.length - 1;

                        const takenByOtherRows = new Set(
                          stockRows
                            .filter(
                              (other) =>
                                other.rowId !== row.rowId && other.productId,
                            )
                            .map((other) => other.productId),
                        );

                        const rawQuery = row.searchText.trim().toLowerCase();
                        const shouldFilter =
                          row.isFiltering && rawQuery.length > 0;
                        const matchingProducts = shouldFilter
                          ? [...products]
                              .filter((p) =>
                                p.name.toLowerCase().includes(rawQuery),
                              )
                              .sort((a, b) => {
                                const aTaken = takenByOtherRows.has(a.id) ? 1 : 0;
                                const bTaken = takenByOtherRows.has(b.id) ? 1 : 0;
                                if (aTaken !== bTaken) return aTaken - bTaken;
                                const aPrefix = a.name
                                  .toLowerCase()
                                  .startsWith(rawQuery)
                                  ? 0
                                  : 1;
                                const bPrefix = b.name
                                  .toLowerCase()
                                  .startsWith(rawQuery)
                                  ? 0
                                  : 1;
                                if (aPrefix !== bPrefix) {
                                  return aPrefix - bPrefix;
                                }
                                return a.name.localeCompare(b.name, 'id');
                              })
                          : [...products].sort((a, b) => {
                              const aTaken = takenByOtherRows.has(a.id) ? 1 : 0;
                              const bTaken = takenByOtherRows.has(b.id) ? 1 : 0;
                              return aTaken - bTaken;
                            });

                        const topAvailableMatch =
                          matchingProducts.find(
                            (p) => !takenByOtherRows.has(p.id),
                          ) ?? null;

                        return (
                          <motion.div
                            key={row.rowId}
                            layout="position"
                            initial={{opacity: 0, y: -12, scale: 0.96}}
                            animate={{opacity: 1, y: 0, scale: 1}}
                            exit={{opacity: 0, x: -16, scale: 0.95}}
                            transition={{
                              duration: 0.22,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="flex items-center gap-1.5 rounded-xl bg-accent/[0.07] p-2 sm:gap-2 sm:p-2.5"
                          >
                          {/* Nama Barang (Ketik + Autoselect + Anti Duplikat) */}
                          <div
                            data-stock-product-dropdown="true"
                            className="relative min-w-0 flex-1"
                          >
                            <label
                              htmlFor={`stock-product-input-${row.rowId}`}
                              className="sr-only"
                            >
                              Nama Barang Baris {idx + 1}
                            </label>
                            <div className="relative flex items-center">
                              <input
                                id={`stock-product-input-${row.rowId}`}
                                type="text"
                                role="combobox"
                                aria-autocomplete="list"
                                aria-expanded={isDropdownOpen}
                                value={row.searchText}
                                placeholder="Ketik / pilih barang"
                                onFocus={(e) => {
                                  const wrapper =
                                    e.currentTarget.parentElement;
                                  if (wrapper) {
                                    openDropdownForElement(row.rowId, wrapper);
                                  }
                                  handleUpdateStockRow(row.rowId, {
                                    isFiltering: false,
                                  });
                                  if (row.productId) {
                                    e.currentTarget.select();
                                  }
                                }}
                                onClick={(e) => {
                                  if (!isDropdownOpen) {
                                    const wrapper =
                                      e.currentTarget.parentElement;
                                    if (wrapper) {
                                      openDropdownForElement(
                                        row.rowId,
                                        wrapper,
                                      );
                                    }
                                  }
                                }}
                                onChange={(e) => {
                                  const nextText = e.target.value;
                                  const q = nextText.trim().toLowerCase();
                                  if (!isDropdownOpen) {
                                    const wrapper =
                                      e.currentTarget.parentElement;
                                    if (wrapper) {
                                      openDropdownForElement(
                                        row.rowId,
                                        wrapper,
                                      );
                                    }
                                  }
                                  if (!q) {
                                    handleUpdateStockRow(row.rowId, {
                                      searchText: nextText,
                                      isFiltering: false,
                                      productId: '',
                                    });
                                    return;
                                  }
                                  const available = products
                                    .filter(
                                      (p) =>
                                        !takenByOtherRows.has(p.id) &&
                                        p.name.toLowerCase().includes(q),
                                    )
                                    .sort((a, b) => {
                                      const aPrefix = a.name
                                        .toLowerCase()
                                        .startsWith(q)
                                        ? 0
                                        : 1;
                                      const bPrefix = b.name
                                        .toLowerCase()
                                        .startsWith(q)
                                        ? 0
                                        : 1;
                                      if (aPrefix !== bPrefix) {
                                        return aPrefix - bPrefix;
                                      }
                                      return a.name.localeCompare(b.name, 'id');
                                    });
                                  const bestMatch = available[0];
                                  handleUpdateStockRow(row.rowId, {
                                    searchText: nextText,
                                    isFiltering: true,
                                    productId: bestMatch?.id ?? '',
                                  });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const chosen =
                                      (row.isFiltering
                                        ? topAvailableMatch
                                        : selectedProd) ?? topAvailableMatch;
                                    if (chosen) {
                                      handleUpdateStockRow(row.rowId, {
                                        productId: chosen.id,
                                        searchText: chosen.name,
                                        isFiltering: false,
                                      });
                                      setOpenRowDropdownId(null);
                                      setDropdownRect(null);
                                      window.requestAnimationFrame(() => {
                                        qtyInputRefs.current[row.rowId]?.focus();
                                      });
                                    }
                                  }
                                }}
                                className={`h-10 w-full border pl-2.5 pr-8 text-xs capitalize text-ink placeholder:normal-case placeholder:text-ink-subtle transition-colors focus:outline-none sm:pl-3 sm:text-sm ${
                                  isDropdownOpen && dropdownRect
                                    ? dropdownRect.openUp
                                      ? 'rounded-t-none rounded-b-xl border-x border-b border-accent border-t-line/10 bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150'
                                      : 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150'
                                    : 'rounded-xl border-line/15 bg-canvas/55 hover:border-line/25'
                                }`}
                              />
                              <button
                                type="button"
                                tabIndex={-1}
                                aria-label="Buka daftar barang"
                                onClick={(e) => {
                                  const wrapper =
                                    e.currentTarget.parentElement;
                                  if (isDropdownOpen) {
                                    setOpenRowDropdownId(null);
                                    setDropdownRect(null);
                                  } else if (wrapper) {
                                    openDropdownForElement(row.rowId, wrapper);
                                  }
                                }}
                                className="absolute right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:text-ink"
                              >
                                <IoChevronDown
                                  className={`h-3.5 w-3.5 transition-transform duration-150 sm:h-4 sm:w-4 ${
                                    isDropdownOpen
                                      ? 'rotate-180 text-accent'
                                      : 'text-ink-muted'
                                  }`}
                                  aria-hidden="true"
                                />
                              </button>
                            </div>

                            {typeof document !== 'undefined' &&
                              createPortal(
                                <AnimatePresence>
                                  {isDropdownOpen && dropdownRect && (
                                    <div
                                      key={`stock-product-portal-${row.rowId}`}
                                      style={{
                                        top: dropdownRect.top,
                                        left: dropdownRect.left,
                                        width: dropdownRect.width,
                                        transform: dropdownRect.openUp
                                          ? 'translateY(-100%)'
                                          : undefined,
                                      }}
                                      className="fixed z-[70]"
                                    >
                                      <motion.div
                                        data-stock-product-dropdown="true"
                                        role="listbox"
                                        initial={{opacity: 0, height: 0}}
                                        animate={{opacity: 1, height: 'auto'}}
                                        exit={{opacity: 0, height: 0}}
                                        transition={{
                                          height: {
                                            duration: 0.22,
                                            ease: [0.22, 1, 0.36, 1],
                                          },
                                          opacity: {
                                            duration: 0.16,
                                            ease: 'easeOut',
                                          },
                                        }}
                                        className={`overflow-hidden border-x border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)] ${
                                          dropdownRect.openUp
                                            ? 'rounded-t-xl rounded-b-none border-t'
                                            : 'rounded-t-none rounded-b-xl border-b'
                                        }`}
                                      >
                                        <div className="max-h-52 overflow-y-auto overscroll-contain p-1.5">
                                          {products.length === 0 ? (
                                            <p className="px-3 py-2 text-xs text-ink-muted">
                                              Belum ada produk.
                                            </p>
                                          ) : matchingProducts.length === 0 ? (
                                            <p className="px-3 py-2 text-xs text-ink-muted">
                                              Tidak ada produk yang cocok.
                                            </p>
                                          ) : (
                                            matchingProducts.map((prod) => {
                                              const isTaken =
                                                takenByOtherRows.has(prod.id);
                                              const isSelected =
                                                !isTaken &&
                                                row.productId === prod.id;
                                              return (
                                                <button
                                                  key={prod.id}
                                                  type="button"
                                                  role="option"
                                                  disabled={isTaken}
                                                  aria-disabled={isTaken}
                                                  aria-selected={isSelected}
                                                  onClick={() => {
                                                    if (isTaken) return;
                                                    handleUpdateStockRow(
                                                      row.rowId,
                                                      {
                                                        productId: prod.id,
                                                        searchText: prod.name,
                                                        isFiltering: false,
                                                      },
                                                    );
                                                    setOpenRowDropdownId(null);
                                                    setDropdownRect(null);
                                                    window.requestAnimationFrame(
                                                      () => {
                                                        qtyInputRefs.current[
                                                          row.rowId
                                                        ]?.focus();
                                                      },
                                                    );
                                                  }}
                                                  className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                                    isTaken
                                                      ? 'cursor-not-allowed opacity-45 text-ink-muted'
                                                      : isSelected
                                                        ? 'cursor-pointer bg-accent/15 font-semibold text-accent'
                                                        : 'cursor-pointer text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                                                  }`}
                                                >
                                                  <span className="truncate capitalize">
                                                    {prod.name}
                                                  </span>
                                                  <span className="shrink-0 tabular-nums text-[11px] text-ink-muted">
                                                    {isTaken
                                                      ? 'Sudah dipilih'
                                                      : `${prod.stock} pcs`}
                                                  </span>
                                                </button>
                                              );
                                            })
                                          )}
                                        </div>
                                      </motion.div>
                                    </div>
                                  )}
                                </AnimatePresence>,
                                document.body,
                              )}
                          </div>

                          {/* Stock Awal (Read-only, berwarna keabuan) */}
                          <div
                            aria-label={`Stock awal baris ${idx + 1}: ${stockAwal ?? 'kosong'}`}
                            className="flex h-10 w-10 shrink-0 cursor-not-allowed select-none items-center justify-center rounded-xl border border-line/10 bg-line/[0.04] px-1 text-xs font-medium tabular-nums text-ink-subtle sm:w-14 sm:text-sm"
                          >
                            {stockAwal ?? '-'}
                          </div>

                          {/* Stock Masuk / Keluar */}
                          <div className="w-12 shrink-0 sm:w-20">
                            <label className="sr-only">
                              Jumlah Stock {entryType === 'masuk' ? 'Masuk' : 'Keluar'} Baris {idx + 1}
                            </label>
                            <input
                              ref={(el) => {
                                qtyInputRefs.current[row.rowId] = el;
                              }}
                              type="number"
                              min={1}
                              required
                              value={row.qty}
                              onChange={(e) =>
                                handleUpdateStockRow(row.rowId, {
                                  qty: e.target.value,
                                })
                              }
                              placeholder=""
                              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-1.5 text-center text-xs font-semibold tabular-nums text-ink transition-colors [appearance:textfield] focus:border-accent focus:outline-none sm:px-2.5 sm:text-sm [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                            />
                          </div>

                          {/* Total */}
                          <div
                            aria-label={`Total stock baris ${idx + 1}: ${totalStock ?? 'kosong'}`}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 px-1 text-xs font-bold tabular-nums text-accent sm:w-14 sm:text-sm"
                          >
                            {totalStock ?? '-'}
                          </div>

                          {/* Action Button Tunggal: X untuk baris sebelum terakhir, + untuk baris terakhir */}
                          <button
                            type="button"
                            onClick={() => {
                              if (isRemoveRowAction) {
                                handleRemoveStockRow(row.rowId);
                              } else {
                                handleAddStockRow(row.rowId);
                              }
                            }}
                            aria-label={
                              isRemoveRowAction
                                ? `Hapus baris ${idx + 1}`
                                : `Tambah baris setelah baris ${idx + 1}`
                            }
                            title={
                              isRemoveRowAction
                                ? 'Hapus baris'
                                : 'Tambah baris'
                            }
                            className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border bg-canvas/55 transition-colors focus:outline-none focus-visible:ring-2 ${
                              isRemoveRowAction
                                ? 'border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 focus-visible:ring-rose-400'
                                : 'border-accent/35 text-accent hover:bg-accent/15 hover:text-accent-hover focus-visible:ring-accent'
                            }`}
                          >
                            {isRemoveRowAction ? (
                              <IoClose
                                className="h-4 w-4 [&_path]:[stroke-width:44]"
                                aria-hidden="true"
                              />
                            ) : (
                              <IoAdd
                                className="h-4 w-4 [&_path]:[stroke-width:52]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenRowDropdownId(null);
                      setStockModalOpen(false);
                    }}
                    className="min-h-[44px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-line/[0.06]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={
                      products.length === 0 ||
                      !stockRows.some(
                        (r) =>
                          r.productId && Math.floor(Number(r.qty) || 0) > 0,
                      )
                    }
                    className="min-h-[44px] cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Action Button: Stock Masuk */}
      <AnimatePresence>
        {!selectedProduct && !showAllHistory && (
          <motion.div
            key="inventory-fab"
            initial={{opacity: 0, scale: 0.9}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.9}}
            transition={{duration: 0.15}}
            className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40"
          >
            <div className="mx-auto flex max-w-2xl justify-end px-4 sm:px-6">
              <button
                type="button"
                onClick={openStockMasukModal}
                aria-label="Stock Masuk"
                title="Stock Masuk"
                className="pointer-events-auto inline-flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_8px_24px_color-mix(in_oklab,var(--epos-accent)_35%,transparent)] transition-all duration-150 hover:bg-accent-hover active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                <IoAdd
                  className="h-7 w-7 shrink-0 [&_path]:[stroke-width:56]"
                  aria-hidden="true"
                />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
