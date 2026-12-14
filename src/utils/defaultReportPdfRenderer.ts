import type {jsPDF} from 'jspdf';
import {
  resolveEffectiveReportConfig,
  type CategoryItem,
  type PdfExportSettings,
  type ProductItem,
  type ProductTransaction,
  type RoleSignatureConfig,
} from '../data/masterDataStore.ts';

export interface DefaultMatrixPdfParams {
  doc: jsPDF;
  mode: 'mingguan' | 'bulanan';
  startDate: string;
  endDate: string;
  selectedMonth: number;
  selectedYear: number;
  categoryId: string;
  selectedCategoryName: string;
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  pdfSettings: PdfExportSettings;
  effectiveTitle: string;
  effectiveSubtitle: string;
  margin: number;
  paperFormat: string | [number, number];
  showSummary: boolean;
  signatoryName: string;
  signatoryTitle: string;
  roleSigConfig?: RoleSignatureConfig;
  additionalNotes?: string[];
}

export interface CategorySheetGroup {
  id: string;
  name: string;
  products: ProductItem[];
}

interface DayColumnInfo {
  key: string;
  dayShort: string;
  dateShort: string;
  dayNum: string;
  isSunday: boolean;
}

interface ProductMatrixRow {
  noLabel: string;
  name: string;
  price: number;
  stockAwal: number;
  stockMasuk: number;
  stockTotal: number;
  dailyQty: number[];
  dailyRev: number[];
  totalPenjualanQty: number;
  totalPenjualanRev: number;
  sisaStock: number;
}

const ID_DAY_SHORT = ['MGG', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
const ID_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];
const ID_MONTH_FULL = [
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

const HEADER_FILL: [number, number, number] = [0, 176, 240];
const TOTAL_FILL: [number, number, number] = [220, 223, 228];
const BORDER_DARK: [number, number, number] = [20, 24, 30];

const MARGIN_MAP = {narrow: 7, normal: 11, wide: 16} as const;

function toLocalYmdKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDotInt(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

function parseYmdDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function formatWeeklyRangeLabel(start: Date, end: Date): string {
  const sDay = String(start.getDate()).padStart(2, '0');
  const eDay = String(end.getDate()).padStart(2, '0');
  const sMonth = ID_MONTH_FULL[start.getMonth()] ?? '';
  const eMonth = ID_MONTH_FULL[end.getMonth()] ?? '';
  if (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth()
  ) {
    return `${sDay} - ${eDay} ${eMonth} ${end.getFullYear()}`;
  }
  if (start.getFullYear() === end.getFullYear()) {
    return `${sDay} ${sMonth} - ${eDay} ${eMonth} ${end.getFullYear()}`;
  }
  return `${sDay} ${sMonth} ${start.getFullYear()} - ${eDay} ${eMonth} ${end.getFullYear()}`;
}

export function buildCategorySheets(
  categories: CategoryItem[],
  products: ProductItem[],
  categoryId: string,
  selectedCategoryName: string,
): CategorySheetGroup[] {
  if (categoryId) {
    return [
      {
        id: categoryId,
        name: selectedCategoryName,
        products: products.filter((p) => p.categoryId === categoryId),
      },
    ];
  }

  const sheets: CategorySheetGroup[] = [];
  const validCategoryIds = new Set(categories.map((c) => c.id));

  for (const cat of categories) {
    const catProducts = products.filter((p) => p.categoryId === cat.id);
    if (catProducts.length > 0) {
      sheets.push({
        id: cat.id,
        name: cat.name,
        products: catProducts,
      });
    }
  }

  const orphanProducts = products.filter(
    (p) => !validCategoryIds.has(p.categoryId),
  );
  if (orphanProducts.length > 0) {
    sheets.push({
      id: '',
      name: 'Tanpa Kategori',
      products: orphanProducts,
    });
  }

  if (sheets.length === 0) {
    sheets.push({
      id: '',
      name: selectedCategoryName || 'Semua Kategori',
      products: [],
    });
  }

  return sheets;
}

export function resolvePriceAtTime(prod: ProductItem, targetMs: number): number {
  const history = prod.priceHistory;
  if (!history || history.length === 0) return prod.price;

  const sorted = history
    .map((entry) => ({
      ms: new Date(entry.changedAt).getTime(),
      oldPrice: entry.oldPrice,
      newPrice: entry.newPrice,
    }))
    .filter((entry) => !Number.isNaN(entry.ms))
    .sort((a, b) => a.ms - b.ms);

  if (sorted.length === 0) return prod.price;
  if (targetMs < sorted[0].ms) return sorted[0].oldPrice;

  let activePrice = sorted[0].newPrice;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].ms <= targetMs) {
      activePrice = sorted[i].newPrice;
    } else {
      break;
    }
  }
  return activePrice;
}

export function collectMidPeriodPriceChangeNotes(
  scopedProducts: ProductItem[],
  startMs: number,
  endMs: number,
  numbered = true,
): string[] {
  const entries: Array<{
    changedMs: number;
    productName: string;
    oldPrice: number;
    newPrice: number;
  }> = [];

  for (const prod of scopedProducts) {
    if (!prod.priceHistory || prod.priceHistory.length === 0) continue;
    for (const ch of prod.priceHistory) {
      const ms = new Date(ch.changedAt).getTime();
      if (Number.isNaN(ms)) continue;
      if (ms >= startMs && ms <= endMs && ch.oldPrice !== ch.newPrice) {
        entries.push({
          changedMs: ms,
          productName: prod.name,
          oldPrice: ch.oldPrice,
          newPrice: ch.newPrice,
        });
      }
    }
  }

  entries.sort((a, b) => a.changedMs - b.changedMs);

  return entries.map((entry, idx) => {
    const dt = new Date(entry.changedMs);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mmShort = ID_MONTH_SHORT[dt.getMonth()] ?? '';
    const yyyy = dt.getFullYear();
    const text = `Tgl ${dd} ${mmShort} ${yyyy}: ${entry.productName} berubah harga dari Rp. ${formatDotInt(entry.oldPrice)} menjadi Rp. ${formatDotInt(entry.newPrice)}`;
    return numbered ? `${idx + 1}. ${text}` : text;
  });
}

export function buildNumberedReportNotes(
  scopedProducts: ProductItem[],
  startMs: number,
  endMs: number,
  additionalNotes?: string[],
): string[] {
  const priceNotes = collectMidPeriodPriceChangeNotes(
    scopedProducts,
    startMs,
    endMs,
    false,
  );
  const extraNotes = (additionalNotes ?? [])
    .flatMap((item) => item.split(/\r?\n/))
    .map((line) => line.trim())
    .filter(Boolean);

  return [...priceNotes, ...extraNotes].map(
    (line, idx) => `${idx + 1}. ${line}`,
  );
}

function drawAccountingRp(
  doc: jsPDF,
  x: number,
  yBaseline: number,
  width: number,
  amount: number,
  fontSize: number,
  bold: boolean,
) {
  const padX = Math.min(0.95, width * 0.08);
  const numText = formatDotInt(amount);
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setTextColor(15, 20, 26);

  doc.setFontSize(fontSize);
  const rpWidth = doc.getTextWidth('Rp.');
  const numWidth = doc.getTextWidth(numText);

  if (rpWidth + numWidth + padX * 2 + 1.0 <= width) {
    doc.text('Rp.', x + padX, yBaseline);
    doc.text(numText, x + width - padX, yBaseline, {align: 'right'});
    return;
  }

  let size = fontSize - 0.35;
  while (size >= 4.2) {
    doc.setFontSize(size);
    const rW = doc.getTextWidth('Rp.');
    const nW = doc.getTextWidth(numText);
    if (rW + nW + padX * 2 + 0.6 <= width) {
      doc.text('Rp.', x + padX, yBaseline);
      doc.text(numText, x + width - padX, yBaseline, {align: 'right'});
      return;
    }
    size -= 0.35;
  }

  const compactSize = Math.max(4.0, fontSize - 1.1);
  doc.setFontSize(compactSize);
  doc.text(`Rp.${numText}`, x + width - 0.6, yBaseline, {align: 'right'});
}

function drawFittedSingleLineText(
  doc: jsPDF,
  text: string,
  x: number,
  yBaseline: number,
  maxWidth: number,
  baseFontSize: number,
  minFontSize = 4.8,
  bold = false,
) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setTextColor(15, 20, 26);
  let size = baseFontSize;
  doc.setFontSize(size);

  if (doc.getTextWidth(text) <= maxWidth) {
    doc.text(text, x, yBaseline);
    return;
  }

  while (size - 0.25 >= minFontSize) {
    size -= 0.25;
    doc.setFontSize(size);
    if (doc.getTextWidth(text) <= maxWidth) {
      doc.text(text, x, yBaseline);
      return;
    }
  }

  const ellipsis = '...';
  let truncated = text;
  while (truncated.length > 1 && doc.getTextWidth(`${truncated}${ellipsis}`) > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  doc.text(truncated.length < text.length ? `${truncated}${ellipsis}` : truncated, x, yBaseline);
}

