import {jsPDF} from 'jspdf';
import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  IoAddOutline,
  IoCheckmark,
  IoChevronDown,
  IoClose,
  IoDocumentTextOutline,
  IoDownloadOutline,
  IoOptionsOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  STAFF_ROLE_OPTIONS,
  groupTransactionsByRef,
  resolveEffectiveReportConfig,
  resolveExportFileName,
  type CategoryItem,
  type PaperSize,
  type PdfExportSettings,
  type ProductItem,
  type ProductTransaction,
  type ReportColumnField,
  type StaffMember,
  type TemplateTableColumn,
} from '../data/masterDataStore.ts';
import {
  buildCategorySheets,
  buildDailySoldSections,
  buildNumberedReportNotes,
  collectMidPeriodPriceChangeNotes,
  renderDailyReceiptReportPdf,
  renderDefaultMatrixReportPdf,
  resolvePriceAtTime,
} from '../utils/defaultReportPdfRenderer.ts';
import CustomDatePicker from './CustomDatePicker.tsx';
import type {ToastTone} from './ToastContainer.tsx';

export type ExportTabMode = 'harian' | 'mingguan' | 'bulanan';
export type ExportFileFormat = 'pdf' | 'csv';

interface ExportReportModalProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  pdfSettings: PdfExportSettings;
  activeStaff?: StaffMember | null;
  onOpenSettings: () => void;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onNotify: (message: string, tone?: ToastTone) => void;
}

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

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmdBounds(startYmd: string, endYmd: string): {
  startMs: number;
  endMs: number;
} {
  const [sy, sm, sd] = startYmd.split('-').map(Number);
  const [ey, em, ed] = endYmd.split('-').map(Number);
  const sDate = new Date(sy || 2026, (sm || 1) - 1, sd || 1, 0, 0, 0, 0);
  const eDate = new Date(ey || 2026, (em || 1) - 1, ed || 1, 23, 59, 59, 999);
  const sMs = sDate.getTime();
  const eMs = eDate.getTime();
  return sMs <= eMs
    ? {startMs: sMs, endMs: eMs}
    : {
        startMs: new Date(
          ey || 2026,
          (em || 1) - 1,
          ed || 1,
          0,
          0,
          0,
          0,
        ).getTime(),
        endMs: new Date(
          sy || 2026,
          (sm || 1) - 1,
          sd || 1,
          23,
          59,
          59,
          999,
        ).getTime(),
      };
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTimeShort(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDateLabel(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function ExportReportModal({
  open,
  onClose,
  categories,
  products,
  transactions,
  pdfSettings,
  activeStaff,
  onOpenSettings,
  onRunHeavyTask,
  onNotify,
}: ExportReportModalProps) {
  const now = useMemo(() => new Date(), []);
  const defaultEndYmd = useMemo(() => toYmd(now), [now]);
  const defaultStartYmd = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return toYmd(d);
  }, [now]);

  const [tab, setTab] = useState<ExportTabMode>('mingguan');
  const [categoryId, setCategoryId] = useState<string>('');
  const [dailyDate, setDailyDate] = useState<string>(defaultEndYmd);
  const [startDate, setStartDate] = useState<string>(defaultStartYmd);
  const [endDate, setEndDate] = useState<string>(defaultEndYmd);
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [paperSize, setPaperSize] = useState<PaperSize>(
    pdfSettings.defaultPaperSize,
  );
  const [format, setFormat] = useState<ExportFileFormat>('pdf');
  const [includeAdditionalNotes, setIncludeAdditionalNotes] = useState<boolean>(
    () => {
      try {
        const raw = localStorage.getItem('epos_export_additional_notes');
        if (raw) {
          const parsed = JSON.parse(raw);
          return Boolean(parsed?.enabled);
        }
      } catch {
        // Ignore storage read errors
      }
      return false;
    },
  );
  const [additionalNoteItems, setAdditionalNoteItems] = useState<string[]>(
    () => {
      try {
        const raw = localStorage.getItem('epos_export_additional_notes');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
            return parsed.items.map((item: unknown) => String(item ?? ''));
          }
        }
      } catch {
        // Ignore storage read errors
      }
      return [''];
    },
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        'epos_export_additional_notes',
        JSON.stringify({
          enabled: includeAdditionalNotes,
          items: additionalNoteItems,
        }),
      );
    } catch {
      // Ignore storage write errors
    }
  }, [includeAdditionalNotes, additionalNoteItems]);

  const cleanedAdditionalNotes = useMemo(
    () =>
      includeAdditionalNotes
        ? additionalNoteItems.map((item) => item.trim()).filter(Boolean)
        : [],
    [includeAdditionalNotes, additionalNoteItems],
  );

  // Custom dropdown open states
  const [openMenu, setOpenMenu] = useState<
    'category' | 'paper' | 'month' | 'year' | null
  >(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);

  const effectiveConfig = useMemo(
    () => resolveEffectiveReportConfig(pdfSettings, categoryId, tab),
    [pdfSettings, categoryId, tab],
  );

  useEffect(() => {
    if (open) {
      setPaperSize(tab === 'harian' ? 'a5' : effectiveConfig.paperSize);
      setOpenMenu(null);
    }
  }, [open, tab, effectiveConfig.paperSize]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
        } else {
          onClose();
        }
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-export-dropdown="true"]')) {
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

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const yearOptions = useMemo(() => {
    const years = new Set<number>([
      now.getFullYear(),
      now.getFullYear() - 1,
      now.getFullYear() - 2,
    ]);
    for (const trx of transactions) {
      const y = new Date(trx.date).getFullYear();
      if (!Number.isNaN(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [now, transactions]);

  const {filteredSales, periodLabel, periodStartMs, periodEndMs} = useMemo(() => {
    let startMs = 0;
    let endMs = 0;
    let label = '';

    if (tab === 'harian') {
      const bounds = parseYmdBounds(dailyDate, dailyDate);
      startMs = bounds.startMs;
      endMs = bounds.endMs;
      label = formatDateLabel(dailyDate);
    } else if (tab === 'mingguan') {
      const bounds = parseYmdBounds(startDate, endDate);
      startMs = bounds.startMs;
      endMs = bounds.endMs;
      label = `${formatDateLabel(startDate)} – ${formatDateLabel(endDate)}`;
    } else {
      startMs = new Date(selectedYear, selectedMonth, 1, 0, 0, 0, 0).getTime();
      endMs = new Date(
        selectedYear,
        selectedMonth + 1,
        0,
        23,
        59,
        59,
        999,
      ).getTime();
      label = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;
    }

    const sales = transactions.filter((trx) => {
      if (trx.type !== 'keluar') return false;
      const ms = new Date(trx.date).getTime();
      if (Number.isNaN(ms) || ms < startMs || ms > endMs) return false;
      if (categoryId) {
        const prod = productMap.get(trx.productId);
        if (!prod || prod.categoryId !== categoryId) return false;
      }
      return true;
    });

    return {
      filteredSales: sales,
      periodLabel: label,
      periodStartMs: startMs,
      periodEndMs: endMs,
    };
  }, [
    tab,
    dailyDate,
    startDate,
    endDate,
    selectedMonth,
    selectedYear,
    categoryId,
    transactions,
    productMap,
  ]);

  const groupedTransactions = useMemo(
    () => groupTransactionsByRef(filteredSales, productMap),
    [filteredSales, productMap],
  );

  const productBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        name: string;
        category: string;
        txRefs: Set<string>;
        unitPrice: number;
        qty: number;
        revenue: number;
      }
    >();
    for (const trx of filteredSales) {
      const prod = productMap.get(trx.productId);
      const txMs = new Date(trx.date).getTime();
      const unitPrice = prod
        ? resolvePriceAtTime(prod, Number.isNaN(txMs) ? periodEndMs : txMs)
        : 0;
      const catName = prod
        ? (categoryMap.get(prod.categoryId) ?? 'Tanpa Kategori')
        : 'Tanpa Kategori';
      const ref = trx.refCode || trx.id;
      const existing = map.get(trx.productId);
      if (existing) {
        existing.qty += trx.qty;
        existing.revenue += trx.qty * unitPrice;
        existing.unitPrice = prod
          ? resolvePriceAtTime(prod, periodEndMs)
          : existing.unitPrice;
        existing.txRefs.add(ref);
      } else {
        map.set(trx.productId, {
          productId: trx.productId,
          name: prod?.name ?? 'Produk Dihapus',
          category: catName,
          txRefs: new Set([ref]),
          unitPrice: prod
            ? resolvePriceAtTime(prod, periodEndMs)
            : unitPrice,
          qty: trx.qty,
          revenue: trx.qty * unitPrice,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [filteredSales, productMap, categoryMap, periodEndMs]);

  const summary = useMemo(() => {
    let totalQty = 0;
    let totalRevenue = 0;
    for (const grp of groupedTransactions) {
      totalQty += grp.totalQty;
      totalRevenue += grp.totalAmount;
    }
    return {
      txCount: groupedTransactions.length,
      totalQty,
      totalRevenue,
    };
  }, [groupedTransactions]);

  const detectedPriceChangeNotes = useMemo(() => {
    const scoped = categoryId
      ? products.filter((p) => p.categoryId === categoryId)
      : products;
    return collectMidPeriodPriceChangeNotes(
      scoped,
      periodStartMs,
      periodEndMs,
      true,
    );
  }, [products, categoryId, periodStartMs, periodEndMs]);

  const selectedCategoryName = categoryId
    ? (categoryMap.get(categoryId) ?? 'Semua Kategori')
    : 'Semua Kategori';
  const selectedPaperOption =
    PAPER_SIZE_OPTIONS.find((p) => p.id === paperSize) ?? PAPER_SIZE_OPTIONS[0];

  const activeTemplate = effectiveConfig.template;
  const visibleTemplateColumns = useMemo(
    () => (activeTemplate?.columns ?? []).filter((c) => c.visible !== false),
    [activeTemplate],
  );

  // Dynamic signatory resolved from the active exporting account
  const activeRole = activeStaff?.role ?? 'owner';
  const activeRoleLabel =
    STAFF_ROLE_OPTIONS.find((r) => r.id === activeRole)?.label ?? 'Owner';
  const roleSigConfig =
    (activeStaff?.id
      ? pdfSettings.accountSignatures?.[activeStaff.id]
      : undefined) ?? pdfSettings.roleSignatures?.[activeRole];
  const useCustomSignatoryName =
    roleSigConfig?.nameSource === 'custom' ||
    (!roleSigConfig?.nameSource &&
      Boolean(roleSigConfig?.signatoryName?.trim()));
  const signatoryName =
    useCustomSignatoryName && roleSigConfig?.signatoryName?.trim()
      ? roleSigConfig.signatoryName.trim()
      : activeStaff?.name || 'Petugas E·POS';
  const showSignatoryTitle = roleSigConfig?.showTitle !== false;
  const signatoryTitle = showSignatoryTitle ? activeRoleLabel : '';

  const getExportFileName = (extension: 'pdf' | 'csv') => {
    const todayStr = toYmd(new Date());
    const fallbackBase =
      tab === 'harian'
        ? `epos-laporan-harian-${dailyDate}`
        : `epos-laporan-${tab}-${todayStr}`;
    const jenisLabel =
      tab === 'harian'
        ? 'Laporan Harian'
        : tab === 'mingguan'
          ? 'Laporan Mingguan'
          : 'Laporan Bulanan';
    const monthLabel = new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(selectedYear, selectedMonth, 1));
    const periodeLabel =
      tab === 'harian'
        ? dailyDate
        : tab === 'mingguan'
          ? `${startDate} sd ${endDate}`
          : monthLabel;
    return resolveExportFileName(
      pdfSettings.exportFileName,
      fallbackBase,
      extension,
      {
        jenis: jenisLabel,
        periode: periodeLabel,
        tanggal: tab === 'harian' ? dailyDate : todayStr,
        toko: pdfSettings.storeName?.trim() || 'E-POS',
        kategori: selectedCategoryName || 'Semua Kategori',
      },
    );
  };

  const ruleBadgeLabel = useMemo(() => {
    if (effectiveConfig.appliedMode === 'custom' && effectiveConfig.appliedCategoryId) {
      return `Custom ${categoryMap.get(effectiveConfig.appliedCategoryId) ?? ''}`.trim();
    }
    if (effectiveConfig.appliedMode === 'inherit' && effectiveConfig.appliedCategoryId) {
      return `Ikut ${categoryMap.get(effectiveConfig.appliedCategoryId) ?? 'Kategori'}`;
    }
    return 'Default';
  }, [effectiveConfig, categoryMap]);

  const buildTemplateRows = (
    columns: TemplateTableColumn[],
    forCsv: boolean,
    scopedProductIds?: Set<string>,
  ): string[][] => {
    const hasTxCount = columns.some((c) => c.field === 'txCount');
    const hasProduct = columns.some((c) => c.field === 'product');
    const hasUnitPrice = columns.some((c) => c.field === 'unitPrice');
    const hasDateOrRef = columns.some(
      (c) => c.field === 'date' || c.field === 'refCode',
    );

    const fmtMoney = (val: number) => (forCsv ? String(val) : formatRupiah(val));
    const activeBreakdown = scopedProductIds
      ? productBreakdown.filter((item) => scopedProductIds.has(item.productId))
      : productBreakdown;
    const activeSales = scopedProductIds
      ? filteredSales.filter((trx) => scopedProductIds.has(trx.productId))
      : filteredSales;
    const activeGroups = scopedProductIds
      ? groupTransactionsByRef(activeSales, productMap)
      : groupedTransactions;

    // Product summary mode (typical for Bulanan or aggregated reports)
    if (hasTxCount || (hasProduct && !hasDateOrRef && !hasUnitPrice)) {
      return activeBreakdown.map((item, idx) =>
        columns.map((col) => {
          switch (col.field as ReportColumnField) {
            case 'no':
              return String(idx + 1);
            case 'date':
              return periodLabel;
            case 'category':
              return item.category;
            case 'product':
              return item.name;
            case 'txCount':
              return String(item.txRefs.size);
            case 'qty':
              return String(item.qty);
            case 'unitPrice':
              return fmtMoney(item.unitPrice);
            case 'total':
              return fmtMoney(item.revenue);
            case 'status':
              return 'Terjual';
            default:
              return '-';
          }
        }),
      );
    }

    // Line-item transaction mode (when template specifies product or unitPrice per row)
    if (hasProduct || hasUnitPrice) {
      const sortedLines = [...activeSales].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      );
      return sortedLines.map((trx, idx) => {
        const prod = productMap.get(trx.productId);
        const txMs = new Date(trx.date).getTime();
        const unitPrice = prod
          ? resolvePriceAtTime(prod, Number.isNaN(txMs) ? periodEndMs : txMs)
          : 0;
        const catName = prod
          ? (categoryMap.get(prod.categoryId) ?? 'Tanpa Kategori')
          : 'Tanpa Kategori';
        return columns.map((col) => {
          switch (col.field as ReportColumnField) {
            case 'no':
              return String(idx + 1);
            case 'date':
              return formatDateTimeShort(trx.date);
            case 'refCode':
              return trx.refCode || trx.id.slice(0, 8).toUpperCase();
            case 'category':
              return catName;
            case 'product':
              return prod?.name ?? 'Produk Dihapus';
            case 'qty':
              return String(trx.qty);
            case 'unitPrice':
              return fmtMoney(unitPrice);
            case 'total':
              return fmtMoney(unitPrice * trx.qty);
            case 'note':
              return trx.note || '-';
            case 'status':
              return 'Selesai';
            default:
              return '-';
          }
        });
      });
    }

    // Grouped per-transaction mode
    return activeGroups.map((grp, idx) => {
      const itemsText = grp.items
        .map((i) => `${i.productName} (${i.transaction.qty}x)`)
        .join('; ');
      const firstCategory =
        grp.items[0]?.categoryId
          ? (categoryMap.get(grp.items[0].categoryId) ?? 'Tanpa Kategori')
          : '-';
      return columns.map((col) => {
        switch (col.field as ReportColumnField) {
          case 'no':
            return String(idx + 1);
          case 'date':
            return formatDateTimeShort(grp.date);
          case 'refCode':
            return grp.refCode;
          case 'category':
            return firstCategory;
          case 'product':
            return itemsText;
          case 'qty':
            return String(grp.totalQty);
          case 'total':
            return fmtMoney(grp.totalAmount);
          case 'note':
            return grp.note || itemsText;
          case 'status':
            return 'Selesai';
          default:
            return '-';
        }
      });
    });
  };

  const handleExportCsv = () => {
    const rows: string[] = [];
    const effectiveTitle = effectiveConfig.title || 'Laporan Penjualan';

    rows.push(
      [
        pdfSettings.storeName || 'E·POS',
        effectiveTitle,
        effectiveConfig.subtitle ||
          (tab === 'harian'
            ? 'Harian'
            : tab === 'mingguan'
              ? 'Mingguan'
              : 'Bulanan'),
        periodLabel,
        selectedCategoryName,
        `Dieksport: ${signatoryName}${signatoryTitle ? ` (${signatoryTitle})` : ''}`,
      ]
        .filter(Boolean)
        .map(escapeCsvCell)
        .join(','),
    );
    rows.push('');

    if (tab === 'harian') {
      const dailyData = buildDailySoldSections({
        dateYmd: dailyDate,
        categoryId,
        selectedCategoryName,
        categories,
        products,
        transactions,
      });
      rows.push(
        ['Kategori', 'Produk', 'Jumlah Keluar (pcs)', 'Total Penjualan (Rp)']
          .map(escapeCsvCell)
          .join(','),
      );
      for (const sec of dailyData.sections) {
        if (sec.items.length === 0) {
          rows.push(
            [sec.name, 'Belum ada penjualan', 0, 0]
              .map(escapeCsvCell)
              .join(','),
          );
        } else {
          for (const item of sec.items) {
            rows.push(
              [sec.name, item.name, item.qty, item.revenue]
                .map(escapeCsvCell)
                .join(','),
            );
          }
        }
        rows.push(
          [`Total ${sec.name}`, '', sec.totalQty, sec.totalRevenue]
            .map(escapeCsvCell)
            .join(','),
        );
        rows.push('');
      }
      rows.push(
        ['TOTAL PENJUALAN', '', dailyData.grandQty, dailyData.grandRevenue]
          .map(escapeCsvCell)
          .join(','),
      );
    } else if (visibleTemplateColumns.length > 0) {
      rows.push(
        visibleTemplateColumns.map((c) => escapeCsvCell(c.header)).join(','),
      );
      const dataRows = buildTemplateRows(visibleTemplateColumns, true);
      for (const r of dataRows) {
        rows.push(r.map(escapeCsvCell).join(','));
      }
      rows.push('');
      rows.push(
        [
          'Total Transaksi',
          summary.txCount,
          'Total Qty',
          summary.totalQty,
          'Total Pendapatan',
          summary.totalRevenue,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    } else {
      rows.push(
        ['Total Transaksi', 'Total Produk Terjual (pcs)', 'Total Pendapatan (Rp)']
          .map(escapeCsvCell)
          .join(','),
      );
      rows.push(
        [summary.txCount, summary.totalQty, summary.totalRevenue]
          .map(escapeCsvCell)
          .join(','),
      );
      rows.push('');
      rows.push(
        ['Ref Transaksi', 'Tanggal', 'Catatan', 'Item', 'Qty (pcs)', 'Total (Rp)']
          .map(escapeCsvCell)
          .join(','),
      );

      for (const grp of groupedTransactions) {
        const itemsSummary = grp.items
          .map((i) => `${i.productName} (${i.transaction.qty}x)`)
          .join('; ');
        rows.push(
          [
            grp.refCode,
            formatDateTimeShort(grp.date),
            grp.note,
            itemsSummary,
            grp.totalQty,
            grp.totalAmount,
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }

      rows.push('');
      rows.push(
        ['Produk', 'Kategori', 'Terjual (pcs)', 'Pendapatan (Rp)']
          .map(escapeCsvCell)
          .join(','),
      );
      for (const item of productBreakdown) {
        rows.push(
          [item.name, item.category, item.qty, item.revenue]
            .map(escapeCsvCell)
            .join(','),
        );
      }
    }

    const scopedCsvProducts = categoryId
      ? products.filter((p) => p.categoryId === categoryId)
      : products;
    const csvNotes = buildNumberedReportNotes(
      scopedCsvProducts,
      periodStartMs,
      periodEndMs,
      cleanedAdditionalNotes,
    );
    if (csvNotes.length > 0) {
      rows.push('');
      rows.push(['Catatan'].map(escapeCsvCell).join(','));
      for (const noteLine of csvNotes) {
        rows.push([noteLine].map(escapeCsvCell).join(','));
      }
    }

    const csv = `\uFEFF${rows.join('\r\n')}`;
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getExportFileName('csv');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    onNotify('Laporan CSV berhasil dieksport', 'success');
    onClose();
  };

  const handleExportPdf = () => {
    const isThermal = paperSize === 'thermal-80' || paperSize === 'thermal-58';

    if (tab === 'harian') {
      let targetFormat: string | [number, number] = selectedPaperOption.jsPdfFormat;
      if (isThermal) {
        const thermalW = paperSize === 'thermal-58' ? 58 : 80;
        const measureDoc = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: [thermalW, 2000],
        });
        const measuredEndY = renderDailyReceiptReportPdf({
          doc: measureDoc,
          dateYmd: dailyDate,
          categoryId,
          selectedCategoryName,
          categories,
          products,
          transactions,
          pdfSettings,
          effectiveTitle: effectiveConfig.title,
          effectiveSubtitle: effectiveConfig.subtitle,
          paperFormat: [thermalW, 2000],
          isThermal: true,
          signatoryName,
          signatoryTitle,
          roleSigConfig,
          singleContinuousPage: true,
          additionalNotes: cleanedAdditionalNotes,
        });
        targetFormat = [thermalW, Math.max(85, Math.ceil(measuredEndY + 6))];
      }

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: targetFormat,
      });
      renderDailyReceiptReportPdf({
        doc,
        dateYmd: dailyDate,
        categoryId,
        selectedCategoryName,
        categories,
        products,
        transactions,
        pdfSettings,
        effectiveTitle: effectiveConfig.title,
        effectiveSubtitle: effectiveConfig.subtitle,
        paperFormat: targetFormat,
        isThermal,
        signatoryName,
        signatoryTitle,
        roleSigConfig,
        singleContinuousPage: isThermal,
        additionalNotes: cleanedAdditionalNotes,
      });
      doc.save(getExportFileName('pdf'));
      onNotify('Laporan Harian PDF berhasil dieksport', 'success');
      onClose();
      return;
    }

    const marginMap = {narrow: 7, normal: 11, wide: 16} as const;
    const sheets = isThermal
      ? [
          {
            id: categoryId,
            name: selectedCategoryName,
            products: categoryId
              ? products.filter((p) => p.categoryId === categoryId)
              : products,
          },
        ]
      : buildCategorySheets(categories, products, categoryId, selectedCategoryName);

    const firstSheetCfg = sheets[0]?.id
      ? resolveEffectiveReportConfig(pdfSettings, sheets[0].id, tab)
      : effectiveConfig;
    const initialOrientation = isThermal
      ? 'portrait'
      : firstSheetCfg.orientation;

    const doc = new jsPDF({
      orientation: initialOrientation,
      unit: 'mm',
      format: selectedPaperOption.jsPdfFormat,
    });

    if (visibleTemplateColumns.length === 0 && !isThermal) {
      const firstMargin = marginMap[firstSheetCfg.margin];
      renderDefaultMatrixReportPdf({
        doc,
        mode: tab,
        startDate,
        endDate,
        selectedMonth,
        selectedYear,
        categoryId,
        selectedCategoryName,
        categories,
        products,
        transactions,
        pdfSettings,
        effectiveTitle: firstSheetCfg.title,
        effectiveSubtitle: firstSheetCfg.subtitle,
        margin: firstMargin,
        paperFormat: selectedPaperOption.jsPdfFormat,
        showSummary: pdfSettings.showSummary,
        signatoryName,
        signatoryTitle,
        roleSigConfig,
        additionalNotes: cleanedAdditionalNotes,
      });
      doc.save(getExportFileName('pdf'));
      onNotify('Laporan PDF berhasil dieksport', 'success');
      onClose();
      return;
    }

    for (let sheetIdx = 0; sheetIdx < sheets.length; sheetIdx++) {
      const sheet = sheets[sheetIdx];
      const sheetCfg =
        !isThermal && sheet.id
          ? resolveEffectiveReportConfig(pdfSettings, sheet.id, tab)
          : effectiveConfig;
      const sheetOrientation = isThermal ? 'portrait' : sheetCfg.orientation;

      if (sheetIdx > 0) {
        doc.addPage(selectedPaperOption.jsPdfFormat, sheetOrientation);
      }

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = isThermal ? 4 : marginMap[sheetCfg.margin];
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      const ensureSpace = (needed: number) => {
        if (y + needed > pageHeight - margin - 8) {
          doc.addPage(selectedPaperOption.jsPdfFormat, sheetOrientation);
          y = margin;
          return true;
        }
        return false;
      };

      const sheetProdIds = isThermal
        ? undefined
        : new Set(sheet.products.map((p) => p.id));
      const sheetSales = sheetProdIds
        ? filteredSales.filter((trx) => sheetProdIds.has(trx.productId))
        : filteredSales;
      const sheetGroups = sheetProdIds
        ? groupTransactionsByRef(sheetSales, productMap)
        : groupedTransactions;
      const sheetBreakdown = sheetProdIds
        ? productBreakdown.filter((item) => sheetProdIds.has(item.productId))
        : productBreakdown;
      const sheetSummary = sheetProdIds
        ? sheetBreakdown.reduce(
            (acc, item) => ({
              txCount: sheetGroups.length,
              totalQty: acc.totalQty + item.qty,
              totalRevenue: acc.totalRevenue + item.revenue,
            }),
            {txCount: sheetGroups.length, totalQty: 0, totalRevenue: 0},
          )
        : summary;
      const sheetNotes = buildNumberedReportNotes(
        sheet.products,
        periodStartMs,
        periodEndMs,
        cleanedAdditionalNotes,
      );

      const sheetTemplate = sheetCfg.template ?? activeTemplate;
      const sheetColumns = (sheetTemplate?.columns ?? []).filter(
        (c) => c.visible !== false,
      );
      const bannerDataUrl =
        sheetTemplate?.imageDataUrl || pdfSettings.customTemplateDataUrl;

      if (bannerDataUrl && bannerDataUrl.startsWith('data:image/')) {
        try {
          const imgType = bannerDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
          const bannerHeight = isThermal ? 16 : 24;
          doc.addImage(
            bannerDataUrl,
            imgType,
            margin,
            y,
            contentWidth,
            bannerHeight,
          );
          y += bannerHeight + 4;
        } catch {
          // Ignore malformed custom template image
        }
      }

      // Company / Store / Institution Header (with optional logo)
      const storeLogoUrl = pdfSettings.storeLogoDataUrl;
      const hasStoreLogo = Boolean(
        storeLogoUrl && storeLogoUrl.startsWith('data:image/'),
      );

      if (hasStoreLogo && storeLogoUrl) {
        const ratio = pdfSettings.storeLogoAspectRatio || 1;
        const maxW = isThermal ? 22 : 24;
        const maxH = isThermal ? 9 : 12;
        let drawW = maxH * ratio;
        let drawH = maxH;
        if (drawW > maxW) {
          drawW = maxW;
          drawH = drawW / ratio;
        }
        const imgFmt = storeLogoUrl.includes('image/png') ? 'PNG' : 'JPEG';

        if (isThermal) {
          try {
            doc.addImage(
              storeLogoUrl,
              imgFmt,
              pageWidth / 2 - drawW / 2,
              y,
              drawW,
              drawH,
            );
            y += drawH + 2;
          } catch {
            // Ignore malformed logo image
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(7, 177, 219);
          doc.text(pdfSettings.storeName || 'E·POS', margin, y + 3.8);
          y += 5;

          if (pdfSettings.storeAddress) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(90, 95, 105);
            const addrLines = doc.splitTextToSize(
              pdfSettings.storeAddress,
              contentWidth,
            );
            doc.text(addrLines, margin, y + 2.8);
            y += addrLines.length * 3.5 + 1.5;
          }
        } else {
          const blockStartY = y;
          let logoRendered = false;
          try {
            doc.addImage(
              storeLogoUrl,
              imgFmt,
              margin,
              blockStartY,
              drawW,
              drawH,
            );
            logoRendered = true;
          } catch {
            // Ignore malformed logo image
          }

          const textX = logoRendered ? margin + drawW + 3.5 : margin;
          const textMaxW = Math.max(
            40,
            contentWidth - (logoRendered ? drawW + 3.5 : 0),
          );

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(14);
          doc.setTextColor(7, 177, 219);
          const nameLines = doc.splitTextToSize(
            pdfSettings.storeName || 'E·POS',
            textMaxW,
          );
          doc.text(nameLines, textX, blockStartY + 4.5);
          let textEndY = blockStartY + nameLines.length * 5.5 + 1;

          if (pdfSettings.storeAddress) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(90, 95, 105);
            const addrLines = doc.splitTextToSize(
              pdfSettings.storeAddress,
              textMaxW,
            );
            doc.text(addrLines, textX, textEndY + 2.5);
            textEndY += addrLines.length * 3.8 + 1.5;
          }

          y = Math.max(
            textEndY,
            logoRendered ? blockStartY + drawH + 2.5 : textEndY,
          );
        }
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isThermal ? 10 : 14);
        doc.setTextColor(7, 177, 219);
        doc.text(pdfSettings.storeName || 'E·POS', margin, y + 4);
        y += isThermal ? 5 : 6;

        if (pdfSettings.storeAddress) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(isThermal ? 7 : 8.5);
          doc.setTextColor(90, 95, 105);
          const addrLines = doc.splitTextToSize(
            pdfSettings.storeAddress,
            contentWidth,
          );
          doc.text(addrLines, margin, y + 3);
          y += addrLines.length * (isThermal ? 3.5 : 4) + 1;
        }
      }

      const effectiveTitle = sheetCfg.title || 'Laporan Penjualan';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(isThermal ? 9 : 12);
      doc.setTextColor(20, 24, 30);
      doc.text(effectiveTitle, margin, y + 4);
      y += 5;

      if (sheetCfg.subtitle) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isThermal ? 7 : 9.2);
        doc.setTextColor(65, 70, 80);
        doc.text(sheetCfg.subtitle, margin, y + 3.2);
        y += 4.5;
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(isThermal ? 7 : 8.8);
      doc.setTextColor(80, 85, 95);
      doc.text(
        `Periode (${tab === 'mingguan' ? 'Mingguan' : 'Bulanan'}): ${periodLabel}`,
        margin,
        y + 3,
      );
      y += 4.2;
      doc.text(`Kategori: ${sheet.name}`, margin, y + 3);
      y += 5;

      doc.setDrawColor(210, 215, 222);
      doc.line(margin, y, pageWidth - margin, y);
      y += 5;

      if (pdfSettings.showSummary) {
        ensureSpace(16);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isThermal ? 8 : 10);
        doc.setTextColor(20, 24, 30);
        doc.text('Ringkasan Penjualan', margin, y);
        y += 4.5;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isThermal ? 7 : 9);
        doc.setTextColor(55, 60, 70);
        doc.text(`Total Transaksi: ${sheetSummary.txCount}`, margin, y);
        y += 4;
        doc.text(`Total Terjual: ${sheetSummary.totalQty} pcs`, margin, y);
        y += 4;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(7, 130, 165);
        doc.text(
          `Total Pendapatan: ${formatRupiah(sheetSummary.totalRevenue)}`,
          margin,
          y,
        );
        y += 6;
      }

      if (sheetColumns.length > 0) {
        const cols = sheetColumns;
        const rows = buildTemplateRows(cols, false, sheetProdIds);
        const tableStyle = sheetCfg.tableStyle;

        const weightMap: Record<ReportColumnField, number> = {
          no: 0.55,
          qty: 0.75,
          txCount: 0.85,
          refCode: 1.15,
          status: 0.9,
          date: 1.45,
          category: 1.25,
          unitPrice: 1.2,
          total: 1.35,
          product: 1.9,
          note: 1.5,
          empty: 1.0,
        };
        const totalWeight = cols.reduce(
          (sum, c) => sum + (c.widthRatio ?? weightMap[c.field] ?? 1),
          0,
        );
        const colWidths = cols.map(
          (c) =>
            ((c.widthRatio ?? weightMap[c.field] ?? 1) / totalWeight) *
            contentWidth,
        );
        const rowHeight = isThermal ? 5.5 : 7;
        const fontSize = isThermal ? 5.8 : cols.length > 6 ? 7 : 8;

        const resolveAlign = (
          col: TemplateTableColumn,
        ): 'left' | 'center' | 'right' => {
          if (col.align) return col.align;
          if (col.field === 'no' || col.field === 'status') return 'center';
          if (
            col.field === 'qty' ||
            col.field === 'txCount' ||
            col.field === 'unitPrice' ||
            col.field === 'total'
          ) {
            return 'right';
          }
          return 'left';
        };

        const drawTableHeader = () => {
          if (tableStyle === 'minimal') {
            doc.setDrawColor(120, 135, 150);
            doc.line(margin, y, margin + contentWidth, y);
            doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);
          } else {
            doc.setFillColor(232, 247, 252);
            doc.setDrawColor(195, 224, 235);
            doc.rect(margin, y, contentWidth, rowHeight, 'FD');
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(fontSize);
          doc.setTextColor(12, 74, 96);
          let xCursor = margin;
          cols.forEach((col, i) => {
            const w = colWidths[i];
            const align = resolveAlign(col);
            const textX =
              align === 'right'
                ? xCursor + w - 1.5
                : align === 'center'
                  ? xCursor + w / 2
                  : xCursor + 1.5;
            const label =
              doc.splitTextToSize(col.header, Math.max(4, w - 3))[0] ||
              col.header;
            doc.text(label, textX, y + rowHeight * 0.65, {align});
            if (i > 0 && tableStyle === 'bordered') {
              doc.line(xCursor, y, xCursor, y + rowHeight);
            }
            xCursor += w;
          });
          y += rowHeight;
        };

        ensureSpace(rowHeight * 3);
        drawTableHeader();

        if (rows.length === 0) {
          doc.setDrawColor(225, 230, 236);
          if (tableStyle !== 'minimal') {
            doc.rect(margin, y, contentWidth, rowHeight, 'D');
          } else {
            doc.line(
              margin,
              y + rowHeight,
              margin + contentWidth,
              y + rowHeight,
            );
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(fontSize);
          doc.setTextColor(120, 125, 135);
          doc.text(
            'Tidak ada data penjualan pada periode ini.',
            margin + 2,
            y + rowHeight * 0.65,
          );
          y += rowHeight + 4;
        } else {
          rows.forEach((rowCells, rIdx) => {
            const brokePage = ensureSpace(rowHeight + 2);
            if (brokePage) {
              drawTableHeader();
            }
            if (tableStyle !== 'minimal' && rIdx % 2 === 1) {
              doc.setFillColor(248, 250, 252);
              doc.rect(margin, y, contentWidth, rowHeight, 'F');
            }
            doc.setDrawColor(225, 230, 236);
            if (tableStyle === 'minimal') {
              doc.line(
                margin,
                y + rowHeight,
                margin + contentWidth,
                y + rowHeight,
              );
            } else {
              doc.rect(margin, y, contentWidth, rowHeight, 'D');
            }
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(fontSize);
            doc.setTextColor(30, 35, 42);

            let xCursor = margin;
            cols.forEach((col, cIdx) => {
              const w = colWidths[cIdx];
              const align = resolveAlign(col);
              const textX =
                align === 'right'
                  ? xCursor + w - 1.5
                  : align === 'center'
                    ? xCursor + w / 2
                    : xCursor + 1.5;
              const rawText = rowCells[cIdx] ?? '-';
              const clipped =
                doc.splitTextToSize(rawText, Math.max(4, w - 3))[0] || rawText;
              doc.text(clipped, textX, y + rowHeight * 0.65, {align});
              if (cIdx > 0 && tableStyle === 'bordered') {
                doc.line(xCursor, y, xCursor, y + rowHeight);
              }
              xCursor += w;
            });
            y += rowHeight;
          });
          y += 4;
        }
      } else {
        if (pdfSettings.showTransactionList) {
          ensureSpace(14);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(isThermal ? 8 : 10);
          doc.setTextColor(20, 24, 30);
          doc.text('Riwayat Transaksi (Per Transaksi)', margin, y);
          y += 4.5;

          if (sheetGroups.length === 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(isThermal ? 7 : 8.5);
            doc.setTextColor(120, 125, 135);
            doc.text('Tidak ada transaksi pada periode ini.', margin, y);
            y += 6;
          } else {
            for (const grp of sheetGroups) {
              ensureSpace(10 + grp.items.length * 3.8);
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(isThermal ? 7 : 8.5);
              doc.setTextColor(25, 30, 38);
              doc.text(
                `${grp.refCode}  ·  ${formatDateTimeShort(grp.date)}`,
                margin,
                y,
              );
              doc.text(formatRupiah(grp.totalAmount), pageWidth - margin, y, {
                align: 'right',
              });
              y += 3.8;

              doc.setFont('helvetica', 'normal');
              doc.setFontSize(isThermal ? 6.5 : 8);
              doc.setTextColor(90, 95, 105);
              for (const entry of grp.items) {
                const line = `- ${entry.productName} (${entry.transaction.qty}x)`;
                doc.text(line, margin + 2, y);
                doc.text(formatRupiah(entry.lineTotal), pageWidth - margin, y, {
                  align: 'right',
                });
                y += 3.6;
              }
              y += 1.5;
            }
          }
          y += 3;
        }

        if (pdfSettings.showProductBreakdown) {
          ensureSpace(14);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(isThermal ? 8 : 10);
          doc.setTextColor(20, 24, 30);
          doc.text('Rincian Produk Terjual', margin, y);
          y += 4.5;

          if (sheetBreakdown.length === 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(isThermal ? 7 : 8.5);
            doc.setTextColor(120, 125, 135);
            doc.text('Belum ada produk terjual pada periode ini.', margin, y);
            y += 6;
          } else {
            for (const item of sheetBreakdown) {
              ensureSpace(6);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(isThermal ? 6.8 : 8.5);
              doc.setTextColor(35, 40, 48);
              doc.text(`${item.name} (${item.qty} pcs)`, margin, y);
              doc.text(formatRupiah(item.revenue), pageWidth - margin, y, {
                align: 'right',
              });
              y += 4;
            }
          }
        }
      }

      // Mid-period price change notes under Catatan
      if (!isThermal || sheetNotes.length > 0) {
        const noteMaxW = isThermal
          ? contentWidth
          : Math.max(60, contentWidth - 60);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isThermal ? 6.5 : 8);
        const wrappedNotes: string[] = [];
        for (const n of sheetNotes) {
          wrappedNotes.push(...(doc.splitTextToSize(n, noteMaxW) as string[]));
        }
        ensureSpace(8 + wrappedNotes.length * 3.8);
        y += 2;
        doc.setFont('helvetica', 'bolditalic');
        doc.setFontSize(isThermal ? 7 : 8.5);
        doc.setTextColor(20, 24, 30);
        doc.text('Catatan :', margin, y);
        y += 4.2;

        if (wrappedNotes.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(isThermal ? 6.5 : 8);
          doc.setTextColor(45, 52, 62);
          for (const line of wrappedNotes) {
            ensureSpace(4.2);
            doc.text(line, margin + 1, y);
            y += 3.8;
          }
        }
      }

      // Dynamic single signature block driven by active exporting account (always included)
      {
        const sigBlockHeight = isThermal ? 24 : 34;
        ensureSpace(sigBlockHeight + 4);
        y += 4;

        const sigBoxWidth = isThermal ? contentWidth : 52;
        const sigCenterX = isThermal
          ? pageWidth / 2
          : pageWidth - margin - sigBoxWidth / 2;

        const formattedDate = new Intl.DateTimeFormat('id-ID', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }).format(new Date());
        const cityPrefix = roleSigConfig?.cityOrLocation?.trim();
        const dateText = cityPrefix
          ? `${cityPrefix}, ${formattedDate}`
          : formattedDate;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isThermal ? 6.8 : 8.5);
        doc.setTextColor(80, 85, 95);
        doc.text(dateText, sigCenterX, y, {align: 'center'});
        y += isThermal ? 3.5 : 4.2;

        if (signatoryTitle) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(isThermal ? 7 : 9);
          doc.setTextColor(25, 30, 38);
          doc.text(signatoryTitle, sigCenterX, y, {align: 'center'});
          y += 2;
        } else {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(isThermal ? 6.8 : 8.5);
          doc.setTextColor(80, 85, 95);
          doc.text('Dibuat Oleh,', sigCenterX, y, {align: 'center'});
          y += 2;
        }

        const sigImgUrl = roleSigConfig?.signatureDataUrl;
        const sigSpaceH = isThermal ? 10 : 15;
        if (sigImgUrl && sigImgUrl.startsWith('data:image/')) {
          try {
            const ratio = roleSigConfig?.signatureAspectRatio || 2.3;
            const maxImgW = isThermal ? 28 : 38;
            let drawW = sigSpaceH * ratio;
            let drawH = sigSpaceH;
            if (drawW > maxImgW) {
              drawW = maxImgW;
              drawH = drawW / ratio;
            }
            const imgX = sigCenterX - drawW / 2;
            const imgY = y + (sigSpaceH - drawH) / 2;
            const imgFmt = sigImgUrl.includes('image/png') ? 'PNG' : 'JPEG';
            doc.addImage(sigImgUrl, imgFmt, imgX, imgY, drawW, drawH);
          } catch {
            // Fallback to blank signature space if malformed
          }
        }
        y += sigSpaceH + 2;

        doc.setDrawColor(170, 178, 190);
        const lineHalfW = isThermal ? 18 : 22;
        doc.line(sigCenterX - lineHalfW, y, sigCenterX + lineHalfW, y);
        y += isThermal ? 3.5 : 4;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isThermal ? 7 : 8.8);
        doc.setTextColor(20, 24, 30);
        doc.text(signatoryName, sigCenterX, y, {align: 'center'});
        y += 4;
      }

      // Footer on sheet
      if (pdfSettings.showFooter !== false && pdfSettings.footerNote) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(isThermal ? 6.5 : 8);
        doc.setTextColor(130, 135, 145);
        doc.text(pdfSettings.footerNote, margin, pageHeight - margin);
      }
    }

    doc.save(getExportFileName('pdf'));
    onNotify('Laporan PDF berhasil dieksport', 'success');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const executeExport = () => {
      if (format === 'pdf') {
        handleExportPdf();
      } else {
        handleExportCsv();
      }
    };
    if (onRunHeavyTask && (format === 'pdf' || filteredSales.length >= 25)) {
      void onRunHeavyTask(executeExport);
    } else {
      executeExport();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="export-report-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-[75] flex items-center justify-center overscroll-none bg-black/30 dark:bg-black/45 p-4 backdrop-blur-[10px]"
        >
          <motion.div
            ref={modalBodyRef}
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
                  id="export-modal-title"
                  className="text-base font-bold text-ink"
                >
                  Eksport Laporan
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog eksport"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
              >
                <IoClose className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Tabs: Harian, Mingguan & Bulanan */}
            <div
              role="tablist"
              aria-label="Mode eksport laporan"
              className="mt-4 grid grid-cols-3 gap-1 rounded-xl border border-line/15 bg-canvas/55 p-1"
            >
              {(['harian', 'mingguan', 'bulanan'] as const).map((mode) => {
                const isActive = tab === mode;
                const label =
                  mode === 'harian'
                    ? 'Harian'
                    : mode === 'mingguan'
                      ? 'Mingguan'
                      : 'Bulanan';
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setTab(mode);
                      setOpenMenu(null);
                    }}
                    className={`relative min-h-[38px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive ? 'text-on-accent' : 'text-ink-3 hover:text-ink'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="export-modal-tab-pill"
                        transition={{type: 'spring', stiffness: 680, damping: 42}}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-accent"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Kategori yang akan dieksport */}
              <div data-export-dropdown="true" className="relative">
                <label className="mb-1.5 block text-xs font-medium text-ink-3">
                  Kategori
                </label>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'category'}
                  onClick={() =>
                    setOpenMenu((prev) =>
                      prev === 'category' ? null : 'category',
                    )
                  }
                  className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
                    openMenu === 'category'
                      ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                      : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                  }`}
                >
                  <span className="truncate">{selectedCategoryName}</span>
                  <IoChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                      openMenu === 'category'
                        ? 'rotate-180 text-accent'
                        : 'text-ink-muted'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence>
                  {openMenu === 'category' && (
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
                        <button
                          type="button"
                          role="option"
                          aria-selected={categoryId === ''}
                          onClick={() => {
                            setCategoryId('');
                            setOpenMenu(null);
                          }}
                          className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
                            categoryId === ''
                              ? 'bg-accent/15 font-semibold text-accent'
                              : 'text-ink-2 hover:bg-line/[0.06]'
                          }`}
                        >
                          <span>Semua Kategori</span>
                          {categoryId === '' && (
                            <IoCheckmark className="h-4 w-4 text-accent" />
                          )}
                        </button>
                        {categories.map((cat) => {
                          const isSelected = categoryId === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setCategoryId(cat.id);
                                setOpenMenu(null);
                              }}
                              className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
                                isSelected
                                  ? 'bg-accent/15 font-semibold text-accent'
                                  : 'text-ink-2 hover:bg-line/[0.06]'
                              }`}
                            >
                              <span className="truncate">{cat.name}</span>
                              {isSelected && (
                                <IoCheckmark className="h-4 w-4 text-accent" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Tanggal (Harian), Range Tanggal (Mingguan), atau Bulan & Tahun (Bulanan) */}
              {tab === 'harian' ? (
                <div>
                  <span
                    id="export-daily-label"
                    className="mb-1.5 block text-xs font-medium text-ink-3"
                  >
                    Tanggal Laporan
                  </span>
                  <CustomDatePicker
                    id="export-daily-date"
                    labelId="export-daily-label"
                    ariaLabel="Pilih tanggal laporan harian"
                    value={dailyDate}
                    onChange={setDailyDate}
                    align="left"
                    compact
                    zIndexClass="z-50"
                  />
                </div>
              ) : tab === 'mingguan' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span
                      id="export-start-label"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Dari Tanggal
                    </span>
                    <CustomDatePicker
                      id="export-start-date"
                      labelId="export-start-label"
                      ariaLabel="Pilih tanggal mulai"
                      value={startDate}
                      onChange={setStartDate}
                      align="left"
                      compact
                      zIndexClass="z-50"
                    />
                  </div>
                  <div>
                    <span
                      id="export-end-label"
                      className="mb-1.5 block text-xs font-medium text-ink-3"
                    >
                      Sampai Tanggal
                    </span>
                    <CustomDatePicker
                      id="export-end-date"
                      labelId="export-end-label"
                      ariaLabel="Pilih tanggal akhir"
                      value={endDate}
                      onChange={setEndDate}
                      align="right"
                      compact
                      zIndexClass="z-50"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <div data-export-dropdown="true" className="relative">
                    <label className="mb-1.5 block text-xs font-medium text-ink-3">
                      Bulan
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenu((prev) =>
                          prev === 'month' ? null : 'month',
                        )
                      }
                      className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3 text-sm transition-colors focus:outline-none ${
                        openMenu === 'month'
                          ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                          : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                      }`}
                    >
                      <span className="truncate">
                        {MONTH_NAMES[selectedMonth]}
                      </span>
                      <IoChevronDown
                        className={`h-4 w-4 shrink-0 ${
                          openMenu === 'month'
                            ? 'rotate-180 text-accent'
                            : 'text-ink-muted'
                        }`}
                      />
                    </button>
                    <AnimatePresence>
                      {openMenu === 'month' && (
                        <motion.div
                          role="listbox"
                          initial={{opacity: 0, height: 0}}
                          animate={{opacity: 1, height: 'auto'}}
                          exit={{opacity: 0, height: 0}}
                          transition={{
                            height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                            opacity: {duration: 0.16, ease: 'easeOut'},
                          }}
                          className="absolute left-0 top-full z-50 w-full overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)]"
                        >
                          <div className="max-h-52 overflow-y-auto p-1.5">
                            {MONTH_NAMES.map((mName, idx) => (
                              <button
                                key={mName}
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(idx);
                                  setOpenMenu(null);
                                }}
                                className={`flex min-h-[36px] w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-left text-xs ${
                                  selectedMonth === idx
                                    ? 'bg-accent/15 font-semibold text-accent'
                                    : 'text-ink-2 hover:bg-line/[0.06]'
                                }`}
                              >
                                <span>{mName}</span>
                                {selectedMonth === idx && (
                                  <IoCheckmark className="h-3.5 w-3.5 text-accent" />
                                )}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div data-export-dropdown="true" className="relative">
                    <label className="mb-1.5 block text-xs font-medium text-ink-3">
                      Tahun
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenu((prev) => (prev === 'year' ? null : 'year'))
                      }
                      className={`flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3 text-sm tabular-nums transition-colors focus:outline-none ${
                        openMenu === 'year'
                          ? 'rounded-t-xl rounded-b-none border-x border-t border-accent border-b-line/10 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
                          : 'rounded-xl border-line/15 bg-canvas/55 text-ink hover:border-line/25'
                      }`}
                    >
                      <span>{selectedYear}</span>
                      <IoChevronDown
                        className={`h-4 w-4 shrink-0 ${
                          openMenu === 'year'
                            ? 'rotate-180 text-accent'
                            : 'text-ink-muted'
                        }`}
                      />
                    </button>
                    <AnimatePresence>
                      {openMenu === 'year' && (
                        <motion.div
                          role="listbox"
                          initial={{opacity: 0, height: 0}}
                          animate={{opacity: 1, height: 'auto'}}
                          exit={{opacity: 0, height: 0}}
                          transition={{
                            height: {duration: 0.22, ease: [0.22, 1, 0.36, 1]},
                            opacity: {duration: 0.16, ease: 'easeOut'},
                          }}
                          className="absolute right-0 top-full z-50 w-full overflow-hidden rounded-t-none rounded-b-xl border-x border-b border-accent bg-surface-elevated/65 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_14px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.9)]"
                        >
                          <div className="max-h-52 overflow-y-auto p-1.5">
                            {yearOptions.map((y) => (
                              <button
                                key={y}
                                type="button"
                                onClick={() => {
                                  setSelectedYear(y);
                                  setOpenMenu(null);
                                }}
                                className={`flex min-h-[36px] w-full cursor-pointer items-center justify-between rounded-lg px-2.5 text-left text-xs tabular-nums ${
                                  selectedYear === y
                                    ? 'bg-accent/15 font-semibold text-accent'
                                    : 'text-ink-2 hover:bg-line/[0.06]'
                                }`}
                              >
                                <span>{y}</span>
                                {selectedYear === y && (
                                  <IoCheckmark className="h-3.5 w-3.5 text-accent" />
                                )}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {/* Ukuran Kertas */}
              <div data-export-dropdown="true" className="relative">
                <label className="mb-1.5 block text-xs font-medium text-ink-3">
                  Ukuran Kertas
                </label>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'paper'}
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
                    aria-hidden="true"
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
                        {PAPER_SIZE_OPTIONS.map((opt) => {
                          const isSelected = paperSize === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setPaperSize(opt.id);
                                setOpenMenu(null);
                              }}
                              className={`flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
                                isSelected
                                  ? 'bg-accent/15 font-semibold text-accent'
                                  : 'text-ink-2 hover:bg-line/[0.06]'
                              }`}
                            >
                              <span className="truncate">{opt.label}</span>
                              {isSelected && (
                                <IoCheckmark className="h-4 w-4 text-accent" />
                              )}
                            </button>
                          );
                        })}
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
                        className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold uppercase transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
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

                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-line/10 bg-accent/[0.06] px-3 py-2 text-[11px]">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="truncate text-ink-3">
                      {ruleBadgeLabel}:{' '}
                      <span className="font-semibold text-ink">
                        {tab === 'harian'
                          ? format === 'pdf'
                            ? paperSize === 'thermal-80' || paperSize === 'thermal-58'
                              ? 'Struk Thermal Harian · Per Kategori'
                              : 'Rekap Harian · List Per Kategori'
                            : 'Rekap Harian · Per Kategori'
                          : activeTemplate
                            ? `${activeTemplate.fileName} (${visibleTemplateColumns.length} kolom)`
                            : format === 'pdf'
                              ? `Matriks Default · ${effectiveConfig.orientation === 'portrait' ? 'Portrait' : 'Landscape'}`
                              : 'Bawaan'}
                      </span>
                    </p>
                    {format === 'pdf' && (
                      <p className="truncate text-[10px] text-ink-muted">
                        TTD: {signatoryName}
                        {signatoryTitle ? ` (${signatoryTitle})` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold text-accent hover:text-accent-hover"
                  >
                    <IoOptionsOutline className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Atur di Settings</span>
                  </button>
                </div>
              </div>

              {/* Catatan Laporan (Perubahan Harga Otomatis & Catatan Tambahan) */}
              <div className="rounded-xl border border-line/15 bg-canvas/55 p-3 backdrop-blur-[10px]">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink">
                      Catatan Tambahan
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Mis. internal ambil/beli barang atau keterangan lainnya
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeAdditionalNotes}
                    aria-label="Aktifkan catatan tambahan laporan"
                    onClick={() => {
                      const next = !includeAdditionalNotes;
                      setIncludeAdditionalNotes(next);
                      if (next && additionalNoteItems.length === 0) {
                        setAdditionalNoteItems(['']);
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      includeAdditionalNotes
                        ? 'border-accent bg-accent'
                        : 'border-line/20 bg-surface-elevated/65'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        includeAdditionalNotes ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {detectedPriceChangeNotes.length > 0 && (
                  <p className="mt-2 rounded-lg border border-accent/25 bg-accent/10 px-2.5 py-1.5 text-[11px] text-ink-2">
                    <span className="font-semibold text-accent">
                      {detectedPriceChangeNotes.length} perubahan harga
                    </span>{' '}
                    pada periode ini otomatis dicatat bernomor & bertanggal di bagian Catatan.
                  </p>
                )}

                <AnimatePresence initial={false}>
                  {includeAdditionalNotes && (
                    <motion.div
                      key="additional-notes-editor"
                      initial={{opacity: 0, height: 0}}
                      animate={{opacity: 1, height: 'auto'}}
                      exit={{opacity: 0, height: 0}}
                      transition={{duration: 0.18, ease: [0.22, 1, 0.36, 1]}}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 space-y-2 border-t border-line/10 pt-2.5">
                        {additionalNoteItems.map((noteVal, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <span className="w-5 shrink-0 text-right text-xs font-bold tabular-nums text-accent">
                              {detectedPriceChangeNotes.length + idx + 1}.
                            </span>
                            <input
                              type="text"
                              value={noteVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAdditionalNoteItems((prev) =>
                                  prev.map((item, i) => (i === idx ? val : item)),
                                );
                              }}
                              placeholder="Contoh: Internal (Budi) ambil 2 pcs"
                              className="h-9 min-w-0 flex-1 rounded-lg border border-line/15 bg-surface/65 px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                            />
                            {(additionalNoteItems.length > 1 || noteVal.trim().length > 0) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (additionalNoteItems.length <= 1) {
                                    setAdditionalNoteItems(['']);
                                  } else {
                                    setAdditionalNoteItems((prev) =>
                                      prev.filter((_, i) => i !== idx),
                                    );
                                  }
                                }}
                                aria-label={`Hapus catatan baris ${idx + 1}`}
                                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line/15 bg-surface/65 text-ink-muted transition-colors hover:border-rose-500/40 hover:text-rose-500"
                              >
                                <IoTrashOutline className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={() =>
                            setAdditionalNoteItems((prev) => [...prev, ''])
                          }
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-dashed border-accent/45 bg-accent/[0.08] px-2.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/15"
                        >
                          <IoAddOutline className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Tambah Catatan</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Preview Summary Strip */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line/10 bg-line/[0.03] px-3.5 py-2.5 text-xs">
                <span className="text-ink-muted tabular-nums">
                  {summary.txCount} transaksi · {summary.totalQty} pcs
                </span>
                <span className="font-bold tabular-nums text-accent">
                  {formatRupiah(summary.totalRevenue)}
                </span>
              </div>

              {/* Submit Buttons */}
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
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold whitespace-nowrap text-on-accent transition-colors hover:bg-accent-hover"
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
