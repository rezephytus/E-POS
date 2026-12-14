import {useEffect, useRef, useState} from 'react';
import {
  IoCheckmark,
  IoChevronDown,
  IoGlobeOutline,
} from 'react-icons/io5';
import {
  useAppLanguage,
  type AppLanguage,
} from '../utils/appLanguage.ts';

interface LanguageSwitchButtonProps {
  onLanguageChanged?: (next: AppLanguage) => void;
}

const LANGUAGE_OPTIONS: ReadonlyArray<{
  id: AppLanguage;
  code: string;
  label: string;
}> = [
  {id: 'id', code: 'ID', label: 'Bahasa Indonesia'},
  {id: 'en', code: 'EN', label: 'English'},
];

export default function LanguageSwitchButton({
  onLanguageChanged,
}: LanguageSwitchButtonProps) {
  const [lang, setLang] = useAppLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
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

  const handleSelect = (next: AppLanguage) => {
    setOpen(false);
    if (next === lang) return;
    setLang(next);
    onLanguageChanged?.(next);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={
          lang === 'en' ? 'Change system language' : 'Ubah bahasa sistem'
        }
        title={
          lang === 'en' ? 'System Language (EN)' : 'Bahasa Sistem (ID)'
        }
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-surface/65 px-2 text-[11px] font-bold tracking-wide text-ink-2 backdrop-blur-[10px] transition-colors hover:border-accent/50 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <IoGlobeOutline className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
        <span>{lang.toUpperCase()}</span>
        <IoChevronDown
          className={`h-3 w-3 shrink-0 text-ink-muted transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={lang === 'en' ? 'System Language' : 'Bahasa Sistem'}
          className="absolute right-0 top-full z-[70] mt-1.5 w-44 overflow-hidden rounded-xl border border-line/15 bg-surface/95 p-1 shadow-xl backdrop-blur-[14px]"
        >
          <p className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-ink-muted uppercase">
            {lang === 'en' ? 'System Language' : 'Bahasa Sistem'}
          </p>
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = lang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => handleSelect(opt.id)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-accent/15 text-accent'
                    : 'text-ink-2 hover:bg-line/[0.06] hover:text-ink'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                <span className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-bold opacity-75">
                    {opt.code}
                  </span>
                  {active && (
                    <IoCheckmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