function buildPeriodRange(params: {
  mode: 'mingguan' | 'bulanan';
  startDate: string;
  endDate: string;
  selectedMonth: number;
  selectedYear: number;
}): {
  days: DayColumnInfo[];
  periodText: string;
  startMs: number;
  endMs: number;
} {
  const {mode, startDate, endDate, selectedMonth, selectedYear} = params;

  let rangeStart: Date;
  let rangeEnd: Date;
  let periodText = '';

  if (mode === 'mingguan') {
    const rawS = parseYmdDate(startDate);
    const rawE = parseYmdDate(endDate);
    const s = rawS.getTime() <= rawE.getTime() ? rawS : rawE;
    const e = rawS.getTime() <= rawE.getTime() ? rawE : rawS;
    rangeStart = new Date(s.getFullYear(), s.getMonth(), s.getDate(), 0, 0, 0, 0);
    rangeEnd = new Date(
      e.getFullYear(),
      e.getMonth(),
      e.getDate(),
      23,
      59,
      59,
      999,
    );
    periodText = `Periode ${formatWeeklyRangeLabel(rangeStart, rangeEnd)}`;
  } else {
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    rangeStart = new Date(selectedYear, selectedMonth, 1, 0, 0, 0, 0);
    rangeEnd = new Date(
      selectedYear,
      selectedMonth,
      daysInMonth,
      23,
      59,
      59,
      999,
    );
    const monthName = (ID_MONTH_FULL[selectedMonth] ?? '').toUpperCase();
    periodText = `PERIODE ${monthName} ${selectedYear}`;
  }

  const days: DayColumnInfo[] = [];
  const cursor = new Date(rangeStart);
  while (cursor.getTime() <= rangeEnd.getTime() && days.length < 31) {
    const dd = String(cursor.getDate()).padStart(2, '0');
    const mmShort = ID_MONTH_SHORT[cursor.getMonth()] ?? '';
    days.push({
      key: toLocalYmdKey(cursor),
      dayShort: ID_DAY_SHORT[cursor.getDay()] ?? '',
      dateShort: `${dd}-${mmShort}`,
      dayNum: dd,
      isSunday: cursor.getDay() === 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    days,
    periodText,
    startMs: rangeStart.getTime(),
    endMs: rangeEnd.getTime(),
  };
}

function buildCategoryMatrixRows(params: {
  days: DayColumnInfo[];
  startMs: number;
  endMs: number;
  scopedProducts: ProductItem[];
  txByProduct: Map<string, ProductTransaction[]>;
}): ProductMatrixRow[] {
  const {days, startMs, endMs, scopedProducts, txByProduct} = params;
  const dayIndexMap = new Map(days.map((d, idx) => [d.key, idx]));

  return scopedProducts.map((prod, idx) => {
    const prodTx = txByProduct.get(prod.id) ?? [];
    let netAfterEnd = 0;
    let masuk = 0;
    const dailyQty = new Array<number>(days.length).fill(0);
    const dailyRev = new Array<number>(days.length).fill(0);

    for (const trx of prodTx) {
      const dt = new Date(trx.date);
      const ms = dt.getTime();
      if (Number.isNaN(ms)) continue;

      if (ms > endMs) {
        if (trx.type === 'masuk') netAfterEnd += trx.qty;
        else if (trx.type === 'keluar') netAfterEnd -= trx.qty;
      } else if (ms >= startMs && ms <= endMs) {
        if (trx.type === 'masuk') {
          masuk += trx.qty;
        } else if (trx.type === 'keluar') {
          const dIdx = dayIndexMap.get(toLocalYmdKey(dt));
          if (dIdx !== undefined) {
            const unitPrice = resolvePriceAtTime(prod, ms);
            dailyQty[dIdx] += trx.qty;
            dailyRev[dIdx] += trx.qty * unitPrice;
          }
        }
      }
    }

    const totalPenjualanQty = dailyQty.reduce((s, q) => s + q, 0);
    const totalPenjualanRev = dailyRev.reduce((s, r) => s + r, 0);
    const rawEndStock = prod.stock - netAfterEnd;
    const stockAwal = Math.max(0, rawEndStock - masuk + totalPenjualanQty);
    const stockTotal = stockAwal + masuk;
    const sisaStock = Math.max(0, stockTotal - totalPenjualanQty);

    return {
      noLabel: `${String(idx + 1).padStart(2, '0')}.`,
      name: prod.name,
      price: resolvePriceAtTime(prod, endMs),
      stockAwal,
      stockMasuk: masuk,
      stockTotal,
      dailyQty,
      dailyRev,
      totalPenjualanQty,
      totalPenjualanRev,
      sisaStock,
    };
  });
}

function drawCenteredMatrixHeader(
  doc: jsPDF,
  params: {
    margin: number;
    pageWidth: number;
    startY: number;
    titleLine: string;
    storeName: string;
    storeAddress: string;
    periodLine: string;
    storeLogoDataUrl?: string;
    storeLogoAspectRatio?: number;
  },
): number {
  const {
    margin,
    pageWidth,
    startY,
    titleLine,
    storeName,
    storeAddress,
    periodLine,
    storeLogoDataUrl,
    storeLogoAspectRatio,
  } = params;

  const centerX = pageWidth / 2;
  let y = startY;

  let logoBottomY = y;
  if (storeLogoDataUrl && storeLogoDataUrl.startsWith('data:image/')) {
    try {
      const ratio = storeLogoAspectRatio || 1;
      const maxH = 11.5;
      const maxW = 26;
      let drawW = maxH * ratio;
      let drawH = maxH;
      if (drawW > maxW) {
        drawW = maxW;
        drawH = drawW / ratio;
      }
      const imgFmt = storeLogoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(storeLogoDataUrl, imgFmt, margin, startY, drawW, drawH);
      logoBottomY = startY + drawH + 1.2;
    } catch {
      // Ignore malformed logo
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(20, 24, 30);
  doc.text(titleLine, centerX, y + 2.8, {align: 'center'});
  y += 4.3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 20, 26);
  doc.text(storeName.toUpperCase(), centerX, y + 3.8, {align: 'center'});
  y += 4.9;

  if (storeAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(75, 85, 99);
    doc.text(storeAddress, centerX, y + 2.3, {align: 'center'});
    y += 3.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(25, 30, 38);
  doc.text(periodLine, centerX, y + 2.5, {align: 'center'});
  y += 3.9;

  return Math.max(y, logoBottomY) + 1.2;
}

function estimateBottomNotesAndSignatureHeight(
  doc: jsPDF,
  params: {
    margin: number;
    pageWidth: number;
    summaryLines?: Array<{label: string; value: string; boldValue?: boolean; currencyPrefix?: boolean}>;
    noteLines?: string[];
    signatoryTitle: string;
  },
): number {
  const {margin, pageWidth, summaryLines, noteLines, signatoryTitle} = params;
  const maxLeftW = Math.max(60, pageWidth - margin * 2 - 64);

  let leftH = 0;
  if (summaryLines && summaryLines.length > 0) {
    leftH += 4.8;
    const valueX = margin + 39;
    const maxValueW = Math.max(40, pageWidth - margin - 65 - valueX);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    for (const item of summaryLines) {
      const wrapped = doc.splitTextToSize(item.value || '-', maxValueW) as string[];
      leftH += Math.max(1, wrapped.length) * 3.8;
    }
    leftH += 3.5;
  }

  leftH += 4.6; // "Catatan :"
  if (noteLines && noteLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    let wrappedCount = 0;
    for (const line of noteLines) {
      const parts = doc.splitTextToSize(line, maxLeftW) as string[];
      wrappedCount += Math.max(1, parts.length);
    }
    leftH += wrappedCount * 3.6 + 1;
  }

  const sigH = 18.5 + (signatoryTitle ? 2.4 : 0);
  return Math.max(leftH, sigH);
}

function drawBottomNotesAndSignature(
  doc: jsPDF,
  params: {
    startY: number;
    margin: number;
    pageWidth: number;
    pageHeight: number;
    paperFormat: string | [number, number];
    orientation: 'portrait' | 'landscape';
    summaryLines?: Array<{label: string; value: string; boldValue?: boolean; currencyPrefix?: boolean}>;
    noteLines?: string[];
    signatoryName: string;
    signatoryTitle: string;
    roleSigConfig?: RoleSignatureConfig;
    footerNote?: string;
    showFooter: boolean;
  },
) {
  const {
    startY,
    margin,
    pageWidth,
    pageHeight,
    paperFormat,
    orientation,
    summaryLines,
    noteLines,
    signatoryName,
    signatoryTitle,
    roleSigConfig,
    footerNote,
    showFooter,
  } = params;

  const maxLeftW = Math.max(60, pageWidth - margin * 2 - 64);
  const wrappedNotes: string[] = [];
  if (noteLines && noteLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    for (const line of noteLines) {
      const parts = doc.splitTextToSize(line, maxLeftW) as string[];
      wrappedNotes.push(...parts);
    }
  }

  const neededH = estimateBottomNotesAndSignatureHeight(doc, {
    margin,
    pageWidth,
    summaryLines,
    noteLines,
    signatoryTitle,
  });

  const footerReserve = showFooter && footerNote ? 4.5 : 1.5;
  let y = startY;
  if (y + neededH > pageHeight - margin - footerReserve) {
    doc.addPage(paperFormat, orientation);
    y = margin + 3;
  }

  let leftY = y;
  if (summaryLines && summaryLines.length > 0) {
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(7.8);
    doc.setTextColor(20, 24, 30);
    doc.text('Ringkasan Penjualan :', margin, leftY + 2.6);
    leftY += 4.8;

    const labelX = margin + 2;
    const colonX = margin + 36;
    const valueX = margin + 39;
    const maxValueW = Math.max(40, pageWidth - margin - 65 - valueX);

    for (const item of summaryLines) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.3);
      doc.setTextColor(30, 36, 44);
      doc.text(item.label, labelX, leftY + 2.4);
      doc.text(':', colonX, leftY + 2.4);

      doc.setFont('helvetica', item.boldValue ? 'bold' : 'normal');
      if (item.currencyPrefix) {
        doc.text('Rp', valueX, leftY + 2.4);
        doc.text(item.value || '0', valueX + 12, leftY + 2.4);
        leftY += 3.8;
      } else {
        const wrapped = doc.splitTextToSize(item.value || '-', maxValueW) as string[];
        for (const wLine of wrapped) {
          doc.text(wLine, valueX, leftY + 2.4);
          leftY += 3.8;
        }
      }
    }
    leftY += 3.5;
  }

  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(7.8);
  doc.setTextColor(20, 24, 30);
  doc.text('Catatan :', margin, leftY + 2.6);
  leftY += 4.6;

  if (wrappedNotes.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(40, 48, 58);
    for (const noteLine of wrappedNotes) {
      if (leftY + 4 > pageHeight - margin - footerReserve) {
        doc.addPage(paperFormat, orientation);
        leftY = margin + 4;
      }
      doc.text(noteLine, margin + 1.5, leftY + 2.2);
      leftY += 3.6;
    }
  }

  // Right-side signature block
  const sigCenterX = pageWidth - margin - 28;
  let sigY = y;

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  const cityPrefix = roleSigConfig?.cityOrLocation?.trim();
  const dateText = cityPrefix ? `${cityPrefix}, ${formattedDate}` : formattedDate;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(25, 30, 38);
  doc.text(dateText, sigCenterX, sigY + 2.3, {align: 'center'});
  sigY += 3.4;

  doc.text('Dibuat Oleh,', sigCenterX, sigY + 2.3, {align: 'center'});
  sigY += 3.2;

  if (signatoryTitle) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(70, 78, 90);
    doc.text(signatoryTitle, sigCenterX, sigY + 2.1, {align: 'center'});
    sigY += 2.4;
  }

  const sigImgUrl = roleSigConfig?.signatureDataUrl;
  const sigSpaceH = 9.5;
  if (sigImgUrl && sigImgUrl.startsWith('data:image/')) {
    try {
      const ratio = roleSigConfig?.signatureAspectRatio || 2.3;
      const maxImgW = 34;
      let drawW = sigSpaceH * ratio;
      let drawH = sigSpaceH;
      if (drawW > maxImgW) {
        drawW = maxImgW;
        drawH = drawW / ratio;
      }
      const imgX = sigCenterX - drawW / 2;
      const imgY = sigY + (sigSpaceH - drawH) / 2;
      const imgFmt = sigImgUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(sigImgUrl, imgFmt, imgX, imgY, drawW, drawH);
    } catch {
      // Ignore malformed signature image
    }
  }
  sigY += sigSpaceH + 1.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(15, 20, 26);
  doc.text(signatoryName, sigCenterX, sigY + 2.1, {align: 'center'});

  if (showFooter && footerNote) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.0);
    doc.setTextColor(130, 135, 145);
    doc.text(footerNote, margin, pageHeight - Math.max(3.2, margin - 2.8));
  }
}

