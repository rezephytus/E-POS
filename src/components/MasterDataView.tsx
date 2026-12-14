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
  IoBook,
  IoBookOutline,
  IoCheckmark,
  IoChevronDown,
  IoClose,
  IoCreateOutline,
  IoPricetag,
  IoPricetagOutline,
  IoSearchOutline,
  IoSwapVerticalOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  CATEGORY_BADGE_PALETTE,
  PRODUCT_MEASUREMENT_UNITS,
  UNASSIGNED_BADGE_CLASS,
  generateInvoiceCode,
  getProductUnitShortLabel,
  isFnbMeasurementUnit,
  type CategoryItem,
  type ProductItem,
  type ProductMeasurementUnit,
  type ProductTransaction,
  type TransactionFilter,
} from '../data/masterDataStore.ts';
import ProductTransactionHistoryPage from './ProductTransactionHistoryPage.tsx';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import type {ToastTone} from './ToastContainer.tsx';
import {useHardwareBack} from '../utils/hardwareBack.ts';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';

export type MasterTab = 'produk' | 'kategori';

export type MasterSortOption =
  | 'az'
  | 'za'
  | 'oldest'
  | 'newest'
  | 'stock-desc'
  | 'stock-asc';

const PRODUCT_SORT_OPTIONS: ReadonlyArray<{
  id: MasterSortOption;
  label: string;
}> = [
  {id: 'az', label: 'A - Z'},
  {id: 'za', label: 'Z - A'},
  {id: 'oldest', label: 'Terlama ke Terbaru'},
  {id: 'newest', label: 'Terbaru ke Terlama'},
  {id: 'stock-desc', label: 'Stock Banyak ke Sedikit'},
  {id: 'stock-asc', label: 'Stock Sedikit ke Banyak'},
];

const CATEGORY_SORT_OPTIONS: ReadonlyArray<{
  id: MasterSortOption;
  label: string;
}> = [
  {id: 'az', label: 'A - Z'},
  {id: 'za', label: 'Z - A'},
  {id: 'oldest', label: 'Terlama ke Terbaru'},
  {id: 'newest', label: 'Terbaru ke Terlama'},
  {id: 'stock-desc', label: 'Produk Banyak ke Sedikit'},
  {id: 'stock-asc', label: 'Produk Sedikit ke Banyak'},
];

interface MasterDataTabsProps {
  subTab: MasterTab;
  onTabChange: (tab: MasterTab) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: MasterSortOption;
  onSortChange: (sort: MasterSortOption) => void;
}

