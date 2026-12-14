import {AnimatePresence, motion} from 'motion/react';
import {useState} from 'react';
import {
  IoChevronForward,
  IoClose,
  IoCloudOfflineOutline,
  IoDownloadOutline,
  IoPhonePortraitOutline,
  IoShareOutline,
} from 'react-icons/io5';
import {useOnlineStatus, usePWAInstall} from '../hooks/usePWAInstall.ts';
import {useHardwareBack} from '../utils/hardwareBack.ts';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({variant = 'compact'}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useHardwareBack(guideOpen, () => setGuideOpen(false), 30);

  if (isInstalled) {
    return null;
  }

  const handleAction = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setGuideOpen(true);
  };

  if (variant === 'compact') {
    if (!isInstallable && !isIOS) {
      return null;
    }

    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/15 px-3 text-xs font-semibold whitespace-nowrap text-accent backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:bg-accent/25 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoDownloadOutline className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </button>

        <PWAInstallGuideModal
          open={guideOpen}
          isIOS={isIOS}
          onClose={() => setGuideOpen(false)}
        />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/65 p-3.5 text-left backdrop-blur-[10px] backdrop-saturate-150 transition-colors hover:border-accent/50 hover:bg-accent/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent transition-colors group-hover:bg-accent/20">
          <IoPhonePortraitOutline className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-bold text-ink">
              Install Aplikasi
            </span>
            <span className="shrink-0 rounded-md border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
              HP & Web
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {isInstallable
              ? 'Pasang E•POS di perangkat agar bisa dibuka full-screen dan offline.'
              : isIOS
                ? 'Tambahkan E•POS ke Layar Utama iPhone / iPad.'
                : 'Cara memasang E•POS di layar utama HP atau desktop.'}
          </p>
        </div>

        <IoChevronForward
          className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
          aria-hidden="true"
        />
      </button>

      <PWAInstallGuideModal
        open={guideOpen}
        isIOS={isIOS}
        onClose={() => setGuideOpen(false)}
      />
    </>
  );
}

function PWAInstallGuideModal({
  open,
  isIOS,
  onClose,
}: {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pwa-install-guide-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.16}}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[80] flex items-center justify-center overscroll-none bg-black/35 p-4 backdrop-blur-[10px] dark:bg-black/50"
        >
          <motion.div
            initial={{opacity: 0, scale: 0.96, y: 8}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.96, y: 8}}
            transition={{duration: 0.18, ease: [0.16, 1, 0.3, 1]}}
            className="w-full max-w-md rounded-2xl border border-line/15 bg-surface/85 p-5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_24px_56px_rgba(0,0,0,0.28)] dark:shadow-[0_24px_56px_rgba(0,0,0,0.92)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line/10 pb-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
                  <IoPhonePortraitOutline
                    className="h-5 w-5"
                    aria-hidden="true"
                  />
                </div>
                <h2
                  id="pwa-install-guide-title"
                  className="truncate text-base font-bold text-ink"
                >
                  {isIOS ? 'Install di iPhone / iPad' : 'Install E•POS'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panduan install"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
              >
                <IoClose className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-xs leading-relaxed text-ink-2">
                <li className="flex items-start gap-2.5 rounded-xl border border-line/10 bg-canvas/45 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-accent">
                    1
                  </span>
                  <span>
                    Ketuk ikon{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-ink">
                      <IoShareOutline
                        className="h-3.5 w-3.5 text-accent"
                        aria-hidden="true"
                      />
                      Bagikan (Share)
                    </span>{' '}
                    pada bar Safari di bawah layar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-line/10 bg-canvas/45 p-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-accent">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih{' '}
                    <strong className="text-ink">
                      Tambahkan ke Layar Utama (Add to Home Screen)
                    </strong>
                    , kemudian tekan <strong className="text-ink">Tambah</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-xs leading-relaxed text-ink-2">
                <div className="rounded-xl border border-line/10 bg-canvas/45 p-3">
                  <p className="font-bold text-ink">Android (Chrome / Edge)</p>
                  <p className="mt-1">
                    Ketuk menu titik tiga di kanan atas browser, lalu pilih{' '}
                    <strong className="text-ink">
                      Tambahkan ke layar utama / Install aplikasi
                    </strong>
                    .
                  </p>
                </div>
                <div className="rounded-xl border border-line/10 bg-canvas/45 p-3">
                  <p className="font-bold text-ink">
                    Laptop / Desktop (Chrome / Edge)
                  </p>
                  <p className="mt-1">
                    Klik ikon <strong className="text-ink">Install</strong> di
                    sebelah kanan address bar browser untuk membuka E•POS
                    sebagai aplikasi terpisah.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-4 min-h-[42px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
            >
              Mengerti
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4"
    >
      <div className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/90 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-[10px] shadow-lg">
        <IoCloudOfflineOutline
          className="h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <span>Mode Offline — Data tersimpan tetap dapat digunakan.</span>
      </div>
    </div>
  );
}
