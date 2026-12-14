import {useLayoutEffect, useRef, type ReactNode} from 'react';
import {IoFlash} from 'react-icons/io5';
import {PWAInstallButton} from './PWAInstallControl.tsx';

interface TopHeaderProps {
  rightAction?: ReactNode;
  onChildrenHeightChange?: (height: number) => void;
  children?: ReactNode;
}

export default function TopHeader({
  rightAction,
  onChildrenHeightChange,
  children,
}: TopHeaderProps) {
  const childrenRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!onChildrenHeightChange) return;
    const el = childrenRef.current;
    if (!el) {
      onChildrenHeightChange(0);
      return;
    }

    const update = () => {
      onChildrenHeightChange(el.getBoundingClientRect().height);
    };

    update();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children, onChildrenHeightChange]);

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-canvas/35 backdrop-blur-[10px] backdrop-saturate-150 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-[52px] max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href="/"
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
        >
          <IoFlash
            className="h-5 w-5 shrink-0 text-accent"
            aria-hidden="true"
          />
          <span className="inline-flex items-center gap-1 text-lg font-black tracking-tight leading-none">
            <span>E</span>
            <span
              aria-hidden="true"
              className="inline-block h-[0.2rem] w-[0.2rem] shrink-0 rounded-full bg-ink"
            />
            <span>POS</span>
          </span>
        </a>

        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton variant="compact" />
          {rightAction}
        </div>
      </div>
      <div ref={childrenRef}>{children}</div>
    </header>
  );
}
