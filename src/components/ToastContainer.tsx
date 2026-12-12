import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useState} from 'react';
import {
  IoAlertCircle,
  IoArrowDown,
  IoArrowUndoOutline,
  IoArrowUp,
  IoBanOutline,
  IoCartOutline,
  IoCheckmarkCircle,
  IoChevronForward,
  IoClose,
  IoInformationCircle,
} from 'react-icons/io5';
import {useHardwareBack} from '../utils/hardwareBack.ts';

export type ToastTone = 'success' | 'info' | 'error';

export type ToastKind = 'masuk' | 'keluar' | 'batal' | 'reverse' | 'paylater';

export interface ToastDetailItem {
  name: string;
  qty: number;
  subtotal?: number;
}

export interface ToastDetail {
  title: string;
  kind?: ToastKind;
  refCode?: string;
  subtitle?: string;
  totalQty: number;
  totalAmount?: number;
  items: ToastDetailItem[];
}

export interface ToastOptions {
  kind?: ToastKind;
  detail?: ToastDetail;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
  kind?: ToastKind;
  detail?: ToastDetail;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function getToastStyle(tone: ToastTone, kind?: ToastKind) {
  if (kind === 'masuk') {
    return {
      border: 'border-emerald-500/45',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      Icon: IoArrowDown,
    };
  }
  if (kind === 'keluar') {
    return {
      border: 'border-accent/45',
      iconClass: 'text-accent',
      badgeClass: 'bg-accent/15 text-accent',
      Icon: IoArrowUp,
    };
  }
  if (kind === 'batal') {
    return {
      border: 'border-rose-500/45',
      iconClass: 'text-rose-600 dark:text-rose-400',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      Icon: IoBanOutline,
    };
  }
  if (kind === 'reverse') {
    return {
      border: 'border-accent/45',
      iconClass: 'text-accent',
      badgeClass: 'bg-accent/15 text-accent',
      Icon: IoArrowUndoOutline,
    };
  }
  if (kind === 'paylater') {
    return {
      border: 'border-accent/45',
      iconClass: 'text-accent',
      badgeClass: 'bg-accent/15 text-accent',
      Icon: IoCartOutline,
    };
  }

  if (tone === 'success') {
    return {
      border: 'border-emerald-500/40',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      Icon: IoCheckmarkCircle,
    };
  }
  if (tone === 'error') {
    return {
      border: 'border-rose-500/40',
      iconClass: 'text-rose-600 dark:text-rose-400',
      badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      Icon: IoAlertCircle,
    };
  }
  return {
    border: 'border-accent/45',
    iconClass: 'text-accent',
    badgeClass: 'bg-accent/15 text-accent',
    Icon: IoInformationCircle,
  };
}

export default function ToastContainer({
  toasts,
  onDismiss,
}: ToastContainerProps) {
  const [activeDetail, setActiveDetail] = useState<ToastDetail | null>(null);

  useHardwareBack(activeDetail !== null, () => setActiveDetail(null), 30);

  useEffect(() => {
    if (!activeDetail) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveDetail(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDetail]);

  const detailStyle = activeDetail
    ? getToastStyle('info', activeDetail.kind)
    : null;
  const DetailIcon = detailStyle?.Icon ?? IoInformationCircle;

  return (
    <>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 top-[calc(58px+env(safe-area-inset-top))] z-[95] px-4 sm:px-6"
      >
        <div className="mx-auto flex max-w-md flex-col items-stretch gap-2">
          <AnimatePresence initial={false}>
            {toasts.map((toast) => {
              const toneStyle = getToastStyle(toast.tone, toast.kind);
              const Icon = toneStyle.Icon;
              const isClickable = Boolean(toast.detail);

              return (
                <motion.div
                  key={toast.id}
                  layout
                  initial={{opacity: 0, y: -12, scale: 0.96}}
                  animate={{opacity: 1, y: 0, scale: 1}}
                  exit={{opacity: 0, y: -10, scale: 0.96}}
                  transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
                  className={`pointer-events-auto flex items-center justify-between gap-2 rounded-xl border ${toneStyle.border} bg-surface-elevated/72 px-3 py-2.5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_12px_32px_rgba(0,0,0,0.22)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.85)]`}
                >
                  {isClickable ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (toast.detail) {
                          setActiveDetail(toast.detail);
                        }
                        onDismiss(toast.id);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-0.5 py-0.5 text-left transition-opacity hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${toneStyle.iconClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate text-xs font-semibold text-ink leading-snug">
                          {toast.message}
                        </span>
                      </span>
                      <IoChevronForward
                        className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 px-0.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${toneStyle.iconClass}`}
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-ink leading-snug">
                        {toast.message}
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onDismiss(toast.id)}
                    aria-label="Tutup notifikasi"
                    className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-line/[0.08] hover:text-ink"
                  >
                    <IoClose className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* Modal Detail Transaksi dari Klik Toast */}
      <AnimatePresence>
        {activeDetail && (
          <motion.div
            key="toast-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="toast-detail-title"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setActiveDetail(null);
              }
            }}
            className="fixed inset-0 z-[105] flex items-center justify-center overscroll-none bg-black/30 p-4 backdrop-blur-[10px] dark:bg-black/45"
          >
            <motion.div
              initial={{opacity: 0, scale: 0.96, y: 8}}
              animate={{opacity: 1, scale: 1, y: 0}}
              exit={{opacity: 0, scale: 0.96, y: 8}}
              transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
              className="flex max-h-[82vh] w-full max-w-md flex-col rounded-2xl border border-line/15 bg-surface/72 p-4 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)] sm:p-5"
            >
              <div className="flex items-start justify-between gap-3 border-b border-line/10 pb-3.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      detailStyle?.badgeClass ?? 'bg-accent/15 text-accent'
                    }`}
                  >
                    <DetailIcon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="toast-detail-title"
                      className="truncate text-sm font-bold text-ink sm:text-base"
                    >
                      {activeDetail.title}
                    </h2>
                    {(activeDetail.refCode || activeDetail.subtitle) && (
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {[activeDetail.refCode, activeDetail.subtitle]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveDetail(null)}
                  aria-label="Tutup detail transaksi"
                  className="flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
                >
                  <IoClose className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
                <ul className="divide-y divide-line/10">
                  {activeDetail.items.map((item, idx) => (
                    <li
                      key={`${item.name}-${idx}`}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold capitalize text-ink sm:text-sm">
                        {item.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-2.5 text-right">
                        {item.subtotal !== undefined && (
                          <span className="text-xs font-medium tabular-nums text-ink-muted">
                            {formatRupiah(item.subtotal)}
                          </span>
                        )}
                        <span className="min-w-[3.25rem] rounded-md bg-accent/10 px-2 py-0.5 text-center text-xs font-bold tabular-nums text-accent">
                          {item.qty} pcs
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/10 pt-3">
                <span className="text-xs font-medium text-ink-muted">
                  Total ({activeDetail.items.length} produk ·{' '}
                  <span className="font-bold tabular-nums text-ink">
                    {activeDetail.totalQty} pcs
                  </span>
                  )
                </span>
                {activeDetail.totalAmount !== undefined && (
                  <span className="text-sm font-bold tabular-nums text-accent">
                    {formatRupiah(activeDetail.totalAmount)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveDetail(null)}
                className="mt-3.5 min-h-[42px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
              >
                Tutup
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
