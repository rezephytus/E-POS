import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  IoArrowDown,
  IoArrowUndoOutline,
  IoArrowUp,
  IoBanOutline,
  IoBarChartOutline,
  IoChevronBack,
  IoChevronDown,
  IoChevronForward,
  IoDownloadOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  groupTransactionsByRef,
  type CategoryItem,
  type GroupedTransaction,
  type ProductItem,
  type ProductTransaction,
} from '../data/masterDataStore.ts';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type ReportDetailTab = 'transaksi' | 'produk';

export interface ReportBucket {
  key: string;
  shortLabel: string;
  subLabel?: string;
  fullLabel: string;
  startMs: number;
  endMs: number;
  revenue: number;
  soldQty: number;
  txCount: number;
  isCurrent: boolean;
}

export interface ReportProductBreakdownItem {
  productId: string;
  qty: number;
  revenue: number;
}

export interface ComputedReportData {
  buckets: ReportBucket[];
  rangeTitle: string;
  activeBucket: ReportBucket | null;
  maxRevenue: number;
  selectedProductBreakdown: ReportProductBreakdownItem[];
  selectedGroupedTransactions: GroupedTransaction[];
  productMap: Map<string, ProductItem>;
  categoryMap: Map<string, string>;
}

const PERIOD_OPTIONS: ReadonlyArray<{id: ReportPeriod; label: string}> = [
  {id: 'daily', label: 'Per Hari'},
  {id: 'weekly', label: 'Per Minggu'},
  {id: 'monthly', label: 'Per Bulan'},
  {id: 'yearly', label: 'Per Tahun'},
];

const SHORT_WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];
const FULL_MONTHS = [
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

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + delta);
  return next;
}