export function MasterDataTabs({
  subTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
}: MasterDataTabsProps) {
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
        target?.closest('[data-dropdown-portal="master-sort"]')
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

  const sortOptions =
    subTab === 'produk' ? PRODUCT_SORT_OPTIONS : CATEGORY_SORT_OPTIONS;
  const selectedSortLabel =
    sortOptions.find((opt) => opt.id === sortBy)?.label ?? 'A - Z';

  return (
    <div>
      <div
        role="tablist"
        aria-label="Tab Master Data"
        className="mx-auto grid max-w-2xl grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'produk'}
          onClick={() => onTabChange('produk')}
          className={`relative flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
            subTab === 'produk'
              ? 'text-accent'
              : 'text-ink-muted hover:text-ink-2'
          }`}
        >
          {subTab === 'produk' ? (
            <IoPricetag className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <IoPricetagOutline
              className="h-4 w-4 shrink-0"
              aria-hidden="true"
            />
          )}
          <span>{pickLang(lang, 'Produk', 'Products')}</span>
          {subTab === 'produk' && (
            <motion.span
              layoutId="master-data-tab-indicator"
              transition={{type: 'spring', stiffness: 680, damping: 42}}
              aria-hidden="true"
              className="absolute inset-x-4 bottom-0 h-[2px] rounded-t-full bg-accent shadow-[0_-1px_8px_color-mix(in_oklab,var(--epos-accent)_50%,transparent)]"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'kategori'}
          onClick={() => onTabChange('kategori')}
          className={`relative flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
            subTab === 'kategori'
              ? 'text-accent'
              : 'text-ink-muted hover:text-ink-2'
          }`}
        >
          {subTab === 'kategori' ? (
            <IoBook className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <IoBookOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{pickLang(lang, 'Kategori', 'Categories')}</span>
          {subTab === 'kategori' && (
            <motion.span
              layoutId="master-data-tab-indicator"
              transition={{type: 'spring', stiffness: 680, damping: 42}}
              aria-hidden="true"
              className="absolute inset-x-4 bottom-0 h-[2px] rounded-t-full bg-accent shadow-[0_-1px_8px_color-mix(in_oklab,var(--epos-accent)_50%,transparent)]"
            />
          )}
        </button>
      </div>

      {/* Search Bar & Sort */}
      <div className="mx-auto max-w-2xl px-4 pt-2 pb-2.5 sm:px-6">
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
              placeholder={
                subTab === 'produk'
                  ? pickLang(lang, 'Cari produk...', 'Search products...')
                  : pickLang(lang, 'Cari kategori...', 'Search categories...')
              }
              aria-label={
                subTab === 'produk'
                  ? pickLang(lang, 'Cari produk', 'Search products')
                  : pickLang(lang, 'Cari kategori', 'Search categories')
              }
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 pl-9 pr-8 text-sm text-ink placeholder:text-ink-subtle backdrop-blur-[10px] backdrop-saturate-150 transition-colors focus:border-accent focus:outline-none [&::-webkit-search-cancel-button]:hidden"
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

          <div ref={sortMenuRef} className="relative w-44 shrink-0 sm:w-48">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={sortMenuOpen}
              onClick={() => setSortMenuOpen((prev) => !prev)}
              className={`flex h-10 w-full cursor-pointer items-center justify-between gap-2 border px-3 text-xs font-medium transition-colors focus:outline-none ${
                sortMenuOpen
                  ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                  : 'rounded-xl border-line/15 bg-canvas/55 text-ink-2 backdrop-blur-[10px] backdrop-saturate-150 hover:border-line/25'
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
                      key="master-sort-filter"
                      data-dropdown-portal="master-sort"
                      role="listbox"
                      aria-label="Urutkan"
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
                        {sortOptions.map((opt) => {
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
    </div>
  );
}

interface MasterDataViewProps {
  subTab: MasterTab;
  searchQuery: string;
  sortBy: MasterSortOption;
  expandedCategoryIds: string[];
  onToggleCategory: (id: string) => void;
  selectedProductId: string | null;
  onSelectProduct: (id: string | null) => void;
  historyFilter: TransactionFilter;
  onHistoryFilterChange: (filter: TransactionFilter) => void;
  categories: CategoryItem[];
  setCategories: Dispatch<SetStateAction<CategoryItem[]>>;
  products: ProductItem[];
  setProducts: Dispatch<SetStateAction<ProductItem[]>>;
  transactions: ProductTransaction[];
  setTransactions: Dispatch<SetStateAction<ProductTransaction[]>>;
  onCancelTransaction: (transactionId: string) => void;
  onReverseTransaction: (transactionId: string) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

export default function MasterDataView({
  subTab,
  searchQuery,
  sortBy,
  expandedCategoryIds,
  onToggleCategory,
  selectedProductId,
  onSelectProduct,
  historyFilter,
  onHistoryFilterChange,
  categories,
  setCategories,
  products,
  setProducts,
  transactions,
  setTransactions,
  onCancelTransaction,
  onReverseTransaction,
  onRequestConfirm,
  onNotify,
}: MasterDataViewProps) {
  // Category modal state
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(
    null,
  );
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(
    null,
  );
  const [prodName, setProdName] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState('');
  const [prodUnitType, setProdUnitType] = useState<ProductMeasurementUnit>('pcs');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useHardwareBack(productModalOpen, () => setProductModalOpen(false), 20);
  useHardwareBack(categoryModalOpen, () => setCategoryModalOpen(false), 20);
  useHardwareBack(
    categoryDropdownOpen,
    () => setCategoryDropdownOpen(false),
    30,
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );

  useEffect(() => {
    if (!categoryDropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setCategoryDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCategoryDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoryDropdownOpen]);

  useEffect(() => {
    if (!productModalOpen && !categoryModalOpen) return;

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
  }, [productModalOpen, categoryModalOpen]);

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

  const productCountByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      if (p.categoryId) {
        counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
      }
    }
    return counts;
  }, [products]);

  const sortedAndFilteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? products.filter((p) => {
          const catName = (categoryMap.get(p.categoryId) ?? '').toLowerCase();
          return (
            p.name.toLowerCase().includes(q) || catName.includes(q)
          );
        })
      : products;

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
  }, [products, searchQuery, sortBy, categoryMap]);

  const productsByCategory = useMemo(() => {
    const map = new Map<string, ProductItem[]>();
    for (const p of products) {
      if (p.categoryId) {
        const list = map.get(p.categoryId);
        if (list) {
          list.push(p);
        } else {
          map.set(p.categoryId, [p]);
        }
      }
    }
    for (const [catId, list] of map.entries()) {
      map.set(
        catId,
        [...list].sort((a, b) => {
          switch (sortBy) {
            case 'az':
              return a.name.localeCompare(b.name, 'id', {sensitivity: 'base'});
            case 'za':
              return b.name.localeCompare(a.name, 'id', {sensitivity: 'base'});
            case 'oldest':
              return (
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime()
              );
            case 'newest':
              return (
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
              );
            case 'stock-desc':
              return b.stock - a.stock;
            case 'stock-asc':
              return a.stock - b.stock;
          }
        }),
      );
    }
    return map;
  }, [products, sortBy]);

  const sortedAndFilteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? categories.filter((c) => {
          const catMatch =
            c.name.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q);
          if (catMatch) return true;
          const catProducts = productsByCategory.get(c.id) ?? [];
          return catProducts.some((p) => p.name.toLowerCase().includes(q));
        })
      : categories;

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
          return (
            (productCountByCategory.get(b.id) ?? 0) -
            (productCountByCategory.get(a.id) ?? 0)
          );
        case 'stock-asc':
          return (
            (productCountByCategory.get(a.id) ?? 0) -
            (productCountByCategory.get(b.id) ?? 0)
          );
      }
    });
  }, [categories, searchQuery, sortBy, productsByCategory, productCountByCategory]);

  const openNewProductModal = (defaultCategoryId?: string) => {
    setEditingProduct(null);
    setProdName('');
    setProdCategoryId(defaultCategoryId ?? categories[0]?.id ?? '');
    setProdUnitType('pcs');
    setProdPrice('');
    setProdStock('0');
    setCategoryDropdownOpen(false);
    setProductModalOpen(true);
  };

  const openEditProductModal = (product: ProductItem) => {
    setEditingProduct(product);
    setProdName(product.name);
    setProdCategoryId(product.categoryId);
    setProdUnitType(product.unitType ?? 'pcs');
    setProdPrice(product.price > 0 ? String(product.price) : '');
    setProdStock(String(product.stock));
    setCategoryDropdownOpen(false);
    setProductModalOpen(true);
  };

  const openProductHistoryPage = (product: ProductItem) => {
    onSelectProduct(product.id);
  };

  const handleToggleProductActive = (id: string) => {
    const target = products.find((p) => p.id === id);
    const nextActive = target?.isActive === false;
    setProducts((prev) =>
      prev.map((item) =>
        item.id === id ? {...item, isActive: nextActive} : item,
      ),
    );
    if (target) {
      onNotify(
        `"${target.name}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}`,
        'info',
      );
    }
  };

  const handleSaveProduct = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = prodName.trim();
    if (!trimmedName) return;

    const parsedPrice = Math.max(0, Number(prodPrice) || 0);

    if (editingProduct) {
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
            name: trimmedName,
            categoryId: prodCategoryId,
            unitType: prodUnitType,
            price: parsedPrice,
            ...(nextHistory ? {priceHistory: nextHistory} : {}),
          };
        }),
      );
      onNotify(`Produk "${trimmedName}" diperbarui`, 'success');
    } else {
      const rawStock = Number(prodStock) || 0;
      const parsedStock = Math.max(
        0,
        isFnbMeasurementUnit(prodUnitType)
          ? Math.round(rawStock * 100) / 100
          : Math.floor(rawStock),
      );
      const nowIso = new Date().toISOString();
      const newProductId = crypto.randomUUID();

      const newProduct: ProductItem = {
        id: newProductId,
        name: trimmedName,
        categoryId: prodCategoryId,
        unitType: prodUnitType,
        price: parsedPrice,
        stock: parsedStock,
        isActive: true,
        createdAt: nowIso,
      };
      setProducts((prev) => [newProduct, ...prev]);

      if (parsedStock > 0) {
        const initialTrx: ProductTransaction = {
          id: crypto.randomUUID(),
          productId: newProductId,
          type: 'masuk',
          qty: parsedStock,
          date: nowIso,
          note: 'Stok awal produk',
          refCode: generateInvoiceCode('masuk', nowIso, transactions),
        };
        setTransactions((prev) => [initialTrx, ...prev]);
      }
      onNotify(`Produk "${trimmedName}" berhasil ditambahkan`, 'success');
    }

    setCategoryDropdownOpen(false);
    setProductModalOpen(false);
  };

  const handleDeleteProduct = (id: string) => {
    const target = products.find((p) => p.id === id);
    onRequestConfirm({
      title: 'Hapus Produk?',
      message: `Produk "${target?.name ?? 'ini'}" akan dihapus permanen dari daftar barang.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        setProducts((prev) => prev.filter((item) => item.id !== id));
        if (selectedProductId === id) {
          onSelectProduct(null);
        }
        onNotify(`Produk "${target?.name ?? ''}" dihapus`, 'info');
      },
    });
  };

  const selectedProductTransactions = useMemo(() => {
    if (!selectedProduct) return [];
    return transactions.filter((t) => t.productId === selectedProduct.id);
  }, [selectedProduct, transactions]);

  const openNewCategoryModal = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (category: CategoryItem) => {
    setEditingCategory(category);
    setCatName(category.name);
    setCatDesc(category.description);
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = catName.trim();
    if (!trimmedName) return;

    if (editingCategory) {
      setCategories((prev) =>
        prev.map((item) =>
          item.id === editingCategory.id
            ? {...item, name: trimmedName, description: catDesc.trim()}
            : item,
        ),
      );
      onNotify(`Kategori "${trimmedName}" diperbarui`, 'success');
    } else {
      const newCategory: CategoryItem = {
        id: crypto.randomUUID(),
        name: trimmedName,
        description: catDesc.trim(),
        createdAt: new Date().toISOString(),
      };
      setCategories((prev) => [newCategory, ...prev]);
      onNotify(`Kategori "${trimmedName}" ditambahkan`, 'success');
    }
    setCategoryModalOpen(false);
  };

  const handleDeleteCategory = (id: string) => {
    const target = categories.find((c) => c.id === id);
    onRequestConfirm({
      title: 'Hapus Kategori?',
      message: `Kategori "${target?.name ?? 'ini'}" akan dihapus. Produk di dalamnya akan menjadi Tanpa Kategori.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        if (expandedCategoryIds.includes(id)) {
          onToggleCategory(id);
        }
        setCategories((prev) => prev.filter((item) => item.id !== id));
        setProducts((prev) =>
          prev.map((p) => (p.categoryId === id ? {...p, categoryId: ''} : p)),
        );
        onNotify(`Kategori "${target?.name ?? ''}" dihapus`, 'info');
      },
    });
  };

  return (
    <section
      aria-label="Master Data"
      className="mx-auto w-full max-w-2xl px-4 pb-20 sm:px-6"
    >
      {/* Tab Content / Halaman Riwayat Transaksi */}
      <div
        role="tabpanel"
        className={`overflow-x-clip ${selectedProduct ? 'pt-[196px]' : 'pt-[106px]'}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {selectedProduct ? (
            <motion.div
              key={`history-${selectedProduct.id}`}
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
                disableActions={true}
              />
            </motion.div>
          ) : (
            <motion.div
              key={subTab}
              initial={{opacity: 0, x: subTab === 'kategori' ? 14 : -14}}
              animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
              exit={{opacity: 0, x: subTab === 'kategori' ? 10 : -10, transition: {duration: 0.08, ease: 'easeIn'}}}
            >
              {subTab === 'produk' ? (
                sortedAndFilteredProducts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                    <IoPricetagOutline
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
                        ? 'Ketuk tombol + di kanan bawah untuk menambahkan produk pertama Anda.'
                        : 'Coba ubah kata kunci pencarian.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sortedAndFilteredProducts.map((product) => {
                      const categoryName =
                        categoryMap.get(product.categoryId) ?? 'Tanpa Kategori';
                      const badgeColorClass =
                        categoryColorMap.get(product.categoryId) ??
                        UNASSIGNED_BADGE_CLASS;
                      const isActive = product.isActive !== false;

                      return (
                        <div
                          key={product.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-accent/[0.07] px-2 py-1.5 transition-colors hover:bg-accent/[0.12]"
                        >
                          <button
                            type="button"
                            onClick={() => openProductHistoryPage(product)}
                            className={`flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                              isActive ? 'opacity-100' : 'opacity-50'
                            }`}
                          >
                            <p className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-ink">
                              {product.name}
                            </p>
                            {isFnbMeasurementUnit(product.unitType) && (
                              <span className="inline-flex shrink-0 items-center rounded-md border border-accent/35 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                                {getProductUnitShortLabel(product.unitType)} · F&amp;B
                              </span>
                            )}
                            <span
                              className={`inline-flex shrink-0 items-center rounded-md px-2 py-1 text-[11px] font-semibold capitalize leading-none whitespace-nowrap ${badgeColorClass}`}
                            >
                              {categoryName}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isActive}
                              aria-label={`${isActive ? 'Nonaktifkan' : 'Aktifkan'} ${product.name}`}
                              onClick={() =>
                                handleToggleProductActive(product.id)
                              }
                              className="flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <span
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                                  isActive ? 'bg-accent' : 'bg-line/20'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                                    isActive
                                      ? 'translate-x-[18px] bg-on-accent'
                                      : 'translate-x-[3px] bg-ink-3'
                                  }`}
                                />
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditProductModal(product)}
                              aria-label={`Ubah ${product.name}`}
                              className="flex min-h-[40px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                            >
                              <IoCreateOutline
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(product.id)}
                              aria-label={`Hapus ${product.name}`}
                              className="flex min-h-[40px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <IoTrashOutline
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : sortedAndFilteredCategories.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-14 text-center">
                  <IoBookOutline
                    className="mb-3 h-9 w-9 text-accent/70"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink">
                    {categories.length === 0
                      ? 'Belum ada kategori'
                      : 'Kategori tidak ditemukan'}
                  </h2>
                  <p className="mt-1 max-w-sm text-sm text-ink-muted">
                    {categories.length === 0
                      ? 'Ketuk tombol + di kanan bawah untuk menambahkan kategori pertama Anda.'
                      : 'Coba ubah kata kunci pencarian.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedAndFilteredCategories.map((category) => {
                    const allCategoryProducts =
                      productsByCategory.get(category.id) ?? [];
                    const q = searchQuery.trim().toLowerCase();
                    const categoryDirectMatch =
                      !q ||
                      category.name.toLowerCase().includes(q) ||
                      category.description.toLowerCase().includes(q);
                    const categoryProducts = categoryDirectMatch
                      ? allCategoryProducts
                      : allCategoryProducts.filter((p) =>
                          p.name.toLowerCase().includes(q),
                        );
                    const linkedCount =
                      productCountByCategory.get(category.id) ?? 0;
                    const isExpanded = expandedCategoryIds.includes(
                      category.id,
                    );

                    return (
                      <div
                        key={category.id}
                        className={
                          isExpanded
                            ? 'border-b border-accent/20 pb-3 last:border-b-0 last:pb-0'
                            : ''
                        }
                      >
                        <div
                          className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 transition-colors ${
                            isExpanded
                              ? 'bg-accent/[0.14]'
                              : 'bg-accent/[0.07] hover:bg-accent/[0.12]'
                          }`}
                        >
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => onToggleCategory(category.id)}
                            className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold capitalize text-ink">
                                {category.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                                <span className="tabular-nums">
                                  {linkedCount} produk
                                </span>
                                {category.description && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">
                                      {category.description}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <IoChevronDown
                              className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                                isExpanded
                                  ? 'rotate-180 text-accent'
                                  : 'text-ink-subtle'
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCategoryModal(category)}
                              aria-label={`Ubah ${category.name}`}
                              className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                            >
                              <IoCreateOutline
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(category.id)}
                              aria-label={`Hapus ${category.name}`}
                              className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <IoTrashOutline
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              key="category-products"
                              initial={{opacity: 0, y: -6}}
                              animate={{opacity: 1, y: 0}}
                              exit={{opacity: 0, y: -6}}
                              transition={{
                                duration: 0.16,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="mt-2 pl-3"
                            >
                              {categoryProducts.length === 0 ? (
                                <p className="rounded-xl bg-accent/[0.07] px-3.5 py-3 text-xs text-ink-muted">
                                  Belum ada produk di kategori ini.
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {categoryProducts.map((product) => {
                                    const isActive =
                                      product.isActive !== false;

                                    return (
                                      <li
                                        key={product.id}
                                        className="flex items-center justify-between gap-2 rounded-xl bg-accent/[0.07] px-2 py-1.5 transition-colors hover:bg-accent/[0.12]"
                                      >
                                         <button
                                          type="button"
                                          onClick={() =>
                                            openProductHistoryPage(product)
                                          }
                                          className={`flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                            isActive
                                              ? 'opacity-100'
                                              : 'opacity-50'
                                          }`}
                                        >
                                          <span className="min-w-0 flex-1 truncate text-sm font-semibold capitalize text-ink">
                                            {product.name}
                                          </span>
                                          {isFnbMeasurementUnit(product.unitType) && (
                                            <span className="inline-flex shrink-0 items-center rounded-md border border-accent/35 bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                                              {getProductUnitShortLabel(product.unitType)} · F&amp;B
                                            </span>
                                          )}
                                        </button>

                                        <div className="flex shrink-0 items-center gap-0.5">
                                          <button
                                            type="button"
                                            role="switch"
                                            aria-checked={isActive}
                                            aria-label={`${isActive ? 'Nonaktifkan' : 'Aktifkan'} ${product.name}`}
                                            onClick={() =>
                                              handleToggleProductActive(
                                                product.id,
                                              )
                                            }
                                            className="flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                          >
                                            <span
                                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
                                                isActive
                                                  ? 'bg-accent'
                                                  : 'bg-line/20'
                                              }`}
                                            >
                                              <span
                                                className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
                                                  isActive
                                                    ? 'translate-x-[18px] bg-on-accent'
                                                    : 'translate-x-[3px] bg-ink-3'
                                                }`}
                                              />
                                            </span>
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              openEditProductModal(product)
                                            }
                                            aria-label={`Ubah ${product.name}`}
                                            className="flex min-h-[40px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                                          >
                                            <IoCreateOutline
                                              className="h-4 w-4"
                                              aria-hidden="true"
                                            />
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleDeleteProduct(product.id)
                                            }
                                            aria-label={`Hapus ${product.name}`}
                                            className="flex min-h-[40px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                                          >
                                            <IoTrashOutline
                                              className="h-4 w-4"
                                              aria-hidden="true"
                                            />
                                          </button>
                                        </div>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modal Tambah Produk */}
      <AnimatePresence>
        {productModalOpen && (
          <motion.div
            key="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/68 p-5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <h2
                  id="product-modal-title"
                  className="text-base font-bold text-ink"
                >
                  {editingProduct ? 'Ubah Produk' : 'Tambah Produk'}
                </h2>
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  aria-label="Tutup modal"
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="prod-name"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nama Produk
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Contoh: Kopi Susu Gula Aren"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                  />
                </div>

                <div ref={categoryDropdownRef} className="relative">
                  <label
                    htmlFor="prod-category"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Kategori
                  </label>
                  <button
                    id="prod-category"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={categoryDropdownOpen}
                    onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                    className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
                      categoryDropdownOpen
                        ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150'
                        : 'rounded-xl border-line/15 bg-canvas/55 hover:border-line/25 focus-visible:border-accent'
                    }`}
                  >
                    <span
                      className={`truncate capitalize ${
                        prodCategoryId ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {categoryMap.get(prodCategoryId) ?? 'Tanpa Kategori'}
                    </span>
                    <IoChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        categoryDropdownOpen
                          ? 'rotate-180 text-accent'
                          : 'text-ink-muted'
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence>
                    {categoryDropdownOpen && (
                      <motion.div
                        key="category-select-listbox"
                        role="listbox"
                        aria-labelledby="prod-category"
                        initial={{opacity: 0, height: 0}}
                        animate={{opacity: 1, height: 'auto'}}
                        exit={{opacity: 0, height: 0}}
                        transition={{
                          height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                          opacity: {duration: 0.16, ease: 'easeOut'},
                        }}
                        className="absolute inset-x-0 top-full z-20 overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.85)]"
                      >
                        <div className="max-h-52 overflow-y-auto p-1.5">
                        <button
                          type="button"
                          role="option"
                          aria-selected={prodCategoryId === ''}
                          onClick={() => {
                            setProdCategoryId('');
                            setCategoryDropdownOpen(false);
                          }}
                          className={`flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                            prodCategoryId === ''
                              ? 'bg-accent/15 font-semibold text-accent'
                              : 'text-ink-3 hover:bg-line/[0.06] hover:text-ink'
                          }`}
                        >
                          <span className="truncate">Tanpa Kategori</span>
                          {prodCategoryId === '' && (
                            <IoCheckmark
                              className="h-4 w-4 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        {categories.map((cat) => {
                          const isSelected = prodCategoryId === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setProdCategoryId(cat.id);
                                setCategoryDropdownOpen(false);
                              }}
                              className={`flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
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
                                  className="h-4 w-4 shrink-0 text-accent"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink-3">
                    Opsi Hitungan / Satuan (Trigger F&amp;B)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {PRODUCT_MEASUREMENT_UNITS.map((unitOpt) => {
                      const selected = prodUnitType === unitOpt.id;
                      return (
                        <button
                          key={unitOpt.id}
                          type="button"
                          onClick={() => setProdUnitType(unitOpt.id)}
                          className={`flex min-h-[38px] cursor-pointer flex-col items-start justify-center rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                            selected
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/15 bg-canvas/55 text-ink-2 hover:border-line/30'
                          }`}
                        >
                          <span className="text-xs font-bold leading-tight">
                            {unitOpt.label}
                          </span>
                          <span className="mt-0.5 text-[10px] leading-tight text-ink-muted">
                            {unitOpt.isFnbTrigger ? 'Trigger F&B' : 'Non-F&B'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p
                    className={`mt-2 rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
                      isFnbMeasurementUnit(prodUnitType)
                        ? 'border-accent/35 bg-accent/[0.08] text-ink-2'
                        : 'border-line/12 bg-canvas/45 text-ink-muted'
                    }`}
                  >
                    {isFnbMeasurementUnit(prodUnitType)
                      ? `Hitungan ${getProductUnitShortLabel(prodUnitType)} terdeteksi sebagai produk/bahan F&B dan akan mengaktifkan menu Recipe di Product Management.`
                      : 'Hitungan Pcs adalah produk satuan standar (bukan gramasi/kiloan F&B).'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="prod-price"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Harga / {getProductUnitShortLabel(prodUnitType)} (Rp)
                    </label>
                    <input
                      id="prod-price"
                      type="number"
                      min={0}
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="Opsional"
                      className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm tabular-nums text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="prod-stock"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Stok ({getProductUnitShortLabel(prodUnitType)})
                    </label>
                    <input
                      id="prod-stock"
                      type="number"
                      min={0}
                      step={isFnbMeasurementUnit(prodUnitType) ? 'any' : 1}
                      required
                      disabled={Boolean(editingProduct)}
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      placeholder="0"
                      className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm tabular-nums text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:bg-line/[0.04] disabled:text-ink-subtle"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setProductModalOpen(false)}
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

      {/* Modal Tambah / Edit Kategori */}
      <AnimatePresence>
        {categoryModalOpen && (
          <motion.div
            key="category-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/68 p-5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
                <h2
                  id="category-modal-title"
                  className="text-base font-bold text-ink"
                >
                  {editingCategory ? 'Ubah Kategori' : 'Tambah Kategori'}
                </h2>
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  aria-label="Tutup modal"
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveCategory} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="cat-name"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Nama Kategori
                  </label>
                  <input
                    id="cat-name"
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Contoh: Minuman Dingin"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cat-desc"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Deskripsi
                  </label>
                  <input
                    id="cat-desc"
                    type="text"
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Opsional"
                    className="h-11 w-full rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-sm text-ink placeholder:text-ink-subtle transition-colors focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCategoryModalOpen(false)}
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
      {/* Floating Action Button */}
      <AnimatePresence>
        {!selectedProduct && (
          <motion.div
            key="master-data-fab"
            initial={{opacity: 0, scale: 0.9}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.9}}
            transition={{duration: 0.15}}
            className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40"
          >
            <div className="mx-auto flex max-w-2xl justify-end px-4 sm:px-6">
              <button
                type="button"
                onClick={() => {
                  if (subTab === 'produk') {
                    openNewProductModal();
                  } else {
                    openNewCategoryModal();
                  }
                }}
                aria-label={
                  subTab === 'produk' ? 'Tambah Produk' : 'Tambah Kategori'
                }
                title={
                  subTab === 'produk' ? 'Tambah Produk' : 'Tambah Kategori'
                }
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
