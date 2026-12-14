import {motion} from 'motion/react';
import type {IconType} from 'react-icons';
import {
  IoBarChart,
  IoBarChartOutline,
  IoCube,
  IoCubeOutline,
  IoGrid,
  IoGridOutline,
  IoHome,
  IoHomeOutline,
  IoLayers,
  IoLayersOutline,
} from 'react-icons/io5';
import {pickLang, useAppLanguage} from '../utils/appLanguage.ts';

export type NavTabId =
  | 'master-data'
  | 'inventory'
  | 'home'
  | 'report'
  | 'settings';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: IconType;
  activeIcon: IconType;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'master-data',
    label: 'Master Data',
    icon: IoLayersOutline,
    activeIcon: IoLayers,
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: IoCubeOutline,
    activeIcon: IoCube,
  },
  {
    id: 'home',
    label: 'Home',
    icon: IoHomeOutline,
    activeIcon: IoHome,
  },
  {
    id: 'report',
    label: 'Report',
    icon: IoBarChartOutline,
    activeIcon: IoBarChart,
  },
  {
    id: 'settings',
    label: 'Lainnya',
    icon: IoGridOutline,
    activeIcon: IoGrid,
  },
];

interface BottomNavbarProps {
  activeTab: NavTabId;
  allowedTabs?: NavTabId[];
  onTabChange: (tab: NavTabId) => void;
}

const GRID_COLS_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

export default function BottomNavbar({
  activeTab,
  allowedTabs,
  onTabChange,
}: BottomNavbarProps) {
  const [lang] = useAppLanguage();
  const visibleItems = allowedTabs
    ? NAV_ITEMS.filter((item) => allowedTabs.includes(item.id))
    : NAV_ITEMS;
  const gridClass = GRID_COLS_CLASS[visibleItems.length] ?? 'grid-cols-5';

  return (
    <nav
      aria-label={pickLang(lang, 'Navigasi utama', 'Main navigation')}
      className="fixed bottom-0 inset-x-0 z-50 border-t border-line/10 bg-canvas/35 backdrop-blur-[10px] backdrop-saturate-150 pb-[max(0px,calc(env(safe-area-inset-bottom)-14px))]"
    >
      <div className={`mx-auto grid h-14 max-w-2xl ${gridClass} items-stretch`}>
        {visibleItems.map((item) => {
          const isActive = activeTab === item.id;
          const Icon = isActive ? item.activeIcon : item.icon;
          const label =
            item.id === 'settings' ? pickLang(lang, 'Lainnya', 'More') : item.label;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 px-1 pt-0.5 transition-colors duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                isActive
                  ? 'text-accent'
                  : 'text-ink-muted hover:text-ink-2'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottom-nav-active-line"
                  transition={{
                    type: 'spring',
                    stiffness: 340,
                    damping: 32,
                    mass: 0.85,
                  }}
                  aria-hidden="true"
                  className="absolute -top-[1px] inset-x-3 sm:inset-x-6 h-[2px] rounded-b-full bg-accent shadow-[0_2px_10px_color-mix(in_oklab,var(--epos-accent)_55%,transparent)]"
                />
              )}
              <Icon className="h-[22px] w-[22px] shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate text-[10px] sm:text-xs font-black leading-none tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