export function renderDefaultMatrixReportPdf(params: DefaultMatrixPdfParams) {
  const {
    doc,
    mode,
    startDate,
    endDate,
    selectedMonth,
    selectedYear,
    categoryId,
    selectedCategoryName,
    categories,
    products,
    transactions,
    pdfSettings,
    effectiveTitle,
    effectiveSubtitle,
    margin,
    paperFormat,
    showSummary,
    signatoryName,
    signatoryTitle,
    roleSigConfig,
    additionalNotes,
  } = params;

  const {days, periodText, startMs, endMs} = buildPeriodRange({
    mode,
    startDate,
    endDate,
    selectedMonth,
    selectedYear,
  });

  // Group non-cancelled transactions once across all sheets
  const txByProduct = new Map<string, ProductTransaction[]>();
  for (const trx of transactions) {
    if (trx.type === 'batal') continue;
    const list = txByProduct.get(trx.productId);
    if (list) list.push(trx);
    else txByProduct.set(trx.productId, [trx]);
  }

  const sheets = buildCategorySheets(
    categories,
    products,
    categoryId,
    selectedCategoryName,
  );

  for (let sheetIdx = 0; sheetIdx < sheets.length; sheetIdx++) {
    const sheet = sheets[sheetIdx];
    const sheetCfg = sheet.id
      ? resolveEffectiveReportConfig(pdfSettings, sheet.id, mode)
      : resolveEffectiveReportConfig(pdfSettings, '', mode);

    if (sheetIdx > 0) {
      doc.addPage(paperFormat, sheetCfg.orientation);
    }

    const sheetOrientation = sheetCfg.orientation;
    const sheetMargin = categoryId ? margin : MARGIN_MAP[sheetCfg.margin];
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const contentWidth = pageWidth - sheetMargin * 2;

    const rows = buildCategoryMatrixRows({
      days,
      startMs,
      endMs,
      scopedProducts: sheet.products,
      txByProduct,
    });
    const noteLines = buildNumberedReportNotes(
      sheet.products,
      startMs,
      endMs,
      additionalNotes,
    );

    const rawTitle = sheet.id ? sheetCfg.title : effectiveTitle;
    const isDefaultTitle =
      !rawTitle || rawTitle.trim().toLowerCase() === 'laporan penjualan';
    const hasCatLabel = Boolean(sheet.name && sheet.name !== 'Semua Kategori');
    const catUpper = hasCatLabel ? `${sheet.name.toUpperCase()} ` : '';
    const resolvedTitle = isDefaultTitle
      ? mode === 'mingguan'
        ? `LAPORAN PENJUALAN ${catUpper}MINGGUAN`
        : `LAPORAN PENJUALAN ${catUpper}`.trim()
      : !categoryId &&
          sheets.length > 1 &&
          sheetCfg.appliedMode === 'default' &&
          hasCatLabel
        ? `${rawTitle.toUpperCase()} - ${sheet.name.toUpperCase()}`
        : rawTitle.toUpperCase();

    const rawSubtitle = sheet.id ? sheetCfg.subtitle : effectiveSubtitle;
    const resolvedPeriodLine = rawSubtitle?.trim() || periodText;

    let y = drawCenteredMatrixHeader(doc, {
      margin: sheetMargin,
      pageWidth,
      startY: sheetMargin,
      titleLine: resolvedTitle,
      storeName: pdfSettings.storeName || 'E·POS',
      storeAddress: pdfSettings.storeAddress || '',
      periodLine: resolvedPeriodLine,
      storeLogoDataUrl: pdfSettings.storeLogoDataUrl,
      storeLogoAspectRatio: pdfSettings.storeLogoAspectRatio,
    });

    const sumAwal = rows.reduce((s, r) => s + r.stockAwal, 0);
    const sumMasuk = rows.reduce((s, r) => s + r.stockMasuk, 0);
    const sumStockTotal = rows.reduce((s, r) => s + r.stockTotal, 0);
    const sumDailyQty = days.map((_, dIdx) =>
      rows.reduce((s, r) => s + (r.dailyQty[dIdx] ?? 0), 0),
    );
    const sumDailyRev = days.map((_, dIdx) =>
      rows.reduce((s, r) => s + (r.dailyRev[dIdx] ?? 0), 0),
    );
    const sumTotalQty = rows.reduce((s, r) => s + r.totalPenjualanQty, 0);
    const sumTotalRev = rows.reduce((s, r) => s + r.totalPenjualanRev, 0);
    const sumSisa = rows.reduce((s, r) => s + r.sisaStock, 0);

    if (mode === 'mingguan') {
      // ================= WEEKLY DUAL-MATRIX (FIXED TEMPLATE DIMENSIONS) =================
      const dayCount = Math.max(1, days.length);
      const dayFont = dayCount > 9 ? 5.6 : 6.5;

      // Exact proportions matched from reference templates (289.90 mm baseline)
      const noW = contentWidth * 0.02628;
      const nameW = contentWidth * 0.14795;
      const stockAwalW = contentWidth * 0.06278;
      const stockMasukW = contentWidth * 0.07278;
      const stockTotalW = contentWidth * 0.07271;
      const dayGroupBudgetW = contentWidth * 0.50766;
      const dayW = dayGroupBudgetW / dayCount;
      const totalPenjW = contentWidth * 0.06044;
      const sisaW = contentWidth * 0.0494;

      const t1Cols = [
        noW,
        nameW,
        stockAwalW,
        stockMasukW,
        stockTotalW,
        ...days.map(() => dayW),
        totalPenjW,
        sisaW,
      ];

      // Fixed row & header heights across all item counts
      const headerTopH = 5.3;
      const headerSubH = 5.3;
      const headerTotalH = headerTopH + headerSubH;
      const spacerGap = 1.05;
      const rowH = 3.96;
      const totalRowH = 5.1;
      const tableGap = 2.8;

      const drawWeeklyT1Header = (atY: number) => {
        doc.setFillColor(...HEADER_FILL);
        doc.setDrawColor(...BORDER_DARK);
        doc.setLineWidth(0.32);
        doc.rect(sheetMargin, atY, contentWidth, headerTotalH, 'FD');

        let cx = sheetMargin;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 20, 26);

        doc.setFontSize(6.8);
        doc.text('NO', cx + noW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });
        cx += noW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.text('NAMA BARANG', cx + nameW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });
        cx += nameW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        const stockGroupW = stockAwalW + stockMasukW + stockTotalW;
        doc.setFontSize(6.6);
        doc.text('STOCK', cx + stockGroupW / 2, atY + headerTopH * 0.66, {
          align: 'center',
        });
        doc.line(cx, atY + headerTopH, cx + stockGroupW, atY + headerTopH);
        const stockSubDefs = [
          {label: 'AWAL', w: stockAwalW},
          {label: 'MASUK', w: stockMasukW},
          {label: 'TOTAL', w: stockTotalW},
        ];
        let subCursor = cx;
        stockSubDefs.forEach((sub, idx) => {
          if (idx > 0) {
            doc.line(subCursor, atY + headerTopH, subCursor, atY + headerTotalH);
          }
          doc.setFontSize(6.4);
          doc.text(
            sub.label,
            subCursor + sub.w / 2,
            atY + headerTopH + headerSubH * 0.64,
            {align: 'center'},
          );
          subCursor += sub.w;
        });
        cx += stockGroupW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        const salesGroupW = dayW * dayCount;
        doc.setFontSize(6.8);
        doc.text(
          'PENJUALAN (Qty.)',
          cx + salesGroupW / 2,
          atY + headerTopH * 0.66,
          {align: 'center'},
        );
        doc.line(cx, atY + headerTopH, cx + salesGroupW, atY + headerTopH);
        days.forEach((d, idx) => {
          const subX = cx + idx * dayW;
          if (idx > 0) doc.line(subX, atY + headerTopH, subX, atY + headerTotalH);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(dayFont);
          doc.text(d.dayShort, subX + dayW / 2, atY + headerTopH + 2.35, {
            align: 'center',
          });
          doc.text(d.dateShort, subX + dayW / 2, atY + headerTopH + 4.8, {
            align: 'center',
          });
        });
        cx += salesGroupW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.0);
        doc.text('TOTAL', cx + totalPenjW / 2, atY + headerTotalH / 2 - 0.5, {
          align: 'center',
        });
        doc.text(
          'PENJUALAN',
          cx + totalPenjW / 2,
          atY + headerTotalH / 2 + 2.2,
          {align: 'center'},
        );
        cx += totalPenjW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.setFontSize(6.0);
        doc.text('SISA STOCK', cx + sisaW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });

        return atY + headerTotalH;
      };

      const closeWeeklySegment = (
        segStartY: number,
        segEndY: number,
        cols: number[],
        width: number,
      ) => {
        if (segEndY <= segStartY) return;
        doc.setDrawColor(...BORDER_DARK);
        doc.setLineWidth(0.2);
        let vx = sheetMargin;
        for (let c = 1; c < cols.length; c++) {
          vx += cols[c - 1];
          doc.line(vx, segStartY, vx, segEndY);
        }
        doc.setLineWidth(0.32);
        doc.rect(sheetMargin, segStartY, width, segEndY - segStartY, 'D');
      };

      // Table 1 body (product rows + 1 empty buffer row)
      y = drawWeeklyT1Header(y) + spacerGap;
      let t1SegStartY = y;

      const t1RenderRows: Array<ProductMatrixRow | null> =
        rows.length > 0 ? [...rows, null] : [null];
      const emptyPlaceholderRowIndex = rows.length === 0 ? 0 : -1;

      t1RenderRows.forEach((r, idx) => {
        const isLastItem = idx === t1RenderRows.length - 1;
        const bottomBuffer = isLastItem ? spacerGap + totalRowH + 3.5 : 5;
        if (y + rowH > pageHeight - sheetMargin - bottomBuffer) {
          closeWeeklySegment(t1SegStartY, y, t1Cols, contentWidth);
          doc.addPage(paperFormat, sheetOrientation);
          y = drawWeeklyT1Header(sheetMargin) + spacerGap;
          t1SegStartY = y;
        }

        const baseline = y + rowH * 0.7;
        if (idx > 0 && y > t1SegStartY) {
          doc.setDrawColor(...BORDER_DARK);
          doc.setLineWidth(0.18);
          doc.line(sheetMargin, y, sheetMargin + contentWidth, y);
        }

        if (r) {
          let cx = sheetMargin;
          t1Cols.forEach((w, cIdx) => {
            doc.setTextColor(15, 20, 26);
            if (cIdx === 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(6.6);
              doc.text(r.noLabel, cx + w / 2, baseline, {align: 'center'});
            } else if (cIdx === 1) {
              drawFittedSingleLineText(
                doc,
                r.name,
                cx + 1.2,
                baseline,
                Math.max(8, w - 2.2),
                6.6,
                5.0,
                false,
              );
            } else if (cIdx === 2) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(6.6);
              doc.text(String(r.stockAwal), cx + w / 2, baseline, {
                align: 'center',
              });
            } else if (cIdx === 3) {
              if (r.stockMasuk > 0) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(6.6);
                doc.text(String(r.stockMasuk), cx + w / 2, baseline, {
                  align: 'center',
                });
              }
            } else if (cIdx === 4) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.6);
              doc.text(String(r.stockTotal), cx + w / 2, baseline, {
                align: 'center',
              });
            } else if (cIdx >= 5 && cIdx < 5 + dayCount) {
              const dVal = r.dailyQty[cIdx - 5] ?? 0;
              if (dVal > 0) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(dayFont + 0.1);
                doc.text(String(dVal), cx + w / 2, baseline, {align: 'center'});
              }
            } else if (cIdx === 5 + dayCount) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.6);
              doc.text(String(r.totalPenjualanQty), cx + w / 2, baseline, {
                align: 'center',
              });
            } else {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(6.6);
              doc.text(String(r.sisaStock), cx + w / 2, baseline, {
                align: 'center',
              });
            }
            cx += w;
          });
        } else if (idx === emptyPlaceholderRowIndex) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.8);
          doc.setTextColor(100, 110, 120);
          doc.text(
            'Belum ada produk pada kategori ini.',
            sheetMargin + noW + 1.4,
            baseline,
          );
        }

        y += rowH;
      });

      closeWeeklySegment(t1SegStartY, y, t1Cols, contentWidth);

      // Spacer + TOTAL row for Table 1
      y += spacerGap;
      if (y + totalRowH > pageHeight - sheetMargin - 4) {
        doc.addPage(paperFormat, sheetOrientation);
        y = sheetMargin;
      }
      doc.setFillColor(...TOTAL_FILL);
      doc.setDrawColor(...BORDER_DARK);
      doc.setLineWidth(0.32);
      doc.rect(sheetMargin, y, contentWidth, totalRowH, 'FD');

      let t1x = sheetMargin;
      const labelSpanW = noW + nameW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 20, 26);
      doc.text('TOTAL', t1x + labelSpanW / 2, y + totalRowH * 0.68, {
        align: 'center',
      });
      t1x += labelSpanW;

      const t1TotalVals = [
        String(sumAwal),
        String(sumMasuk),
        String(sumStockTotal),
        ...sumDailyQty.map((q) => String(q)),
        String(sumTotalQty),
        String(sumSisa),
      ];
      t1Cols.slice(2).forEach((w, idx) => {
        doc.line(t1x, y, t1x, y + totalRowH);
        doc.text(t1TotalVals[idx], t1x + w / 2, y + totalRowH * 0.68, {
          align: 'center',
        });
        t1x += w;
      });
      y += totalRowH;

      // ================= WEEKLY TABLE 2 (HARGA & TOTAL PENJUALAN Rp.) =================
      // Column widths aligned directly beneath Table 1 (NO, NAMA, HARGA=AWAL, 7x day, TOTAL=Day6)
      const t2HargaW = stockAwalW;
      const t2TotalW =
        dayCount <= 7
          ? dayW
          : Math.max(19, (contentWidth - noW - nameW - t2HargaW) * 0.11);
      const t2DayW =
        dayCount <= 7
          ? dayW
          : Math.max(
              14,
              (contentWidth - noW - nameW - t2HargaW - t2TotalW) / dayCount,
            );
      const t2Cols = [
        noW,
        nameW,
        t2HargaW,
        ...days.map(() => t2DayW),
        t2TotalW,
      ];
      const t2Width = t2Cols.reduce((s, w) => s + w, 0);

      const drawWeeklyT2Header = (atY: number) => {
        doc.setFillColor(...HEADER_FILL);
        doc.setDrawColor(...BORDER_DARK);
        doc.setLineWidth(0.32);
        doc.rect(sheetMargin, atY, t2Width, headerTotalH, 'FD');

        let cx = sheetMargin;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 20, 26);

        doc.setFontSize(6.8);
        doc.text('NO', cx + noW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });
        cx += noW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.text('NAMA BARANG', cx + nameW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });
        cx += nameW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.text('HARGA', cx + t2HargaW / 2, atY + headerTotalH / 2 + 0.9, {
          align: 'center',
        });
        cx += t2HargaW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        const revGroupW = t2DayW * dayCount;
        doc.setFontSize(6.8);
        doc.text(
          'TOTAL PENJUALAN (Rp.)',
          cx + revGroupW / 2,
          atY + headerTopH * 0.66,
          {align: 'center'},
        );
        doc.line(cx, atY + headerTopH, cx + revGroupW, atY + headerTopH);
        days.forEach((d, idx) => {
          const subX = cx + idx * t2DayW;
          if (idx > 0) doc.line(subX, atY + headerTopH, subX, atY + headerTotalH);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(dayFont);
          doc.text(d.dayShort, subX + t2DayW / 2, atY + headerTopH + 2.35, {
            align: 'center',
          });
          doc.text(d.dateShort, subX + t2DayW / 2, atY + headerTopH + 4.8, {
            align: 'center',
          });
        });
        cx += revGroupW;
        doc.line(cx, atY, cx, atY + headerTotalH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.0);
        doc.text('TOTAL', cx + t2TotalW / 2, atY + headerTotalH / 2 - 0.5, {
          align: 'center',
        });
        doc.text('PENJUALAN', cx + t2TotalW / 2, atY + headerTotalH / 2 + 2.2, {
          align: 'center',
        });

        return atY + headerTotalH;
      };

      const t2RowCount = Math.max(1, rows.length) + 1;
      const t2FullH =
        headerTotalH +
        spacerGap +
        t2RowCount * rowH +
        spacerGap +
        totalRowH;
      const estNotesSigH = estimateBottomNotesAndSignatureHeight(doc, {
        margin: sheetMargin,
        pageWidth,
        noteLines,
        signatoryTitle,
      });
      const footerReserve =
        pdfSettings.showFooter !== false && pdfSettings.footerNote ? 4.5 : 1.5;

      // Keep Table 2 intact on Page 2 whenever Table 2 + Notes/Sig wouldn't fit below Table 1 on Page 1
      if (
        y + tableGap + t2FullH + 2.5 + Math.min(estNotesSigH, 23) >
        pageHeight - sheetMargin - footerReserve
      ) {
        doc.addPage(paperFormat, sheetOrientation);
        y = sheetMargin;
      } else {
        y += tableGap;
      }

      y = drawWeeklyT2Header(y) + spacerGap;
      let t2SegStartY = y;

      const t2RenderRows: Array<ProductMatrixRow | null> =
        rows.length > 0 ? [...rows, null] : [null];

      t2RenderRows.forEach((r, idx) => {
        const isLastItem = idx === t2RenderRows.length - 1;
        const bottomBuffer = isLastItem ? spacerGap + totalRowH + 3.5 : 5;
        if (y + rowH > pageHeight - sheetMargin - bottomBuffer) {
          closeWeeklySegment(t2SegStartY, y, t2Cols, t2Width);
          doc.addPage(paperFormat, sheetOrientation);
          y = drawWeeklyT2Header(sheetMargin) + spacerGap;
          t2SegStartY = y;
        }

        const baseline = y + rowH * 0.7;
        if (idx > 0 && y > t2SegStartY) {
          doc.setDrawColor(...BORDER_DARK);
          doc.setLineWidth(0.18);
          doc.line(sheetMargin, y, sheetMargin + t2Width, y);
        }

        if (r) {
          let cx = sheetMargin;
          t2Cols.forEach((w, cIdx) => {
            if (cIdx === 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(6.6);
              doc.setTextColor(15, 20, 26);
              doc.text(r.noLabel, cx + w / 2, baseline, {align: 'center'});
            } else if (cIdx === 1) {
              drawFittedSingleLineText(
                doc,
                r.name,
                cx + 1.2,
                baseline,
                Math.max(8, w - 2.2),
                6.6,
                5.0,
                false,
              );
            } else if (cIdx === 2) {
              drawAccountingRp(doc, cx, baseline, w, r.price, 6.4, false);
            } else if (cIdx >= 3 && cIdx < 3 + dayCount) {
              const revVal = r.dailyRev[cIdx - 3] ?? 0;
              if (revVal > 0) {
                drawAccountingRp(doc, cx, baseline, w, revVal, 6.3, false);
              }
            } else if (r.totalPenjualanRev > 0) {
              drawAccountingRp(
                doc,
                cx,
                baseline,
                w,
                r.totalPenjualanRev,
                6.4,
                true,
              );
            }
            cx += w;
          });
        }

        y += rowH;
      });

      closeWeeklySegment(t2SegStartY, y, t2Cols, t2Width);

      // Spacer + TOTAL row for Table 2
      y += spacerGap;
      if (y + totalRowH > pageHeight - sheetMargin - 4) {
        doc.addPage(paperFormat, sheetOrientation);
        y = sheetMargin;
      }
      doc.setFillColor(...TOTAL_FILL);
      doc.setDrawColor(...BORDER_DARK);
      doc.setLineWidth(0.32);
      doc.rect(sheetMargin, y, t2Width, totalRowH, 'FD');

      let t2x = sheetMargin;
      const t2LabelSpanW = noW + nameW + t2HargaW;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 20, 26);
      doc.text('TOTAL', t2x + t2LabelSpanW / 2, y + totalRowH * 0.68, {
        align: 'center',
      });
      t2x += t2LabelSpanW;

      sumDailyRev.forEach((dRev) => {
        doc.line(t2x, y, t2x, y + totalRowH);
        if (dRev > 0) {
          drawAccountingRp(
            doc,
            t2x,
            y + totalRowH * 0.68,
            t2DayW,
            dRev,
            6.3,
            true,
          );
        }
        t2x += t2DayW;
      });
      doc.line(t2x, y, t2x, y + totalRowH);
      drawAccountingRp(
        doc,
        t2x,
        y + totalRowH * 0.68,
        t2TotalW,
        sumTotalRev,
        6.4,
        true,
      );
      y += totalRowH + 2.6;

      drawBottomNotesAndSignature(doc, {
        startY: y,
        margin: sheetMargin,
        pageWidth,
        pageHeight,
        paperFormat,
        orientation: sheetOrientation,
        noteLines,
        signatoryName,
        signatoryTitle,
        roleSigConfig,
        footerNote: pdfSettings.footerNote,
        showFooter: pdfSettings.showFooter !== false,
      });
      continue;
    }

    // ================= MONTHLY COMPREHENSIVE MATRIX (FIXED TEMPLATE DIMENSIONS) =================
    const dayCount = Math.max(1, days.length);
    const noW = contentWidth * 0.02;
    const nameW = contentWidth * 0.116;
    const hargaW = contentWidth * 0.054;
    const stockW = contentWidth * 0.028;
    const totalQtyW = contentWidth * 0.03;
    const totalRpW = contentWidth * 0.064;
    const sisaW = contentWidth * 0.036;
    const fixedW =
      noW + nameW + hargaW + stockW * 3 + totalQtyW + totalRpW + sisaW;
    const dayW = (contentWidth - fixedW) / dayCount;

    const mCols = [
      noW,
      nameW,
      hargaW,
      stockW,
      stockW,
      stockW,
      ...days.map(() => dayW),
      totalQtyW,
      totalRpW,
      sisaW,
    ];

    const mHeaderTopH = 4.2;
    const mHeaderSubH = 4.2;
    const mHeaderTotalH = mHeaderTopH + mHeaderSubH;
    const mSpacerGap = 1.0;
    const mRowH = 3.95;
    const mTotalH = 4.9;

    const drawMonthlyHeader = (atY: number) => {
      doc.setFillColor(...HEADER_FILL);
      doc.setDrawColor(...BORDER_DARK);
      doc.setLineWidth(0.3);
      doc.rect(sheetMargin, atY, contentWidth, mHeaderTotalH, 'FD');

      let cx = sheetMargin;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 20, 26);

      doc.setFontSize(6.0);
      doc.text('NO', cx + noW / 2, atY + mHeaderTotalH / 2 + 0.85, {
        align: 'center',
      });
      cx += noW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      doc.text('NAMA BARANG', cx + nameW / 2, atY + mHeaderTotalH / 2 + 0.85, {
        align: 'center',
      });
      cx += nameW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      doc.text('HARGA', cx + hargaW / 2, atY + mHeaderTotalH / 2 + 0.85, {
        align: 'center',
      });
      cx += hargaW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      const stockGroupW = stockW * 3;
      doc.setFontSize(5.9);
      doc.text('STOCK', cx + stockGroupW / 2, atY + mHeaderTopH * 0.68, {
        align: 'center',
      });
      doc.line(cx, atY + mHeaderTopH, cx + stockGroupW, atY + mHeaderTopH);
      ['AWAL', 'MASUK', 'TOTAL'].forEach((lbl, idx) => {
        const subX = cx + idx * stockW;
        if (idx > 0) doc.line(subX, atY + mHeaderTopH, subX, atY + mHeaderTotalH);
        doc.setFontSize(5.2);
        doc.text(lbl, subX + stockW / 2, atY + mHeaderTopH + mHeaderSubH * 0.65, {
          align: 'center',
        });
      });
      cx += stockGroupW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      const daysGroupW = dayW * dayCount;
      doc.setFontSize(5.9);
      doc.text('PENJUALAN', cx + daysGroupW / 2, atY + mHeaderTopH * 0.68, {
        align: 'center',
      });
      doc.line(cx, atY + mHeaderTopH, cx + daysGroupW, atY + mHeaderTopH);
      days.forEach((d, idx) => {
        const subX = cx + idx * dayW;
        if (idx > 0) doc.line(subX, atY + mHeaderTopH, subX, atY + mHeaderTotalH);
        doc.setFontSize(5.3);
        if (d.isSunday) {
          doc.setTextColor(190, 20, 20);
        } else {
          doc.setTextColor(15, 20, 26);
        }
        doc.text(
          d.dayNum,
          subX + dayW / 2,
          atY + mHeaderTopH + mHeaderSubH * 0.65,
          {align: 'center'},
        );
      });
      doc.setTextColor(15, 20, 26);
      cx += daysGroupW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      const totGroupW = totalQtyW + totalRpW;
      doc.setFontSize(5.9);
      doc.text('TOTAL', cx + totGroupW / 2, atY + mHeaderTopH * 0.68, {
        align: 'center',
      });
      doc.line(cx, atY + mHeaderTopH, cx + totGroupW, atY + mHeaderTopH);
      doc.setFontSize(5.3);
      doc.text('Qty.', cx + totalQtyW / 2, atY + mHeaderTopH + mHeaderSubH * 0.65, {
        align: 'center',
      });
      doc.line(
        cx + totalQtyW,
        atY + mHeaderTopH,
        cx + totalQtyW,
        atY + mHeaderTotalH,
      );
      doc.text(
        'Rp.',
        cx + totalQtyW + totalRpW / 2,
        atY + mHeaderTopH + mHeaderSubH * 0.65,
        {align: 'center'},
      );
      cx += totGroupW;
      doc.line(cx, atY, cx, atY + mHeaderTotalH);

      doc.setFontSize(5.3);
      doc.text('SISA', cx + sisaW / 2, atY + mHeaderTotalH / 2 - 0.5, {
        align: 'center',
      });
      doc.text('STOCK', cx + sisaW / 2, atY + mHeaderTotalH / 2 + 2.0, {
        align: 'center',
      });

      return atY + mHeaderTotalH;
    };

    const closeMonthlySegment = (segStartY: number, segEndY: number) => {
      if (segEndY <= segStartY) return;
      doc.setDrawColor(...BORDER_DARK);
      doc.setLineWidth(0.16);
      doc.setLineDashPattern([0.38, 0.5], 0);
      let vx = sheetMargin;
      for (let c = 1; c < mCols.length; c++) {
        vx += mCols[c - 1];
        doc.line(vx, segStartY, vx, segEndY);
      }
      doc.setLineDashPattern([], 0);
      doc.setLineWidth(0.28);
      doc.rect(sheetMargin, segStartY, contentWidth, segEndY - segStartY, 'D');
    };

    y = drawMonthlyHeader(y) + mSpacerGap;
    let mSegStartY = y;

    const mRenderRows: Array<ProductMatrixRow | null> =
      rows.length > 0 ? [...rows, null] : [null];
    const mEmptyMsgIdx = rows.length === 0 ? 0 : -1;

    mRenderRows.forEach((r, idx) => {
      const isLastItem = idx === mRenderRows.length - 1;
      const bottomBuffer = isLastItem ? mSpacerGap + mTotalH + 3.5 : 5;
      if (y + mRowH > pageHeight - sheetMargin - bottomBuffer) {
        closeMonthlySegment(mSegStartY, y);
        doc.addPage(paperFormat, sheetOrientation);
        y = drawMonthlyHeader(sheetMargin) + mSpacerGap;
        mSegStartY = y;
      }

      const baseline = y + mRowH * 0.7;
      if (idx > 0 && y > mSegStartY) {
        doc.setDrawColor(...BORDER_DARK);
        doc.setLineWidth(0.16);
        doc.setLineDashPattern([0.38, 0.5], 0);
        doc.line(sheetMargin, y, sheetMargin + contentWidth, y);
        doc.setLineDashPattern([], 0);
      }

      if (r) {
        let cx = sheetMargin;
        mCols.forEach((w, cIdx) => {
          doc.setTextColor(15, 20, 26);
          if (cIdx === 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.9);
            doc.text(r.noLabel, cx + w / 2, baseline, {align: 'center'});
          } else if (cIdx === 1) {
            drawFittedSingleLineText(
              doc,
              r.name,
              cx + 0.9,
              baseline,
              Math.max(6, w - 1.8),
              5.9,
              4.6,
              false,
            );
          } else if (cIdx === 2) {
            drawAccountingRp(doc, cx, baseline, w, r.price, 5.6, false);
          } else if (cIdx === 3) {
            if (r.stockAwal > 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(5.8);
              doc.text(String(r.stockAwal), cx + w / 2, baseline, {
                align: 'center',
              });
            }
          } else if (cIdx === 4) {
            if (r.stockMasuk > 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(5.8);
              doc.text(String(r.stockMasuk), cx + w / 2, baseline, {
                align: 'center',
              });
            }
          } else if (cIdx === 5) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.text(String(r.stockTotal), cx + w / 2, baseline, {
              align: 'center',
            });
          } else if (cIdx >= 6 && cIdx < 6 + dayCount) {
            const dVal = r.dailyQty[cIdx - 6] ?? 0;
            if (dVal > 0) {
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(5.4);
              doc.text(String(dVal), cx + w / 2, baseline, {align: 'center'});
            }
          } else if (cIdx === 6 + dayCount) {
            if (r.totalPenjualanQty > 0) {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(5.8);
              doc.text(String(r.totalPenjualanQty), cx + w / 2, baseline, {
                align: 'center',
              });
            }
          } else if (cIdx === 7 + dayCount) {
            if (r.totalPenjualanRev > 0) {
              drawAccountingRp(
                doc,
                cx,
                baseline,
                w,
                r.totalPenjualanRev,
                5.6,
                true,
              );
            }
          } else {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.8);
            doc.text(String(r.sisaStock), cx + w / 2, baseline, {
              align: 'center',
            });
          }
          cx += w;
        });
      } else if (idx === mEmptyMsgIdx) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.2);
        doc.setTextColor(100, 110, 120);
        doc.text(
          'Belum ada produk pada kategori ini.',
          sheetMargin + noW + 1.2,
          baseline,
        );
      }

      y += mRowH;
    });

    closeMonthlySegment(mSegStartY, y);

    y += mSpacerGap;
    if (y + mTotalH > pageHeight - sheetMargin - 4) {
      doc.addPage(paperFormat, sheetOrientation);
      y = sheetMargin;
    }
    doc.setFillColor(...TOTAL_FILL);
    doc.setDrawColor(...BORDER_DARK);
    doc.setLineWidth(0.3);
    doc.rect(sheetMargin, y, contentWidth, mTotalH, 'FD');

    let mx = sheetMargin;
    const mLabelSpanW = noW + nameW + hargaW;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(15, 20, 26);
    doc.text('Total', mx + mLabelSpanW / 2, y + mTotalH * 0.68, {
      align: 'center',
    });
    mx += mLabelSpanW;

    const drawCenteredSum = (w: number, val: string, fontSize = 5.8) => {
      doc.line(mx, y, mx, y + mTotalH);
      if (val) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(fontSize);
        doc.text(val, mx + w / 2, y + mTotalH * 0.68, {align: 'center'});
      }
      mx += w;
    };

    drawCenteredSum(stockW, String(sumAwal));
    drawCenteredSum(stockW, sumMasuk > 0 ? String(sumMasuk) : '');
    drawCenteredSum(stockW, String(sumStockTotal));
    sumDailyQty.forEach((dq) =>
      drawCenteredSum(dayW, dq > 0 ? String(dq) : '', 5.3),
    );
    drawCenteredSum(totalQtyW, String(sumTotalQty));

    doc.line(mx, y, mx, y + mTotalH);
    drawAccountingRp(doc, mx, y + mTotalH * 0.68, totalRpW, sumTotalRev, 5.6, true);
    mx += totalRpW;

    drawCenteredSum(sisaW, String(sumSisa));
    y += mTotalH + 4.5;

    let summaryLines: Array<{
      label: string;
      value: string;
      boldValue?: boolean;
      currencyPrefix?: boolean;
    }> = [];
    if (showSummary) {
      const soldRows = [...rows]
        .filter((r) => r.totalPenjualanQty > 0)
        .sort(
          (a, b) =>
            b.totalPenjualanQty - a.totalPenjualanQty ||
            b.totalPenjualanRev - a.totalPenjualanRev,
        );
      const topThree =
        soldRows
          .slice(0, 3)
          .map((r) => r.name)
          .join(', ') || '-';
      const leastRows = [...rows].sort(
        (a, b) =>
          a.totalPenjualanQty - b.totalPenjualanQty ||
          a.totalPenjualanRev - b.totalPenjualanRev,
      );
      const leastThree =
        leastRows
          .slice(0, 3)
          .map((r) => r.name)
          .join(', ') || '-';

      summaryLines = [
        {
          label: 'Total Pendapatan',
          value: formatDotInt(sumTotalRev),
          boldValue: true,
          currencyPrefix: true,
        },
        {
          label: 'Produk Paling Laris',
          value: topThree,
          boldValue: true,
        },
        {
          label: 'Produk Kurang Laris',
          value: leastThree,
          boldValue: true,
        },
      ];
    }

    drawBottomNotesAndSignature(doc, {
      startY: y,
      margin: sheetMargin,
      pageWidth,
      pageHeight,
      paperFormat,
      orientation: sheetOrientation,
      summaryLines,
      noteLines,
      signatoryName,
      signatoryTitle,
      roleSigConfig,
      footerNote: pdfSettings.footerNote,
      showFooter: pdfSettings.showFooter !== false,
    });
  }
}

