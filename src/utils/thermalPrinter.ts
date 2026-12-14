import type {ReceiptSettings} from '../data/masterDataStore.ts';

export interface ReceiptLineItem {
  name: string;
  qty: number;
  unitPrice: number;
  subtotal: number;
  unitLabel?: string;
}

export interface PrintableReceiptData {
  storeName: string;
  storeAddress?: string;
  branchName?: string;
  cashierName?: string;
  storeLogoDataUrl?: string;
  orderNumber: string;
  dateTimeLabel: string;
  items: ReceiptLineItem[];
  subtotal: number;
  promoDiscount?: number;
  paymentLabel?: string;
  paidAmount?: number;
  changeAmount?: number;
}

interface BluetoothGattCharacteristicLike {
  properties?: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface BluetoothGattServiceLike {
  getCharacteristics: () => Promise<BluetoothGattCharacteristicLike[]>;
}

interface BluetoothGattServerLike {
  connected: boolean;
  connect: () => Promise<BluetoothGattServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BluetoothGattServiceLike[]>;
}

interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: BluetoothGattServerLike;
  addEventListener?: (event: string, handler: () => void) => void;
}

interface SerialPortWritableLike {
  getWriter: () => {
    write: (chunk: Uint8Array) => Promise<void>;
    releaseLock: () => void;
  };
}

interface SerialPortLike {
  open: (options: {baudRate: number}) => Promise<void>;
  close: () => Promise<void>;
  writable: SerialPortWritableLike | null;
  getInfo?: () => {usbVendorId?: number; usbProductId?: number};
}

interface NavigatorWithPrinterApis {
  bluetooth?: {
    requestDevice: (options: Record<string, unknown>) => Promise<BluetoothDeviceLike>;
  };
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
}

export interface ActiveThermalPrinterSession {
  connected: boolean;
  transport: 'none' | 'bluetooth' | 'usb-serial';
  deviceName: string;
}

let activeBtDevice: BluetoothDeviceLike | null = null;
let activeBtCharacteristic: BluetoothGattCharacteristicLike | null = null;
let activeSerialPort: SerialPortLike | null = null;
let activeDeviceName = '';
let activeTransport: 'none' | 'bluetooth' | 'usb-serial' = 'none';
const sessionListeners = new Set<() => void>();

function notifySessionListeners(): void {
  for (const listener of sessionListeners) {
    listener();
  }
}

export function subscribeThermalPrinterSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function getActiveThermalPrinterSession(): ActiveThermalPrinterSession {
  const btStillConnected =
    activeTransport === 'bluetooth' && Boolean(activeBtDevice?.gatt?.connected);
  const serialStillConnected =
    activeTransport === 'usb-serial' && Boolean(activeSerialPort?.writable);

  if (activeTransport === 'bluetooth' && !btStillConnected) {
    activeBtDevice = null;
    activeBtCharacteristic = null;
    activeTransport = 'none';
    activeDeviceName = '';
  }

  return {
    connected: btStillConnected || serialStillConnected,
    transport: btStillConnected || serialStillConnected ? activeTransport : 'none',
    deviceName: activeDeviceName,
  };
}

export function getThermalPrinterCapabilities(): {
  bluetoothSupported: boolean;
  serialSupported: boolean;
} {
  if (typeof navigator === 'undefined') {
    return {bluetoothSupported: false, serialSupported: false};
  }
  const nav = navigator as unknown as NavigatorWithPrinterApis;
  return {
    bluetoothSupported: Boolean(nav.bluetooth?.requestDevice),
    serialSupported: Boolean(nav.serial?.requestPort),
  };
}

const THERMAL_BT_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
];

