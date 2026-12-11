import {useRef, useState, type ChangeEvent} from 'react';
import {
  IoArrowBack,
  IoCheckmarkCircleOutline,
  IoCloudDownloadOutline,
  IoCloudUploadOutline,
  IoClose,
  IoDocumentTextOutline,
  IoServerOutline,
  IoWarningOutline,
} from 'react-icons/io5';
import {
  createEposBackupFile,
  parseEposBackupFile,
  type EposBackupData,
} from '../data/masterDataStore.ts';
import type {ConfirmDialogState} from './ConfirmDialog.tsx';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsBackupSectionProps {
  backupData: EposBackupData;
  lastBackupAt: string | null;
  onBackupCompleted: (isoTimestamp: string) => void;
  onRestoreBackup: (data: EposBackupData) => void;
  onRunHeavyTask?: (task: () => void | Promise<void>) => Promise<void>;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
  onBack: () => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

interface PendingRestorePreview {
  fileName: string;
  fileSizeKb: number;
  exportedAt: string;
  data: EposBackupData;
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function buildBackupFilename(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `epos-backup-${yyyy}${mm}${dd}-${hh}${min}.json`;
}

export default function SettingsBackupSection({
  backupData,
  lastBackupAt,
  onBackupCompleted,
  onRestoreBackup,
  onRunHeavyTask,
  onRequestConfirm,
  onBack,
  onNotify,
}: SettingsBackupSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingRestore, setPendingRestore] =
    useState<PendingRestorePreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleDownloadBackup = () => {
    const executeBackup = () => {
      try {
        const payload = createEposBackupFile(backupData);
        const jsonText = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonText], {
          type: 'application/json;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = buildBackupFilename();
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        onBackupCompleted(payload.exportedAt);
        onNotify('File backup (.json) berhasil diunduh', 'success');
      } catch {
        onNotify('Gagal membuat file backup', 'error');
      }
    };

    const totalRecords =
      backupData.products.length + backupData.transactions.length;
    if (onRunHeavyTask && totalRecords >= 40) {
      void onRunHeavyTask(executeBackup);
    } else {
      executeBackup();
    }
  };

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const executeParse = async () => {
      setParseError(null);
      try {
        const text = await file.text();
        const parsed = parseEposBackupFile(text);
        setPendingRestore({
          fileName: file.name,
          fileSizeKb: Math.max(1, Math.round(file.size / 1024)),
          exportedAt: parsed.exportedAt,
          data: parsed.data,
        });
        onNotify(`File "${file.name}" siap di-restore`, 'info');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal membaca file backup';
        setPendingRestore(null);
        setParseError(msg);
        onNotify(msg, 'error');
      }
    };

    if (onRunHeavyTask && file.size >= 20 * 1024) {
      await onRunHeavyTask(executeParse);
    } else {
      await executeParse();
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    const target = pendingRestore;
    onRequestConfirm({
      title: 'Pulihkan Data dari Backup?',
      message: `Seluruh data saat ini akan diganti dengan isi file "${target.fileName}" (${target.data.products.length} produk, ${target.data.transactions.length} transaksi, ${target.data.staffList.length} akun staff).`,
      confirmLabel: 'Ya, Restore Data',
      onConfirm: () => {
        const executeRestore = () => {
          onRestoreBackup(target.data);
          setPendingRestore(null);
          setParseError(null);
          onNotify(
            `Data berhasil dipulihkan dari "${target.fileName}"`,
            'success',
          );
        };
        const totalRecords =
          target.data.products.length + target.data.transactions.length;
        if (onRunHeavyTask && totalRecords >= 40) {
          void onRunHeavyTask(executeRestore);
        } else {
          executeRestore();
        }
      },
    });
  };

  const templateCount =
    backupData.pdfSettings.weeklyTemplates.length +
    backupData.pdfSettings.monthlyTemplates.length;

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
      </div>

      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
          <IoServerOutline className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold text-ink">Backup & Restore</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Cadangkan seluruh data toko ke file JSON atau pulihkan data dari cadangan.
          </p>
        </div>
      </div>

      {/* Ringkasan Data Tersimpan */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/90 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">Ringkasan Data Saat Ini</h2>
          <span className="text-[11px] text-ink-muted">
            {lastBackupAt
              ? `Backup terakhir: ${formatDateTime(lastBackupAt)}`
              : 'Belum pernah dibackup'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[
            {label: 'Kategori', value: backupData.categories.length},
            {label: 'Produk', value: backupData.products.length},
            {label: 'Transaksi', value: backupData.transactions.length},
            {label: 'Bayar Nanti', value: backupData.payLaterOrders.length},
            {label: 'Staff', value: backupData.staffList.length},
            {label: 'Template', value: templateCount},
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-line/10 bg-canvas/70 px-2.5 py-2 text-center"
            >
              <span className="block text-base font-bold tabular-nums text-ink">
                {stat.value}
              </span>
              <span className="mt-0.5 block text-[10px] font-medium text-ink-muted">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Backup Card */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/90 p-4">
        <div>
          <h2 className="text-sm font-bold text-ink">Cadangkan Data (Backup)</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Unduh salinan lengkap produk, kategori, riwayat transaksi, pesanan bayar nanti, akun staff, tema, dan pengaturan PDF dalam satu file `.json`.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadBackup}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-on-accent transition-colors hover:bg-accent-hover active:scale-[0.99]"
        >
          <IoCloudDownloadOutline className="h-5 w-5" aria-hidden="true" />
          <span>Download File Backup (.json)</span>
        </button>
      </div>

      {/* Restore Card */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/90 p-4">
        <div>
          <h2 className="text-sm font-bold text-ink">Pulihkan Data (Restore)</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Pilih file backup `.json` E·POS untuk mengembalikan data toko. Anda dapat meninjau isi file terlebih dahulu sebelum diterapkan.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => void handleSelectRestoreFile(e)}
          className="hidden"
        />

        {!pendingRestore ? (
          <div className="flex min-h-[96px] items-center justify-center rounded-xl border border-dashed border-line/20 bg-canvas/55 p-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-accent/45 bg-accent/15 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
            >
              <IoCloudUploadOutline className="h-4 w-4" aria-hidden="true" />
              <span>Pilih File Backup (.json)</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-accent/45 bg-accent/[0.07] p-3.5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
                  <IoDocumentTextOutline className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">
                    {pendingRestore.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {pendingRestore.fileSizeKb} KB · Dibuat{' '}
                    {formatDateTime(pendingRestore.exportedAt)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                aria-label="Batalkan pilihan file restore"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line/[0.08] hover:text-ink"
              >
                <IoClose className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
              <span className="tabular-nums">
                {pendingRestore.data.categories.length} kategori
              </span>
              <span aria-hidden="true" className="text-ink-subtle">
                ·
              </span>
              <span className="tabular-nums">
                {pendingRestore.data.products.length} produk
              </span>
              <span aria-hidden="true" className="text-ink-subtle">
                ·
              </span>
              <span className="tabular-nums">
                {pendingRestore.data.transactions.length} transaksi
              </span>
              <span aria-hidden="true" className="text-ink-subtle">
                ·
              </span>
              <span className="tabular-nums">
                {pendingRestore.data.staffList.length} staff
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] cursor-pointer rounded-xl border border-line/15 bg-canvas px-3 py-1.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-line/[0.06]"
              >
                Ganti File
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-1.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
              >
                <IoCheckmarkCircleOutline
                  className="h-4 w-4"
                  aria-hidden="true"
                />
                <span>Terapkan Restore</span>
              </button>
            </div>
          </div>
        )}

        {parseError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            <IoWarningOutline
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{parseError}</span>
          </div>
        )}
      </div>
    </div>
  );
}
