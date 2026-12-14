import {jsPDF} from 'jspdf';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useState} from 'react';
import {
  IoCheckmark,
  IoChevronDown,
  IoChevronUp,
  IoClose,
  IoDocumentTextOutline,
  IoDownloadOutline,
  IoReorderThreeOutline,
} from 'react-icons/io5';
import {
  resolveExportFileName,
  type CategoryItem,
  type PaperSize,
  type PdfExportSettings,
  type PdfMarginSize,
  type PdfOrientation,
  type ProductItem,
  type ProductTransaction,
} from '../data/masterDataStore.ts';
import type {ToastTone} from './ToastContainer.tsx';

export type StockFilterMode = 'semua' | 'tersedia' | 'menipis' | 'habis';
export type StockExportFormat = 'pdf' | 'csv';

const UNCATEGORIZED_ID = '__uncategorized__';

interface StockExportLayoutSettings {
  paperSize: PaperSize;
  orientation: PdfOrientation;
  margin: PdfMarginSize;
  showSummary: boolean;
  categoryOrder: string[];
  excludedCategoryIds: string[];
}

const STOCK_LAYOUT_STORAGE_KEY = 'epos_stock_export_layout_v1';

const DEFAULT_STOCK_LAYOUT: StockExportLayoutSettings = {
  paperSize: 'a4',
  orientation: 'portrait',
  margin: 'normal',
  showSummary: true,
  categoryOrder: [],
  excludedCategoryIds: [],
};

