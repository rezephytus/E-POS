import {AnimatePresence, motion} from 'motion/react';
import {useId} from 'react';

interface LightningLoaderProps {
  open: boolean;
  coverViewport?: boolean;
  zIndexClass?: string;
}

const LIGHTNING_PATH =
  'M315.27 33 96 304h128l-31.51 173.23a2.36 2.36 0 0 0 2.33 2.77h0a2.36 2.36 0 0 0 1.89-.95L416 208H288l31.66-173.25a2.45 2.45 0 0 0-2.44-2.75h0a2.42 2.42 0 0 0-1.95 1z';

const LOADER_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

export default function LightningLoader({
  open,
  coverViewport = false,
  zIndexClass,
}: LightningLoaderProps) {
  const clipId = useId();
  const resolvedZIndex = zIndexClass ?? (coverViewport ? 'z-[90]' : 'z-[55]');
  const boundsClass = coverViewport
    ? 'inset-0'
    : 'inset-x-0 top-[calc(52px+env(safe-area-inset-top))] bottom-[calc(3.5rem+max(0px,calc(env(safe-area-inset-bottom)-14px)))]';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="epos-lightning-loader"
          role="status"
          aria-live="polite"
          aria-label="Memuat data"
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={LOADER_TRANSITION}
          className={`fixed ${boundsClass} ${resolvedZIndex} flex items-center justify-center bg-canvas/55 backdrop-blur-[10px] backdrop-saturate-150`}
        >
          <motion.div
            initial={{opacity: 0, scale: 0.9}}
            animate={{opacity: 1, scale: 1}}
            exit={{opacity: 0, scale: 0.93}}
            transition={LOADER_TRANSITION}
            className="relative flex flex-col items-center justify-center gap-3.5"
          >
            {/* Ambient energy rings */}
            <div className="relative flex h-24 w-24 items-center justify-center">
              <motion.span
                aria-hidden="true"
                initial={{scale: 0.82, opacity: 0.5}}
                animate={{
                  scale: [0.84, 1.24, 0.84],
                  opacity: [0.5, 0.12, 0.5],
                }}
                transition={{
                  duration: 0.95,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute inset-0 rounded-full border border-accent/35 bg-accent/5"
              />
              <motion.span
                aria-hidden="true"
                initial={{scale: 0.92, opacity: 0.35}}
                animate={{
                  scale: [0.96, 1.42, 0.96],
                  opacity: [0.35, 0, 0.35],
                }}
                transition={{
                  duration: 0.95,
                  delay: 0.24,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="absolute inset-0 rounded-full border border-accent/20"
              />

              {/* Lightning Logo SVG (exact IoFlash geometry) with animated electric charge */}
              <motion.div
                initial={{scale: 0.92}}
                animate={{scale: [0.97, 1.04, 0.98]}}
                transition={{
                  duration: 0.85,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-accent/25 bg-surface/68 backdrop-blur-[10px] shadow-[0_0_28px_color-mix(in_oklab,var(--epos-accent)_28%,transparent)]"
              >
                <svg
                  viewBox="0 0 512 512"
                  className="h-10 w-10 text-accent"
                  aria-hidden="true"
                >
                  <defs>
                    <clipPath id={clipId}>
                      <motion.rect
                        x="0"
                        width="512"
                        initial={{y: 512, height: 0}}
                        animate={{
                          y: [512, 0, 0],
                          height: [0, 512, 512],
                        }}
                        transition={{
                          duration: 0.62,
                          times: [0, 0.6, 1],
                          repeat: Infinity,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                    </clipPath>
                  </defs>

                  {/* Base translucent lightning silhouette */}
                  <path
                    d={LIGHTNING_PATH}
                    fill="currentColor"
                    opacity={0.28}
                  />

                  {/* Charged glowing lightning fill */}
                  <motion.path
                    d={LIGHTNING_PATH}
                    fill="currentColor"
                    clipPath={`url(#${clipId})`}
                    animate={{opacity: [0.88, 1, 0.88]}}
                    transition={{
                      duration: 0.62,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                </svg>
              </motion.div>
            </div>

            {/* Brand Wordmark matching TopHeader */}
            <div className="inline-flex items-center gap-1.5 text-sm font-black tracking-tight leading-none text-ink/90">
              <span>E</span>
              <span
                aria-hidden="true"
                className="inline-block h-[0.2rem] w-[0.2rem] shrink-0 rounded-full bg-ink/90"
              />
              <span>POS</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