export interface DailyReceiptPdfParams {
  doc: jsPDF;
  dateYmd: string;
  categoryId: string;
  selectedCategoryName: string;
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
  pdfSettings: PdfExportSettings;
  effectiveTitle: string;
  effectiveSubtitle: string;
  paperFormat: string | [number, number];
  isThermal: boolean;
  signatoryName: string;
  signatoryTitle: string;
  roleSigConfig?: RoleSignatureConfig;
  singleContinuousPage?: boolean;
  additionalNotes?: string[];
}

export interface DailySoldCategorySection {
  id: string;
  name: string;
  items: Array<{
    productId: string;
    name: string;
    qty: number;
    revenue: number;
  }>;
  totalQty: number;
  totalRevenue: number;
}

export function buildDailySoldSections(params: {
  dateYmd: string;
  categoryId: string;
  selectedCategoryName: string;
  categories: CategoryItem[];
  products: ProductItem[];
  transactions: ProductTransaction[];
}): {
  sections: DailySoldCategorySection[];
  grandQty: number;
  grandRevenue: number;
  startMs: number;
  endMs: number;
  scopedProducts: ProductItem[];
} {
  const {
    dateYmd,
    categoryId,
    selectedCategoryName,
    categories,
    products,
    transactions,
  } = params;

  const dayDate = parseYmdDate(dateYmd);
  const startMs = new Date(
    dayDate.getFullYear(),
    dayDate.getMonth(),
    dayDate.getDate(),
    0,
    0,
    0,
    0,
  ).getTime();
  const endMs = new Date(
    dayDate.getFullYear(),
    dayDate.getMonth(),
    dayDate.getDate(),
    23,
    59,
    59,
    999,
  ).getTime();

  const productMap = new Map(products.map((p) => [p.id, p]));
  const scopedProducts = categoryId
    ? products.filter((p) => p.categoryId === categoryId)
    : products;

  const soldByProduct = new Map<
    string,
    {
      productId: string;
      name: string;
      categoryId: string;
      qty: number;
      revenue: number;
    }
  >();

  for (const trx of transactions) {
    if (trx.type !== 'keluar') continue;
    const ms = new Date(trx.date).getTime();
    if (Number.isNaN(ms) || ms < startMs || ms > endMs) continue;
    const prod = productMap.get(trx.productId);
    if (categoryId && (!prod || prod.categoryId !== categoryId)) continue;

    const unitPrice = prod ? resolvePriceAtTime(prod, ms) : 0;
    const existing = soldByProduct.get(trx.productId);
    if (existing) {
      existing.qty += trx.qty;
      existing.revenue += trx.qty * unitPrice;
    } else {
      soldByProduct.set(trx.productId, {
        productId: trx.productId,
        name: prod?.name ?? 'Produk Dihapus',
        categoryId: prod?.categoryId ?? '',
        qty: trx.qty,
        revenue: trx.qty * unitPrice,
      });
    }
  }

  const sections: DailySoldCategorySection[] = [];
  const validCatIds = new Set(categories.map((c) => c.id));
  const targetCategories = categoryId
    ? categories.filter((c) => c.id === categoryId)
    : categories;

  // Preserve product catalog order per category
  const productOrderMap = new Map(products.map((p, idx) => [p.id, idx]));

  for (const cat of targetCategories) {
    const items = Array.from(soldByProduct.values())
      .filter((item) => item.categoryId === cat.id && item.qty > 0)
      .sort(
        (a, b) =>
          (productOrderMap.get(a.productId) ?? 9999) -
          (productOrderMap.get(b.productId) ?? 9999),
      );
    if (items.length > 0) {
      sections.push({
        id: cat.id,
        name: cat.name,
        items,
        totalQty: items.reduce((s, i) => s + i.qty, 0),
        totalRevenue: items.reduce((s, i) => s + i.revenue, 0),
      });
    }
  }

  if (!categoryId) {
    const orphanItems = Array.from(soldByProduct.values())
      .filter((item) => !validCatIds.has(item.categoryId) && item.qty > 0)
      .sort(
        (a, b) =>
          (productOrderMap.get(a.productId) ?? 9999) -
          (productOrderMap.get(b.productId) ?? 9999),
      );
    if (orphanItems.length > 0) {
      sections.push({
        id: '',
        name: 'Tanpa Kategori',
        items: orphanItems,
        totalQty: orphanItems.reduce((s, i) => s + i.qty, 0),
        totalRevenue: orphanItems.reduce((s, i) => s + i.revenue, 0),
      });
    }
  } else if (sections.length === 0) {
    sections.push({
      id: categoryId,
      name: selectedCategoryName,
      items: [],
      totalQty: 0,
      totalRevenue: 0,
    });
  }

  const grandQty = sections.reduce((s, sec) => s + sec.totalQty, 0);
  const grandRevenue = sections.reduce((s, sec) => s + sec.totalRevenue, 0);

  return {
    sections,
    grandQty,
    grandRevenue,
    startMs,
    endMs,
    scopedProducts,
  };
}

