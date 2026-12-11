import {useEffect, useState} from 'react';
import {
  IoAdd,
  IoArrowBack,
  IoCheckmark,
  IoClose,
  IoColorPaletteOutline,
  IoContrastOutline,
  IoRefreshOutline,
} from 'react-icons/io5';
import {
  ACCENT_THEME_OPTIONS,
  DEFAULT_CUSTOM_ACCENT_HEX,
  DEFAULT_CUSTOM_ACCENT_PRESETS,
  DEFAULT_THEME_SETTINGS,
  SURFACE_THEME_OPTIONS,
  getSystemPrefersDark,
  resolveEffectiveAccentTokens,
  resolveEffectiveSurfacePalette,
  type ThemeSettings,
} from '../data/masterDataStore.ts';
import {
  deriveCustomAccentTokens,
  hexToHsl,
  hslToHex,
  normalizeHex,
} from '../utils/themeColors.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsThemesSectionProps {
  themeSettings: ThemeSettings;
  onSaveThemeSettings: (next: ThemeSettings) => void;
  onBack: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const EXTRA_QUICK_SWATCHES = [
  '#06b6d4',
  '#14b8a6',
  '#22c55e',
  '#84cc16',
  '#eab308',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#d946ef',
  '#a855f7',
  '#3b82f6',
  '#0ea5e9',
];

