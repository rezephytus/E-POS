import {useEffect, useMemo, useState} from 'react';
import {
  IoBluetoothOutline,
  IoCheckmarkCircleOutline,
  IoDocumentTextOutline,
  IoHardwareChipOutline,
  IoLinkOutline,
  IoOptionsOutline,
  IoPrintOutline,
  IoReceiptOutline,
  IoRefreshOutline,
  IoUnlinkOutline,
  IoWifiOutline,
} from 'react-icons/io5';
import {
  DEFAULT_RECEIPT_SETTINGS,
  type ReceiptSettings,
  type SerialBaudRateOption,
  type ThermalConnectionType,
} from '../data/masterDataStore.ts';
import {
  connectBluetoothThermalPrinter,
  connectSerialThermalPrinter,
  disconnectThermalPrinter,
  getActiveThermalPrinterSession,
  getThermalPrinterCapabilities,
  printThermalReceipt,
  subscribeThermalPrinterSession,
  type PrintableReceiptData,
} from '../utils/thermalPrinter.ts';
import type {ToastTone} from './ToastContainer.tsx';

interface SettingsReceiptSectionProps {
  receiptSettings: ReceiptSettings;
  onSaveReceiptSettings: (next: ReceiptSettings) => void;
  storeName: string;
  storeAddress: string;
  branchName: string;
  cashierName: string;
  storeLogoDataUrl?: string;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const BAUD_RATE_OPTIONS: ReadonlyArray<SerialBaudRateOption> = [
  9600,
  19200,
  38400,
  115200,
];

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-ink">{label}</p>
        {description && (
          <p className="mt-0.5 text-[11px] text-ink-muted">{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className="flex min-h-[32px] shrink-0 cursor-pointer items-center justify-center rounded-lg px-0.5"
      >
        <span
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 ${
            checked ? 'bg-accent' : 'bg-line/20'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform duration-150 ${
              checked
                ? 'translate-x-[18px] bg-on-accent'
                : 'translate-x-[3px] bg-ink-3'
            }`}
          />
        </span>
      </button>
    </div>
  );
}

export default function SettingsReceiptSection({
  receiptSettings,
  onSaveReceiptSettings,
  storeName,
  storeAddress,
  branchName,
  cashierName,
  storeLogoDataUrl,
  onNotify,
}: SettingsReceiptSectionProps) {
  const [printerSession, setPrinterSession] = useState(
    getActiveThermalPrinterSession,
  );
  const [connecting, setConnecting] = useState(false);
  const [printingTest, setPrintingTest] = useState(false);
  const capabilities = useMemo(() => getThermalPrinterCapabilities(), []);

  useEffect(() => {
    setPrinterSession(getActiveThermalPrinterSession());
    return subscribeThermalPrinterSession(() => {
      setPrinterSession(getActiveThermalPrinterSession());
    });
  }, []);

  const update = (patch: Partial<ReceiptSettings>) => {
    onSaveReceiptSettings({
      ...receiptSettings,
      ...patch,
    });
  };

  const handleReset = () => {
    onSaveReceiptSettings(DEFAULT_RECEIPT_SETTINGS);
    onNotify('Pengaturan struk dikembalikan ke standar awal', 'info');
  };

  const handleConnectPrinter = async () => {
    if (receiptSettings.connectionType === 'system') {
      onNotify(
        'Mode Printer Sistem / Wi-Fi siap digunakan lewat dialog cetak.',
        'info',
      );
      return;
    }

    setConnecting(true);
    try {
      const result =
        receiptSettings.connectionType === 'bluetooth'
          ? await connectBluetoothThermalPrinter()
          : await connectSerialThermalPrinter(receiptSettings.serialBaudRate);
      update({printerName: result.deviceName});
      onNotify(`Terhubung ke ${result.deviceName}`, 'success');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal menghubungkan printer.';
      if (!message.toLowerCase().includes('cancel')) {
        onNotify(message, 'error');
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectPrinter = async () => {
    await disconnectThermalPrinter();
    onNotify('Koneksi printer thermal diputuskan', 'info');
  };

  const handlePrintTest = async () => {
    const sampleData: PrintableReceiptData = {
      storeName: storeName || 'Toko E·POS',
      storeAddress,
      branchName,
      cashierName: cashierName || 'Kasir',
      storeLogoDataUrl,
      orderNumber: 'OUT-261214001',
      dateTimeLabel: '14 Des 2026 14:30',
      items: [
        {
          name: 'Kopi Susu Gula Aren',
          qty: 2,
          unitPrice: 15000,
          subtotal: 30000,
          unitLabel: 'pcs',
        },
        {
          name: 'Fitbar Choco Delight',
          qty: 1,
          unitPrice: 12000,
          subtotal: 12000,
          unitLabel: 'pcs',
        },
      ],
      subtotal: 42000,
      promoDiscount: 4200,
      paymentLabel: 'Bayar (Tunai)',
    };

    setPrintingTest(true);
    try {
      const transport = await printThermalReceipt(sampleData, receiptSettings);
      if (transport === 'bluetooth') {
        onNotify('Tes cetak dikirim ke printer thermal Bluetooth', 'success');
      } else if (transport === 'usb-serial') {
        onNotify('Tes cetak dikirim ke printer thermal USB Serial', 'success');
      } else {
        onNotify('Membuka dialog tes cetak struk', 'info');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal melakukan tes cetak struk',
        'error',
      );
    } finally {
      setPrintingTest(false);
    }
  };

  const previewTitle =
    receiptSettings.headerTitle.trim() || storeName || 'Toko E·POS';
  const sampleSubtotal = 42000;
  const sampleDiscount = receiptSettings.showPromoDiscount ? 4200 : 0;
  const sampleAfterDiscount = sampleSubtotal - sampleDiscount;
  const sampleService = receiptSettings.showServiceCharge
    ? Math.round(
        (sampleAfterDiscount * receiptSettings.serviceChargePercent) / 100,
      )
    : 0;
  const sampleTax = receiptSettings.showTaxLine
    ? Math.round(
        ((sampleAfterDiscount + sampleService) * receiptSettings.taxPercent) /
          100,
      )
    : 0;
  const sampleGrandTotal = sampleAfterDiscount + sampleService + sampleTax;

  const isDirectTransport =
    receiptSettings.connectionType === 'bluetooth' ||
    receiptSettings.connectionType === 'usb-serial';
  const isUnsupportedDirectMode =
    (receiptSettings.connectionType === 'bluetooth' &&
      !capabilities.bluetoothSupported) ||
    (receiptSettings.connectionType === 'usb-serial' &&
      !capabilities.serialSupported);

  return (
    <div className="space-y-4 pb-10">
      {/* Hubungkan Printer Thermal (Paling Utama) */}
      <div className="space-y-3.5 rounded-2xl border border-accent/25 bg-surface/75 p-4 backdrop-blur-[10px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoPrintOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Hubungkan Printer Thermal
            </span>
          </div>

          {printerSession.connected ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-500">
              <IoCheckmarkCircleOutline
                className="h-3.5 w-3.5"
                aria-hidden="true"
              />
              <span>Terhubung: {printerSession.deviceName}</span>
            </span>
          ) : receiptSettings.connectionType === 'system' ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/15 px-2 py-0.5 text-[11px] font-bold text-accent">
              <IoWifiOutline className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Siap (Dialog Cetak Sistem / Wi-Fi)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-500">
              <span>Belum Terhubung</span>
            </span>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          Pilih jalur koneksi printer kasir (58mm/80mm): langsung via Bluetooth
          ESC/POS, kabel USB Serial, atau Printer Sistem / Wi-Fi / LAN.
        </p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              {
                id: 'system',
                label: 'Printer Sistem / Wi-Fi',
                sub: 'Driver OS, LAN, Wi-Fi',
                icon: IoWifiOutline,
              },
              {
                id: 'bluetooth',
                label: 'Bluetooth Thermal',
                sub: 'Web Bluetooth ESC/POS',
                icon: IoBluetoothOutline,
              },
              {
                id: 'usb-serial',
                label: 'USB / Serial',
                sub: 'Kabel USB ESC/POS',
                icon: IoHardwareChipOutline,
              },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = receiptSettings.connectionType === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  update({connectionType: mode.id as ThermalConnectionType})
                }
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-accent bg-accent/15 text-ink'
                    : 'border-line/15 bg-canvas/55 text-ink-3 hover:border-line/30 hover:text-ink'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-accent' : 'text-ink-muted'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{mode.label}</p>
                  <p className="truncate text-[10px] text-ink-muted">
                    {mode.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="receipt-printer-name"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Nama / Label Printer
            </label>
            <input
              id="receipt-printer-name"
              type="text"
              value={receiptSettings.printerName}
              onChange={(e) => update({printerName: e.target.value})}
              placeholder="Contoh: Epson TM-T82 / RPP02N Bluetooth"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          {receiptSettings.connectionType === 'usb-serial' ? (
            <div>
              <label
                htmlFor="receipt-baud-rate"
                className="mb-1.5 block text-xs font-medium text-ink-3"
              >
                Kecepatan Baud Rate USB
              </label>
              <select
                id="receipt-baud-rate"
                value={receiptSettings.serialBaudRate}
                onChange={(e) =>
                  update({
                    serialBaudRate: Number(
                      e.target.value,
                    ) as SerialBaudRateOption,
                  })
                }
                className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs font-semibold tabular-nums text-ink focus:border-accent focus:outline-none"
              >
                {BAUD_RATE_OPTIONS.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate} bps
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-end">
              <p className="rounded-xl border border-line/12 bg-canvas/45 px-3 py-2.5 text-[11px] text-ink-muted">
                {receiptSettings.connectionType === 'bluetooth'
                  ? 'Nyalakan Bluetooth printer thermal, lalu tekan Hubungkan Printer untuk pairing.'
                  : 'Memakai printer default browser/OS (USB, Wi-Fi, LAN, atau Simpan PDF).'}
              </p>
            </div>
          )}
        </div>

        {isUnsupportedDirectMode && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-400">
            Browser atau mode preview saat ini membatasi akses{' '}
            {receiptSettings.connectionType === 'bluetooth'
              ? 'Web Bluetooth'
              : 'Web Serial'}
            . Buka di Chrome/Edge desktop atau gunakan{' '}
            <strong className="font-bold">Printer Sistem / Wi-Fi</strong> untuk
            mencetak ke printer thermal yang terpasang di perangkat.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {isDirectTransport && (
            <button
              type="button"
              disabled={connecting}
              onClick={handleConnectPrinter}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <IoLinkOutline className="h-4 w-4" aria-hidden="true" />
              <span>
                {connecting
                  ? 'Menghubungkan...'
                  : printerSession.connected
                    ? 'Ganti Printer'
                    : 'Hubungkan Printer'}
              </span>
            </button>
          )}

          {printerSession.connected && (
            <button
              type="button"
              onClick={handleDisconnectPrinter}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-bold text-rose-500 transition-colors hover:bg-rose-500/15"
            >
              <IoUnlinkOutline className="h-4 w-4" aria-hidden="true" />
              <span>Putuskan</span>
            </button>
          )}

          <button
            type="button"
            disabled={printingTest}
            onClick={handlePrintTest}
            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/15 bg-canvas/55 px-3.5 text-xs font-bold text-ink transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IoPrintOutline className="h-4 w-4" aria-hidden="true" />
            <span>{printingTest ? 'Mencetak...' : 'Tes Cetak'}</span>
          </button>
        </div>

        {isDirectTransport && (
          <div className="divide-y divide-line/10 border-t border-line/10 pt-1">
            <ToggleRow
              label="Potong Kertas Otomatis (Auto-Cut)"
              description="Kirim perintah ESC/POS pemotong kertas otomatis setelah struk selesai."
              checked={receiptSettings.autoCutPaper}
              onToggle={() =>
                update({autoCutPaper: !receiptSettings.autoCutPaper})
              }
            />
            <ToggleRow
              label="Buka Laci Kasir (Cash Drawer)"
              description="Picu laci uang kasir (RJ11/DK) secara otomatis setiap selesai mencetak struk."
              checked={receiptSettings.openCashDrawer}
              onToggle={() =>
                update({openCashDrawer: !receiptSettings.openCashDrawer})
              }
            />
          </div>
        )}
      </div>

      {/* Kertas & Opsi Cetak */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoPrintOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Kertas &amp; Opsi Cetak
            </span>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-line/15 bg-canvas/55 px-2.5 text-[11px] font-semibold text-ink-3 hover:text-ink"
          >
            <IoRefreshOutline className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Default</span>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-3">
              Lebar Kertas Thermal
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line/15 bg-canvas/55 p-1">
              {(['58mm', '80mm'] as const).map((width) => (
                <button
                  key={width}
                  type="button"
                  onClick={() => update({paperWidth: width})}
                  className={`h-9 cursor-pointer rounded-lg text-xs font-bold transition-colors ${
                    receiptSettings.paperWidth === width
                      ? 'bg-accent text-on-accent'
                      : 'text-ink-3 hover:text-ink'
                  }`}
                >
                  Thermal {width}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line/12 bg-canvas/45 px-3 py-1.5">
            <ToggleRow
              label="Salinan Cetak Struk (Copies)"
              description={
                receiptSettings.enableCopies !== false
                  ? 'Aktif — atur jumlah rangkap salinan struk yang ingin dicetak.'
                  : 'Nonaktif (Mati) — hanya mencetak 1 struk utama tanpa salinan tambahan.'
              }
              checked={receiptSettings.enableCopies !== false}
              onToggle={() =>
                update({enableCopies: receiptSettings.enableCopies === false})
              }
            />
            {receiptSettings.enableCopies !== false && (
              <div className="border-t border-line/10 pt-2.5 pb-1.5">
                <label
                  htmlFor="receipt-copies"
                  className="mb-1.5 block text-xs font-medium text-ink-3"
                >
                  Jumlah Salinan Cetak
                </label>
                <input
                  id="receipt-copies"
                  type="number"
                  min={1}
                  max={5}
                  value={receiptSettings.copies}
                  onChange={(e) =>
                    update({
                      copies: Math.min(
                        5,
                        Math.max(1, Number(e.target.value) || 1),
                      ),
                    })
                  }
                  className="h-10 w-full rounded-xl border border-line/15 bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-accent focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>

        <div className="divide-y divide-line/10 border-t border-line/10 pt-1">
          <ToggleRow
            label="Cetak Otomatis Saat Checkout"
            description="Kirim struk ke printer thermal atau buka dialog cetak secara otomatis setelah transaksi kasir selesai."
            checked={receiptSettings.autoPrintOnCheckout}
            onToggle={() =>
              update({
                autoPrintOnCheckout: !receiptSettings.autoPrintOnCheckout,
              })
            }
          />
          <ToggleRow
            label="Tampilkan Logo Toko"
            description="Menampilkan logo toko yang diunggah pada bagian atas struk."
            checked={receiptSettings.showLogo}
            onToggle={() => update({showLogo: !receiptSettings.showLogo})}
          />
        </div>
      </div>

      {/* Header & Detail Pesanan */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="flex items-center gap-2">
          <IoDocumentTextOutline
            className="h-4 w-4 text-accent"
            aria-hidden="true"
          />
          <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            Header &amp; Detail Pesanan
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="receipt-header-title"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Judul Struk Kustom
            </label>
            <input
              id="receipt-header-title"
              type="text"
              value={receiptSettings.headerTitle}
              onChange={(e) => update({headerTitle: e.target.value})}
              placeholder={storeName || 'Mengikuti nama toko aktif'}
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="receipt-header-subtitle"
              className="mb-1.5 block text-xs font-medium text-ink-3"
            >
              Subjudul Struk
            </label>
            <input
              id="receipt-header-subtitle"
              type="text"
              value={receiptSettings.headerSubtitle}
              onChange={(e) => update({headerSubtitle: e.target.value})}
              placeholder="Struk Penjualan Resmi"
              className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-line/10 border-t border-line/10 pt-1">
          <ToggleRow
            label="Tampilkan Alamat Toko"
            checked={receiptSettings.showAddress}
            onToggle={() => update({showAddress: !receiptSettings.showAddress})}
          />
          <ToggleRow
            label="Tampilkan Nama Cabang"
            checked={receiptSettings.showBranchName}
            onToggle={() =>
              update({showBranchName: !receiptSettings.showBranchName})
            }
          />
          <ToggleRow
            label="Tampilkan Nomor Struk / Faktur"
            checked={receiptSettings.showOrderNumber}
            onToggle={() =>
              update({showOrderNumber: !receiptSettings.showOrderNumber})
            }
          />
          <ToggleRow
            label="Tampilkan Tanggal & Waktu"
            checked={receiptSettings.showDateTime}
            onToggle={() =>
              update({showDateTime: !receiptSettings.showDateTime})
            }
          />
          <ToggleRow
            label="Tampilkan Nama Kasir"
            checked={receiptSettings.showCashierName}
            onToggle={() =>
              update({showCashierName: !receiptSettings.showCashierName})
            }
          />
        </div>
      </div>

      {/* Rincian Item, Pajak & Biaya Layanan */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="flex items-center gap-2">
          <IoOptionsOutline
            className="h-4 w-4 text-accent"
            aria-hidden="true"
          />
          <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            Rincian Item, Pajak &amp; Biaya Layanan
          </span>
        </div>

        <div className="divide-y divide-line/10">
          <ToggleRow
            label="Tampilkan Harga Satuan Item"
            description="Mencetak jumlah × harga satuan pada tiap baris produk."
            checked={receiptSettings.showItemUnitPrice}
            onToggle={() =>
              update({showItemUnitPrice: !receiptSettings.showItemUnitPrice})
            }
          />
          <ToggleRow
            label="Tampilkan Baris Diskon Promo"
            description="Menampilkan total hemat promo aktif di bagian rincian struk."
            checked={receiptSettings.showPromoDiscount}
            onToggle={() =>
              update({showPromoDiscount: !receiptSettings.showPromoDiscount})
            }
          />
          <ToggleRow
            label="Tampilkan Rincian Pembayaran & Kembalian"
            checked={receiptSettings.showPaymentDetails}
            onToggle={() =>
              update({showPaymentDetails: !receiptSettings.showPaymentDetails})
            }
          />
          <ToggleRow
            label="Sertakan Baris Pajak"
            description="Menampilkan perhitungan pajak sebelum total akhir."
            checked={receiptSettings.showTaxLine}
            onToggle={() => update({showTaxLine: !receiptSettings.showTaxLine})}
          />
        </div>

        {receiptSettings.showTaxLine && (
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-line/12 bg-canvas/45 p-3">
            <div>
              <label
                htmlFor="receipt-tax-label"
                className="mb-1 block text-[11px] font-medium text-ink-muted"
              >
                Label Pajak
              </label>
              <input
                id="receipt-tax-label"
                type="text"
                value={receiptSettings.taxLabel}
                onChange={(e) => update({taxLabel: e.target.value})}
                placeholder="Pajak (PPN)"
                className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="receipt-tax-percent"
                className="mb-1 block text-[11px] font-medium text-ink-muted"
              >
                Tarif Pajak (%)
              </label>
              <input
                id="receipt-tax-percent"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={receiptSettings.taxPercent}
                onChange={(e) =>
                  update({
                    taxPercent: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0),
                    ),
                  })
                }
                className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="border-t border-line/10 pt-1">
          <ToggleRow
            label="Sertakan Biaya Layanan (Service)"
            description="Tambahkan persentase biaya layanan opsional untuk pesanan F&B / dine-in."
            checked={receiptSettings.showServiceCharge}
            onToggle={() =>
              update({showServiceCharge: !receiptSettings.showServiceCharge})
            }
          />
        </div>

        {receiptSettings.showServiceCharge && (
          <div className="rounded-xl border border-line/12 bg-canvas/45 p-3">
            <label
              htmlFor="receipt-service-percent"
              className="mb-1 block text-[11px] font-medium text-ink-muted"
            >
              Biaya Layanan (%)
            </label>
            <input
              id="receipt-service-percent"
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={receiptSettings.serviceChargePercent}
              onChange={(e) =>
                update({
                  serviceChargePercent: Math.min(
                    100,
                    Math.max(0, Number(e.target.value) || 0),
                  ),
                })
              }
              className="h-9 w-full rounded-lg border border-line/15 bg-surface px-2.5 text-xs tabular-nums text-ink focus:border-accent focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Catatan Footer */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <span className="block text-xs font-bold tracking-wide text-ink-2 uppercase">
          Catatan Footer Struk
        </span>

        <div>
          <label
            htmlFor="receipt-footer-primary"
            className="mb-1.5 block text-xs font-medium text-ink-3"
          >
            Ucapan Terima Kasih Utama
          </label>
          <input
            id="receipt-footer-primary"
            type="text"
            value={receiptSettings.footerMessage}
            onChange={(e) => update({footerMessage: e.target.value})}
            placeholder="Terima kasih atas kunjungan Anda!"
            className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="receipt-footer-secondary"
            className="mb-1.5 block text-xs font-medium text-ink-3"
          >
            Catatan Kebijakan / Pengembalian
          </label>
          <input
            id="receipt-footer-secondary"
            type="text"
            value={receiptSettings.secondaryFooterNote}
            onChange={(e) => update({secondaryFooterNote: e.target.value})}
            placeholder="Barang yang sudah dibeli tidak dapat ditukar atau dikembalikan."
            className="h-10 w-full rounded-xl border border-line/15 bg-canvas/55 px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Pratinjau Langsung Struk Thermal */}
      <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-[10px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IoReceiptOutline
              className="h-4 w-4 text-accent"
              aria-hidden="true"
            />
            <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
              Pratinjau Struk ({receiptSettings.paperWidth})
            </span>
          </div>
          <button
            type="button"
            onClick={handlePrintTest}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-on-accent transition-colors hover:bg-accent-hover"
          >
            <IoPrintOutline className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tes Cetak</span>
          </button>
        </div>

        <div className="flex justify-center rounded-xl border border-line/12 bg-canvas/50 p-4">
          <div
            className={`w-full rounded-lg border border-neutral-300 bg-white p-4 font-mono text-[11px] leading-relaxed text-neutral-900 shadow-sm ${
              receiptSettings.paperWidth === '58mm'
                ? 'max-w-[230px]'
                : 'max-w-[300px]'
            }`}
          >
            <div className="text-center">
              {receiptSettings.showLogo && storeLogoDataUrl && (
                <img
                  src={storeLogoDataUrl}
                  alt="Pratinjau Logo Toko"
                  className="mx-auto mb-1.5 max-h-10 object-contain"
                />
              )}
              <p className="text-sm font-bold">{previewTitle}</p>
              {receiptSettings.headerSubtitle.trim() && (
                <p className="text-[10px] text-neutral-600">
                  {receiptSettings.headerSubtitle.trim()}
                </p>
              )}
              {receiptSettings.showBranchName && branchName && (
                <p className="text-[10px] text-neutral-600">{branchName}</p>
              )}
              {receiptSettings.showAddress && storeAddress && (
                <p className="text-[10px] text-neutral-600">{storeAddress}</p>
              )}
            </div>

            <div className="my-2 border-t border-dashed border-neutral-400" />

            <div className="space-y-0.5 text-[10px]">
              {receiptSettings.showOrderNumber && (
                <div className="flex justify-between">
                  <span>No. Struk</span>
                  <span>OUT-261214001</span>
                </div>
              )}
              {receiptSettings.showDateTime && (
                <div className="flex justify-between">
                  <span>Tanggal</span>
                  <span>14 Des 2026 14:30</span>
                </div>
              )}
              {receiptSettings.showCashierName && (
                <div className="flex justify-between">
                  <span>Kasir</span>
                  <span>{cashierName || 'Kasir'}</span>
                </div>
              )}
            </div>

            <div className="my-2 border-t border-dashed border-neutral-400" />

            <div className="space-y-1.5 text-[10px]">
              <div>
                <p className="font-bold">Kopi Susu Gula Aren</p>
                <div className="flex justify-between">
                  <span>
                    2 x{' '}
                    {receiptSettings.showItemUnitPrice ? 'Rp 15.000' : 'pcs'}
                  </span>
                  <span>Rp 30.000</span>
                </div>
              </div>
              <div>
                <p className="font-bold">Fitbar Choco Delight</p>
                <div className="flex justify-between">
                  <span>
                    1 x{' '}
                    {receiptSettings.showItemUnitPrice ? 'Rp 12.000' : 'pcs'}
                  </span>
                  <span>Rp 12.000</span>
                </div>
              </div>
            </div>

            <div className="my-2 border-t border-dashed border-neutral-400" />

            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>Rp {sampleSubtotal.toLocaleString('id-ID')}</span>
              </div>
              {sampleDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon Promo</span>
                  <span>-Rp {sampleDiscount.toLocaleString('id-ID')}</span>
                </div>
              )}
              {sampleService > 0 && (
                <div className="flex justify-between">
                  <span>Layanan ({receiptSettings.serviceChargePercent}%)</span>
                  <span>Rp {sampleService.toLocaleString('id-ID')}</span>
                </div>
              )}
              {sampleTax > 0 && (
                <div className="flex justify-between">
                  <span>
                    {receiptSettings.taxLabel || 'Pajak'} (
                    {receiptSettings.taxPercent}%)
                  </span>
                  <span>Rp {sampleTax.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-xs font-bold">
                <span>TOTAL</span>
                <span>Rp {sampleGrandTotal.toLocaleString('id-ID')}</span>
              </div>
              {receiptSettings.showPaymentDetails && (
                <>
                  <div className="flex justify-between text-neutral-600">
                    <span>Bayar (Tunai)</span>
                    <span>Rp {sampleGrandTotal.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>Kembalian</span>
                    <span>Rp 0</span>
                  </div>
                </>
              )}
            </div>

            <div className="my-2 border-t border-dashed border-neutral-400" />

            <div className="text-center text-[10px]">
              {receiptSettings.footerMessage.trim() && (
                <p className="font-bold">
                  {receiptSettings.footerMessage.trim()}
                </p>
              )}
              {receiptSettings.secondaryFooterNote.trim() && (
                <p className="mt-0.5 text-neutral-600">
                  {receiptSettings.secondaryFooterNote.trim()}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
