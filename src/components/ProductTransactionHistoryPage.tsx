import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useState} from 'react';
import {
  IoArrowBack,
  IoArrowDown,
  IoArrowUndoOutline,
  IoArrowUp,
  IoBanOutline,
  IoTimeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import type {
  ProductTransaction,
  TransactionFilter,
} from '../data/masterDataStore.ts';

export type {ProductTransaction, TransactionFilter, TransactionType} from '../data/masterDataStore.ts';

interface HistoryFilterTabsProps {
  filter: TransactionFilter;
  onFilterChange: (filter: TransactionFilter) => void;
  layoutId?: string;
}

const HISTORY_TABS: ReadonlyArray<{id: TransactionFilter; label: string}> = [
  {id: 'semua', label: 'Semua'},
  {id: 'masuk', label: 'Masuk'},
  {id: 'keluar', label: 'Keluar'},
  {id: 'batal', label: 'Batal'},
];

export function HistoryFilterTabs({
  filter,
  onFilterChange,
  layoutId = 'history-filter-indicator',
}: HistoryFilterTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Filter riwayat transaksi"
      className="mx-auto grid max-w-2xl grid-cols-4"
    >
      {HISTORY_TABS.map((tab) => {
        const isActive = filter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onFilterChange(tab.id)}
            className={`relative flex min-h-[44px] cursor-pointer items-center justify-center px-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
              isActive
                ? 'text-accent'
                : 'text-ink-muted hover:text-ink-2'
            }`}
          >
            <span>{tab.label}</span>
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{
                  type: 'spring',
                  stiffness: 680,
                  damping: 42,
                }}
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0 h-[2px] rounded-t-full bg-accent shadow-[0_-1px_8px_color-mix(in_oklab,var(--epos-accent)_50%,transparent)]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

interface TransactionSummaryCardsProps {
  masuk: number;
  keluar: number;
  batal: number;
}

export function TransactionSummaryCards({
  masuk,
  keluar,
  batal,
}: TransactionSummaryCardsProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <div className="rounded-xl bg-emerald-500/15 px-3 py-2.5">
        <span className="block text-[11px] font-medium text-emerald-700/85 dark:text-emerald-300/85">
          Masuk
        </span>
        <span className="mt-0.5 block text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
          +{masuk}
        </span>
      </div>
      <div className="rounded-xl bg-accent/15 px-3 py-2.5">
        <span className="block text-[11px] font-medium text-accent-soft/85">
          Keluar
        </span>
        <span className="mt-0.5 block text-sm font-bold tabular-nums text-accent-soft">
          -{keluar}
        </span>
      </div>
      <div className="rounded-xl bg-rose-500/15 px-3 py-2.5">
        <span className="block text-[11px] font-medium text-rose-700/85 dark:text-rose-300/85">
          Batal
        </span>
        <span className="mt-0.5 block text-sm font-bold tabular-nums text-rose-700 dark:text-rose-300">
          {batal}
        </span>
      </div>
    </div>
  );
}

interface ProductTransactionHistoryPageProps {
  productName: string;
  categoryName: string;
  categoryBadgeClass: string;
  transactions: ProductTransaction[];
  onBack: () => void;
  filter?: TransactionFilter;
  onFilterChange?: (filter: TransactionFilter) => void;
  hideInlineTabs?: boolean;
  hideTopHeader?: boolean;
  hideSummary?: boolean;
  onCancelTransaction?: (transactionId: string) => void;
  onReverseTransaction?: (transactionId: string) => void;
  onDeleteTransaction?: (transactionId: string) => void;
  disableActions?: boolean;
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

export default function ProductTransactionHistoryPage({
  productName,
  categoryName,
  categoryBadgeClass,
  transactions,
  onBack,
  filter: controlledFilter,
  onFilterChange,
  hideInlineTabs = false,
  hideTopHeader = false,
  hideSummary = false,
  onCancelTransaction,
  onReverseTransaction,
  onDeleteTransaction,
  disableActions = false,
}: ProductTransactionHistoryPageProps) {
  const [internalFilter, setInternalFilter] =
    useState<TransactionFilter>('semua');

  const activeFilter = controlledFilter ?? internalFilter;
  const setActiveFilter = onFilterChange ?? setInternalFilter;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onBack();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onBack]);

  const sortedTransactions = useMemo(
    () =>
      [...transactions].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      ),
    [transactions],
  );

  const transactionSummary = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    let batal = 0;
    for (const trx of sortedTransactions) {
      if (trx.type === 'masuk') masuk += trx.qty;
      else if (trx.type === 'keluar') keluar += trx.qty;
      else if (trx.type === 'batal') batal += trx.qty;
    }
    return {masuk, keluar, batal};
  }, [sortedTransactions]);

  const filteredTransactions = useMemo(() => {
    if (activeFilter === 'semua') return sortedTransactions;
    return sortedTransactions.filter((t) => t.type === activeFilter);
  }, [activeFilter, sortedTransactions]);

  return (
    <div className={hideTopHeader ? 'pt-2' : 'pt-1.5'}>
      {!hideTopHeader && (
        <>
          {/* Tombol Kembali */}
          <div className="desktop-back-only flex items-center">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <IoArrowBack className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Kembali</span>
            </button>
          </div>

          {/* Nama Produk & Kategori di Sebrang Kanan */}
          <div className="mt-2 flex items-center justify-between gap-3">
            <h2 className="min-w-0 flex-1 truncate text-lg font-bold capitalize text-ink">
              {productName}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded-md px-2.5 py-1 text-xs font-semibold capitalize leading-none whitespace-nowrap ${categoryBadgeClass}`}
            >
              {categoryName}
            </span>
          </div>
        </>
      )}

      {/* Ringkasan Masuk / Keluar / Batal */}
      {!hideSummary && (
        <div className={hideTopHeader ? '' : 'mt-4'}>
          <TransactionSummaryCards
            masuk={transactionSummary.masuk}
            keluar={transactionSummary.keluar}
            batal={transactionSummary.batal}
          />
        </div>
      )}

      {/* Filter Tab Riwayat (inline hanya jika tidak dipasang di fixed header) */}
      {!hideInlineTabs && (
        <div className="mt-4 border-b border-line/10">
          <HistoryFilterTabs
            filter={activeFilter}
            onFilterChange={setActiveFilter}
            layoutId="inline-history-filter-indicator"
          />
        </div>
      )}

      {/* Daftar Riwayat Transaksi */}
      <div className={hideSummary && hideInlineTabs ? 'mt-1.5' : 'mt-3.5'}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeFilter}
            initial={{opacity: 0, y: 4}}
            animate={{opacity: 1, y: 0, transition: {duration: 0.14, ease: [0.22, 1, 0.36, 1]}}}
            exit={{opacity: 0, y: -3, transition: {duration: 0.07, ease: 'easeIn'}}}
          >
            {filteredTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl bg-accent/[0.07] px-4 py-12 text-center">
                <IoTimeOutline
                  className="mb-2 h-7 w-7 text-ink-subtle"
                  aria-hidden="true"
                />
                <p className="text-xs font-medium text-ink-muted">
                  Belum ada riwayat transaksi
                  {activeFilter !== 'semua' ? ` ${activeFilter}` : ''}.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {filteredTransactions.map((trx) => {
                  const meta =
                    trx.type === 'masuk'
                      ? {
                          label: 'Masuk',
                          badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                          qtyClass: 'text-emerald-700 dark:text-emerald-300',
                          qtyPrefix: '+',
                          Icon: IoArrowDown,
                        }
                      : trx.type === 'keluar'
                        ? {
                            label: 'Keluar',
                            badgeClass: 'bg-accent/15 text-accent-soft',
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
                  const canCancel =
                    onCancelTransaction &&
                    (trx.type === 'masuk' || trx.type === 'keluar');
                  const canReverse =
                    onReverseTransaction && trx.type === 'batal';

                  return (
                    <li
                      key={trx.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-accent/[0.07] px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-none ${meta.badgeClass}`}
                          >
                            <TypeIcon
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{meta.label}</span>
                          </span>
                          <span className="truncate text-[11px] font-medium text-ink-muted">
                            {trx.refCode}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-ink">
                          {trx.note}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-subtle">
                          {formatTransactionDate(trx.date)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`text-sm font-bold tabular-nums ${meta.qtyClass}`}
                        >
                          {meta.qtyPrefix}
                          {trx.qty} pcs
                        </span>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={disableActions}
                            onClick={() => {
                              if (!disableActions) {
                                onCancelTransaction(trx.id);
                              }
                            }}
                            aria-label="Batalkan transaksi"
                            title={
                              disableActions
                                ? 'Hanya dapat diubah melalui menu Riwayat'
                                : 'Batalkan transaksi'
                            }
                            className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted"
                          >
                            <IoTrashOutline
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                        {canReverse && (
                          <>
                            <button
                              type="button"
                              disabled={disableActions}
                              onClick={() => {
                                if (!disableActions) {
                                  onReverseTransaction(trx.id);
                                }
                              }}
                              aria-label="Kembalikan transaksi"
                              title={
                                disableActions
                                  ? 'Hanya dapat diubah melalui menu Riwayat'
                                  : 'Kembalikan transaksi'
                              }
                              className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-accent/15 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted"
                            >
                              <IoArrowUndoOutline
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                            {onDeleteTransaction && (
                              <button
                                type="button"
                                disabled={disableActions}
                                onClick={() => {
                                  if (!disableActions) {
                                    onDeleteTransaction(trx.id);
                                  }
                                }}
                                aria-label="Hapus riwayat transaksi"
                                title={
                                  disableActions
                                    ? 'Hanya dapat diubah melalui menu Riwayat'
                                    : 'Hapus permanen'
                                }
                                className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500 dark:hover:text-rose-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-ink-muted"
                              >
                                <IoTrashOutline
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>
                            )}
                          </>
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
    </div>
  );
}