export default function SettingsThemesSection({
  themeSettings,
  onSaveThemeSettings,
  onBack,
  onNotify,
}: SettingsThemesSectionProps) {
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);
  const customHex = normalizeHex(themeSettings.customAccentHex ?? '') ?? DEFAULT_CUSTOM_ACCENT_HEX;
  const [hexDraft, setHexDraft] = useState(customHex.toUpperCase());

  useEffect(() => {
    setHexDraft(customHex.toUpperCase());
  }, [customHex]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    setSystemPrefersDark(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const effectiveSurface = resolveEffectiveSurfacePalette(
    themeSettings.surface,
    systemPrefersDark,
  );
  const activeAccent = resolveEffectiveAccentTokens(themeSettings);
  const activeSurfaceMeta =
    SURFACE_THEME_OPTIONS.find((s) => s.id === themeSettings.surface) ??
    SURFACE_THEME_OPTIONS[0];
  const surfaceStatusLabel =
    themeSettings.surface === 'system'
      ? `Ikuti Sistem (${systemPrefersDark ? 'Gelap' : 'Terang'})`
      : activeSurfaceMeta.label;

  const hsl = hexToHsl(customHex);
  const savedCustomPresets =
    themeSettings.customAccentPresets && themeSettings.customAccentPresets.length > 0
      ? themeSettings.customAccentPresets
      : DEFAULT_CUSTOM_ACCENT_PRESETS;
  const customDerived = deriveCustomAccentTokens(customHex);

  const applyCustomHex = (nextHex: string) => {
    const normalized = normalizeHex(nextHex);
    if (!normalized) return;
    onSaveThemeSettings({
      ...themeSettings,
      accent: 'custom',
      customAccentHex: normalized,
      customAccentPresets: savedCustomPresets,
    });
  };

  const handleSaveCustomSwatch = () => {
    const exists = savedCustomPresets.some(
      (hex) => hex.toLowerCase() === customHex.toLowerCase(),
    );
    if (exists) {
      onNotify(`Warna ${customHex.toUpperCase()} sudah ada di palet`, 'info');
      return;
    }
    const nextPresets = [customHex, ...savedCustomPresets].slice(0, 8);
    onSaveThemeSettings({
      ...themeSettings,
      accent: 'custom',
      customAccentHex: customHex,
      customAccentPresets: nextPresets,
    });
    onNotify(`Warna kustom ${customHex.toUpperCase()} disimpan`, 'success');
  };

  const handleRemoveCustomSwatch = (hexToRemove: string) => {
    if (savedCustomPresets.length <= 1) return;
    const nextPresets = savedCustomPresets.filter(
      (hex) => hex.toLowerCase() !== hexToRemove.toLowerCase(),
    );
    onSaveThemeSettings({
      ...themeSettings,
      customAccentPresets: nextPresets,
    });
  };

  const handleResetThemes = () => {
    onSaveThemeSettings(DEFAULT_THEME_SETTINGS);
    onNotify('Tema dikembalikan ke Gelap Pekat · Cyan E·POS', 'info');
  };

  return (
    <div className="space-y-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent/10 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <IoArrowBack className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kembali</span>
        </button>

        <button
          type="button"
          onClick={handleResetThemes}
          className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-surface/85 px-3 text-xs font-semibold text-ink-3 transition-colors hover:border-line/30 hover:text-ink"
        >
          <IoRefreshOutline className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
          <IoColorPaletteOutline className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink">Themes</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pilih mode tampilan, ikuti sistem perangkat, dan atur warna aksen kustom.
          </p>
        </div>
      </div>

      {/* Live Mini Preview */}
      <div className="rounded-2xl border border-line/15 bg-surface/90 p-4">
        <span className="mb-2.5 block text-xs font-medium text-ink-3">
          Pratinjau Tema Aktif
        </span>
        <div className="rounded-xl border border-line/10 bg-canvas p-3">
          <div className="flex items-center justify-between gap-3 border-b border-line/10 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-accent" />
              <span className="text-xs font-extrabold tracking-tight text-ink">
                E·POS
              </span>
            </div>
            <span className="truncate text-[11px] font-semibold text-accent">
              {surfaceStatusLabel} · {activeAccent.label}
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg bg-accent/[0.08] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">
                Pocari Sweat 500ml
              </p>
              <p className="text-[11px] tabular-nums text-ink-muted">
                Stok 24 pcs · Minuman
              </p>
            </div>
            <span className="shrink-0 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-on-accent">
              Rp 12.500
            </span>
          </div>
        </div>
      </div>

      {/* Mode Tampilan (Surface Theme) */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/90 p-4">
        <div>
          <h2 className="text-sm font-bold text-ink">Mode Tampilan</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pilih manual atau ikuti pengaturan tema terang/gelap sistem perangkat.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Pilih mode tampilan"
          className="grid grid-cols-2 gap-2.5"
        >
          {SURFACE_THEME_OPTIONS.map((opt) => {
            const isSelected = themeSettings.surface === opt.id;
            const previewPalette = resolveEffectiveSurfacePalette(
              opt.id,
              systemPrefersDark,
            );

            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  onSaveThemeSettings({
                    ...themeSettings,
                    surface: opt.id,
                  });
                  onNotify(
                    opt.id === 'system'
                      ? `Mode tampilan: Ikuti Sistem (${systemPrefersDark ? 'Gelap' : 'Terang'})`
                      : `Mode tampilan: ${opt.label}`,
                    'info',
                  );
                }}
                className={`flex cursor-pointer flex-col rounded-xl border p-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isSelected
                    ? 'border-accent bg-accent/[0.1]'
                    : 'border-line/15 bg-canvas/60 hover:border-line/30'
                }`}
              >
                {opt.id === 'system' ? (
                  <div className="relative mb-2.5 flex h-12 w-full overflow-hidden rounded-lg border border-line/20">
                    <div className="flex w-1/2 items-center justify-center bg-[#000000]">
                      <span className="h-3.5 w-5 rounded border border-white/15 bg-[#06080b]" />
                    </div>
                    <div className="flex w-1/2 items-center justify-center bg-[#f3f6fa]">
                      <span className="h-3.5 w-5 rounded border border-slate-900/15 bg-white" />
                    </div>
                    <span className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line/20 bg-surface text-accent shadow-sm">
                      <IoContrastOutline className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </div>
                ) : (
                  <div
                    className="mb-2.5 flex h-12 w-full items-center justify-between rounded-lg border px-2.5"
                    style={{
                      backgroundColor: previewPalette.canvas,
                      borderColor: previewPalette.isDark
                        ? 'rgba(255,255,255,0.14)'
                        : 'rgba(15,23,42,0.12)',
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-5 w-7 rounded border"
                        style={{
                          backgroundColor: previewPalette.surface,
                          borderColor: previewPalette.isDark
                            ? 'rgba(255,255,255,0.12)'
                            : 'rgba(15,23,42,0.1)',
                        }}
                      />
                      <div className="space-y-1">
                        <span
                          className="block h-1.5 w-8 rounded-full"
                          style={{backgroundColor: previewPalette.ink}}
                        />
                        <span
                          className="block h-1 w-5 rounded-full opacity-55"
                          style={{backgroundColor: previewPalette.inkMuted}}
                        />
                      </div>
                    </div>
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{backgroundColor: activeAccent.hex}}
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-bold text-ink">
                    {opt.label}
                  </span>
                  {isSelected && (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
                      <IoCheckmark className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                  {opt.id === 'system'
                    ? `Saat ini mengikuti mode ${effectiveSurface.isDark ? 'Gelap' : 'Terang'} perangkat.`
                    : opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Warna Aksen & Custom Color Pickers */}
      <div className="space-y-4 rounded-2xl border border-line/15 bg-surface/90 p-4">
        <div>
          <h2 className="text-sm font-bold text-ink">Warna Aksen</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pilih preset warna atau gunakan color picker di bawah untuk warna kustom sendiri.
          </p>
        </div>

        {/* Preset Swatches */}
        <div
          role="radiogroup"
          aria-label="Pilih warna aksen"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
        >
          {ACCENT_THEME_OPTIONS.map((opt) => {
            const isSelected = themeSettings.accent === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  onSaveThemeSettings({
                    ...themeSettings,
                    accent: opt.id,
                  });
                  onNotify(`Warna aksen: ${opt.label}`, 'info');
                }}
                className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isSelected
                    ? 'border-accent bg-accent/[0.1]'
                    : 'border-line/15 bg-canvas/60 hover:border-line/30'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line/20 shadow-sm"
                    style={{backgroundColor: opt.hex}}
                  >
                    {isSelected && (
                      <IoCheckmark
                        className="h-3.5 w-3.5"
                        style={{color: opt.onAccentHex}}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="truncate text-xs font-semibold text-ink">
                    {opt.label}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom Color Picker Panel */}
        <div
          className={`space-y-3.5 rounded-xl border p-3.5 transition-colors ${
            themeSettings.accent === 'custom'
              ? 'border-accent/60 bg-accent/[0.06]'
              : 'border-line/10 bg-canvas/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-ink">
                Custom Color Picker
              </h3>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Atur lewat pemilih warna, kode HEX, atau slider spektrum HSL.
              </p>
            </div>
            {themeSettings.accent === 'custom' ? (
              <span className="shrink-0 rounded-md bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                Aktif
              </span>
            ) : (
              <button
                type="button"
                onClick={() => applyCustomHex(customHex)}
                className="shrink-0 cursor-pointer rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent/25"
              >
                Pakai Kustom
              </button>
            )}
          </div>

          {/* 1. Native Color Wheel + Hex Input + Save Swatch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              className="relative flex h-11 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-line/20 shadow-sm"
              style={{backgroundColor: customHex}}
              title="Buka pemilih warna"
            >
              <input
                type="color"
                aria-label="Pilih warna aksen kustom"
                value={customHex}
                onChange={(e) => applyCustomHex(e.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
              <span
                className="pointer-events-none text-[10px] font-bold uppercase"
                style={{color: customDerived.onAccentHex}}
              >
                Pick
              </span>
            </label>

            <div className="min-w-[120px] flex-1">
              <label htmlFor="custom-accent-hex" className="sr-only">
                Kode Hex Warna Aksen
              </label>
              <input
                id="custom-accent-hex"
                type="text"
                maxLength={7}
                value={hexDraft}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setHexDraft(val);
                  const normalized = normalizeHex(val);
                  if (normalized) {
                    applyCustomHex(normalized);
                  }
                }}
                onBlur={() => {
                  const normalized = normalizeHex(hexDraft);
                  setHexDraft((normalized ?? customHex).toUpperCase());
                }}
                placeholder="#0EA5E9"
                className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3 font-mono text-xs font-semibold uppercase tracking-wider text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveCustomSwatch}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-accent/45 bg-accent/15 px-3 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
            >
              <IoAdd className="h-4 w-4" aria-hidden="true" />
              <span>Simpan</span>
            </button>
          </div>

          {/* 2. HSL Spectrum Sliders */}
          <div className="space-y-2.5 pt-1">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-ink-3">Hue (Spektrum)</span>
                <span className="font-mono tabular-nums text-ink-muted">
                  {hsl.h}°
                </span>
              </div>
              <input
                type="range"
                aria-label="Hue warna aksen"
                min={0}
                max={359}
                value={hsl.h}
                onChange={(e) =>
                  applyCustomHex(
                    hslToHex(Number(e.target.value), Math.max(hsl.s, 45), hsl.l),
                  )
                }
                className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
                style={{
                  background:
                    'linear-gradient(to right, #ef4444, #f59e0b, #84cc16, #10b981, #06b6d4, #3b82f6, #8b5cf6, #ec4899, #ef4444)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink-3">Saturasi</span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    {hsl.s}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Saturasi warna aksen"
                  min={15}
                  max={100}
                  value={hsl.s}
                  onChange={(e) =>
                    applyCustomHex(
                      hslToHex(hsl.h, Number(e.target.value), hsl.l),
                    )
                  }
                  className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${hslToHex(hsl.h, 15, hsl.l)}, ${hslToHex(hsl.h, 100, hsl.l)})`,
                  }}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-ink-3">Kecerahan</span>
                  <span className="font-mono tabular-nums text-ink-muted">
                    {hsl.l}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Kecerahan warna aksen"
                  min={25}
                  max={82}
                  value={Math.max(25, Math.min(82, hsl.l))}
                  onChange={(e) =>
                    applyCustomHex(
                      hslToHex(hsl.h, hsl.s, Number(e.target.value)),
                    )
                  }
                  className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
                  style={{
                    background: `linear-gradient(to right, ${hslToHex(hsl.h, hsl.s, 25)}, ${hslToHex(hsl.h, hsl.s, 52)}, ${hslToHex(hsl.h, hsl.s, 82)})`,
                  }}
                />
              </div>
            </div>
          </div>

          {/* 3. Saved Custom Palette Swatches */}
          <div className="space-y-1.5 border-t border-line/10 pt-2.5">
            <span className="block text-[11px] font-medium text-ink-3">
              Palet Kustom Tersimpan
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {savedCustomPresets.map((swatchHex) => {
                const isActive =
                  themeSettings.accent === 'custom' &&
                  swatchHex.toLowerCase() === customHex.toLowerCase();
                const tokens = deriveCustomAccentTokens(swatchHex);
                return (
                  <div key={swatchHex} className="group relative">
                    <button
                      type="button"
                      onClick={() => applyCustomHex(swatchHex)}
                      aria-label={`Pilih warna ${swatchHex.toUpperCase()}`}
                      title={swatchHex.toUpperCase()}
                      className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 transition-transform active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isActive
                          ? 'scale-105 border-ink ring-2 ring-accent/40'
                          : 'border-line/20 hover:scale-105'
                      }`}
                      style={{backgroundColor: swatchHex}}
                    >
                      {isActive && (
                        <IoCheckmark
                          className="h-4 w-4"
                          style={{color: tokens.onAccentHex}}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                    {savedCustomPresets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomSwatch(swatchHex)}
                        aria-label={`Hapus swatch ${swatchHex.toUpperCase()}`}
                        className="absolute -right-1 -top-1 hidden h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-line/20 bg-surface text-ink-muted shadow group-hover:flex hover:text-rose-500"
                      >
                        <IoClose className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Quick Extra Swatches */}
          <div className="space-y-1.5 border-t border-line/10 pt-2.5">
            <span className="block text-[11px] font-medium text-ink-3">
              Pilihan Warna Cepat
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {EXTRA_QUICK_SWATCHES.map((hex) => {
                const isActive =
                  themeSettings.accent === 'custom' &&
                  hex.toLowerCase() === customHex.toLowerCase();
                const tokens = deriveCustomAccentTokens(hex);
                return (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => applyCustomHex(hex)}
                    aria-label={`Pilih warna cepat ${hex.toUpperCase()}`}
                    title={hex.toUpperCase()}
                    className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition-transform active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive
                        ? 'scale-105 border-ink ring-2 ring-accent/40'
                        : 'border-line/15 hover:scale-105'
                    }`}
                    style={{backgroundColor: hex}}
                  >
                    {isActive && (
                      <IoCheckmark
                        className="h-3.5 w-3.5"
                        style={{color: tokens.onAccentHex}}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