function loadStockLayoutSettings(): StockExportLayoutSettings {
  try {
    const raw = window.localStorage.getItem(STOCK_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_STOCK_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<StockExportLayoutSettings>;
    return {
      paperSize: parsed.paperSize ?? DEFAULT_STOCK_LAYOUT.paperSize,
      orientation:
        parsed.orientation === 'landscape' ? 'landscape' : 'portrait',
      margin:
        parsed.margin === 'narrow' || parsed.margin === 'wide'
          ? parsed.margin
          : 'normal',
      showSummary:
        typeof parsed.showSummary === 'boolean'
          ? parsed.showSummary
          : DEFAULT_STOCK_LAYOUT.showSummary,
      categoryOrder: Array.isArray(parsed.categoryOrder)
        ? parsed.categoryOrder.filter((id): id is string => typeof id === 'string')
        : [],
      excludedCategoryIds: Array.isArray(parsed.excludedCategoryIds)
        ? parsed.excludedCategoryIds.filter(
            (id): id is string => typeof id === 'string',
          )
        : [],
    };
  } catch {
    return DEFAULT_STOCK_LAYOUT;
  }
}

interface ExportStockModalProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  pdfSettings: PdfExportSettings;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const STOCK_FILTER_OPTIONS: ReadonlyArray<{
  id: StockFilterMode;
  label: string;
}> = [
  {id: 'semua', label: 'Semua Stok'},
  {id: 'tersedia', label: 'Tersedia (> 5 pcs)'},
  {id: 'menipis', label: 'Menipis (1 - 5 pcs)'},
  {id: 'habis', label: 'Habis (0 pcs)'},
];

const PAPER_SIZE_OPTIONS: ReadonlyArray<{
  id: PaperSize;
  label: string;
  jsPdfFormat: string | [number, number];
}> = [
  {id: 'a4', label: 'A4 (210 × 297 mm)', jsPdfFormat: 'a4'},
  {id: 'a5', label: 'A5 (148 × 210 mm)', jsPdfFormat: 'a5'},
  {id: 'f4', label: 'F4 / Folio (215 × 330 mm)', jsPdfFormat: [215, 330]},
  {id: 'letter', label: 'Letter (216 × 279 mm)', jsPdfFormat: 'letter'},
  {id: 'thermal-80', label: 'Thermal 80mm', jsPdfFormat: [80, 297]},
  {id: 'thermal-58', label: 'Thermal 58mm', jsPdfFormat: [58, 297]},
];

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getStockStatusLabel(stock: number): string {
  if (stock <= 0) return 'Habis';
  if (stock <= 5) return 'Menipis';
  return 'Tersedia';
}

export default function ExportStockModal({
  open,
  onClose,
  categories,
  products,
  transactions,
  pdfSettings,
  onRunHeavyTask,
  onNotify,
}: ExportStockModalProps) {
  const [stockFilter, setStockFilter] = useState<StockFilterMode>('semua');
  const [layoutSettings, setLayoutSettings] =
    useState<StockExportLayoutSettings>(loadStockLayoutSettings);
  const [format, setFormat] = useState<StockExportFormat>('pdf');
  const [openMenu, setOpenMenu] = useState<'category' | 'stock' | 'paper' | null>(
    null,
  );
  const [draggedCategoryId, setDraggedCategoryId] = useState<string | null>(
    null,
  );
  const [dragOverCategoryId, setDragOverCategoryId] = useState<string | null>(
    null,
  );

  const {
    paperSize,
    orientation,
    margin: pdfMargin,
    showSummary,
    categoryOrder,
    excludedCategoryIds,
  } = layoutSettings;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STOCK_LAYOUT_STORAGE_KEY,
        JSON.stringify(layoutSettings),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [layoutSettings]);

  useEffect(() => {
    if (open) {
      setOpenMenu(null);
      setDraggedCategoryId(null);
      setDragOverCategoryId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (openMenu) setOpenMenu(null);
        else onClose();
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-stock-export-dropdown="true"]')) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, openMenu, onClose]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const matchesStockFilter = (stock: number) => {
    if (stockFilter === 'tersedia') return stock > 5;
    if (stockFilter === 'menipis') return stock >= 1 && stock <= 5;
    if (stockFilter === 'habis') return stock <= 0;
    return true;
  };

  const hasUncategorizedProducts = useMemo(
    () => products.some((p) => !categoryMap.has(p.categoryId)),
    [products, categoryMap],
  );

  const orderedCategories = useMemo(() => {
    const baseEntries = [
      ...categories
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
        .map((c) => ({id: c.id, name: c.name})),
      ...(hasUncategorizedProducts
        ? [{id: UNCATEGORIZED_ID, name: 'Tanpa Kategori'}]
        : []),
    ];
    const entryMap = new Map(baseEntries.map((entry) => [entry.id, entry]));
    const excludedSet = new Set(excludedCategoryIds);

    const countByCat = new Map<string, number>();
    for (const p of products) {
      if (!matchesStockFilter(p.stock)) continue;
      const key = categoryMap.has(p.categoryId)
        ? p.categoryId
        : UNCATEGORIZED_ID;
      countByCat.set(key, (countByCat.get(key) ?? 0) + 1);
    }

    const orderedIds: string[] = [];
    const seen = new Set<string>();
    for (const id of categoryOrder) {
      if (entryMap.has(id) && !seen.has(id)) {
        orderedIds.push(id);
        seen.add(id);
      }
    }
    for (const entry of baseEntries) {
      if (!seen.has(entry.id)) {
        orderedIds.push(entry.id);
        seen.add(entry.id);
      }
    }

    let selectedRank = 0;
    return orderedIds.map((id) => {
      const entry = entryMap.get(id)!;
      const selected = !excludedSet.has(id);
      if (selected) selectedRank += 1;
      return {
        id,
        name: entry.name,
        selected,
        priorityRank: selected ? selectedRank : null,
        matchCount: countByCat.get(id) ?? 0,
      };
    });
  }, [
    categories,
    hasUncategorizedProducts,
    categoryOrder,
    excludedCategoryIds,
    products,
    categoryMap,
    stockFilter,
  ]);

  const selectedCategories = useMemo(
    () => orderedCategories.filter((c) => c.selected),
    [orderedCategories],
  );

  const priorityIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    orderedCategories.forEach((cat, idx) => map.set(cat.id, idx));
    return map;
  }, [orderedCategories]);

  const txStatsByProduct = useMemo(() => {
    const map = new Map<string, {masuk: number; keluar: number}>();
    for (const trx of transactions) {
      const entry = map.get(trx.productId) ?? {masuk: 0, keluar: 0};
      if (trx.type === 'masuk') entry.masuk += trx.qty;
      else if (trx.type === 'keluar') entry.keluar += trx.qty;
      map.set(trx.productId, entry);
    }
    return map;
  }, [transactions]);

  const filteredProducts = useMemo(() => {
    const selectedIdSet = new Set(selectedCategories.map((c) => c.id));
    return products
      .filter((p) => {
        const key = categoryMap.has(p.categoryId)
          ? p.categoryId
          : UNCATEGORIZED_ID;
        if (!selectedIdSet.has(key)) return false;
        return matchesStockFilter(p.stock);
      })
      .sort((a, b) => {
        const keyA = categoryMap.has(a.categoryId)
          ? a.categoryId
          : UNCATEGORIZED_ID;
        const keyB = categoryMap.has(b.categoryId)
          ? b.categoryId
          : UNCATEGORIZED_ID;
        const idxA = priorityIndexMap.get(keyA) ?? Number.MAX_SAFE_INTEGER;
        const idxB = priorityIndexMap.get(keyB) ?? Number.MAX_SAFE_INTEGER;
        if (idxA !== idxB) return idxA - idxB;
        return a.name.localeCompare(b.name, 'id');
      });
  }, [
    products,
    selectedCategories,
    categoryMap,
    stockFilter,
    priorityIndexMap,
  ]);

  const summary = useMemo(() => {
    let totalStock = 0;
    let totalAssetValue = 0;
    let lowCount = 0;
    let emptyCount = 0;
    for (const p of filteredProducts) {
      totalStock += p.stock;
      totalAssetValue += p.stock * p.price;
      if (p.stock <= 0) emptyCount += 1;
      else if (p.stock <= 5) lowCount += 1;
    }
    return {
      productCount: filteredProducts.length,
      totalStock,
      totalAssetValue,
      lowCount,
      emptyCount,
    };
  }, [filteredProducts]);

  const selectedCategoryName = useMemo(() => {
    if (orderedCategories.length === 0) return 'Semua Kategori';
    if (selectedCategories.length === 0) return 'Tidak ada kategori';
    if (selectedCategories.length === orderedCategories.length) {
      return 'Semua Kategori';
    }
    if (selectedCategories.length <= 3) {
      return selectedCategories.map((c) => c.name).join(', ');
    }
    return `${selectedCategories
      .slice(0, 2)
      .map((c) => c.name)
      .join(', ')}, +${selectedCategories.length - 2} lainnya`;
  }, [orderedCategories.length, selectedCategories]);

  const handleToggleCategory = (id: string) => {
    setLayoutSettings((prev) => {
      const nextExcluded = new Set(prev.excludedCategoryIds);
      if (nextExcluded.has(id)) nextExcluded.delete(id);
      else nextExcluded.add(id);
      return {
        ...prev,
        excludedCategoryIds: Array.from(nextExcluded),
      };
    });
  };

  const handleToggleAllCategories = () => {
    const allSelected =
      orderedCategories.length > 0 &&
      selectedCategories.length === orderedCategories.length;
    setLayoutSettings((prev) => ({
      ...prev,
      excludedCategoryIds: allSelected
        ? orderedCategories.map((c) => c.id)
        : [],
    }));
  };

  const handleMoveCategory = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= orderedCategories.length ||
      toIdx >= orderedCategories.length
    ) {
      return;
    }
    const nextIds = orderedCategories.map((c) => c.id);
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    setLayoutSettings((prev) => ({
      ...prev,
      categoryOrder: nextIds,
    }));
  };

  const handleResetCategoryOrder = () => {
    const alphabeticalIds = [
      ...categories
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
        .map((c) => c.id),
      ...(hasUncategorizedProducts ? [UNCATEGORIZED_ID] : []),
    ];
    setLayoutSettings((prev) => ({
      ...prev,
      categoryOrder: alphabeticalIds,
    }));
  };

  const selectedStockLabel =
    STOCK_FILTER_OPTIONS.find((s) => s.id === stockFilter)?.label ??
    'Semua Stok';
  const selectedPaperOption =
    PAPER_SIZE_OPTIONS.find((p) => p.id === paperSize) ?? PAPER_SIZE_OPTIONS[0];

  const getStockExportFileName = (extension: 'pdf' | 'csv') => {
    const todayStr = toYmd(new Date());
    return resolveExportFileName(
      pdfSettings.exportFileName,
      `epos-stock-report-${todayStr}`,
      extension,
      {
        jenis: 'Laporan Stok',
        periode: selectedStockLabel,
        tanggal: todayStr,
        toko: pdfSettings.storeName?.trim() || 'E-POS',
        kategori: selectedCategoryName || 'Semua Kategori',
      },
    );
  };

  const handleExportCsv = () => {
    const rows: string[] = [];
    rows.push(
      [
        pdfSettings.storeName || 'E-POS',
        'Laporan Stok Produk (Stock Report)',
        selectedCategoryName,
        selectedStockLabel,
        new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(new Date()),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    rows.push('');
    rows.push(
      [
        'No',
        'Nama Produk',
        'Kategori',
        'Harga Satuan (Rp)',
        'Stok Saat Ini (pcs)',
        'Status Stok',
        'Total Masuk (pcs)',
        'Total Keluar (pcs)',
        'Nilai Stok (Rp)',
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    filteredProducts.forEach((p, idx) => {
      const stats = txStatsByProduct.get(p.id) ?? {masuk: 0, keluar: 0};
      const catName = categoryMap.get(p.categoryId) ?? 'Tanpa Kategori';
      rows.push(
        [
          idx + 1,
          p.name,
          catName,
          p.price,
          p.stock,
          getStockStatusLabel(p.stock),
          stats.masuk,
          stats.keluar,
          p.stock * p.price,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    });

    rows.push('');
    rows.push(
      [
        'Total Produk',
        summary.productCount,
        'Total Stok (pcs)',
        summary.totalStock,
        'Total Nilai Stok (Rp)',
        summary.totalAssetValue,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const csv = `\uFEFF${rows.join('\r\n')}`;
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getStockExportFileName('csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onNotify('Stock Report CSV berhasil dieksport', 'success');
    onClose();
  };

  const drawLightningIcon = (
    doc: jsPDF,
    x: number,
    y: number,
    size: number,
  ) => {
    doc.setFillColor(7, 177, 219);
    const p = (nx: number, ny: number): [number, number] => [
      x + nx * size,
      y + ny * size,
    ];
    const [ax, ay] = p(0.62, 0.04);
    const [bx, by] = p(0.18, 0.56);
    const [cx, cy] = p(0.48, 0.56);
    const [dx, dy] = p(0.38, 0.96);
    const [ex, ey] = p(0.82, 0.44);
    const [fx, fy] = p(0.52, 0.44);

    doc.triangle(ax, ay, bx, by, fx, fy, 'F');
    doc.triangle(bx, by, cx, cy, ex, ey, 'F');
    doc.triangle(bx, by, fx, fy, ex, ey, 'F');
    doc.triangle(cx, cy, dx, dy, ex, ey, 'F');
  };

  const handleExportPdf = () => {
    const isThermal = paperSize === 'thermal-80' || paperSize === 'thermal-58';
    const resolvedOrientation = isThermal ? 'portrait' : orientation;
    const doc = new jsPDF({
      orientation: resolvedOrientation,
      unit: 'mm',
      format: selectedPaperOption.jsPdfFormat,
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const marginMap = {narrow: 8, normal: 14, wide: 20} as const;
    const margin = isThermal ? 4 : marginMap[pdfMargin];
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - margin - 8) {
        doc.addPage();
        y = margin;
        return true;
      }
      return false;
    };

    // Header: Kiri Atas (Icon Lightning + E·POS) sejajar dengan Center Header & Keterangan Tanggal, Kategori, Filter Stok
    const yTop = y;
    const brandBoxWidth = isThermal ? 12 : 22;
    const brandCenterX = margin + brandBoxWidth / 2;
    const iconSize = isThermal ? 4.8 : 7.2;
    const iconX = brandCenterX - iconSize / 2;
    const iconY = yTop;

    drawLightningIcon(doc, iconX, iconY, iconSize);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isThermal ? 7 : 10);
    doc.setTextColor(20, 24, 30);
    const brandName = pdfSettings.storeName?.trim() || 'E·POS';
    const brandTextY = iconY + iconSize + (isThermal ? 2.4 : 3.2);
    if (brandName === 'E·POS' || brandName === 'E-POS' || brandName === 'E•POS') {
      const gap = isThermal ? 1.0 : 1.4;
      const dotR = isThermal ? 0.35 : 0.48;
      const eWidth = doc.getTextWidth('E');
      const posWidth = doc.getTextWidth('POS');
      const totalBrandW = eWidth + gap * 2 + dotR * 2 + posWidth;
      const startX = brandCenterX - totalBrandW / 2;
      doc.text('E', startX, brandTextY, {align: 'left', baseline: 'middle'});
      doc.setFillColor(20, 24, 30);
      doc.circle(startX + eWidth + gap + dotR, brandTextY, dotR, 'F');
      doc.text('POS', startX + eWidth + gap * 2 + dotR * 2, brandTextY, {
        align: 'left',
        baseline: 'middle',
      });
    } else {
      doc.text(brandName, brandCenterX, brandTextY, {
        align: 'center',
        baseline: 'middle',
      });
    }

    const printedAt = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());

    const headerCenterX = isThermal
      ? margin + brandBoxWidth + (contentWidth - brandBoxWidth) / 2
      : pageWidth / 2;
    const centerMaxWidth = isThermal
      ? contentWidth - brandBoxWidth - 2
      : Math.max(40, contentWidth - brandBoxWidth * 2 - 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isThermal ? 7.8 : 12.5);
    doc.setTextColor(20, 24, 30);
    doc.text(
      'Laporan Stok Produk (Stock Report)',
      headerCenterX,
      yTop + (isThermal ? 2.2 : 2.8),
      {align: 'center', baseline: 'middle', maxWidth: centerMaxWidth},
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? 5.6 : 8.2);
    doc.setTextColor(80, 85, 95);
    const metaLine = `Tanggal: ${printedAt}  ·  Kategori: ${selectedCategoryName}  ·  Filter Stok: ${selectedStockLabel}`;
    const metaLines = doc.splitTextToSize(metaLine, centerMaxWidth) as string[];
    const metaStartY = yTop + (isThermal ? 6.2 : 8.2);
    const metaLineStep = isThermal ? 2.8 : 3.8;
    metaLines.forEach((line, idx) => {
      doc.text(line, headerCenterX, metaStartY + idx * metaLineStep, {
        align: 'center',
        baseline: 'middle',
      });
    });

    let centerBottomY =
      metaStartY + Math.max(0, metaLines.length - 1) * metaLineStep + 2.5;

    if (pdfSettings.storeAddress) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isThermal ? 5.4 : 7.6);
      doc.setTextColor(105, 110, 120);
      doc.text(pdfSettings.storeAddress, headerCenterX, centerBottomY + 1.5, {
        align: 'center',
        baseline: 'middle',
        maxWidth: centerMaxWidth,
      });
      centerBottomY += isThermal ? 3.5 : 4.5;
    }

    const brandBottomY = iconY + iconSize + (isThermal ? 4.8 : 6.2);
    y = Math.max(brandBottomY, centerBottomY) + (isThermal ? 2 : 3);

    doc.setDrawColor(210, 215, 222);
    doc.line(margin, y, pageWidth - margin, y);
    y += isThermal ? 3.5 : 5;

    // Summary
    if (showSummary) {
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isThermal ? 8 : 10);
      doc.setTextColor(20, 24, 30);
      doc.text('Ringkasan Stok', margin, y);
      y += 4.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isThermal ? 7 : 9);
      doc.setTextColor(55, 60, 70);
      doc.text(
        `Total Produk: ${summary.productCount}  ·  Menipis: ${summary.lowCount}  ·  Habis: ${summary.emptyCount}`,
        margin,
        y,
      );
      y += 4;
      doc.text(`Total Unit Stok: ${summary.totalStock} pcs`, margin, y);
      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(7, 130, 165);
      doc.text(
        `Total Nilai Stok: ${formatRupiah(summary.totalAssetValue)}`,
        margin,
        y,
      );
      y += 6;
    }

    // Group products per category following exact user-defined priority order
    const categoryGroupsMap = new Map<string, ProductItem[]>();
    for (const p of filteredProducts) {
      const catKey = categoryMap.has(p.categoryId)
        ? p.categoryId
        : UNCATEGORIZED_ID;
      const list = categoryGroupsMap.get(catKey) ?? [];
      list.push(p);
      categoryGroupsMap.set(catKey, list);
    }

    const categoryGroups = selectedCategories
      .map((cat) => {
        const items = (categoryGroupsMap.get(cat.id) ?? [])
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name, 'id'));
        if (items.length === 0) return null;
        return {
          categoryName: cat.name,
          items,
          totalQty: items.reduce((sum, p) => sum + p.stock, 0),
          totalValue: items.reduce((sum, p) => sum + p.stock * p.price, 0),
        };
      })
      .filter(
        (
          group,
        ): group is {
          categoryName: string;
          items: ProductItem[];
          totalQty: number;
          totalValue: number;
        } => group !== null,
      );

    // Per-Category Stock Table Columns
    const columns = isThermal
      ? [
          {label: 'No', width: contentWidth * 0.14, align: 'center' as const},
          {label: 'Produk', width: contentWidth * 0.44, align: 'left' as const},
          {label: 'Stok', width: contentWidth * 0.14, align: 'center' as const},
          {label: 'Nilai', width: contentWidth * 0.28, align: 'right' as const},
        ]
      : [
          {label: 'No', width: contentWidth * 0.08, align: 'center' as const},
          {label: 'Produk', width: contentWidth * 0.36, align: 'left' as const},
          {label: 'Harga', width: contentWidth * 0.17, align: 'right' as const},
          {label: 'Stok', width: contentWidth * 0.1, align: 'center' as const},
          {label: 'Status', width: contentWidth * 0.12, align: 'center' as const},
          {label: 'Nilai Stok', width: contentWidth * 0.17, align: 'right' as const},
        ];

    const rowHeight = isThermal ? 5.6 : 7.0;
    const fontSize = isThermal ? 5.8 : 8.0;
    const catBarHeight = isThermal ? 5.2 : 6.4;

    const drawCategoryBanner = (
      catName: string,
      itemCount: number,
      totalQty: number,
      isContinuation = false,
    ) => {
      doc.setFillColor(241, 248, 251);
      doc.setDrawColor(195, 224, 235);
      doc.rect(margin, y, contentWidth, catBarHeight, 'FD');

      // Left accent stripe
      doc.setFillColor(7, 177, 219);
      doc.rect(margin, y, 1.4, catBarHeight, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isThermal ? 6.4 : 8.5);
      doc.setTextColor(12, 74, 96);
      const titleText = isContinuation
        ? `${catName} (lanjutan)`
        : `${catName}`;
      doc.text(titleText, margin + 3.2, y + catBarHeight / 2, {
        align: 'left',
        baseline: 'middle',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isThermal ? 5.5 : 7.6);
      doc.setTextColor(70, 90, 105);
      doc.text(
        `${itemCount} produk · ${totalQty} pcs`,
        margin + contentWidth - 2,
        y + catBarHeight / 2,
        {align: 'right', baseline: 'middle'},
      );
      y += catBarHeight;
    };

    const drawHeader = () => {
      doc.setFillColor(232, 247, 252);
      doc.setDrawColor(195, 224, 235);
      doc.rect(margin, y, contentWidth, rowHeight, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fontSize);
      doc.setTextColor(12, 74, 96);
      let x = margin;
      columns.forEach((col, i) => {
        doc.text(col.label, x + col.width / 2, y + rowHeight / 2, {
          align: 'center',
          baseline: 'middle',
        });
        if (i > 0) doc.line(x, y, x, y + rowHeight);
        x += col.width;
      });
      y += rowHeight;
    };

    if (categoryGroups.length === 0) {
      ensureSpace(rowHeight * 2.5);
      drawHeader();
      doc.setDrawColor(225, 230, 236);
      doc.rect(margin, y, contentWidth, rowHeight, 'D');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(120, 125, 135);
      doc.text(
        'Tidak ada produk yang sesuai filter.',
        margin + contentWidth / 2,
        y + rowHeight / 2,
        {align: 'center', baseline: 'middle'},
      );
      y += rowHeight + 4;
    } else {
      categoryGroups.forEach((group, groupIdx) => {
        ensureSpace(catBarHeight + rowHeight * 2 + 2);
        drawCategoryBanner(
          group.categoryName,
          group.items.length,
          group.totalQty,
          false,
        );
        drawHeader();

        group.items.forEach((p, idx) => {
          const brokePage = ensureSpace(rowHeight + 2);
          if (brokePage) {
            drawCategoryBanner(
              group.categoryName,
              group.items.length,
              group.totalQty,
              true,
            );
            drawHeader();
          }

          if (idx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y, contentWidth, rowHeight, 'F');
          }
          doc.setDrawColor(225, 230, 236);
          doc.rect(margin, y, contentWidth, rowHeight, 'D');
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(fontSize);
          doc.setTextColor(30, 35, 42);

          const rowNumber = `${String(idx + 1).padStart(2, '0')}.`;
          const cells = isThermal
            ? [
                rowNumber,
                p.name,
                String(p.stock),
                formatRupiah(p.stock * p.price),
              ]
            : [
                rowNumber,
                p.name,
                formatRupiah(p.price),
                String(p.stock),
                getStockStatusLabel(p.stock),
                formatRupiah(p.stock * p.price),
              ];

          let x = margin;
          columns.forEach((col, cIdx) => {
            const raw = cells[cIdx] ?? '-';
            const clipped =
              doc.splitTextToSize(raw, Math.max(4, col.width - 3))[0] || raw;
            const textX =
              col.align === 'center'
                ? x + col.width / 2
                : col.align === 'right'
                  ? x + col.width - 2
                  : x + 2;
            doc.text(clipped, textX, y + rowHeight / 2, {
              align: col.align,
              baseline: 'middle',
            });
            if (cIdx > 0) doc.line(x, y, x, y + rowHeight);
            x += col.width;
          });
          y += rowHeight;
        });

        // Subtotal row per category
        ensureSpace(rowHeight + 2);
        doc.setFillColor(242, 249, 252);
        doc.setDrawColor(195, 224, 235);
        doc.rect(margin, y, contentWidth, rowHeight, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontSize);
        doc.setTextColor(12, 74, 96);

        if (isThermal) {
          const labelSpan = columns[0].width + columns[1].width;
          const stokX = margin + labelSpan + columns[2].width / 2;
          const nilaiBoundaryX = margin + labelSpan + columns[2].width;
          const nilaiX = margin + contentWidth - 2;
          doc.line(margin + labelSpan, y, margin + labelSpan, y + rowHeight);
          doc.line(nilaiBoundaryX, y, nilaiBoundaryX, y + rowHeight);
          doc.text(
            `Subtotal ${group.categoryName}`,
            margin + 2,
            y + rowHeight / 2,
            {align: 'left', baseline: 'middle', maxWidth: labelSpan - 4},
          );
          doc.text(String(group.totalQty), stokX, y + rowHeight / 2, {
            align: 'center',
            baseline: 'middle',
          });
          doc.text(
            formatRupiah(group.totalValue),
            nilaiX,
            y + rowHeight / 2,
            {align: 'right', baseline: 'middle'},
          );
        } else {
          const labelSpan =
            columns[0].width + columns[1].width + columns[2].width;
          const stokBoundaryStart = margin + labelSpan;
          const stokBoundaryEnd = stokBoundaryStart + columns[3].width;
          const nilaiBoundaryX = margin + contentWidth - columns[5].width;
          const stokX = stokBoundaryStart + columns[3].width / 2;
          const nilaiX = margin + contentWidth - 2;
          doc.line(stokBoundaryStart, y, stokBoundaryStart, y + rowHeight);
          doc.line(stokBoundaryEnd, y, stokBoundaryEnd, y + rowHeight);
          doc.line(nilaiBoundaryX, y, nilaiBoundaryX, y + rowHeight);
          doc.text(
            `Subtotal ${group.categoryName}`,
            margin + 2,
            y + rowHeight / 2,
            {align: 'left', baseline: 'middle', maxWidth: labelSpan - 4},
          );
          doc.text(String(group.totalQty), stokX, y + rowHeight / 2, {
            align: 'center',
            baseline: 'middle',
          });
          doc.text(
            formatRupiah(group.totalValue),
            nilaiX,
            y + rowHeight / 2,
            {align: 'right', baseline: 'middle'},
          );
        }
        y += rowHeight;

        if (groupIdx < categoryGroups.length - 1) {
          y += isThermal ? 3.5 : 5;
        }
      });
    }

    if (pdfSettings.footerNote) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(isThermal ? 6.5 : 8);
      doc.setTextColor(130, 135, 145);
      doc.text(pdfSettings.footerNote, margin, pageHeight - margin);
    }

    doc.save(getStockExportFileName('pdf'));
    onNotify('Stock Report PDF berhasil dieksport', 'success');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (orderedCategories.length > 0 && selectedCategories.length === 0) {
      onNotify('Pilih minimal 1 kategori untuk dieksport', 'error');
      return;
    }
    const executeExport = () => {
      if (format === 'pdf') handleExportPdf();
      else handleExportCsv();
    };
    if (onRunHeavyTask && (format === 'pdf' || filteredProducts.length >= 25)) {
      void onRunHeavyTask(executeExport);
    } else {
      executeExport();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="export-stock-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-stock-modal-title"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center overscroll-none bg-black/30 dark:bg-black/45 p-4 backdrop-blur-[10px]"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-line/15 bg-surface/68 p-5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 border-b border-line/10 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
                  <IoDownloadOutline className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2
                  id="export-stock-modal-title"
                  className="text-base font-bold text-ink"
                >
                  Eksport Stock Report
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog eksport stock"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
              >
                <IoClose className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Kategori & Urutan Prioritas (Dropdown) */}
              <div data-stock-export-dropdown="true" className="relative">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-ink-3">
                    Kategori &amp; Urutan Prioritas
                  </label>
                  {orderedCategories.length > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        selectedCategories.length === 0
                          ? 'font-semibold text-red-500 dark:text-red-400'
                          : 'text-ink-muted'
                      }`}
                    >
                      {selectedCategories.length}/{orderedCategories.length}{' '}
                      aktif
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setOpenMenu((prev) =>
                      prev === 'category' ? null : 'category',
                    )
                  }
                  className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
                    openMenu === 'category'
                      ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                      : orderedCategories.length > 0 &&
                          selectedCategories.length === 0
                        ? 'rounded-xl border-red-500/60 bg-canvas/55 text-red-500 dark:text-red-400'
                        : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                  }`}
                >
                  <span className="truncate">
                    {orderedCategories.length === 0
                      ? 'Belum ada kategori'
                      : selectedCategories.length === 0
                        ? 'Pilih minimal 1 kategori'
                        : selectedCategoryName}
                  </span>
                  <IoChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      openMenu === 'category'
                        ? 'rotate-180 text-accent'
                        : 'text-ink-muted'
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {openMenu === 'category' && (
                    <motion.div
                      role="listbox"
                      aria-label="Urutan dan aktifasi kategori"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{
                        height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                        opacity: {duration: 0.16, ease: 'easeOut'},
                      }}
                      className="absolute inset-x-0 top-full z-50 overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)]"
                    >
                      <div className="p-2">
                      {orderedCategories.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-ink-muted">
                          Belum ada kategori produk.
                        </div>
                      ) : (
                        <>
                          <div className="mb-2 flex items-center justify-between gap-2 border-b border-line/10 px-1 pb-2">
                            <span className="text-[11px] font-medium text-ink-muted">
                              Atur urutan &amp; aktifkan kategori
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleToggleAllCategories}
                                className="cursor-pointer rounded-md border border-line/15 bg-canvas/50 px-2 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-accent/40 hover:text-accent"
                              >
                                {selectedCategories.length ===
                                orderedCategories.length
                                  ? 'Matikan Semua'
                                  : 'Aktifkan Semua'}
                              </button>
                              <button
                                type="button"
                                onClick={handleResetCategoryOrder}
                                title="Urutkan abjad A-Z"
                                className="cursor-pointer rounded-md border border-line/15 bg-canvas/50 px-2 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-accent/40 hover:text-accent"
                              >
                                Reset A-Z
                              </button>
                            </div>
                          </div>

                          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                            {orderedCategories.map((cat, idx) => {
                              const isDragging = draggedCategoryId === cat.id;
                              const isDragOver =
                                dragOverCategoryId === cat.id &&
                                draggedCategoryId !== cat.id;
                              return (
                                <div
                                  key={cat.id}
                                  draggable
                                  onDragStart={(e) => {
                                    setDraggedCategoryId(cat.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', cat.id);
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverCategoryId !== cat.id) {
                                      setDragOverCategoryId(cat.id);
                                    }
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverCategoryId === cat.id) {
                                      setDragOverCategoryId(null);
                                    }
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const sourceId =
                                      draggedCategoryId ||
                                      e.dataTransfer.getData('text/plain');
                                    const fromIdx = orderedCategories.findIndex(
                                      (c) => c.id === sourceId,
                                    );
                                    if (fromIdx !== -1 && fromIdx !== idx) {
                                      handleMoveCategory(fromIdx, idx);
                                    }
                                    setDraggedCategoryId(null);
                                    setDragOverCategoryId(null);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedCategoryId(null);
                                    setDragOverCategoryId(null);
                                  }}
                                  className={`flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 transition-colors ${
                                    isDragOver
                                      ? 'border-accent bg-accent/15'
                                      : cat.selected
                                        ? 'border-line/12 bg-surface/55 hover:border-line/25'
                                        : 'border-line/10 bg-surface/30 opacity-65 hover:opacity-95'
                                  } ${isDragging ? 'opacity-45' : ''}`}
                                >
                                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                    <span
                                      title="Seret untuk mengubah urutan"
                                      className="flex h-7 w-5 shrink-0 cursor-grab items-center justify-center text-ink-subtle active:cursor-grabbing"
                                    >
                                      <IoReorderThreeOutline
                                        className="h-4 w-4"
                                        aria-hidden="true"
                                      />
                                    </span>

                                    <span
                                      className={`w-6 shrink-0 text-center text-[11px] font-bold tabular-nums ${
                                        cat.priorityRank !== null
                                          ? 'text-accent'
                                          : 'text-ink-subtle'
                                      }`}
                                    >
                                      {cat.priorityRank !== null
                                        ? `${String(cat.priorityRank).padStart(2, '0')}.`
                                        : '--'}
                                    </span>

                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`truncate text-xs font-semibold ${
                                          cat.selected
                                            ? 'text-ink'
                                            : 'text-ink-muted'
                                        }`}
                                      >
                                        {cat.name}
                                      </p>
                                      <p className="text-[10px] text-ink-muted tabular-nums">
                                        {cat.matchCount} produk
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {/* Penyesuaian Posisi */}
                                    <div className="flex items-center gap-0.5 rounded-lg border border-line/10 bg-canvas/50 p-0.5">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() =>
                                          handleMoveCategory(idx, idx - 1)
                                        }
                                        title="Naikkan urutan"
                                        aria-label={`Naikkan urutan ${cat.name}`}
                                        className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                                          idx === 0
                                            ? 'cursor-not-allowed text-ink-subtle/35'
                                            : 'cursor-pointer text-ink-muted hover:bg-line/[0.08] hover:text-accent'
                                        }`}
                                      >
                                        <IoChevronUp
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={
                                          idx === orderedCategories.length - 1
                                        }
                                        onClick={() =>
                                          handleMoveCategory(idx, idx + 1)
                                        }
                                        title="Turunkan urutan"
                                        aria-label={`Turunkan urutan ${cat.name}`}
                                        className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                                          idx === orderedCategories.length - 1
                                            ? 'cursor-not-allowed text-ink-subtle/35'
                                            : 'cursor-pointer text-ink-muted hover:bg-line/[0.08] hover:text-accent'
                                        }`}
                                      >
                                        <IoChevronDown
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                      </button>
                                    </div>

                                    {/* Toggle Aktif/Nonaktif */}
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={cat.selected}
                                      aria-label={`${cat.selected ? 'Nonaktifkan' : 'Aktifkan'} kategori ${cat.name}`}
                                      onClick={() =>
                                        handleToggleCategory(cat.id)
                                      }
                                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                                        cat.selected
                                          ? 'border-accent bg-accent'
                                          : 'border-line/20 bg-line/15'
                                      }`}
                                    >
                                      <span
                                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                          cat.selected
                                            ? 'translate-x-4.5'
                                            : 'translate-x-0.5'
                                        }`}
                                      />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Filter Status Stok */}
              <div data-stock-export-dropdown="true" className="relative">
                <label className="mb-1.5 block text-xs font-medium text-ink-3">
                  Status Stok
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setOpenMenu((prev) => (prev === 'stock' ? null : 'stock'))
                  }
                  className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
                    openMenu === 'stock'
                      ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                      : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                  }`}
                >
                  <span className="truncate">{selectedStockLabel}</span>
                  <IoChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      openMenu === 'stock'
                        ? 'rotate-180 text-accent'
                        : 'text-ink-muted'
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {openMenu === 'stock' && (
                    <motion.div
                      role="listbox"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{
                        height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                        opacity: {duration: 0.16, ease: 'easeOut'},
                      }}
                      className="absolute inset-x-0 top-full z-50 overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)]"
                    >
                      <div className="max-h-52 overflow-y-auto p-1.5">
                        {STOCK_FILTER_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setStockFilter(opt.id);
                              setOpenMenu(null);
                            }}
                            className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs ${
                              stockFilter === opt.id
                                ? 'bg-accent/15 font-semibold text-accent'
                                : 'text-ink-2 hover:bg-line/[0.06]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {stockFilter === opt.id && (
                              <IoCheckmark className="h-4 w-4 text-accent" />
                            )}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Ukuran Kertas */}
              <div data-stock-export-dropdown="true" className="relative">
                <label className="mb-1.5 block text-xs font-medium text-ink-3">
                  Ukuran Kertas
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setOpenMenu((prev) => (prev === 'paper' ? null : 'paper'))
                  }
                  className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
                    openMenu === 'paper'
                      ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                      : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                  }`}
                >
                  <span className="truncate">{selectedPaperOption.label}</span>
                  <IoChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      openMenu === 'paper'
                        ? 'rotate-180 text-accent'
                        : 'text-ink-muted'
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {openMenu === 'paper' && (
                    <motion.div
                      role="listbox"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{
                        height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                        opacity: {duration: 0.16, ease: 'easeOut'},
                      }}
                      className="absolute inset-x-0 top-full z-50 overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)]"
                    >
                      <div className="max-h-52 overflow-y-auto p-1.5">
                        {PAPER_SIZE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setLayoutSettings((prev) => ({
                                ...prev,
                                paperSize: opt.id,
                              }));
                              setOpenMenu(null);
                            }}
                            className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs ${
                              paperSize === opt.id
                                ? 'bg-accent/15 font-semibold text-accent'
                                : 'text-ink-2 hover:bg-line/[0.06]'
                            }`}
                          >
                            <span className="truncate">{opt.label}</span>
                            {paperSize === opt.id && (
                              <IoCheckmark className="h-4 w-4 text-accent" />
                            )}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Format File (PDF / CSV) */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-ink-3">
                  Format File
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['pdf', 'csv'] as const).map((fmt) => {
                    const isSelected = format === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setFormat(fmt)}
                        className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold uppercase transition-colors ${
                          isSelected
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/15 bg-canvas/55 text-ink-3 hover:border-line/25 hover:text-ink'
                        }`}
                      >
                        <IoDocumentTextOutline
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{fmt.toUpperCase()}</span>
                      </button>
                    );
                  })}
                </div>

                {format === 'pdf' && (
                  <div className="mt-3 space-y-3 rounded-xl border border-line/15 bg-accent/[0.06] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">
                        Pengaturan Layout Stok
                      </span>
                      {(paperSize === 'thermal-80' ||
                        paperSize === 'thermal-58') && (
                        <span className="text-[11px] font-medium text-ink-muted">
                          Mode Thermal
                        </span>
                      )}
                    </div>

                    {/* Orientasi */}
                    <div>
                      <span className="mb-1.5 block text-[11px] font-medium text-ink-3">
                        Orientasi
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            {id: 'portrait', label: 'Portrait'},
                            {id: 'landscape', label: 'Landscape'},
                          ] as const
                        ).map((opt) => {
                          const isThermalPaper =
                            paperSize === 'thermal-80' ||
                            paperSize === 'thermal-58';
                          const active =
                            (isThermalPaper ? 'portrait' : orientation) ===
                            opt.id;
                          const disabled =
                            isThermalPaper && opt.id === 'landscape';
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              aria-pressed={active}
                              onClick={() =>
                                setLayoutSettings((prev) => ({
                                  ...prev,
                                  orientation: opt.id,
                                }))
                              }
                              className={`flex min-h-[36px] items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                                disabled
                                  ? 'cursor-not-allowed border-line/10 bg-canvas/50 text-ink-subtle opacity-45'
                                  : active
                                    ? 'cursor-pointer border-accent bg-accent/15 text-accent'
                                    : 'cursor-pointer border-line/15 bg-canvas text-ink-3 hover:border-line/25 hover:text-ink'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Margin */}
                    <div>
                      <span className="mb-1.5 block text-[11px] font-medium text-ink-3">
                        Margin Halaman
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            {id: 'narrow', label: 'Sempit'},
                            {id: 'normal', label: 'Normal'},
                            {id: 'wide', label: 'Luas'},
                          ] as const
                        ).map((opt) => {
                          const isThermalPaper =
                            paperSize === 'thermal-80' ||
                            paperSize === 'thermal-58';
                          const active = !isThermalPaper && pdfMargin === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isThermalPaper}
                              aria-pressed={active}
                              onClick={() =>
                                setLayoutSettings((prev) => ({
                                  ...prev,
                                  margin: opt.id,
                                }))
                              }
                              className={`flex min-h-[36px] items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors ${
                                isThermalPaper
                                  ? 'cursor-not-allowed border-line/10 bg-canvas/50 text-ink-subtle opacity-45'
                                  : active
                                    ? 'cursor-pointer border-accent bg-accent/15 text-accent'
                                    : 'cursor-pointer border-line/15 bg-canvas text-ink-3 hover:border-line/25 hover:text-ink'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Toggle Ringkasan */}
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <span className="text-xs font-medium text-ink-2">
                        Tampilkan Ringkasan Stok
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showSummary}
                        onClick={() =>
                          setLayoutSettings((prev) => ({
                            ...prev,
                            showSummary: !prev.showSummary,
                          }))
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          showSummary
                            ? 'border-accent bg-accent'
                            : 'border-line/20 bg-line/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            showSummary ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Summary Strip */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line/10 bg-line/[0.03] px-3.5 py-2.5 text-xs">
                <span className="text-ink-muted tabular-nums">
                  {summary.productCount} produk · {summary.totalStock} pcs
                </span>
                <span className="font-bold tabular-nums text-accent">
                  {formatRupiah(summary.totalAssetValue)}
                </span>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors hover:bg-line/[0.06]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    orderedCategories.length > 0 &&
                    selectedCategories.length === 0
                  }
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold whitespace-nowrap transition-colors ${
                    orderedCategories.length > 0 &&
                    selectedCategories.length === 0
                      ? 'cursor-not-allowed bg-line/15 text-ink-muted opacity-60'
                      : 'cursor-pointer bg-accent text-on-accent hover:bg-accent-hover'
                  }`}
                >
                  <IoDownloadOutline className="h-4 w-4" aria-hidden="true" />
                  <span>Eksport {format.toUpperCase()}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