export async function disconnectThermalPrinter(): Promise<void> {
  try {
    if (activeBtDevice?.gatt?.connected) {
      activeBtDevice.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
  try {
    if (activeSerialPort) {
      await activeSerialPort.close();
    }
  } catch {
    // Ignore port close errors
  }
  activeBtDevice = null;
  activeBtCharacteristic = null;
  activeSerialPort = null;
  activeTransport = 'none';
  activeDeviceName = '';
  notifySessionListeners();
}

export async function connectBluetoothThermalPrinter(): Promise<{
  deviceName: string;
}> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as NavigatorWithPrinterApis)
      : null;
  if (!nav?.bluetooth?.requestDevice) {
    throw new Error(
      'Web Bluetooth tidak didukung oleh browser atau dibatasi di mode preview ini. Gunakan Printer Sistem / Wi-Fi.',
    );
  }

  await disconnectThermalPrinter();

  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: THERMAL_BT_SERVICE_UUIDS,
  });

  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak mendukung koneksi GATT.');
  }

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let writableChar: BluetoothGattCharacteristicLike | null = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties?.write || ch.properties?.writeWithoutResponse) {
        writableChar = ch;
        break;
      }
    }
    if (writableChar) break;
  }

  if (!writableChar) {
    server.disconnect();
    throw new Error(
      'Printer Bluetooth tidak menyediakan layanan cetak serial/ESC-POS yang dapat ditulis.',
    );
  }

  device.addEventListener?.('gattserverdisconnected', () => {
    if (activeBtDevice?.id === device.id) {
      activeBtDevice = null;
      activeBtCharacteristic = null;
      activeTransport = 'none';
      activeDeviceName = '';
      notifySessionListeners();
    }
  });

  const label = device.name?.trim() || 'Printer Bluetooth';
  activeBtDevice = device;
  activeBtCharacteristic = writableChar;
  activeTransport = 'bluetooth';
  activeDeviceName = label;
  notifySessionListeners();
  return {deviceName: label};
}

export async function connectSerialThermalPrinter(
  baudRate: number = 9600,
): Promise<{deviceName: string}> {
  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as NavigatorWithPrinterApis)
      : null;
  if (!nav?.serial?.requestPort) {
    throw new Error(
      'Web Serial (USB) tidak didukung oleh browser ini. Gunakan Chrome/Edge desktop atau mode Printer Sistem.',
    );
  }

  await disconnectThermalPrinter();

  const port = await nav.serial.requestPort();
  await port.open({baudRate});
  if (!port.writable) {
    await port.close();
    throw new Error('Port USB Serial tidak dapat ditulis.');
  }

  const info = port.getInfo?.();
  const label = info?.usbVendorId
    ? `Printer USB (${info.usbVendorId.toString(16).toUpperCase()})`
    : `Printer USB Serial (${baudRate} bps)`;

  activeSerialPort = port;
  activeTransport = 'usb-serial';
  activeDeviceName = label;
  notifySessionListeners();
  return {deviceName: label};
}

