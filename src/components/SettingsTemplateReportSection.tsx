import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  IoAdd,
  IoCheckmark,
  IoCloudUploadOutline,
  IoDownloadOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoPencilOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import {
  STAFF_ROLE_OPTIONS,
  SYSTEM_TEMPLATE_ID,
  resolveExportFileName,
  type CategoryInheritanceMode,
  type CategoryItem,
  type CategoryReportOverride,
  type LayoutSourceMode,
  type PaperSize,
  type PdfExportSettings,
  type PdfMarginSize,
  type PdfOrientation,
  type ReportColumnField,
  type RoleSignatureConfig,
  type StaffMember,
  type TemplateTableColumn,
  type TemplateTableStyle,
} from '../data/masterDataStore.ts';
import {
  REPORT_COLUMN_FIELD_OPTIONS,
  getColumnFieldLabel,
  inferDefaultAlignForField,
  inferDefaultWidthRatioForField,
  normalizeBrandLogoImage,
  normalizeSignatureImage,
  parseTemplateFile,
} from '../utils/templateParser.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import type {ToastTone} from './ToastContainer.tsx';

type TemplatePeriodSlot = 'mingguan' | 'bulanan';

interface SettingsTemplateReportSectionProps {
  draft: PdfExportSettings;
  setDraft: React.Dispatch<React.SetStateAction<PdfExportSettings>>;
  categories: CategoryItem[];
  staffList: StaffMember[];
  activeStaffMember: StaffMember | null;
  onSavePdfSettings: (next: PdfExportSettings) => void;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const PAPER_LABELS: ReadonlyArray<{id: PaperSize; label: string}> = [
  {id: 'a4', label: 'A4'},
  {id: 'a5', label: 'A5'},
  {id: 'f4', label: 'F4'},
  {id: 'letter', label: 'Letter'},
  {id: 'thermal-80', label: '80mm'},
  {id: 'thermal-58', label: '58mm'},
];

const MARGIN_LABELS: ReadonlyArray<{id: PdfMarginSize; label: string}> = [
  {id: 'narrow', label: 'Sempit'},
  {id: 'normal', label: 'Normal'},
  {id: 'wide', label: 'Lebar'},
];

const TABLE_STYLE_LABELS: ReadonlyArray<{
  id: TemplateTableStyle;
  label: string;
}> = [
  {id: 'striped', label: 'Zebra'},
  {id: 'bordered', label: 'Bergaris'},
  {id: 'minimal', label: 'Minimalis'},
];

function getPaperLabel(size?: PaperSize): string {
  return (
    PAPER_LABELS.find((p) => p.id === size)?.label ??
    (size ? size.toUpperCase() : 'A4')
  );
}

function getMarginLabel(margin?: PdfMarginSize): string {
  return MARGIN_LABELS.find((m) => m.id === margin)?.label ?? 'Normal';
}

function formatUploadedDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function SourceModeToggle({
  value,
  onChange,
  ariaLabel,
  fileLabel = 'Ikut File',
}: {
  value: LayoutSourceMode;
  onChange: (next: LayoutSourceMode) => void;
  ariaLabel: string;
  fileLabel?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center rounded-lg border border-line/15 bg-canvas p-0.5"
    >
      {(['file', 'manual'] as const).map((mode) => {
        const active = value === mode;
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(mode)}
            className={`min-h-[28px] cursor-pointer rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
              active
                ? 'bg-accent text-on-accent'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {mode === 'file' ? fileLabel : 'Manual'}
          </button>
        );
      })}
    </div>
  );
}

export default function SettingsTemplateReportSection({
  draft,
  setDraft,
  categories,
  staffList: _staffList,
  activeStaffMember,
  onSavePdfSettings,
  onRunHeavyTask,
  onRequestConfirm,
  onNotify,
}: SettingsTemplateReportSectionProps) {
  const [activeSlot, setActiveSlot] = useState<TemplatePeriodSlot>('mingguan');
  const [parsingTarget, setParsingTarget] = useState<string | null>(null);
  const [editingColumnIdx, setEditingColumnIdx] = useState<number | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => categories[0]?.id ?? '',
  );
  const [catSlot, setCatSlot] = useState<TemplatePeriodSlot>('mingguan');

  const defaultFileInputRef = useRef<HTMLInputElement>(null);
  const categoryFileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (
      categories.length > 0 &&
      !categories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId(categories[0].id);
    }
  }, [categories, selectedCategoryId]);

  useEffect(() => {
    setEditingColumnIdx(null);
  }, [activeSlot]);

  const persistDraft = (updater: (prev: PdfExportSettings) => PdfExportSettings) => {
    setDraft((prev) => {
      const next = updater(prev);
      onSavePdfSettings(next);
      return next;
    });
  };

  const activeWeeklyTemplate =
    draft.selectedWeeklyTemplateId === SYSTEM_TEMPLATE_ID
      ? null
      : (draft.weeklyTemplates.find(
          (t) => t.id === draft.selectedWeeklyTemplateId,
        ) ?? draft.weeklyTemplate);
  const activeMonthlyTemplate =
    draft.selectedMonthlyTemplateId === SYSTEM_TEMPLATE_ID
      ? null
      : (draft.monthlyTemplates.find(
          (t) => t.id === draft.selectedMonthlyTemplateId,
        ) ?? draft.monthlyTemplate);

  const currentSlotTemplates =
    activeSlot === 'mingguan' ? draft.weeklyTemplates : draft.monthlyTemplates;
  const currentActiveTemplate =
    activeSlot === 'mingguan' ? activeWeeklyTemplate : activeMonthlyTemplate;
  const isUsingSystemTemplate = !currentActiveTemplate;

  const referenceDetectedTemplate = currentActiveTemplate;

  const handleDefaultFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const executeParse = async () => {
      setParsingTarget(`default-${activeSlot}`);
      try {
        const parsed = await parseTemplateFile(file, activeSlot);
        const isWeekly = activeSlot === 'mingguan';
        persistDraft((prev) => {
          const existingList = isWeekly
            ? prev.weeklyTemplates
            : prev.monthlyTemplates;
          const nextList = [...existingList, parsed];
          const shouldAdoptStoreName =
            Boolean(parsed.detectedStoreName) &&
            (!prev.storeName || prev.storeName === 'E·POS');
          return {
            ...prev,
            storeName: shouldAdoptStoreName
              ? parsed.detectedStoreName!
              : prev.storeName,
            ...(isWeekly
              ? {
                  weeklyTemplates: nextList,
                  selectedWeeklyTemplateId: parsed.id,
                  weeklyTemplate: parsed,
                }
              : {
                  monthlyTemplates: nextList,
                  selectedMonthlyTemplateId: parsed.id,
                  monthlyTemplate: parsed,
                }),
          };
        });
        setEditingColumnIdx(null);
        onNotify(
          `Template ${isWeekly ? 'Mingguan' : 'Bulanan'} "${file.name}" terbaca (${parsed.columns.length} kolom, ${getPaperLabel(parsed.detectedPaperSize)})`,
          'success',
        );
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : 'Gagal membaca file template',
          'error',
        );
      } finally {
        setParsingTarget(null);
      }
    };

    if (
      onRunHeavyTask &&
      (file.size >= 20 * 1024 || /\.(xlsx|xls|pdf)$/i.test(file.name))
    ) {
      await onRunHeavyTask(executeParse);
    } else {
      await executeParse();
    }
  };

  const handleUseSystemTemplate = () => {
    const isWeekly = activeSlot === 'mingguan';
    persistDraft((prev) =>
      isWeekly
        ? {
            ...prev,
            selectedWeeklyTemplateId: SYSTEM_TEMPLATE_ID,
            weeklyTemplate: null,
          }
        : {
            ...prev,
            selectedMonthlyTemplateId: SYSTEM_TEMPLATE_ID,
            monthlyTemplate: null,
          },
    );
    setEditingColumnIdx(null);
    onNotify(
      `Menggunakan Template System (${isWeekly ? 'Mingguan' : 'Bulanan'})`,
      'success',
    );
  };

  const handleSelectDefaultVersion = (templateId: string) => {
    const isWeekly = activeSlot === 'mingguan';
    const list = isWeekly ? draft.weeklyTemplates : draft.monthlyTemplates;
    const chosen = list.find((t) => t.id === templateId);
    if (!chosen) return;
    persistDraft((prev) =>
      isWeekly
        ? {...prev, selectedWeeklyTemplateId: chosen.id, weeklyTemplate: chosen}
        : {
            ...prev,
            selectedMonthlyTemplateId: chosen.id,
            monthlyTemplate: chosen,
          },
    );
    setEditingColumnIdx(null);
    onNotify(`Template aktif: "${chosen.fileName}"`, 'info');
  };

  const handleRemoveDefaultVersion = (templateId: string) => {
    const isWeekly = activeSlot === 'mingguan';
    const list = isWeekly ? draft.weeklyTemplates : draft.monthlyTemplates;
    const target = list.find((t) => t.id === templateId);
    if (!target) return;

    onRequestConfirm({
      title: `Hapus Template ${isWeekly ? 'Mingguan' : 'Bulanan'}?`,
      message: `Template "${target.fileName}" akan dihapus.${list.length === 1 ? ' Laporan kembali ke Template System.' : ''}`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        persistDraft((prev) => {
          const prevList = isWeekly
            ? prev.weeklyTemplates
            : prev.monthlyTemplates;
          const nextList = prevList.filter((t) => t.id !== templateId);
          const curSel = isWeekly
            ? prev.selectedWeeklyTemplateId
            : prev.selectedMonthlyTemplateId;
          const nextActive =
            curSel === SYSTEM_TEMPLATE_ID
              ? null
              : curSel === templateId
                ? (nextList[0] ?? null)
                : (nextList.find((t) => t.id === curSel) ?? nextList[0] ?? null);
          return isWeekly
            ? {
                ...prev,
                weeklyTemplates: nextList,
                selectedWeeklyTemplateId: nextActive?.id ?? SYSTEM_TEMPLATE_ID,
                weeklyTemplate: nextActive,
              }
            : {
                ...prev,
                monthlyTemplates: nextList,
                selectedMonthlyTemplateId:
                  nextActive?.id ?? SYSTEM_TEMPLATE_ID,
                monthlyTemplate: nextActive,
              };
        });
        setEditingColumnIdx(null);
        onNotify(`Template "${target.fileName}" dihapus`, 'info');
      },
    });
  };

  const updateActiveTemplateColumns = (
    updater: (cols: TemplateTableColumn[]) => TemplateTableColumn[],
  ) => {
    if (!currentActiveTemplate) return;
    const isWeekly = activeSlot === 'mingguan';
    const nextCols = updater(currentActiveTemplate.columns);
    persistDraft((prev) => {
      const list = isWeekly ? prev.weeklyTemplates : prev.monthlyTemplates;
      const nextList = list.map((tpl) =>
        tpl.id === currentActiveTemplate.id ? {...tpl, columns: nextCols} : tpl,
      );
      const nextActive =
        nextList.find((t) => t.id === currentActiveTemplate.id) ?? null;
      return isWeekly
        ? {...prev, weeklyTemplates: nextList, weeklyTemplate: nextActive}
        : {...prev, monthlyTemplates: nextList, monthlyTemplate: nextActive};
    });
  };

  const handleDownloadSampleCsv = (mode: TemplatePeriodSlot) => {
    const lines =
      mode === 'mingguan'
        ? [
            draft.storeName || 'E·POS',
            'Laporan Penjualan Mingguan',
            'Periode Mingguan',
            'No,Tanggal,Ref,Produk,Qty,Total (Rp)',
            '1,08 Des 2026,Out-261208001,Contoh Produk,2,25000',
          ]
        : [
            draft.storeName || 'E·POS',
            'Laporan Penjualan Bulanan',
            'Rekap Per Produk',
            'No,Produk,Kategori,Transaksi,Terjual (pcs),Pendapatan (Rp)',
            '1,Contoh Produk,Minuman,14,32,480000',
          ];
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `contoh-template-${mode}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(`Contoh template ${mode} (.csv) diunduh`, 'info');
  };

  const selectedCategory =
    categories.find((c) => c.id === selectedCategoryId) ?? null;
  const currentCategoryCfg: CategoryReportOverride = useMemo(() => {
    if (!selectedCategoryId) return {mode: 'default'};
    return draft.categoryConfigs[selectedCategoryId] ?? {mode: 'default'};
  }, [draft.categoryConfigs, selectedCategoryId]);

  const updateSelectedCategoryCfg = (
    updater: (prev: CategoryReportOverride) => CategoryReportOverride,
  ) => {
    if (!selectedCategoryId) return;
    persistDraft((prev) => {
      const existing = prev.categoryConfigs[selectedCategoryId] ?? {
        mode: 'default',
      };
      const nextCfg = updater(existing);
      const nextMap = {...prev.categoryConfigs};
      if (nextCfg.mode === 'default') {
        delete nextMap[selectedCategoryId];
      } else {
        nextMap[selectedCategoryId] = nextCfg;
      }
      return {...prev, categoryConfigs: nextMap};
    });
  };

  const handleSetCategoryMode = (mode: CategoryInheritanceMode) => {
    if (!selectedCategoryId) return;
    if (mode === 'inherit') {
      const fallbackSource =
        categories.find((c) => c.id !== selectedCategoryId)?.id ?? '';
      updateSelectedCategoryCfg((prev) => ({
        ...prev,
        mode: 'inherit',
        inheritFromCategoryId: prev.inheritFromCategoryId || fallbackSource,
      }));
      return;
    }
    if (mode === 'custom') {
      updateSelectedCategoryCfg((prev) => ({
        ...prev,
        mode: 'custom',
      }));
      return;
    }
    updateSelectedCategoryCfg(() => ({mode: 'default'}));
  };

  const handleCategoryFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedCategoryId) return;

    const executeParse = async () => {
      setParsingTarget(`cat-${selectedCategoryId}-${catSlot}`);
      try {
        const parsed = await parseTemplateFile(file, catSlot);
        const isWeekly = catSlot === 'mingguan';
        updateSelectedCategoryCfg((prev) => {
          const prevList = isWeekly
            ? (prev.weeklyTemplates ?? [])
            : (prev.monthlyTemplates ?? []);
          const nextList = [...prevList, parsed];
          return {
            ...prev,
            mode: 'custom',
            useCustomTemplates: true,
            ...(isWeekly
              ? {
                  weeklyTemplates: nextList,
                  selectedWeeklyTemplateId: parsed.id,
                  weeklyTemplate: parsed,
                }
              : {
                  monthlyTemplates: nextList,
                  selectedMonthlyTemplateId: parsed.id,
                  monthlyTemplate: parsed,
                }),
          };
        });
        onNotify(
          `Template ${isWeekly ? 'Mingguan' : 'Bulanan'} untuk "${selectedCategory?.name ?? 'Kategori'}" ditambahkan`,
          'success',
        );
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : 'Gagal membaca file template',
          'error',
        );
      } finally {
        setParsingTarget(null);
      }
    };

    if (
      onRunHeavyTask &&
      (file.size >= 20 * 1024 || /\.(xlsx|xls|pdf)$/i.test(file.name))
    ) {
      await onRunHeavyTask(executeParse);
    } else {
      await executeParse();
    }
  };

  const configuredCategoryEntries = useMemo(() => {
    return Object.entries(draft.categoryConfigs)
      .filter(([, cfg]) => cfg && cfg.mode !== 'default')
      .map(([catId, cfg]) => {
        const cat = categories.find((c) => c.id === catId);
        const target = cfg.inheritFromCategoryId
          ? categories.find((c) => c.id === cfg.inheritFromCategoryId)
          : null;
        return {
          catId,
          catName: cat?.name ?? 'Kategori',
          cfg,
          targetName: target?.name ?? '-',
        };
      });
  }, [draft.categoryConfigs, categories]);

  const activeAccountRole = activeStaffMember?.role ?? 'owner';
  const activeAccountId = activeStaffMember?.id ?? '';
  const activeSignatureConfig: RoleSignatureConfig =
    (activeAccountId ? draft.accountSignatures?.[activeAccountId] : undefined) ??
    draft.roleSignatures[activeAccountRole];

  const updateActiveAccountSignature = (
    patch: Partial<RoleSignatureConfig>,
    persistImmediately: boolean,
  ) => {
    const applyUpdate = (prev: PdfExportSettings): PdfExportSettings => {
      const role = activeStaffMember?.role ?? 'owner';
      const accId = activeStaffMember?.id ?? '';
      const currentCfg: RoleSignatureConfig =
        (accId ? prev.accountSignatures?.[accId] : undefined) ??
        prev.roleSignatures[role];
      const nextCfg: RoleSignatureConfig = {
        ...currentCfg,
        ...patch,
      };
      return {
        ...prev,
        showSignature: true,
        ...(accId
          ? {
              accountSignatures: {
                ...(prev.accountSignatures ?? {}),
                [accId]: nextCfg,
              },
            }
          : {
              roleSignatures: {
                ...prev.roleSignatures,
                [role]: nextCfg,
              },
            }),
      };
    };

    if (persistImmediately) {
      persistDraft(applyUpdate);
    } else {
      setDraft(applyUpdate);
    }
  };

  const handleSignatureUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const normalized = await normalizeSignatureImage(file);
      updateActiveAccountSignature(
        {
          signatureDataUrl: normalized.dataUrl,
          signatureAspectRatio: normalized.aspectRatio,
        },
        true,
      );
      onNotify(
        `Tanda tangan ${activeStaffMember?.name ?? 'akun'} siap dipakai di PDF`,
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memproses tanda tangan',
        'error',
      );
    }
  };

  const handleRemoveSignature = () => {
    const accountLabel = activeStaffMember?.name ?? activeRoleLabel;
    onRequestConfirm({
      title: `Hapus Tanda Tangan ${accountLabel}?`,
      message: `Gambar tanda tangan untuk akun ${accountLabel} akan dihapus.`,
      confirmLabel: 'Hapus',
      onConfirm: () => {
        updateActiveAccountSignature(
          {
            signatureDataUrl: '',
            signatureAspectRatio: undefined,
          },
          true,
        );
        onNotify(`Tanda tangan ${accountLabel} dihapus`, 'info');
      },
    });
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const normalized = await normalizeBrandLogoImage(file);
      persistDraft((prev) => ({
        ...prev,
        storeLogoDataUrl: normalized.dataUrl,
        storeLogoAspectRatio: normalized.aspectRatio,
      }));
      onNotify('Logo instansi siap dipakai di PDF', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memproses logo',
        'error',
      );
    }
  };

  const handleRemoveLogo = () => {
    onRequestConfirm({
      title: 'Hapus Logo Instansi?',
      message: 'Logo perusahaan, toko, atau instansi akan dihapus dari header PDF.',
      confirmLabel: 'Hapus',
      onConfirm: () => {
        persistDraft((prev) => ({
          ...prev,
          storeLogoDataUrl: '',
          storeLogoAspectRatio: undefined,
        }));
        onNotify('Logo instansi dihapus', 'info');
      },
    });
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    onSavePdfSettings(draft);
    onNotify('Pengaturan Template Report disimpan', 'success');
  };

  const activeRoleLabel =
    STAFF_ROLE_OPTIONS.find((r) => r.id === activeStaffMember?.role)?.label ??
    'Owner';

  const previewFormattedDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const previewCity = activeSignatureConfig.cityOrLocation?.trim() ?? '';
  const signatureDatePreview = previewCity
    ? `${previewCity}, ${previewFormattedDate}`
    : previewFormattedDate;

  const todayYmd = (() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  })();
  const exportFileNamePreview = resolveExportFileName(
    draft.exportFileName,
    `epos-laporan-harian-${todayYmd}`,
    'pdf',
    {
      jenis: 'Laporan Harian',
      periode: todayYmd,
      tanggal: todayYmd,
      toko: draft.storeName?.trim() || 'E-POS',
      kategori: 'Semua Kategori',
    },
  );

  const handleInsertFilenameToken = (token: string) => {
    persistDraft((prev) => {
      const current = prev.exportFileName ?? '';
      const trimmedEnd = current.trimEnd();
      const needsSeparator =
        trimmedEnd.length > 0 && !/[-_\s]$/.test(trimmedEnd);
      return {
        ...prev,
        exportFileName: `${trimmedEnd}${needsSeparator ? ' ' : ''}${token}`,
      };
    });
  };

  const categoryActiveTemplate =
    catSlot === 'mingguan'
      ? currentCategoryCfg.selectedWeeklyTemplateId === SYSTEM_TEMPLATE_ID
        ? null
        : (currentCategoryCfg.weeklyTemplates?.find(
            (t) => t.id === currentCategoryCfg.selectedWeeklyTemplateId,
          ) ??
          currentCategoryCfg.weeklyTemplate ??
          null)
      : currentCategoryCfg.selectedMonthlyTemplateId === SYSTEM_TEMPLATE_ID
        ? null
        : (currentCategoryCfg.monthlyTemplates?.find(
            (t) => t.id === currentCategoryCfg.selectedMonthlyTemplateId,
          ) ??
          currentCategoryCfg.monthlyTemplate ??
          null);
  const categorySlotList =
    catSlot === 'mingguan'
      ? (currentCategoryCfg.weeklyTemplates ?? [])
      : (currentCategoryCfg.monthlyTemplates ?? []);

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="space-y-4">
        {/* BAGIAN 1: SUMBER TEMPLATE & KOLOM */}
        <section className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-ink">
                Sumber Template & Struktur Kolom
              </h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Upload Excel, CSV, atau PDF. Ukuran kertas, margin, judul, & kolom otomatis terbaca.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadSampleCsv(activeSlot)}
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/10"
            >
              <IoDownloadOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contoh CSV</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Pilih periode template"
            className="grid grid-cols-2 gap-1 rounded-xl border border-line/15 bg-canvas p-1"
          >
            {(['mingguan', 'bulanan'] as const).map((slot) => {
              const active = activeSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSlot(slot)}
                  className={`min-h-[36px] cursor-pointer rounded-lg px-3 text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-3 hover:text-ink'
                  }`}
                >
                  Template {slot === 'mingguan' ? 'Mingguan' : 'Bulanan'}
                </button>
              );
            })}
          </div>

          <input
            ref={defaultFileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf,.json,image/png,image/jpeg,image/webp"
            onChange={(e) => void handleDefaultFileUpload(e)}
            className="hidden"
          />

          <div className="space-y-2">
            <div
              className="space-y-1.5"
              role="radiogroup"
              aria-label="Sumber template laporan"
            >
              {/* Opsi Template System (Default) */}
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                  isUsingSystemTemplate
                    ? 'border-accent/55 bg-accent/[0.08]'
                    : 'border-line/10 bg-canvas/40 hover:border-line/20'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isUsingSystemTemplate}
                  onClick={handleUseSystemTemplate}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      isUsingSystemTemplate
                        ? 'border-accent bg-accent/15'
                        : 'border-line/30 bg-canvas'
                    }`}
                  >
                    {isUsingSystemTemplate && (
                      <span className="h-2 w-2 rounded-full bg-accent" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-ink">
                        Template System ({activeSlot === 'mingguan' ? 'Mingguan' : 'Bulanan'})
                      </p>
                      <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                        Bawaan
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {activeSlot === 'mingguan'
                        ? 'Matriks 2-Tabel (Stock & Penjualan Harian + Total Nominal) · Per Kategori'
                        : 'Matriks Bulanan 1–31 Hari (Stock + Penjualan + Sisa Stock) · Per Kategori'}
                    </p>
                  </div>
                </button>
              </div>

              {currentSlotTemplates.map((tpl) => {
                const isSelected = tpl.id === currentActiveTemplate?.id;
                return (
                  <div
                    key={tpl.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                      isSelected
                        ? 'border-accent/55 bg-accent/[0.08]'
                        : 'border-line/10 bg-canvas/40 hover:border-line/20'
                    }`}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => handleSelectDefaultVersion(tpl.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-accent bg-accent/15'
                            : 'border-line/30 bg-canvas'
                        }`}
                      >
                        {isSelected && (
                          <span className="h-2 w-2 rounded-full bg-accent" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">
                          {tpl.fileName}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-ink-muted tabular-nums">
                          {tpl.fileFormat.toUpperCase()} · {tpl.columns.length}{' '}
                          kolom
                          {tpl.detectedPaperSize
                            ? ` · ${getPaperLabel(tpl.detectedPaperSize)}`
                            : ''}
                          {` · ${formatUploadedDate(tpl.uploadedAt)}`}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveDefaultVersion(tpl.id)}
                      aria-label={`Hapus ${tpl.fileName}`}
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <IoTrashOutline className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line/15 bg-canvas/40 p-3">
              <button
                type="button"
                onClick={handleUseSystemTemplate}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isUsingSystemTemplate
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/20 bg-surface text-ink-2 hover:border-accent/45 hover:text-accent'
                }`}
              >
                {isUsingSystemTemplate && (
                  <IoCheckmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Gunakan Template System</span>
              </button>

              <button
                type="button"
                disabled={parsingTarget === `default-${activeSlot}`}
                onClick={() => defaultFileInputRef.current?.click()}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/12 px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/20 disabled:opacity-60"
              >
                <IoCloudUploadOutline className="h-4 w-4" aria-hidden="true" />
                <span>
                  {parsingTarget === `default-${activeSlot}`
                    ? 'Membaca struktur file...'
                    : currentSlotTemplates.length === 0
                      ? `Upload File ${activeSlot === 'mingguan' ? 'Mingguan' : 'Bulanan'}`
                      : 'Upload File Baru'}
                </span>
              </button>
            </div>
          </div>

          {isUsingSystemTemplate && (
            <div className="space-y-3 border-t border-line/10 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-ink">
                    Penyesuaian Cepat Template System
                  </span>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    Struktur tabel {activeSlot === 'mingguan' ? 'Mingguan (2-Tabel)' : 'Bulanan (31 Hari)'} sudah siap pakai. Cukup ubah identitas, judul, atau periode bila perlu.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sys-tpl-store-name"
                    className="mb-1 block text-[11px] font-medium text-ink-3"
                  >
                    Nama Usaha / Toko / Instansi
                  </label>
                  <input
                    id="sys-tpl-store-name"
                    type="text"
                    value={draft.storeName}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        storeName: e.target.value,
                      }))
                    }
                    placeholder="Contoh: PT Maju Bersama / Toko E·POS"
                    className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sys-tpl-address"
                    className="mb-1 block text-[11px] font-medium text-ink-3"
                  >
                    Alamat / Keterangan Instansi
                  </label>
                  <input
                    id="sys-tpl-address"
                    type="text"
                    value={draft.storeAddress}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        storeAddress: e.target.value,
                      }))
                    }
                    placeholder="Opsional (Jl. Sudirman No. 10)"
                    className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sys-tpl-title"
                    className="mb-1 block text-[11px] font-medium text-ink-3"
                  >
                    Judul Laporan
                  </label>
                  <input
                    id="sys-tpl-title"
                    type="text"
                    value={
                      draft.titleSource === 'file' ? '' : draft.headerTitle
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        titleSource: val.trim() ? 'manual' : 'file',
                        headerTitle: val || 'Laporan Penjualan',
                      }));
                    }}
                    placeholder={
                      activeSlot === 'mingguan'
                        ? 'Otomatis: LAPORAN PENJUALAN [KATEGORI] MINGGUAN'
                        : 'Otomatis: LAPORAN PENJUALAN [KATEGORI]'
                    }
                    className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sys-tpl-subtitle"
                    className="mb-1 block text-[11px] font-medium text-ink-3"
                  >
                    Periode / Sub Judul
                  </label>
                  <input
                    id="sys-tpl-subtitle"
                    type="text"
                    value={
                      draft.subtitleSource === 'file'
                        ? ''
                        : draft.headerSubtitle
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        subtitleSource: val.trim() ? 'manual' : 'file',
                        headerSubtitle: val,
                      }));
                    }}
                    placeholder="Otomatis sesuai rentang tanggal / bulan"
                    className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {currentActiveTemplate && (
            <div className="space-y-3 border-t border-line/10 pt-3">
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    Hasil Deteksi File
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {getPaperLabel(currentActiveTemplate.detectedPaperSize)} ·{' '}
                    {currentActiveTemplate.detectedOrientation === 'landscape'
                      ? 'Landscape'
                      : 'Portrait'}{' '}
                    · Margin {getMarginLabel(currentActiveTemplate.detectedMargin)}
                  </span>
                </div>
                {(currentActiveTemplate.detectedStoreName ||
                  currentActiveTemplate.detectedTitle ||
                  currentActiveTemplate.detectedSubtitle) && (
                  <p className="text-[11px] text-ink-muted">
                    {[
                      currentActiveTemplate.detectedStoreName
                        ? `Instansi: ${currentActiveTemplate.detectedStoreName}`
                        : null,
                      currentActiveTemplate.detectedTitle
                        ? `Judul: ${currentActiveTemplate.detectedTitle}`
                        : null,
                      currentActiveTemplate.detectedSubtitle
                        ? `Subjudul: ${currentActiveTemplate.detectedSubtitle}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {currentActiveTemplate.detectedSampleValues &&
                  currentActiveTemplate.detectedSampleValues.length > 0 && (
                    <p className="truncate text-[11px] text-ink-subtle">
                      Contoh baris file:{' '}
                      {currentActiveTemplate.detectedSampleValues.join(' | ')}
                    </p>
                  )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-ink-3">
                    Kolom & Nilai Diambil ({currentActiveTemplate.columns.length})
                  </span>
                  {currentActiveTemplate.columns.length < 10 && (
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveTemplateColumns((cols) => [
                          ...cols,
                          {
                            header: 'Kolom Baru',
                            field: 'note',
                            widthRatio: 1.2,
                            align: 'left',
                            visible: true,
                          },
                        ]);
                        setEditingColumnIdx(
                          currentActiveTemplate.columns.length,
                        );
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent/10"
                    >
                      <IoAdd className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tambah Kolom</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-line/10 rounded-xl border border-line/10 bg-canvas/40">
                  {currentActiveTemplate.columns.map((col, idx) => {
                    const isVisible = col.visible !== false;
                    const isEditing = editingColumnIdx === idx;
                    return (
                      <div key={`col-row-${idx}`} className="p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveTemplateColumns((cols) =>
                                cols.map((c, i) =>
                                  i === idx ? {...c, visible: !isVisible} : c,
                                ),
                              )
                            }
                            aria-label={
                              isVisible
                                ? `Sembunyikan kolom ${col.header}`
                                : `Tampilkan kolom ${col.header}`
                            }
                            className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                              isVisible
                                ? 'text-accent hover:bg-accent/10'
                                : 'text-ink-subtle hover:bg-line/[0.06]'
                            }`}
                          >
                            {isVisible ? (
                              <IoEyeOutline className="h-4 w-4" />
                            ) : (
                              <IoEyeOffOutline className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingColumnIdx(isEditing ? null : idx)
                            }
                            className={`flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left ${
                              isVisible ? 'opacity-100' : 'opacity-45'
                            }`}
                          >
                            <span className="truncate text-xs font-semibold text-ink">
                              {col.header}
                            </span>
                            <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                              {getColumnFieldLabel(col.field)} ·{' '}
                              {Math.round((col.widthRatio ?? 1) * 100)}%
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingColumnIdx(isEditing ? null : idx)
                            }
                            aria-label={`Edit kolom ${col.header}`}
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-line/[0.06] hover:text-accent"
                          >
                            <IoPencilOutline className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {isEditing && (
                          <div className="mt-2.5 space-y-2.5 border-t border-line/10 pt-2.5">
                            <div>
                              <label className="mb-1 block text-[10px] font-medium text-ink-muted">
                                Nama Header Kolom
                              </label>
                              <input
                                type="text"
                                value={col.header}
                                onChange={(e) =>
                                  updateActiveTemplateColumns((cols) =>
                                    cols.map((c, i) =>
                                      i === idx
                                        ? {...c, header: e.target.value}
                                        : c,
                                    ),
                                  )
                                }
                                className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
                              />
                            </div>

                            <div>
                              <span className="mb-1 block text-[10px] font-medium text-ink-muted">
                                Ambil Nilai Dari
                              </span>
                              <div className="grid grid-cols-3 gap-1 sm:grid-cols-4">
                                {REPORT_COLUMN_FIELD_OPTIONS.map((opt) => {
                                  const active = col.field === opt.field;
                                  return (
                                    <button
                                      key={opt.field}
                                      type="button"
                                      onClick={() =>
                                        updateActiveTemplateColumns((cols) =>
                                          cols.map((c, i) =>
                                            i === idx
                                              ? {
                                                  ...c,
                                                  field: opt.field as ReportColumnField,
                                                  align: inferDefaultAlignForField(
                                                    opt.field,
                                                  ),
                                                  widthRatio:
                                                    c.widthRatio ??
                                                    inferDefaultWidthRatioForField(
                                                      opt.field,
                                                    ),
                                                }
                                              : c,
                                          ),
                                        )
                                      }
                                      className={`min-h-[30px] cursor-pointer rounded-lg border px-1.5 text-[11px] font-medium truncate ${
                                        active
                                          ? 'border-accent bg-accent/15 font-semibold text-accent'
                                          : 'border-line/10 bg-surface text-ink-3 hover:border-line/25'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                <span className="mr-1 text-[10px] text-ink-muted">
                                  Lebar:
                                </span>
                                {(
                                  [
                                    {label: 'Kecil', val: 0.7},
                                    {label: 'Sedang', val: 1.25},
                                    {label: 'Lebar', val: 1.9},
                                  ] as const
                                ).map((preset) => {
                                  const cur = col.widthRatio ?? 1;
                                  const isChosen =
                                    Math.abs(cur - preset.val) < 0.25;
                                  return (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() =>
                                        updateActiveTemplateColumns((cols) =>
                                          cols.map((c, i) =>
                                            i === idx
                                              ? {...c, widthRatio: preset.val}
                                              : c,
                                          ),
                                        )
                                      }
                                      className={`cursor-pointer rounded-md border px-2 py-1 text-[10px] font-semibold ${
                                        isChosen
                                          ? 'border-accent bg-accent/15 text-accent'
                                          : 'border-line/15 bg-surface text-ink-3'
                                      }`}
                                    >
                                      {preset.label}
                                    </button>
                                  );
                                })}
                              </div>

                              {currentActiveTemplate.columns.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateActiveTemplateColumns((cols) =>
                                      cols.filter((_, i) => i !== idx),
                                    );
                                    setEditingColumnIdx(null);
                                  }}
                                  className="cursor-pointer rounded-md px-2 py-1 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/10"
                                >
                                  Hapus Kolom
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {currentActiveTemplate.imageDataUrl && (
                <div className="overflow-hidden rounded-xl border border-line/10 bg-white/95 p-2">
                  <img
                    src={currentActiveTemplate.imageDataUrl}
                    alt="Preview file template"
                    className="max-h-24 w-full object-contain"
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* BAGIAN 2: ATURAN PER KATEGORI */}
        <section className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <div>
            <h2 className="text-sm font-bold text-ink">
              Aturan Per Kategori
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Tap kategori di bawah untuk menentukan apakah bentuk laporannya ikut Default, menyamakan kategori lain, atau Custom sendiri.
            </p>
          </div>

          {categories.length === 0 ? (
            <p className="text-xs text-ink-muted">
              Belum ada kategori produk.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const isSel = cat.id === selectedCategoryId;
                  const cfg = draft.categoryConfigs[cat.id];
                  const hasCustomRule = cfg && cfg.mode !== 'default';
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                        isSel
                          ? 'border-accent bg-accent text-on-accent'
                          : hasCustomRule
                            ? 'border-accent/40 bg-accent/10 text-accent hover:bg-accent/15'
                            : 'border-line/15 bg-canvas text-ink-3 hover:border-line/25 hover:text-ink'
                      }`}
                    >
                      <span>{cat.name}</span>
                      {hasCustomRule && !isSel && (
                        <span className="text-[10px] opacity-80">
                          · {cfg.mode === 'inherit' ? 'Sama' : 'Custom'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedCategory && (
                <div className="space-y-3 rounded-xl border border-line/10 bg-canvas/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      Pengaturan: {selectedCategory.name}
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      {currentCategoryCfg.mode === 'default'
                        ? 'Ikuti Default'
                        : currentCategoryCfg.mode === 'inherit'
                          ? 'Samakan Kategori Lain'
                          : 'Custom Sendiri'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {id: 'default', label: 'Ikuti Default'},
                        {id: 'inherit', label: 'Samakan'},
                        {id: 'custom', label: 'Custom'},
                      ] as const
                    ).map((opt) => {
                      const active = currentCategoryCfg.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSetCategoryMode(opt.id)}
                          className={`min-h-[38px] cursor-pointer rounded-xl border px-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-accent bg-accent/15 text-accent'
                              : 'border-line/15 bg-surface text-ink-3 hover:border-line/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {currentCategoryCfg.mode === 'inherit' && (
                    <div className="space-y-1.5 border-t border-line/10 pt-2.5">
                      <span className="block text-[11px] font-medium text-ink-3">
                        Samakan bentuk dengan kategori:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {categories
                          .filter((c) => c.id !== selectedCategoryId)
                          .map((cat) => {
                            const isChosen =
                              cat.id === currentCategoryCfg.inheritFromCategoryId;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() =>
                                  updateSelectedCategoryCfg((prev) => ({
                                    ...prev,
                                    mode: 'inherit',
                                    inheritFromCategoryId: cat.id,
                                  }))
                                }
                                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                                  isChosen
                                    ? 'border-accent bg-accent/15 text-accent'
                                    : 'border-line/15 bg-surface text-ink-3 hover:border-line/25'
                                }`}
                              >
                                {isChosen && (
                                  <IoCheckmark className="h-3.5 w-3.5" />
                                )}
                                <span>{cat.name}</span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {currentCategoryCfg.mode === 'custom' && (
                    <div className="space-y-3 border-t border-line/10 pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">
                          File Template Khusus {selectedCategory.name}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(
                            currentCategoryCfg.useCustomTemplates,
                          )}
                          onClick={() =>
                            updateSelectedCategoryCfg((prev) => ({
                              ...prev,
                              useCustomTemplates: !prev.useCustomTemplates,
                            }))
                          }
                          className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-accent"
                        >
                          <span>
                            {currentCategoryCfg.useCustomTemplates
                              ? 'Aktif'
                              : 'Pakai Default'}
                          </span>
                          <span
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                              currentCategoryCfg.useCustomTemplates
                                ? 'bg-accent'
                                : 'bg-line/20'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                                currentCategoryCfg.useCustomTemplates
                                  ? 'translate-x-[18px] bg-on-accent'
                                  : 'translate-x-[3px] bg-ink-3'
                              }`}
                            />
                          </span>
                        </button>
                      </div>

                      {currentCategoryCfg.useCustomTemplates && (
                        <div className="space-y-2.5">
                          <input
                            ref={categoryFileInputRef}
                            type="file"
                            accept=".xlsx,.xls,.csv,.pdf,.json,image/png,image/jpeg,image/webp"
                            onChange={(e) => void handleCategoryFileUpload(e)}
                            className="hidden"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <div className="grid grid-cols-2 gap-1 rounded-lg border border-line/15 bg-surface p-0.5">
                              {(['mingguan', 'bulanan'] as const).map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setCatSlot(s)}
                                  className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                                    catSlot === s
                                      ? 'bg-accent text-on-accent'
                                      : 'text-ink-3'
                                  }`}
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(parsingTarget)}
                              onClick={() =>
                                categoryFileInputRef.current?.click()
                              }
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-2.5 py-1.5 text-[11px] font-semibold text-accent hover:bg-accent/25"
                            >
                              <IoCloudUploadOutline className="h-3.5 w-3.5" />
                              <span>Upload File</span>
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                !categoryActiveTemplate
                                  ? 'border-accent/55 bg-accent/10'
                                  : 'border-line/10 bg-surface/45'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedCategoryCfg((prev) =>
                                    catSlot === 'mingguan'
                                      ? {
                                          ...prev,
                                          selectedWeeklyTemplateId:
                                            SYSTEM_TEMPLATE_ID,
                                          weeklyTemplate: null,
                                        }
                                      : {
                                          ...prev,
                                          selectedMonthlyTemplateId:
                                            SYSTEM_TEMPLATE_ID,
                                          monthlyTemplate: null,
                                        },
                                  )
                                }
                                className="min-w-0 flex-1 cursor-pointer text-left"
                              >
                                <p className="truncate font-semibold text-ink">
                                  Template System ({catSlot})
                                </p>
                                <p className="truncate text-[10px] text-ink-muted">
                                  Format bawaan matriks {catSlot}
                                </p>
                              </button>
                              {!categoryActiveTemplate && (
                                <IoCheckmark className="h-3.5 w-3.5 shrink-0 text-accent" />
                              )}
                            </div>

                            {categorySlotList.map((tpl) => {
                              const active =
                                tpl.id === categoryActiveTemplate?.id;
                              return (
                                <div
                                  key={tpl.id}
                                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                    active
                                      ? 'border-accent/55 bg-accent/10'
                                      : 'border-line/10 bg-surface/45'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSelectedCategoryCfg((prev) =>
                                        catSlot === 'mingguan'
                                          ? {
                                              ...prev,
                                              selectedWeeklyTemplateId: tpl.id,
                                              weeklyTemplate: tpl,
                                            }
                                          : {
                                              ...prev,
                                              selectedMonthlyTemplateId: tpl.id,
                                              monthlyTemplate: tpl,
                                            },
                                      )
                                    }
                                    className="min-w-0 flex-1 cursor-pointer text-left"
                                  >
                                    <p className="truncate font-semibold text-ink">
                                      {tpl.fileName}
                                    </p>
                                    <p className="truncate text-[10px] text-ink-muted">
                                      {tpl.columns.length} kolom
                                      {tpl.detectedPaperSize
                                        ? ` · ${getPaperLabel(tpl.detectedPaperSize)}`
                                        : ''}
                                    </p>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSelectedCategoryCfg((prev) => {
                                        const nextList =
                                          categorySlotList.filter(
                                            (x) => x.id !== tpl.id,
                                          );
                                        const nextAct = nextList[0] ?? null;
                                        return catSlot === 'mingguan'
                                          ? {
                                              ...prev,
                                              weeklyTemplates: nextList,
                                              selectedWeeklyTemplateId:
                                                nextAct?.id ??
                                                SYSTEM_TEMPLATE_ID,
                                              weeklyTemplate: nextAct,
                                            }
                                          : {
                                              ...prev,
                                              monthlyTemplates: nextList,
                                              selectedMonthlyTemplateId:
                                                nextAct?.id ??
                                                SYSTEM_TEMPLATE_ID,
                                              monthlyTemplate: nextAct,
                                            };
                                      })
                                    }
                                    aria-label={`Hapus ${tpl.fileName}`}
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-ink-muted hover:text-rose-500"
                                  >
                                    <IoTrashOutline className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5 border-t border-line/10 pt-2.5">
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-ink-3">
                              Judul Khusus Kategori
                            </span>
                            <SourceModeToggle
                              value={
                                currentCategoryCfg.titleSource ??
                                draft.titleSource
                              }
                              ariaLabel="Sumber judul kategori"
                              onChange={(next) =>
                                updateSelectedCategoryCfg((prev) => ({
                                  ...prev,
                                  titleSource: next,
                                }))
                              }
                            />
                          </div>
                          {(currentCategoryCfg.titleSource ??
                            draft.titleSource) === 'file' ? (
                            <div className="flex h-9 items-center rounded-lg border border-line/10 bg-surface/45 px-2.5 text-xs text-ink-muted">
                              <span className="truncate">
                                {categoryActiveTemplate?.detectedTitle
                                  ? `Dari file: ${categoryActiveTemplate.detectedTitle}`
                                  : 'Ikut judul file / default'}
                              </span>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={currentCategoryCfg.headerTitle ?? ''}
                              onChange={(e) =>
                                updateSelectedCategoryCfg((prev) => ({
                                  ...prev,
                                  headerTitle: e.target.value,
                                }))
                              }
                              placeholder={
                                draft.headerTitle || 'Laporan Penjualan'
                              }
                              className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                            />
                          )}
                        </div>

                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-ink-3">
                              Kertas Khusus Kategori
                            </span>
                            <SourceModeToggle
                              value={
                                currentCategoryCfg.paperSizeSource ??
                                draft.paperSizeSource
                              }
                              ariaLabel="Sumber kertas kategori"
                              onChange={(next) =>
                                updateSelectedCategoryCfg((prev) => ({
                                  ...prev,
                                  paperSizeSource: next,
                                }))
                              }
                            />
                          </div>
                          {(currentCategoryCfg.paperSizeSource ??
                            draft.paperSizeSource) === 'file' ? (
                            <div className="flex h-9 items-center rounded-lg border border-line/10 bg-surface/45 px-2.5 text-xs text-ink-muted">
                              {categoryActiveTemplate?.detectedPaperSize
                                ? `Dari file: ${getPaperLabel(categoryActiveTemplate.detectedPaperSize)}`
                                : `Ikut kertas default (${getPaperLabel(draft.defaultPaperSize)})`}
                            </div>
                          ) : (
                            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                              {PAPER_LABELS.map((item) => {
                                const active =
                                  (currentCategoryCfg.defaultPaperSize ??
                                    draft.defaultPaperSize) === item.id;
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() =>
                                      updateSelectedCategoryCfg((prev) => ({
                                        ...prev,
                                        defaultPaperSize: item.id,
                                      }))
                                    }
                                    className={`min-h-[32px] cursor-pointer rounded-lg border px-1.5 text-[11px] font-semibold ${
                                      active
                                        ? 'border-accent bg-accent/15 text-accent'
                                        : 'border-line/15 bg-surface text-ink-3'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {configuredCategoryEntries.length > 0 && (
                <div className="space-y-1.5 border-t border-line/10 pt-2.5">
                  <span className="block text-[11px] font-semibold text-ink-3">
                    Ringkasan Kategori Khusus:
                  </span>
                  <div className="divide-y divide-line/10 rounded-xl border border-line/10 bg-canvas/45">
                    {configuredCategoryEntries.map((entry) => (
                      <div
                        key={entry.catId}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCategoryId(entry.catId)}
                          className="min-w-0 flex-1 cursor-pointer text-left"
                        >
                          <span className="font-semibold text-ink">
                            {entry.catName}
                          </span>
                          <span className="text-ink-muted">
                            {' · '}
                            {entry.cfg.mode === 'inherit'
                              ? `Samakan dengan ${entry.targetName}`
                              : entry.cfg.useCustomTemplates
                                ? 'Custom (Template sendiri)'
                                : 'Custom (Pengaturan khusus)'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            persistDraft((prev) => {
                              const nextMap = {...prev.categoryConfigs};
                              delete nextMap[entry.catId];
                              return {...prev, categoryConfigs: nextMap};
                            })
                          }
                          className="shrink-0 cursor-pointer text-[11px] font-semibold text-ink-muted hover:text-accent"
                        >
                          Reset
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        {/* BAGIAN 3: IDENTITAS PERUSAHAAN / TOKO / INSTANSI */}
        <section className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <h2 className="text-sm font-bold text-ink">
            Identitas Perusahaan, Toko & Instansi
          </h2>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-3">
              Logo Perusahaan / Toko / Instansi (Opsional)
            </span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleLogoUpload(e)}
              className="hidden"
            />
            {draft.storeLogoDataUrl ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line/15 bg-canvas/40 p-2.5">
                <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line/10 bg-white p-1.5">
                  <img
                    src={draft.storeLogoDataUrl}
                    alt="Logo instansi"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/12 px-3 text-xs font-semibold text-accent hover:bg-accent/20"
                  >
                    <IoCloudUploadOutline className="h-3.5 w-3.5" />
                    <span>Ganti Logo</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
                  >
                    <IoTrashOutline className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line/15 bg-canvas/40 p-3 text-center">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/45 bg-accent/15 px-3.5 text-xs font-semibold text-accent hover:bg-accent/25"
                >
                  <IoCloudUploadOutline className="h-4 w-4" />
                  <span>Upload Logo</span>
                </button>
                <p className="text-[11px] text-ink-muted">
                  PNG, JPG, atau WEBP (maks 3 MB) untuk header laporan PDF.
                </p>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="pdf-store-name"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Nama Perusahaan / Toko / Instansi
            </label>
            <input
              id="pdf-store-name"
              type="text"
              value={draft.storeName}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  storeName: e.target.value,
                }))
              }
              placeholder="Contoh: PT Maju Bersama / Toko E·POS"
              className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="pdf-store-address"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Alamat / Keterangan Instansi
            </label>
            <input
              id="pdf-store-address"
              type="text"
              value={draft.storeAddress}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  storeAddress: e.target.value,
                }))
              }
              placeholder="Opsional (contoh: Jl. Sudirman No. 10, Jakarta)"
              className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="pdf-footer-note"
                className="text-xs font-medium text-ink-3"
              >
                Footer Report (Catatan Bawah)
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={draft.showFooter}
                aria-label="Aktifkan Footer Report E·POS"
                onClick={() =>
                  persistDraft((prev) => ({
                    ...prev,
                    showFooter: !prev.showFooter,
                  }))
                }
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-ink-3"
              >
                <span>{draft.showFooter ? 'Aktif' : 'Nonaktif'}</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    draft.showFooter ? 'bg-accent' : 'bg-line/20'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                      draft.showFooter
                        ? 'translate-x-[18px] bg-on-accent'
                        : 'translate-x-[3px] bg-ink-3'
                    }`}
                  />
                </span>
              </button>
            </div>
            {draft.showFooter ? (
              <input
                id="pdf-footer-note"
                type="text"
                value={draft.footerNote}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    footerNote: e.target.value,
                  }))
                }
                placeholder="Dicetak dari E·POS"
                className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
            ) : (
              <div className="flex h-10 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-muted">
                Footer report dinonaktifkan (tidak tampil di PDF)
              </div>
            )}
          </div>
        </section>

        {/* BAGIAN 4: TANDA TANGAN PER AKUN */}
        <section className="space-y-3.5 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <h2 className="text-sm font-bold text-ink">
            Tanda Tangan Laporan
          </h2>

          <div className="space-y-3">
            <input
              ref={signatureInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleSignatureUpload(e)}
              className="hidden"
            />

            {activeSignatureConfig.signatureDataUrl ? (
              <div className="space-y-2">
                <div className="flex items-center justify-center rounded-xl border border-line/15 bg-white p-3">
                  <img
                    src={activeSignatureConfig.signatureDataUrl}
                    alt={`Tanda tangan ${activeStaffMember?.name ?? activeRoleLabel}`}
                    className="max-h-20 w-auto object-contain"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => signatureInputRef.current?.click()}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/12 px-3 text-xs font-semibold text-accent hover:bg-accent/20"
                  >
                    <IoCloudUploadOutline className="h-3.5 w-3.5" />
                    <span>Ganti TTD</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveSignature}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/20"
                  >
                    <IoTrashOutline className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line/15 bg-canvas/40 p-3.5 text-center">
                <button
                  type="button"
                  onClick={() => signatureInputRef.current?.click()}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-accent/45 bg-accent/15 px-3.5 text-xs font-semibold text-accent hover:bg-accent/25"
                >
                  <IoCloudUploadOutline className="h-4 w-4" />
                  <span>Upload Tanda Tangan</span>
                </button>
                <p className="text-[11px] text-ink-muted">
                  Opsional — jika kosong tetap tampil ruang tanda tangan, nama &amp; jabatan.
                </p>
              </div>
            )}

            <div className="border-t border-line/10 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="sig-custom-name"
                  className="text-[11px] font-medium text-ink-3"
                >
                  Nama Penandatangan
                </label>
                <div
                  role="group"
                  aria-label="Sumber nama penandatangan"
                  className="inline-flex shrink-0 items-center rounded-lg border border-line/15 bg-canvas p-0.5"
                >
                  {(
                    [
                      {id: 'account', label: 'Ikut Nama Akun'},
                      {id: 'custom', label: 'Masukkan Nama'},
                    ] as const
                  ).map((opt) => {
                    const currentMode =
                      activeSignatureConfig.nameSource ??
                      (activeSignatureConfig.signatoryName?.trim()
                        ? 'custom'
                        : 'account');
                    const active = currentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          updateActiveAccountSignature({nameSource: opt.id}, true)
                        }
                        className={`min-h-[28px] cursor-pointer rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-accent text-on-accent'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(activeSignatureConfig.nameSource ??
                (activeSignatureConfig.signatoryName?.trim()
                  ? 'custom'
                  : 'account')) === 'account' ? (
                <input
                  id="sig-custom-name"
                  type="text"
                  readOnly
                  disabled
                  value=""
                  placeholder="Ikut nama akun"
                  className="h-10 w-full cursor-not-allowed rounded-xl border border-line/10 bg-canvas/40 px-3 text-xs text-ink-3 placeholder:text-ink-muted focus:outline-none"
                />
              ) : (
                <input
                  id="sig-custom-name"
                  type="text"
                  value={activeSignatureConfig.signatoryName ?? ''}
                  onChange={(e) =>
                    updateActiveAccountSignature(
                      {
                        nameSource: 'custom',
                        signatoryName: e.target.value,
                      },
                      false,
                    )
                  }
                  onBlur={() => onSavePdfSettings(draft)}
                  placeholder="Masukkan nama"
                  className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              )}
            </div>

            <div className="border-t border-line/10 pt-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="sig-city-location"
                  className="text-[11px] font-medium text-ink-3"
                >
                  Lokasi Tanggal Tanda Tangan
                </label>
                {previewCity && (
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveAccountSignature({cityOrLocation: ''}, true)
                    }
                    className="cursor-pointer text-[11px] font-semibold text-ink-muted transition-colors hover:text-accent"
                  >
                    Hapus
                  </button>
                )}
              </div>
              <input
                id="sig-city-location"
                type="text"
                value={activeSignatureConfig.cityOrLocation ?? ''}
                onChange={(e) =>
                  updateActiveAccountSignature(
                    {cityOrLocation: e.target.value},
                    false,
                  )
                }
                onBlur={(e) =>
                  updateActiveAccountSignature(
                    {cityOrLocation: e.target.value},
                    true,
                  )
                }
                placeholder="Contoh: Tangerang (opsional)"
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-ink-muted">
                Pratinjau tanggal PDF:{' '}
                <span className="font-medium text-ink-2">
                  {signatureDatePreview}
                </span>
              </p>
            </div>

            <div className="border-t border-line/10 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-ink-3">
                    Tampilkan Jabatan
                  </span>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {(activeSignatureConfig.showTitle ?? true)
                      ? `Jabatan ${activeRoleLabel} tampil di tanda tangan PDF`
                      : 'Jabatan disembunyikan dari tanda tangan PDF'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={activeSignatureConfig.showTitle ?? true}
                  aria-label="Tampilkan Jabatan di Tanda Tangan"
                  onClick={() =>
                    updateActiveAccountSignature(
                      {showTitle: !(activeSignatureConfig.showTitle ?? true)},
                      true,
                    )
                  }
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-ink-3"
                >
                  <span>
                    {(activeSignatureConfig.showTitle ?? true)
                      ? 'Aktif'
                      : 'Nonaktif'}
                  </span>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      (activeSignatureConfig.showTitle ?? true)
                        ? 'bg-accent'
                        : 'bg-line/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                        (activeSignatureConfig.showTitle ?? true)
                          ? 'translate-x-[18px] bg-on-accent'
                          : 'translate-x-[3px] bg-ink-3'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* BAGIAN 5: JUDUL, KERTAS, MARGIN & ORIENTASI */}
        <section className="space-y-4 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px] backdrop-saturate-150">
          <h2 className="text-sm font-bold text-ink">
            Judul, Kertas &amp; Margin PDF
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="pdf-header-title"
                  className="text-xs font-medium text-ink-3"
                >
                  Judul Laporan
                </label>
                <SourceModeToggle
                  value={draft.titleSource}
                  fileLabel={isUsingSystemTemplate ? 'Otomatis' : 'Ikut File'}
                  ariaLabel="Sumber judul laporan"
                  onChange={(next) =>
                    setDraft((prev) => ({...prev, titleSource: next}))
                  }
                />
              </div>
              {draft.titleSource === 'file' && referenceDetectedTemplate ? (
                <div className="flex h-11 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-3">
                  <span className="truncate">
                    {referenceDetectedTemplate.detectedTitle
                      ? `Dari file: ${referenceDetectedTemplate.detectedTitle}`
                      : `Standar: ${draft.headerTitle || 'Laporan Penjualan'}`}
                  </span>
                </div>
              ) : (
                <input
                  id="pdf-header-title"
                  type="text"
                  value={draft.titleSource === 'file' ? '' : draft.headerTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      titleSource: val.trim() ? 'manual' : 'file',
                      headerTitle: val || 'Laporan Penjualan',
                    }));
                  }}
                  placeholder="Otomatis sesuai kategori (atau ketik judul khusus)"
                  className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="pdf-header-subtitle"
                  className="text-xs font-medium text-ink-3"
                >
                  Subjudul / Periode Laporan
                </label>
                <SourceModeToggle
                  value={draft.subtitleSource}
                  fileLabel={isUsingSystemTemplate ? 'Otomatis' : 'Ikut File'}
                  ariaLabel="Sumber subjudul laporan"
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      subtitleSource: next,
                    }))
                  }
                />
              </div>
              {draft.subtitleSource === 'file' && referenceDetectedTemplate ? (
                <div className="flex h-11 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-3">
                  <span className="truncate">
                    {referenceDetectedTemplate.detectedSubtitle
                      ? `Dari file: ${referenceDetectedTemplate.detectedSubtitle}`
                      : draft.headerSubtitle
                        ? `Standar: ${draft.headerSubtitle}`
                        : 'Otomatis periode & kategori'}
                  </span>
                </div>
              ) : (
                <input
                  id="pdf-header-subtitle"
                  type="text"
                  value={
                    draft.subtitleSource === 'file' ? '' : draft.headerSubtitle
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((prev) => ({
                      ...prev,
                      subtitleSource: val.trim() ? 'manual' : 'file',
                      headerSubtitle: val,
                    }));
                  }}
                  placeholder="Otomatis periode tanggal/bulan (atau ketik manual)"
                  className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              )}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="pdf-export-filename"
                className="text-xs font-medium text-ink-3"
              >
                Nama File Saat Eksport (PDF &amp; CSV)
              </label>
              {draft.exportFileName?.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    persistDraft((prev) => ({...prev, exportFileName: ''}))
                  }
                  className="cursor-pointer text-[11px] font-semibold text-ink-muted transition-colors hover:text-accent"
                >
                  Reset Default
                </button>
              )}
            </div>
            <input
              id="pdf-export-filename"
              type="text"
              value={draft.exportFileName ?? ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  exportFileName: e.target.value,
                }))
              }
              onBlur={() => onSavePdfSettings(draft)}
              placeholder="Contoh: Laporan {jenis} {toko} - {tanggal} (kosong = default)"
              className="h-11 w-full rounded-xl border border-line/15 bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-ink-muted">Sisipkan:</span>
              {(
                [
                  '{toko}',
                  '{jenis}',
                  '{periode}',
                  '{kategori}',
                  '{tanggal}',
                ] as const
              ).map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => handleInsertFilenameToken(token)}
                  className="cursor-pointer rounded-lg border border-line/15 bg-canvas px-2 py-0.5 text-[11px] font-medium text-ink-2 transition-colors hover:border-accent/45 hover:text-accent"
                >
                  {token}
                </button>
              ))}
            </div>
            <p className="mt-1.5 truncate text-[11px] text-ink-muted">
              Pratinjau nama file:{' '}
              <span className="font-medium text-ink-2">
                {exportFileNamePreview}
              </span>
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-3">
                Ukuran Kertas
              </span>
              <SourceModeToggle
                value={draft.paperSizeSource}
                fileLabel={isUsingSystemTemplate ? 'Otomatis' : 'Ikut File'}
                ariaLabel="Sumber ukuran kertas"
                onChange={(next) =>
                  setDraft((prev) => ({...prev, paperSizeSource: next}))
                }
              />
            </div>
            {draft.paperSizeSource === 'file' ? (
              <div className="flex h-10 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-3">
                <span>
                  {referenceDetectedTemplate?.detectedPaperSize
                    ? `Otomatis ikut file (${getPaperLabel(referenceDetectedTemplate.detectedPaperSize)})`
                    : `Fallback standar (${getPaperLabel(draft.defaultPaperSize)})`}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {PAPER_LABELS.map((item) => {
                  const isSelected = draft.defaultPaperSize === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          defaultPaperSize: item.id,
                        }))
                      }
                      className={`min-h-[38px] cursor-pointer rounded-xl border px-2 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-line/15 bg-canvas text-ink-3 hover:border-line/25'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-3">
                  Orientasi
                </span>
                <SourceModeToggle
                  value={draft.orientationSource}
                  fileLabel={isUsingSystemTemplate ? 'Otomatis' : 'Ikut File'}
                  ariaLabel="Sumber orientasi"
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      orientationSource: next,
                    }))
                  }
                />
              </div>
              {draft.orientationSource === 'file' ? (
                <div className="flex h-10 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-3">
                  {referenceDetectedTemplate?.detectedOrientation
                    ? `Dari file: ${referenceDetectedTemplate.detectedOrientation === 'landscape' ? 'Landscape' : 'Portrait'}`
                    : 'Default Matriks: Landscape'}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {(['portrait', 'landscape'] as PdfOrientation[]).map((ori) => {
                    const isSelected = draft.orientation === ori;
                    return (
                      <button
                        key={ori}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            orientation: ori,
                          }))
                        }
                        className={`min-h-[38px] cursor-pointer rounded-xl border px-3 text-xs font-semibold capitalize transition-colors ${
                          isSelected
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/15 bg-canvas text-ink-3 hover:border-line/25'
                        }`}
                      >
                        {ori === 'portrait' ? 'Portrait' : 'Landscape'}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-3">Margin</span>
                <SourceModeToggle
                  value={draft.marginSource}
                  fileLabel={isUsingSystemTemplate ? 'Otomatis' : 'Ikut File'}
                  ariaLabel="Sumber margin"
                  onChange={(next) =>
                    setDraft((prev) => ({...prev, marginSource: next}))
                  }
                />
              </div>
              {draft.marginSource === 'file' ? (
                <div className="flex h-10 items-center rounded-xl border border-line/10 bg-canvas/40 px-3.5 text-xs text-ink-3">
                  {referenceDetectedTemplate?.detectedMargin
                    ? `Dari file: ${getMarginLabel(referenceDetectedTemplate.detectedMargin)}`
                    : 'Default Matriks: Sempit'}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {MARGIN_LABELS.map((m) => {
                    const isSelected = draft.margin === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          setDraft((prev) => ({...prev, margin: m.id}))
                        }
                        className={`min-h-[38px] cursor-pointer rounded-xl border px-2 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'border-accent bg-accent/15 text-accent'
                            : 'border-line/15 bg-canvas text-ink-3 hover:border-line/25'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-3">
              Gaya Tabel Laporan
            </span>
            <div className="grid grid-cols-3 gap-2">
              {TABLE_STYLE_LABELS.map((opt) => {
                const isSelected = draft.tableStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setDraft((prev) => ({...prev, tableStyle: opt.id}))
                    }
                    className={`min-h-[38px] cursor-pointer rounded-xl border px-2 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/15 bg-canvas text-ink-3 hover:border-line/25'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <button
          type="submit"
          className="min-h-[46px] w-full cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover"
        >
          Simpan Pengaturan Report
        </button>
      </form>
    </div>
  );
}