function startOfIsoWeek(d: Date): Date {
  const day = startOfLocalDay(d);
  const diffToMonday = (day.getDay() + 6) % 7;
  return addDays(day, -diffToMonday);
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatCompactRupiah(amount: number): string {
  if (amount <= 0) return '0';
  if (amount >= 1_000_000_000) {
    const val = amount / 1_000_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',')}M`;
  }
  if (amount >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',')}jt`;
  }
  if (amount >= 1_000) {
    const val = amount / 1_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',')}rb`;
  }
  return String(amount);
}

function formatFullDate(d: Date): string {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function formatShortDayMonth(d: Date): string {
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

function formatTxTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function useReportData({
  categories,
  products,
  transactions,
  period,
  offset,
  selectedKey,
}: {
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  period: ReportPeriod;
  offset: number;
  selectedKey: string | null;
}): ComputedReportData {
  const productMap = useMemo(() => {
    const map = new Map<string, ProductItem>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const salesRecords = useMemo(() => {
    const list: Array<{
      trx: ProductTransaction;
      timeMs: number;
      revenue: number;
    }> = [];
    for (const trx of transactions) {
      if (trx.type !== 'keluar') continue;
      const ms = new Date(trx.date).getTime();
      if (Number.isNaN(ms)) continue;
      const unitPrice = productMap.get(trx.productId)?.price ?? 0;
      list.push({
        trx,
        timeMs: ms,
        revenue: trx.qty * unitPrice,
      });
    }
    return list;
  }, [transactions, productMap]);

  const {buckets, rangeTitle} = useMemo(() => {
    const now = new Date();
    const todayStart = startOfLocalDay(now);
    const list: ReportBucket[] = [];
    let title = '';

    if (period === 'daily') {
      const endDay = addDays(todayStart, offset * 7);
      const startDay = addDays(endDay, -6);
      for (let i = 0; i < 7; i++) {
        const dayStart = addDays(startDay, i);
        const dayEnd = addDays(dayStart, 1);
        const key = `${dayStart.getFullYear()}-${String(dayStart.getMonth() + 1).padStart(2, '0')}-${String(dayStart.getDate()).padStart(2, '0')}`;
        list.push({
          key,
          shortLabel: SHORT_WEEKDAYS[dayStart.getDay()],
          subLabel: `${dayStart.getDate()} ${SHORT_MONTHS[dayStart.getMonth()]}`,
          fullLabel: formatFullDate(dayStart),
          startMs: dayStart.getTime(),
          endMs: dayEnd.getTime(),
          revenue: 0,
          soldQty: 0,
          txCount: 0,
          isCurrent: dayStart.getTime() === todayStart.getTime(),
        });
      }
      title =
        startDay.getMonth() === endDay.getMonth() &&
        startDay.getFullYear() === endDay.getFullYear()
          ? `${startDay.getDate()} – ${endDay.getDate()} ${FULL_MONTHS[endDay.getMonth()]} ${endDay.getFullYear()}`
          : `${formatShortDayMonth(startDay)} – ${formatShortDayMonth(endDay)} ${endDay.getFullYear()}`;
    } else if (period === 'weekly') {
      const currentWeekStart = startOfIsoWeek(todayStart);
      const endWeekStart = addDays(currentWeekStart, offset * 6 * 7);
      const firstWeekStart = addDays(endWeekStart, -5 * 7);

      for (let i = 0; i < 6; i++) {
        const wStart = addDays(firstWeekStart, i * 7);
        const wEndExclusive = addDays(wStart, 7);
        const wEndInclusive = addDays(wStart, 6);
        const key = `w-${wStart.getFullYear()}-${String(wStart.getMonth() + 1).padStart(2, '0')}-${String(wStart.getDate()).padStart(2, '0')}`;
        const rangeLabel =
          wStart.getMonth() === wEndInclusive.getMonth()
            ? `${wStart.getDate()}–${wEndInclusive.getDate()} ${FULL_MONTHS[wEndInclusive.getMonth()]} ${wEndInclusive.getFullYear()}`
            : `${formatShortDayMonth(wStart)} – ${formatShortDayMonth(wEndInclusive)} ${wEndInclusive.getFullYear()}`;

        list.push({
          key,
          shortLabel: `${wStart.getDate()}/${wStart.getMonth() + 1}`,
          subLabel: `${wEndInclusive.getDate()}/${wEndInclusive.getMonth() + 1}`,
          fullLabel: `Minggu, ${rangeLabel}`,
          startMs: wStart.getTime(),
          endMs: wEndExclusive.getTime(),
          revenue: 0,
          soldQty: 0,
          txCount: 0,
          isCurrent: wStart.getTime() === currentWeekStart.getTime(),
        });
      }

      const lastWeekEnd = addDays(endWeekStart, 6);
      title = `${formatShortDayMonth(firstWeekStart)} – ${formatShortDayMonth(lastWeekEnd)} ${lastWeekEnd.getFullYear()}`;
    } else if (period === 'monthly') {
      const targetMonthDate = new Date(
        now.getFullYear(),
        now.getMonth() + offset,
        1,
        0,
        0,
        0,
        0,
      );
      const targetYear = targetMonthDate.getFullYear();
      const targetMonth = targetMonthDate.getMonth();
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();

      for (let day = 1; day <= daysInMonth; day++) {
        const dayStart = new Date(targetYear, targetMonth, day, 0, 0, 0, 0);
        const dayEnd = new Date(targetYear, targetMonth, day + 1, 0, 0, 0, 0);
        const key = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        list.push({
          key,
          shortLabel: String(day),
          subLabel: SHORT_WEEKDAYS[dayStart.getDay()],
          fullLabel: formatFullDate(dayStart),
          startMs: dayStart.getTime(),
          endMs: dayEnd.getTime(),
          revenue: 0,
          soldQty: 0,
          txCount: 0,
          isCurrent: dayStart.getTime() === todayStart.getTime(),
        });
      }
      title = `${FULL_MONTHS[targetMonth]} ${targetYear}`;
    } else {
      const targetYear = now.getFullYear() + offset;
      for (let m = 0; m < 12; m++) {
        const mStart = new Date(targetYear, m, 1, 0, 0, 0, 0);
        const mEnd = new Date(targetYear, m + 1, 1, 0, 0, 0, 0);
        const key = `${targetYear}-${String(m + 1).padStart(2, '0')}`;
        list.push({
          key,
          shortLabel: SHORT_MONTHS[m],
          fullLabel: `${FULL_MONTHS[m]} ${targetYear}`,
          startMs: mStart.getTime(),
          endMs: mEnd.getTime(),
          revenue: 0,
          soldQty: 0,
          txCount: 0,
          isCurrent: targetYear === now.getFullYear() && m === now.getMonth(),
        });
      }
      title = `Tahun ${targetYear}`;
    }

    const txRefSets = list.map(() => new Set<string>());
    for (const rec of salesRecords) {
      for (let i = 0; i < list.length; i++) {
        const bucket = list[i];
        if (rec.timeMs >= bucket.startMs && rec.timeMs < bucket.endMs) {
          bucket.revenue += rec.revenue;
          bucket.soldQty += rec.trx.qty;
          txRefSets[i].add(rec.trx.refCode || rec.trx.id);
          break;
        }
      }
    }

    for (let i = 0; i < list.length; i++) {
      list[i].txCount = txRefSets[i].size;
    }

    return {buckets: list, rangeTitle: title};
  }, [period, offset, salesRecords]);

  const activeBucket = useMemo(() => {
    if (selectedKey) {
      const found = buckets.find((b) => b.key === selectedKey);
      if (found) return found;
    }
    const current = buckets.find((b) => b.isCurrent);
    if (current) return current;
    const withSales = [...buckets].reverse().find((b) => b.revenue > 0);
    return withSales ?? buckets[buckets.length - 1] ?? null;
  }, [buckets, selectedKey]);

  const maxRevenue = useMemo(() => {
    let max = 0;
    for (const b of buckets) {
      if (b.revenue > max) max = b.revenue;
    }
    return max;
  }, [buckets]);

  const selectedProductBreakdown = useMemo(() => {
    if (!activeBucket) return [];
    const grouped = new Map<string, ReportProductBreakdownItem>();
    for (const rec of salesRecords) {
      if (
        rec.timeMs >= activeBucket.startMs &&
        rec.timeMs < activeBucket.endMs
      ) {
        const existing = grouped.get(rec.trx.productId);
        if (existing) {
          existing.qty += rec.trx.qty;
          existing.revenue += rec.revenue;
        } else {
          grouped.set(rec.trx.productId, {
            productId: rec.trx.productId,
            qty: rec.trx.qty,
            revenue: rec.revenue,
          });
        }
      }
    }

    return Array.from(grouped.values()).sort((a, b) => {
      if (b.revenue !== a.revenue) return b.revenue - a.revenue;
      return b.qty - a.qty;
    });
  }, [activeBucket, salesRecords]);

  // Per-transaction history for the clicked bar (includes keluar and batal so cancelled transactions remain auditable)
  const selectedGroupedTransactions = useMemo(() => {
    if (!activeBucket) return [];
    const periodTxs = transactions.filter((trx) => {
      if (trx.type === 'masuk') return false;
      const ms = new Date(trx.date).getTime();
      return (
        !Number.isNaN(ms) &&
        ms >= activeBucket.startMs &&
        ms < activeBucket.endMs
      );
    });
    return groupTransactionsByRef(periodTxs, productMap);
  }, [activeBucket, transactions, productMap]);

  return {
    buckets,
    rangeTitle,
    activeBucket,
    maxRevenue,
    selectedProductBreakdown,
    selectedGroupedTransactions,
    productMap,
    categoryMap,
  };
}

export function ReportExportButton({onOpenExport}: {onOpenExport: () => void}) {
  return (
    <button
      type="button"
      onClick={onOpenExport}
      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-surface/80 px-3 text-xs font-semibold whitespace-nowrap text-ink-2 transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <IoDownloadOutline
        className="h-4 w-4 shrink-0 text-accent"
        aria-hidden="true"
      />
      <span>Eksport</span>
    </button>
  );
}

interface ReportHeaderProps {
  period: ReportPeriod;
  onPeriodChange: (period: ReportPeriod) => void;
  offset: number;
  onOffsetChange: (next: number) => void;
  selectedKey: string | null;
  onSelectKey: (key: string | null) => void;
  detailTab: ReportDetailTab;
  onDetailTabChange: (tab: ReportDetailTab) => void;
  reportData: ComputedReportData;
}

export function ReportHeader({
  period,
  onPeriodChange,
  offset,
  onOffsetChange,
  onSelectKey,
  detailTab,
  onDetailTabChange,
  reportData,
}: ReportHeaderProps) {
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const {
    buckets,
    rangeTitle,
    activeBucket,
    maxRevenue,
    selectedProductBreakdown,
    selectedGroupedTransactions,
  } = reportData;

  const lastScrolledScopeRef = useRef<string>('');

  useEffect(() => {
    if (period !== 'monthly' && period !== 'yearly') {
      lastScrolledScopeRef.current = '';
      return;
    }
    const container = chartScrollRef.current;
    if (!container || !activeBucket) return;
    const scopeKey = `${period}:${offset}`;
    if (lastScrolledScopeRef.current === scopeKey) return;
    lastScrolledScopeRef.current = scopeKey;

    const targetBtn = container.querySelector<HTMLElement>(
      `[data-bucket-key="${activeBucket.key}"]`,
    );
    if (targetBtn) {
      const left =
        targetBtn.offsetLeft -
        container.clientWidth / 2 +
        targetBtn.clientWidth / 2;
      container.scrollTo({left: Math.max(0, left), behavior: 'smooth'});
    }
  }, [period, offset, activeBucket]);

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6">
      {/* Chart Card matching E-POS surface theme */}
      <div className="rounded-2xl border border-line/15 bg-surface/90 p-3.5 sm:p-4">
        {/* Period Tabs: Per Hari / Per Minggu / Per Bulan / Per Tahun */}
        <div
          role="tablist"
          aria-label="Rentang waktu laporan"
          className="grid grid-cols-4 gap-1 rounded-xl border border-line/15 bg-canvas/85 p-1"
        >
          {PERIOD_OPTIONS.map((opt) => {
            const isActive = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onPeriodChange(opt.id)}
                className={`relative min-h-[34px] cursor-pointer rounded-lg px-1.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-2 sm:text-xs ${
                  isActive ? 'text-on-accent' : 'text-ink-3 hover:text-ink'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="report-period-pill"
                    transition={{type: 'spring', stiffness: 680, damping: 42}}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-lg bg-accent"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Period Date Range Navigation */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-ink-3">
              {rangeTitle}
            </span>
            {offset !== 0 && (
              <button
                type="button"
                onClick={() => {
                  onOffsetChange(0);
                  onSelectKey(null);
                }}
                className="shrink-0 cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Sekarang
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onOffsetChange(offset - 1);
                onSelectKey(null);
              }}
              aria-label="Periode sebelumnya"
              title="Periode sebelumnya"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line/15 bg-canvas/75 text-ink-3 transition-colors hover:border-line/30 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <IoChevronBack className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                onOffsetChange(Math.min(0, offset + 1));
                onSelectKey(null);
              }}
              disabled={offset >= 0}
              aria-label="Periode berikutnya"
              title="Periode berikutnya"
              className={`flex h-8 w-8 items-center justify-center rounded-lg border border-line/15 bg-canvas/75 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                offset >= 0
                  ? 'cursor-not-allowed text-ink-subtle'
                  : 'cursor-pointer text-ink-3 hover:border-line/30 hover:text-ink'
              }`}
            >
              <IoChevronForward className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Selected Bar Readout */}
        {activeBucket && (
          <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line/10 pb-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-ink-muted">
                {activeBucket.fullLabel}
              </p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-accent sm:text-xl">
                {formatRupiah(activeBucket.revenue)}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs tabular-nums text-ink-3">
              <span>{activeBucket.soldQty} pcs terjual</span>
              <span aria-hidden="true" className="text-ink-subtle">
                ·
              </span>
              <span>{activeBucket.txCount} transaksi</span>
            </div>
          </div>
        )}

        {/* Bar Chart Plot */}
        <div className="mt-2.5">
          <div className="relative flex gap-2">
            {/* Y-axis labels aligned to the h-28 plot track */}
            <div
              aria-hidden="true"
              className="mt-4 flex h-28 shrink-0 flex-col justify-between text-right text-[10px] font-medium tabular-nums text-ink-subtle"
            >
              <span>{maxRevenue > 0 ? formatCompactRupiah(maxRevenue) : '0'}</span>
              <span>
                {maxRevenue > 0 ? formatCompactRupiah(maxRevenue / 2) : ''}
              </span>
              <span>0</span>
            </div>

            {/* Bars container */}
            <div
              ref={chartScrollRef}
              className={`relative min-w-0 flex-1 ${
                period === 'monthly'
                  ? 'overflow-x-auto pb-1'
                  : period === 'yearly'
                    ? 'overflow-x-auto sm:overflow-visible'
                    : ''
              }`}
            >
              <div
                className={`relative ${
                  period === 'monthly'
                    ? 'min-w-[760px]'
                    : period === 'yearly'
                      ? 'min-w-[440px] sm:min-w-0'
                      : ''
                }`}
              >
                {/* Horizontal grid lines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-4 flex h-28 flex-col justify-between"
                >
                  <div className="border-t border-dashed border-line/10" />
                  <div className="border-t border-dashed border-line/[0.07]" />
                  <div className="border-t border-line/15" />
                </div>

                {/* Interactive Bar Columns */}
                <div
                  className={`relative grid ${
                    period === 'monthly' ? 'gap-0.5' : 'gap-1 sm:gap-2'
                  }`}
                  style={{
                    gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
                  }}
                >
                  {buckets.map((bucket) => {
                    const isSelected = activeBucket?.key === bucket.key;
                    const pct =
                      maxRevenue > 0 ? (bucket.revenue / maxRevenue) * 100 : 0;

                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        data-bucket-key={bucket.key}
                        aria-pressed={isSelected}
                        aria-label={`${bucket.fullLabel}: ${formatRupiah(bucket.revenue)}, ${bucket.soldQty} pcs terjual`}
                        onClick={() => onSelectKey(bucket.key)}
                        className="group flex cursor-pointer flex-col items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <div className="flex h-4 w-full items-center justify-center">
                          {isSelected && bucket.revenue > 0 && (
                            <span className="text-[10px] font-bold tabular-nums text-accent whitespace-nowrap">
                              {formatCompactRupiah(bucket.revenue)}
                            </span>
                          )}
                        </div>

                        <div className="flex h-28 w-full items-end justify-center px-0.5">
                          <div
                            className={`w-full max-w-[28px] rounded-t-md transition-[height,background-color,box-shadow] duration-200 ${
                              bucket.revenue === 0
                                ? isSelected
                                  ? 'h-[3px] bg-accent'
                                  : 'h-[2px] bg-line/15 group-hover:bg-line/30'
                                : isSelected
                                  ? 'min-h-[6px] bg-accent shadow-[0_0_12px_color-mix(in_oklab,var(--epos-accent)_45%,transparent)]'
                                  : 'min-h-[6px] bg-accent/35 group-hover:bg-accent/65'
                            }`}
                            style={
                              bucket.revenue > 0
                                ? {height: `${Math.max(4, pct)}%`}
                                : undefined
                            }
                          />
                        </div>

                        <div className="mt-1 flex h-6 w-full flex-col items-center justify-start leading-tight">
                          <span
                            className={`truncate text-[10px] font-semibold transition-colors ${
                              isSelected
                                ? 'text-accent'
                                : bucket.isCurrent
                                  ? 'text-ink'
                                  : 'text-ink-muted group-hover:text-ink-2'
                            }`}
                          >
                            {bucket.shortLabel}
                          </span>
                          {bucket.subLabel && (
                            <span
                              className={`truncate text-[9px] tabular-nums transition-colors ${
                                isSelected
                                  ? 'text-accent/90'
                                  : 'text-ink-subtle'
                              }`}
                            >
                              {bucket.subLabel}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Rincian Penjualan Heading Bar + Per Transaksi / Per Produk Switch */}
      {activeBucket && (
        <div className="flex items-center justify-between gap-2 pt-3 pb-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xs font-semibold text-ink-2">
              Rincian Penjualan · {activeBucket.fullLabel}
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Tampilan rincian"
            className="flex shrink-0 items-center gap-1 rounded-lg border border-line/15 bg-surface/90 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'transaksi'}
              onClick={() => onDetailTabChange('transaksi')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                detailTab === 'transaksi'
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Transaksi ({selectedGroupedTransactions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'produk'}
              onClick={() => onDetailTabChange('produk')}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                detailTab === 'produk'
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Produk ({selectedProductBreakdown.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ReportViewProps {
  reportData: ComputedReportData;
  detailTab: ReportDetailTab;
  topOffsetPx: number;
  onCancelTransactionGroup: (group: GroupedTransaction) => void;
  onReverseTransactionGroup: (group: GroupedTransaction) => void;
  onDeleteTransactionGroup: (group: GroupedTransaction) => void;
}

export default function ReportView({
  reportData,
  detailTab,
  topOffsetPx,
  onCancelTransactionGroup,
  onReverseTransactionGroup,
  onDeleteTransactionGroup,
}: ReportViewProps) {
  const {
    activeBucket,
    selectedProductBreakdown,
    selectedGroupedTransactions,
    productMap,
    categoryMap,
  } = reportData;
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<string[]>([]);

  const toggleGroupExpand = (key: string) => {
    setExpandedGroupKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  return (
    <section
      aria-label="Report Penjualan"
      className="mx-auto w-full max-w-2xl overflow-x-clip px-4 pb-10 sm:px-6"
      style={{paddingTop: topOffsetPx > 0 ? topOffsetPx : 376}}
    >
      <AnimatePresence mode="wait" initial={false}>
        {activeBucket && detailTab === 'transaksi' && (
          <motion.div
            key={`report-transaksi-${activeBucket.key}`}
            initial={{opacity: 0, x: -12}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: -8, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
          {selectedGroupedTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-10 text-center">
              <IoTimeOutline
                className="mb-2.5 h-8 w-8 text-accent/60"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-ink-muted">
                Belum ada riwayat transaksi pada periode ini.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {selectedGroupedTransactions.map((grp) => {
                const isCancelled = grp.type === 'batal';
                const isExpanded = expandedGroupKeys.includes(grp.groupKey);
                const meta =
                  grp.type === 'masuk'
                    ? {
                        label: 'Masuk',
                        badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                        Icon: IoArrowDown,
                      }
                    : grp.type === 'keluar'
                      ? {
                          label: 'Keluar',
                          badgeClass: 'bg-accent/20 text-accent-soft',
                          Icon: IoArrowUp,
                        }
                      : {
                          label: 'Batal',
                          badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
                          Icon: IoBanOutline,
                        };
                const TypeIcon = meta.Icon;

                return (
                  <li
                    key={grp.groupKey}
                    className="rounded-xl bg-accent/[0.07] px-3.5 py-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleGroupExpand(grp.groupKey)}
                        aria-expanded={isExpanded}
                        className="min-w-0 flex-1 cursor-pointer text-left focus:outline-none"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.badgeClass}`}
                          >
                            <TypeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                          <span className="text-xs font-bold text-ink">
                            {grp.refCode}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                          <span className="text-[11px] text-ink-muted">
                            {formatTxTime(grp.date)}
                          </span>
                          <span aria-hidden="true" className="text-ink-subtle">
                            ·
                          </span>
                          <span className="font-medium text-ink-3">
                            {grp.totalQty} Produk
                          </span>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            isCancelled
                              ? 'text-rose-700 dark:text-rose-300 line-through'
                              : 'text-accent'
                          }`}
                        >
                          {formatRupiah(grp.totalAmount)}
                        </span>

                        {isCancelled ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onReverseTransactionGroup(grp)}
                              aria-label="Kembalikan transaksi"
                              title="Kembalikan transaksi"
                              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-accent transition-colors hover:bg-accent/15"
                            >
                              <IoArrowUndoOutline className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTransactionGroup(grp)}
                              aria-label="Hapus riwayat transaksi"
                              title="Hapus permanen"
                              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCancelTransactionGroup(grp)}
                            aria-label="Batalkan transaksi"
                            title="Batalkan transaksi"
                            className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => toggleGroupExpand(grp.groupKey)}
                          aria-label={isExpanded ? 'Tutup rincian item' : 'Lihat rincian item'}
                          className="flex min-h-[36px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:text-ink"
                        >
                          <IoChevronDown
                            className={`h-4 w-4 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180 text-accent' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          key="report-trx-dropdown"
                          initial={{opacity: 0, height: 0}}
                          animate={{opacity: 1, height: 'auto'}}
                          exit={{opacity: 0, height: 0}}
                          transition={{duration: 0.2, ease: [0.16, 1, 0.3, 1]}}
                          className="overflow-hidden"
                        >
                          <ul className="mt-2.5 divide-y divide-line/[0.06] border-t border-line/10 pt-2 text-xs">
                            {grp.items.map((entry) => (
                              <li
                                key={entry.transaction.id}
                                className="flex items-center justify-between gap-2 py-1.5"
                              >
                                <span className="min-w-0 flex-1 truncate text-ink-2">
                                  {entry.productName}{' '}
                                  <span className="tabular-nums text-ink-muted">
                                    ×{entry.transaction.qty}
                                  </span>
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums text-ink-3">
                                  {formatRupiah(entry.lineTotal)}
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
        )}

        {activeBucket && detailTab === 'produk' && (
          <motion.div
            key={`report-produk-${activeBucket.key}`}
            initial={{opacity: 0, x: 12}}
            animate={{opacity: 1, x: 0, transition: {duration: 0.16, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, x: 8, transition: {duration: 0.08, ease: 'easeIn'}}}
          >
          {selectedProductBreakdown.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl bg-accent/[0.07] px-6 py-10 text-center">
              <IoBarChartOutline
                className="mb-2.5 h-8 w-8 text-accent/60"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-ink-muted">
                Belum ada penjualan pada periode ini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line/[0.06] rounded-2xl bg-accent/[0.07] px-3.5">
              {selectedProductBreakdown.map((item) => {
                const product = productMap.get(item.productId);
                const categoryName = product
                  ? (categoryMap.get(product.categoryId) ?? 'Tanpa Kategori')
                  : 'Tanpa Kategori';

                return (
                  <li
                    key={item.productId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">
                        {product?.name ?? 'Produk Terhapus'}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                        <span className="truncate">{categoryName}</span>
                        <span aria-hidden="true" className="text-ink-subtle">
                          ·
                        </span>
                        <span className="shrink-0 tabular-nums text-ink-3">
                          {item.qty} pcs
                        </span>
                      </div>
                    </div>

                    <span className="shrink-0 text-sm font-bold tabular-nums text-accent">
                      {formatRupiah(item.revenue)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