function formatRp(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

function padLine(left: string, right: string, width: number): string {
  const cleanLeft = left.replace(/[^\x20-\x7E]/g, '?');
  const cleanRight = right.replace(/[^\x20-\x7E]/g, '?');
  const maxLeft = Math.max(4, width - cleanRight.length - 1);
  const clippedLeft =
    cleanLeft.length > maxLeft
      ? `${cleanLeft.slice(0, Math.max(1, maxLeft - 1))}.`
      : cleanLeft;
  const spaces = Math.max(1, width - clippedLeft.length - cleanRight.length);
  return `${clippedLeft}${' '.repeat(spaces)}${cleanRight}`;
}

export function buildEscPosReceiptBytes(
  data: PrintableReceiptData,
  settings: ReceiptSettings,
): Uint8Array {
  const colWidth = settings.paperWidth === '58mm' ? 32 : 42;
  const divider = '-'.repeat(colWidth);
  const encoder = new TextEncoder();
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushText = (text: string) => {
    const clean = text.replace(/•/g, '-').replace(/[^\x20-\x7E\n]/g, ' ');
    chunks.push(...encoder.encode(clean));
  };
  const pushLine = (text = '') => pushText(`${text}\n`);

  const titleText =
    settings.headerTitle.trim() || data.storeName || 'Toko E-POS';
  const promoDiscount = settings.showPromoDiscount
    ? Math.max(0, data.promoDiscount ?? 0)
    : 0;
  const afterDiscount = Math.max(0, data.subtotal - promoDiscount);
  const serviceAmount = settings.showServiceCharge
    ? Math.round((afterDiscount * settings.serviceChargePercent) / 100)
    : 0;
  const taxAmount = settings.showTaxLine
    ? Math.round(((afterDiscount + serviceAmount) * settings.taxPercent) / 100)
    : 0;
  const grandTotal = afterDiscount + serviceAmount + taxAmount;

  // ESC @ Initialize
  pushBytes(0x1b, 0x40);

  // Header centered
  pushBytes(0x1b, 0x61, 0x01); // Center
  pushBytes(0x1b, 0x45, 0x01); // Bold on
  pushLine(titleText);
  pushBytes(0x1b, 0x45, 0x00); // Bold off

  if (settings.headerSubtitle.trim()) pushLine(settings.headerSubtitle.trim());
  if (settings.showBranchName && data.branchName) pushLine(data.branchName);
  if (settings.showAddress && data.storeAddress) pushLine(data.storeAddress);

  pushBytes(0x1b, 0x61, 0x00); // Left
  pushLine(divider);

  if (settings.showOrderNumber) {
    pushLine(padLine('No. Struk', data.orderNumber, colWidth));
  }
  if (settings.showDateTime) {
    pushLine(padLine('Tanggal', data.dateTimeLabel, colWidth));
  }
  if (settings.showCashierName && data.cashierName) {
    pushLine(padLine('Kasir', data.cashierName, colWidth));
  }

  pushLine(divider);

  for (const item of data.items) {
    pushLine(item.name);
    const leftDetail = settings.showItemUnitPrice
      ? `${item.qty} x ${formatRp(item.unitPrice)}`
      : `${item.qty} ${item.unitLabel || 'pcs'}`;
    pushLine(padLine(leftDetail, formatRp(item.subtotal), colWidth));
  }

  pushLine(divider);
  pushLine(padLine('Subtotal', formatRp(data.subtotal), colWidth));
  if (promoDiscount > 0) {
    pushLine(padLine('Diskon Promo', `-${formatRp(promoDiscount)}`, colWidth));
  }
  if (serviceAmount > 0) {
    pushLine(
      padLine(
        `Layanan (${settings.serviceChargePercent}%)`,
        formatRp(serviceAmount),
        colWidth,
      ),
    );
  }
  if (taxAmount > 0) {
    pushLine(
      padLine(
        `${settings.taxLabel || 'Pajak'} (${settings.taxPercent}%)`,
        formatRp(taxAmount),
        colWidth,
      ),
    );
  }

  pushBytes(0x1b, 0x45, 0x01);
  pushLine(padLine('TOTAL', formatRp(grandTotal), colWidth));
  pushBytes(0x1b, 0x45, 0x00);

  if (settings.showPaymentDetails) {
    const paid = data.paidAmount ?? grandTotal;
    const change = data.changeAmount ?? Math.max(0, paid - grandTotal);
    pushLine(
      padLine(data.paymentLabel || 'Bayar (Tunai)', formatRp(paid), colWidth),
    );
    pushLine(padLine('Kembalian', formatRp(change), colWidth));
  }

  pushLine(divider);
  pushBytes(0x1b, 0x61, 0x01); // Center
  if (settings.footerMessage.trim()) pushLine(settings.footerMessage.trim());
  if (settings.secondaryFooterNote.trim()) {
    pushLine(settings.secondaryFooterNote.trim());
  }
  pushLine('');
  pushLine('');
  pushLine('');

  if (settings.openCashDrawer) {
    // ESC p 0 25 250
    pushBytes(0x1b, 0x70, 0x00, 0x19, 0xfa);
  }
  if (settings.autoCutPaper !== false) {
    // GS V 66 0 (partial cut)
    pushBytes(0x1d, 0x56, 0x42, 0x00);
  }

  return new Uint8Array(chunks);
}

async function sendBytesToBluetooth(bytes: Uint8Array): Promise<void> {
  if (!activeBtCharacteristic || !activeBtDevice?.gatt?.connected) {
    throw new Error('Koneksi printer Bluetooth terputus.');
  }
  const chunkSize = 100;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.slice(offset, offset + chunkSize);
    if (
      activeBtCharacteristic.properties?.writeWithoutResponse &&
      activeBtCharacteristic.writeValueWithoutResponse
    ) {
      await activeBtCharacteristic.writeValueWithoutResponse(slice);
    } else if (activeBtCharacteristic.writeValueWithResponse) {
      await activeBtCharacteristic.writeValueWithResponse(slice);
    } else if (activeBtCharacteristic.writeValue) {
      await activeBtCharacteristic.writeValue(slice);
    } else {
      throw new Error('Karakteristik printer Bluetooth tidak dapat ditulis.');
    }
  }
}

