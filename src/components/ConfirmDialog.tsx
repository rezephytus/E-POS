import {AnimatePresence, motion} from 'motion/react';
import {useEffect} from 'react';
import {IoAlertCircleOutline, IoClose} from 'react-icons/io5';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export default function ConfirmDialog({dialog, onClose}: ConfirmDialogProps) {
  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [dialog, onClose]);

  const isDanger = (dialog?.tone ?? 'danger') === 'danger';

  return (
    <AnimatePresence>
      {dialog && (
        <motion.div
          key="global-confirm-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-message"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          className="fixed inset-0 z-[90] flex items-center justify-center overscroll-none bg-black/35 dark:bg-black/50 p-4 backdrop-blur-[14px]"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            className="w-full max-w-sm rounded-2xl border border-line/15 bg-surface/82 p-5 backdrop-blur-[20px] backdrop-saturate-150 shadow-[0_20px_48px_rgba(0,0,0,0.45)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.9)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isDanger
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-accent/15 text-accent'
                  }`}
                >
                  <IoAlertCircleOutline className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2
                  id="confirm-dialog-title"
                  className="text-base font-bold text-ink"
                >
                  {dialog.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog konfirmasi"
                className="flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
              >
                <IoClose className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p
              id="confirm-dialog-message"
              className="mt-3 text-sm leading-relaxed text-ink-3"
            >
              {dialog.message}
            </p>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] cursor-pointer rounded-xl border border-line/15 px-4 py-2 text-xs font-semibold whitespace-nowrap text-ink-2 transition-colors hover:bg-line/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-line/30"
              >
                {dialog.cancelLabel ?? 'Batal'}
              </button>
              <button
                type="button"
                onClick={() => {
                  dialog.onConfirm();
                  onClose();
                }}
                className={`min-h-[42px] cursor-pointer rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 ${
                  isDanger
                    ? 'bg-rose-500 text-white hover:bg-rose-400 focus-visible:ring-rose-400'
                    : 'bg-accent text-on-accent hover:bg-accent-hover focus-visible:ring-accent'
                }`}
              >
                {dialog.confirmLabel ?? 'Hapus'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
