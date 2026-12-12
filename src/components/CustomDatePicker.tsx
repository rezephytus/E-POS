import {AnimatePresence, motion} from 'motion/react';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  IoCalendarOutline,
  IoChevronBack,
  IoChevronDown,
  IoChevronForward,
} from 'react-icons/io5';
import {useHardwareBack} from '../utils/hardwareBack.ts';

interface CustomDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD
  onChange: (nextValue: string) => void;
  labelId?: string;
  ariaLabel?: string;
  align?: 'left' | 'right';
  compact?: boolean;
  zIndexClass?: string;
}

const MONTH_NAMES_ID = [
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

const WEEKDAY_LABELS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function parseYmd(value: string): {year: number; month: number; day: number} {
  const [y, m, d] = value.split('-').map(Number);
  const now = new Date();
  if (!y || !m || !d) {
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
  }
  return {year: y, month: m - 1, day: d};
}

function toYmd(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatDisplayDate(value: string): string {
  const {year, month, day} = parseYmd(value);
  const date = new Date(year, month, day);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return value;
  }
}

interface CalendarCell {
  year: number;
  month: number;
  day: number;
  ymd: string;
  isCurrentMonth: boolean;
}

function formatCompactDisplayDate(value: string): string {
  const {year, month, day} = parseYmd(value);
  const date = new Date(year, month, day);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return value;
  }
}

export default function CustomDatePicker({
  id,
  value,
  onChange,
  labelId,
  ariaLabel = 'Pilih tanggal',
  align = 'left',
  compact = false,
  zIndexClass = 'z-40',
}: CustomDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useHardwareBack(open, () => setOpen(false), 30);

  const selected = useMemo(() => parseYmd(value), [value]);
  const [viewYear, setViewYear] = useState(selected.year);
  const [viewMonth, setViewMonth] = useState(selected.month);

  useEffect(() => {
    if (open) {
      setViewYear(selected.year);
      setViewMonth(selected.month);
    }
  }, [open, selected.year, selected.month]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const todayYmd = useMemo(() => {
    const now = new Date();
    return toYmd(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const calendarCells = useMemo<CalendarCell[]>(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;

    const cells: CalendarCell[] = [];

    for (let i = firstDayWeekday - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      cells.push({
        year: prevYear,
        month: prevMonth,
        day,
        ymd: toYmd(prevYear, prevMonth, day),
        isCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInCurrentMonth; day++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day,
        ymd: toYmd(viewYear, viewMonth, day),
        isCurrentMonth: true,
      });
    }

    const totalSlots = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalSlots) {
      cells.push({
        year: nextYear,
        month: nextMonth,
        day: nextDay,
        ymd: toYmd(nextYear, nextMonth, nextDay),
        isCurrentMonth: false,
      });
      nextDay += 1;
    }

    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectToday = () => {
    onChange(todayYmd);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={labelId}
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex h-11 w-full cursor-pointer items-center justify-between gap-2 border px-3.5 text-sm transition-colors focus:outline-none ${
          open
            ? 'z-[51] rounded-t-xl rounded-b-none border-x border-t border-accent border-b-0 bg-surface-elevated/65 text-ink backdrop-blur-[10px] backdrop-saturate-150'
            : 'rounded-xl border-line/15 bg-surface/65 text-ink backdrop-blur-[10px] hover:border-line/25'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <IoCalendarOutline
            className="h-4 w-4 shrink-0 text-accent"
            aria-hidden="true"
          />
          <span className="truncate text-xs sm:text-sm font-medium capitalize">
            {compact ? formatCompactDisplayDate(value) : formatDisplayDate(value)}
          </span>
        </span>
        <IoChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-accent' : 'text-ink-muted'
          }`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="custom-calendar-popover"
            role="dialog"
            aria-label={ariaLabel}
            initial={{opacity: 0, y: -4}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -4}}
            transition={{duration: 0.15, ease: [0.16, 1, 0.3, 1]}}
            className={`absolute ${
              align === 'right'
                ? 'right-0 rounded-tl-xl rounded-tr-none rounded-b-xl'
                : 'left-0 rounded-tl-none rounded-tr-xl rounded-b-xl'
            } top-full ${zIndexClass} w-[max(100%,290px)] sm:w-[max(100%,320px)] border border-accent bg-surface-elevated/65 p-3.5 backdrop-blur-[10px] backdrop-saturate-150 shadow-[0_16px_40px_rgba(0,0,0,0.28)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.9)]`}
          >
            {/* Header Bulan & Tahun */}
            <div className="mb-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line/10 bg-canvas/45 text-ink-3 transition-colors hover:border-accent/50 hover:bg-accent/10 hover:text-accent"
              >
                <IoChevronBack className="h-4 w-4" aria-hidden="true" />
              </button>

              <span className="text-sm font-bold text-ink">
                {MONTH_NAMES_ID[viewMonth]} {viewYear}
              </span>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-line/10 bg-canvas/45 text-ink-3 transition-colors hover:border-accent/50 hover:bg-accent/10 hover:text-accent"
              >
                <IoChevronForward className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Nama Hari */}
            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS_ID.map((dayLabel) => (
                <span
                  key={dayLabel}
                  className="py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-subtle"
                >
                  {dayLabel}
                </span>
              ))}
            </div>

            {/* Grid Tanggal */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const isSelected = cell.ymd === value;
                const isToday = cell.ymd === todayYmd;

                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    onClick={() => {
                      onChange(cell.ymd);
                      setOpen(false);
                    }}
                    aria-label={formatDisplayDate(cell.ymd)}
                    aria-pressed={isSelected}
                    className={`flex h-9 w-full cursor-pointer items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isSelected
                        ? 'bg-accent font-bold text-on-accent shadow-[0_0_12px_color-mix(in_oklab,var(--epos-accent)_40%,transparent)]'
                        : isToday
                          ? 'border border-accent/60 bg-accent/10 text-accent hover:bg-accent/20'
                          : cell.isCurrentMonth
                            ? 'text-ink-2 hover:bg-accent/15 hover:text-ink'
                            : 'text-ink-subtle/60 hover:bg-line/[0.05] hover:text-ink-muted'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            {/* Footer Cepat: Hari Ini */}
            <div className="mt-3 flex items-center justify-between border-t border-line/10 pt-2.5">
              <button
                type="button"
                onClick={handleSelectToday}
                className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 hover:text-accent-hover"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition-colors hover:bg-line/[0.06] hover:text-ink"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