async function sendBytesToSerial(bytes: Uint8Array): Promise<void> {
  if (!activeSerialPort?.writable) {
    throw new Error('Port printer USB Serial tidak terhubung.');
  }
  const writer = activeSerialPort.writable.getWriter();
  try {
    await writer.write(bytes);
  } finally {
    writer.releaseLock();
  }
}

export function printThermalViaBrowserDialog(
  data: PrintableReceiptData,
  settings: ReceiptSettings,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const widthMm = settings.paperWidth === '58mm' ? '58mm' : '80mm';
  const titleText =
    settings.headerTitle.trim() || data.storeName || 'Toko E·POS';
  const promoDiscount = settings.showPromoDiscount
    ? Math.max(0, data.promoDiscount ?? 0)
    : 0;
  const afterDiscount = Math.max(0, data.subtotal - promoDiscount);
  const serviceAmount = settings.showServiceCharge
    ? Math.round((afterDiscount * settings.serviceChargePercent) / 100)
    : 0;
  const taxAmount = settings.showTaxLine
    ? Math.round(((afterDiscount + serviceAmount) * settings.taxPercent) / 100)
    : 0;
  const grandTotal = afterDiscount + serviceAmount + taxAmount;
  const paidAmount = data.paidAmount ?? grandTotal;
  const changeAmount =
    data.changeAmount ?? Math.max(0, paidAmount - grandTotal);

  const escapeHtml = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc) {
    document.body.removeChild(iframe);
    return false;
  }

  const itemsHtml = data.items
    .map(
      (item) => `
      <div class="bold">${escapeHtml(item.name)}</div>
      <div class="row">
        <span>${item.qty} x ${settings.showItemUnitPrice ? escapeHtml(formatRp(item.unitPrice)) : escapeHtml(item.unitLabel || 'pcs')}</span>
        <span>${escapeHtml(formatRp(item.subtotal))}</span>
      </div>`,
    )
    .join('');

  const receiptBodyHtml = `<div class="receipt-page">
  <div class="center">
    ${settings.showLogo && data.storeLogoDataUrl ? `<img class="logo" src="${data.storeLogoDataUrl}" alt="Logo" />` : ''}
    <div class="bold" style="font-size: 1.15em;">${escapeHtml(titleText)}</div>
    ${settings.headerSubtitle.trim() ? `<div class="muted">${escapeHtml(settings.headerSubtitle.trim())}</div>` : ''}
    ${settings.showBranchName && data.branchName ? `<div class="muted">${escapeHtml(data.branchName)}</div>` : ''}
    ${settings.showAddress && data.storeAddress ? `<div class="muted">${escapeHtml(data.storeAddress)}</div>` : ''}
  </div>
  <div class="divider"></div>
  ${settings.showOrderNumber ? `<div class="row"><span>No. Struk</span><span>${escapeHtml(data.orderNumber)}</span></div>` : ''}
  ${settings.showDateTime ? `<div class="row"><span>Tanggal</span><span>${escapeHtml(data.dateTimeLabel)}</span></div>` : ''}
  ${settings.showCashierName && data.cashierName ? `<div class="row"><span>Kasir</span><span>${escapeHtml(data.cashierName)}</span></div>` : ''}
  <div class="divider"></div>
  <div>${itemsHtml}</div>
  <div class="divider"></div>
  <div class="row"><span>Subtotal</span><span>${escapeHtml(formatRp(data.subtotal))}</span></div>
  ${promoDiscount > 0 ? `<div class="row"><span>Diskon Promo</span><span>-${escapeHtml(formatRp(promoDiscount))}</span></div>` : ''}
  ${serviceAmount > 0 ? `<div class="row"><span>Layanan (${settings.serviceChargePercent}%)</span><span>${escapeHtml(formatRp(serviceAmount))}</span></div>` : ''}
  ${taxAmount > 0 ? `<div class="row"><span>${escapeHtml(settings.taxLabel || 'Pajak')} (${settings.taxPercent}%)</span><span>${escapeHtml(formatRp(taxAmount))}</span></div>` : ''}
  <div class="row bold" style="font-size: 1.1em; margin-top: 4px;"><span>TOTAL</span><span>${escapeHtml(formatRp(grandTotal))}</span></div>
  ${settings.showPaymentDetails ? `<div class="row muted"><span>${escapeHtml(data.paymentLabel || 'Bayar (Tunai)')}</span><span>${escapeHtml(formatRp(paidAmount))}</span></div><div class="row muted"><span>Kembalian</span><span>${escapeHtml(formatRp(changeAmount))}</span></div>` : ''}
  <div class="divider"></div>
  <div class="center">
    ${settings.footerMessage.trim() ? `<div class="bold">${escapeHtml(settings.footerMessage.trim())}</div>` : ''}
    ${settings.secondaryFooterNote.trim() ? `<div class="muted" style="margin-top: 2px;">${escapeHtml(settings.secondaryFooterNote.trim())}</div>` : ''}
  </div>
</div>`;

  const totalPrints =
    settings.enableCopies === false
      ? 1
      : Math.min(5, Math.max(1, settings.copies || 1));
  const pagesHtml = Array.from({length: totalPrints}, () => receiptBodyHtml).join(
    '',
  );

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Struk ${escapeHtml(data.orderNumber)}</title>
  <style>
    @page { size: ${widthMm} auto; margin: 4mm; }
    body {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: ${settings.paperWidth === '58mm' ? '10px' : '11px'};
      color: #111;
      width: 100%;
      margin: 0;
      line-height: 1.45;
    }
    .receipt-page + .receipt-page { page-break-before: always; margin-top: 8mm; }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .muted { color: #555; font-size: 0.9em; }
    .divider { border-top: 1px dashed #444; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .logo { max-height: 36px; max-width: 100%; margin: 0 auto 4px; display: block; object-fit: contain; }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`;

  doc.open();
  doc.write(html);
  doc.close();
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  }, 150);

  return true;
}

export async function printThermalReceipt(
  data: PrintableReceiptData,
  settings: ReceiptSettings,
): Promise<'bluetooth' | 'usb-serial' | 'system'> {
  const session = getActiveThermalPrinterSession();
  const copies =
    settings.enableCopies === false
      ? 1
      : Math.min(5, Math.max(1, settings.copies || 1));

  if (session.connected && session.transport === 'bluetooth') {
    const bytes = buildEscPosReceiptBytes(data, settings);
    for (let i = 0; i < copies; i += 1) {
      await sendBytesToBluetooth(bytes);
    }
    return 'bluetooth';
  }

  if (session.connected && session.transport === 'usb-serial') {
    const bytes = buildEscPosReceiptBytes(data, settings);
    for (let i = 0; i < copies; i += 1) {
      await sendBytesToSerial(bytes);
    }
    return 'usb-serial';
  }

  const ok = printThermalViaBrowserDialog(data, settings);
  if (!ok) {
    throw new Error('Gagal membuka dialog cetak struk.');
  }
  return 'system';
}