export function renderDailyReceiptReportPdf(
  params: DailyReceiptPdfParams,
): number {
  const {
    doc,
    dateYmd,
    categoryId,
    selectedCategoryName,
    categories,
    products,
    transactions,
    pdfSettings,
    effectiveTitle,
    effectiveSubtitle,
    paperFormat,
    isThermal,
    signatoryName,
    signatoryTitle,
    roleSigConfig,
    singleContinuousPage = false,
  } = params;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const compact58 = pageWidth < 65;

  // For standard paper (A5/A4/F4/Letter), use comfortable Nota/Rekap width instead of skinny thermal strip
  const outerBoxPad = isThermal ? 0 : pageWidth <= 165 ? 5 : 6;
  const contentWidth = isThermal
    ? Math.max(40, pageWidth - 8)
    : pageWidth <= 165
      ? pageWidth - 22
      : Math.min(158, pageWidth - 36);
  const contentLeft = (pageWidth - contentWidth) / 2;
  const contentCenterX = contentLeft + contentWidth / 2;
  const topMargin = isThermal ? 5 : 14;
  const bottomMargin = isThermal ? 6 : 14;

  let y = topMargin;
  let frameStartY = topMargin;

  const drawPageFrame = (endY: number) => {
    if (isThermal) return;
    doc.setDrawColor(214, 222, 232);
    doc.setLineWidth(0.32);
    doc.roundedRect(
      contentLeft - outerBoxPad,
      frameStartY - outerBoxPad,
      contentWidth + outerBoxPad * 2,
      Math.max(28, endY - frameStartY + outerBoxPad * 2),
      2.5,
      2.5,
      'D',
    );
  };

  const ensureSpace = (needed: number) => {
    if (singleContinuousPage) return false;
    if (y + needed > pageHeight - bottomMargin) {
      drawPageFrame(y);
      doc.addPage(paperFormat, 'portrait');
      y = topMargin;
      frameStartY = topMargin;
      return true;
    }
    return false;
  };

  const drawDashedRule = (atY: number, isDouble = false) => {
    doc.setDrawColor(isThermal ? 125 : 175, isThermal ? 134 : 185, isThermal ? 148 : 198);
    doc.setLineWidth(0.24);
    doc.setLineDashPattern([1, 0.9], 0);
    doc.line(contentLeft, atY, contentLeft + contentWidth, atY);
    if (isDouble) {
      doc.line(contentLeft, atY + 0.9, contentLeft + contentWidth, atY + 0.9);
    }
    doc.setLineDashPattern([], 0);
  };

  const dayObj = parseYmdDate(dateYmd);
  const fullDayStr = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(dayObj);

  const isDefaultTitle =
    !effectiveTitle ||
    effectiveTitle.trim().toLowerCase() === 'laporan penjualan';
  const resolvedTitle = isDefaultTitle
    ? 'REKAP PENJUALAN HARIAN'
    : effectiveTitle.toUpperCase();

  if (isThermal) {
    // ===== COMPACT THERMAL RECEIPT HEADER =====
    const storeLogoUrl = pdfSettings.storeLogoDataUrl;
    if (storeLogoUrl && storeLogoUrl.startsWith('data:image/')) {
      try {
        const ratio = pdfSettings.storeLogoAspectRatio || 1;
        const maxH = compact58 ? 8.5 : 11;
        const maxW = compact58 ? 22 : 28;
        let drawW = maxH * ratio;
        let drawH = maxH;
        if (drawW > maxW) {
          drawW = maxW;
          drawH = drawW / ratio;
        }
        const imgFmt = storeLogoUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(
          storeLogoUrl,
          imgFmt,
          contentCenterX - drawW / 2,
          y,
          drawW,
          drawH,
        );
        y += drawH + 2.2;
      } catch {
        // Ignore malformed logo
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact58 ? 9.5 : 11);
    doc.setTextColor(15, 20, 26);
    doc.text(
      (pdfSettings.storeName || 'E·POS').toUpperCase(),
      contentCenterX,
      y + 3.2,
      {align: 'center'},
    );
    y += 4.6;

    if (pdfSettings.storeAddress) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(compact58 ? 6.2 : 7);
      doc.setTextColor(80, 88, 98);
      const addrLines = doc.splitTextToSize(
        pdfSettings.storeAddress,
        contentWidth - 2,
      ) as string[];
      for (const line of addrLines) {
        doc.text(line, contentCenterX, y + 2.3, {align: 'center'});
        y += 3.1;
      }
    }

    y += 1.2;
    drawDashedRule(y);
    y += 3.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact58 ? 7.8 : 9);
    doc.setTextColor(15, 20, 26);
    doc.text(resolvedTitle, contentCenterX, y + 2.6, {align: 'center'});
    y += 3.8;

    if (effectiveSubtitle?.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(compact58 ? 6.4 : 7.2);
      doc.setTextColor(65, 72, 82);
      doc.text(effectiveSubtitle.trim(), contentCenterX, y + 2.4, {
        align: 'center',
      });
      y += 3.4;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact58 ? 6.6 : 7.5);
    doc.setTextColor(25, 30, 38);
    doc.text(fullDayStr, contentCenterX, y + 2.4, {align: 'center'});
    y += 3.6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compact58 ? 6.2 : 7);
    doc.setTextColor(70, 78, 90);
    doc.text(
      `Kategori: ${categoryId ? selectedCategoryName : 'Semua Kategori'}`,
      contentCenterX,
      y + 2.2,
      {align: 'center'},
    );
    y += 3.1;
    doc.text(
      `Petugas: ${signatoryName}${signatoryTitle ? ` (${signatoryTitle})` : ''}`,
      contentCenterX,
      y + 2.2,
      {align: 'center'},
    );
    y += 3.6;

    drawDashedRule(y, true);
    y += 4.5;
  } else {
    // ===== COMFORTABLE NOTA / REKAP HARIAN HEADER (A5 / A4 / F4 / LETTER) =====
    let headerTextStartY = y;
    const storeLogoUrl = pdfSettings.storeLogoDataUrl;
    let logoBottomY = y;
    if (storeLogoUrl && storeLogoUrl.startsWith('data:image/')) {
      try {
        const ratio = pdfSettings.storeLogoAspectRatio || 1;
        const maxH = 12;
        const maxW = 24;
        let drawW = maxH * ratio;
        let drawH = maxH;
        if (drawW > maxW) {
          drawW = maxW;
          drawH = drawW / ratio;
        }
        const imgFmt = storeLogoUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(storeLogoUrl, imgFmt, contentLeft, y, drawW, drawH);
        logoBottomY = y + drawH + 1.5;
      } catch {
        // Ignore malformed logo
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(pageWidth > 165 ? 14 : 12.5);
    doc.setTextColor(15, 20, 26);
    doc.text(
      (pdfSettings.storeName || 'E·POS').toUpperCase(),
      contentCenterX,
      headerTextStartY + 3.8,
      {align: 'center'},
    );
    headerTextStartY += 5.4;

    if (pdfSettings.storeAddress) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(90, 98, 110);
      const addrLines = doc.splitTextToSize(
        pdfSettings.storeAddress,
        contentWidth - 40,
      ) as string[];
      for (const line of addrLines) {
        doc.text(line, contentCenterX, headerTextStartY + 2.6, {align: 'center'});
        headerTextStartY += 3.4;
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(25, 32, 42);
    doc.text(resolvedTitle, contentCenterX, headerTextStartY + 3.4, {
      align: 'center',
    });
    headerTextStartY += 4.8;

    if (effectiveSubtitle?.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 88, 98);
      doc.text(effectiveSubtitle.trim(), contentCenterX, headerTextStartY + 2.5, {
        align: 'center',
      });
      headerTextStartY += 3.6;
    }

    y = Math.max(headerTextStartY, logoBottomY) + 2;

    // Clean metadata strip
    const metaBoxH = 11.5;
    doc.setFillColor(246, 248, 251);
    doc.setDrawColor(225, 231, 239);
    doc.setLineWidth(0.22);
    doc.roundedRect(contentLeft, y, contentWidth, metaBoxH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 25, 34);
    doc.text(fullDayStr, contentLeft + 3.2, y + 4.4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(75, 84, 98);
    doc.text(
      `Kategori: ${categoryId ? selectedCategoryName : 'Semua Kategori'}`,
      contentLeft + 3.2,
      y + 8.8,
    );
    doc.text(
      `Petugas: ${signatoryName}${signatoryTitle ? ` (${signatoryTitle})` : ''}`,
      contentLeft + contentWidth - 3.2,
      y + 8.8,
      {align: 'right'},
    );

    y += metaBoxH + 4.5;
  }

  // Build daily sold items grouped per category
  const {sections, grandQty, grandRevenue, startMs, endMs, scopedProducts} =
    buildDailySoldSections({
      dateYmd,
      categoryId,
      selectedCategoryName,
      categories,
      products,
      transactions,
    });

  const soldSections = sections.filter((s) => s.items.length > 0);
  const priceColW = isThermal ? (compact58 ? 19 : 25) : 34;
  const leftTextMaxW = Math.max(22, contentWidth - priceColW - (isThermal ? 2 : 8));
  const itemFontSize = isThermal ? (compact58 ? 6.6 : 7.5) : pageWidth > 165 ? 9 : 8.4;
  const lineStep = isThermal ? 3.5 : 4.2;

  if (soldSections.length === 0) {
    ensureSpace(14);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(itemFontSize);
    doc.setTextColor(100, 108, 118);
    doc.text(
      'Belum ada penjualan produk keluar pada tanggal ini.',
      contentCenterX,
      y + 4,
      {align: 'center'},
    );
    y += 11;
  } else {
    soldSections.forEach((sec, secIdx) => {
      ensureSpace(isThermal ? 14 : 18);

      if (secIdx > 0) {
        y += isThermal ? 1.5 : 3;
      }

      if (isThermal) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(compact58 ? 7 : 8);
        doc.setTextColor(15, 20, 26);
        doc.text(sec.name.toUpperCase(), contentLeft, y + 2.5);
        y += 4.2;
      } else {
        // Category header pill bar for comfortable scanning
        const catBarH = 6.2;
        doc.setFillColor(240, 244, 248);
        doc.setDrawColor(218, 225, 235);
        doc.setLineWidth(0.2);
        doc.roundedRect(contentLeft, y, contentWidth, catBarH, 1.2, 1.2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.4);
        doc.setTextColor(20, 26, 35);
        doc.text(sec.name.toUpperCase(), contentLeft + 2.8, y + 4.1);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(80, 90, 104);
        doc.text(
          `${sec.items.length} item · ${sec.totalQty} pcs`,
          contentLeft + contentWidth - 2.8,
          y + 4.1,
          {align: 'right'},
        );
        y += catBarH + 1.8;
      }

      sec.items.forEach((item, idx) => {
        const label = isThermal
          ? `${idx + 1}. ${item.name}  x${item.qty}`
          : `${idx + 1}. ${item.name}  (${item.qty}x)`;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(itemFontSize);
        const wrapped = doc.splitTextToSize(label, leftTextMaxW) as string[];
        const blockH =
          Math.max(1, wrapped.length) * lineStep + (isThermal ? 0.6 : 1.5);
        ensureSpace(blockH + 5);

        doc.setTextColor(25, 30, 38);
        const rowPadX = isThermal ? 0 : 2.5;
        wrapped.forEach((line, lIdx) => {
          doc.text(line, contentLeft + rowPadX, y + 2.8 + lIdx * lineStep);
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(itemFontSize);
        doc.text(
          `Rp ${formatDotInt(item.revenue)}`,
          contentLeft + contentWidth - rowPadX,
          y + 2.8 + (wrapped.length - 1) * lineStep,
          {align: 'right'},
        );

        if (!isThermal && idx < sec.items.length - 1) {
          const ruleY = y + blockH - 0.3;
          doc.setDrawColor(232, 237, 243);
          doc.setLineWidth(0.16);
          doc.setLineDashPattern([0.6, 0.8], 0);
          doc.line(
            contentLeft + 2.5,
            ruleY,
            contentLeft + contentWidth - 2.5,
            ruleY,
          );
          doc.setLineDashPattern([], 0);
        }

        y += blockH;
      });

      if (isThermal) {
        y += 0.8;
        drawDashedRule(y);
        y += 3.2;

        ensureSpace(6);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(compact58 ? 6.6 : 7.5);
        doc.setTextColor(15, 20, 26);
        const subLabel = doc.splitTextToSize(
          `Total ${sec.name} (${sec.totalQty} pcs)`,
          leftTextMaxW,
        ) as string[];
        doc.text(subLabel[0] || `Total ${sec.name}`, contentLeft, y + 2.4);
        doc.text(
          `Rp ${formatDotInt(sec.totalRevenue)}`,
          contentLeft + contentWidth,
          y + 2.4,
          {align: 'right'},
        );
        y += 4.8;
      } else {
        y += 0.8;
        drawDashedRule(y);
        y += 3.6;

        ensureSpace(7);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(25, 32, 42);
        doc.text(
          `Total ${sec.name} (${sec.totalQty} pcs)`,
          contentLeft + 2.5,
          y + 2.4,
        );
        doc.text(
          `Rp ${formatDotInt(sec.totalRevenue)}`,
          contentLeft + contentWidth - 2.5,
          y + 2.4,
          {align: 'right'},
        );
        y += 5;
      }
    });
  }

  // Grand Total Block
  ensureSpace(16);
  if (isThermal) {
    y += 0.5;
    drawDashedRule(y, true);
    y += 4.2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compact58 ? 7.4 : 8.5);
    doc.setTextColor(15, 20, 26);
    doc.text(`TOTAL PENJUALAN (${grandQty} pcs)`, contentLeft, y + 2.6);
    doc.text(
      `Rp ${formatDotInt(grandRevenue)}`,
      contentLeft + contentWidth,
      y + 2.6,
      {align: 'right'},
    );
    y += 4.4;
    drawDashedRule(y, true);
    y += 4.5;
  } else {
    y += 2;
    const grandBarH = 8.4;
    doc.setFillColor(235, 241, 247);
    doc.setDrawColor(140, 154, 172);
    doc.setLineWidth(0.32);
    doc.roundedRect(contentLeft, y, contentWidth, grandBarH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.4);
    doc.setTextColor(15, 20, 26);
    doc.text(
      `TOTAL PENJUALAN (${grandQty} pcs)`,
      contentLeft + 3.2,
      y + 5.4,
    );
    doc.text(
      `Rp ${formatDotInt(grandRevenue)}`,
      contentLeft + contentWidth - 3.2,
      y + 5.4,
      {align: 'right'},
    );
    y += grandBarH + 5;
  }

  // Mid-period price change notes + additional notes under Catatan
  const noteLines = buildNumberedReportNotes(
    scopedProducts,
    startMs,
    endMs,
    params.additionalNotes,
  );
  if (noteLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? (compact58 ? 6.1 : 6.9) : 7.8);
    const noteMaxW = isThermal ? contentWidth - 2 : contentWidth - 62;
    const wrappedNotes: string[] = [];
    for (const n of noteLines) {
      wrappedNotes.push(...(doc.splitTextToSize(n, noteMaxW) as string[]));
    }
    ensureSpace(8 + wrappedNotes.length * 3.8);
    doc.setFont('helvetica', 'bolditalic');
    doc.setFontSize(isThermal ? (compact58 ? 6.5 : 7.2) : 8.2);
    doc.setTextColor(20, 24, 30);
    doc.text('Catatan :', contentLeft + (isThermal ? 0 : 1), y + 2.4);
    y += 4.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isThermal ? (compact58 ? 6.1 : 6.9) : 7.6);
    doc.setTextColor(45, 52, 62);
    for (const nLine of wrappedNotes) {
      ensureSpace(4);
      doc.text(nLine, contentLeft + (isThermal ? 1 : 2), y + 2.2);
      y += isThermal ? 3.3 : 3.8;
    }
    y += 2.5;
  }

  // Signature block (centered on thermal, right-aligned on standard paper)
  ensureSpace(30);
  y += 2;
  const sigCenterX = isThermal
    ? contentCenterX
    : contentLeft + contentWidth - 26;

  if (!isThermal) {
    const shortDate = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(dayObj);
    const cityPrefix = roleSigConfig?.cityOrLocation?.trim();
    const dateText = cityPrefix ? `${cityPrefix}, ${shortDate}` : shortDate;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(45, 52, 62);
    doc.text(dateText, sigCenterX, y + 2.4, {align: 'center'});
    y += 3.8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(isThermal ? (compact58 ? 6.4 : 7.2) : 8);
  doc.setTextColor(65, 72, 82);
  doc.text(
    signatoryTitle ? `Dibuat Oleh (${signatoryTitle}),` : 'Dibuat Oleh,',
    sigCenterX,
    y + 2.4,
    {align: 'center'},
  );
  y += 3.6;

  const sigImgUrl = roleSigConfig?.signatureDataUrl;
  const sigSpaceH = isThermal ? (compact58 ? 9 : 12) : 13;
  if (sigImgUrl && sigImgUrl.startsWith('data:image/')) {
    try {
      const ratio = roleSigConfig?.signatureAspectRatio || 2.3;
      const maxImgW = compact58 ? 24 : 34;
      let drawW = sigSpaceH * ratio;
      let drawH = sigSpaceH;
      if (drawW > maxImgW) {
        drawW = maxImgW;
        drawH = drawW / ratio;
      }
      const imgFmt = sigImgUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(
        sigImgUrl,
        imgFmt,
        sigCenterX - drawW / 2,
        y + (sigSpaceH - drawH) / 2,
        drawW,
        drawH,
      );
    } catch {
      // Ignore malformed signature image
    }
  }
  y += sigSpaceH + 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isThermal ? (compact58 ? 6.8 : 7.6) : 8.5);
  doc.setTextColor(15, 20, 26);
  doc.text(signatoryName, sigCenterX, y + 2.2, {align: 'center'});
  y += 4.8;

  // Footer
  if (pdfSettings.showFooter !== false && pdfSettings.footerNote) {
    ensureSpace(6);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(isThermal ? (compact58 ? 6 : 6.8) : 7.4);
    doc.setTextColor(125, 132, 142);
    doc.text(pdfSettings.footerNote, contentCenterX, y + 2.4, {align: 'center'});
    y += 4;
  }

  drawPageFrame(y);
  return y;
}

