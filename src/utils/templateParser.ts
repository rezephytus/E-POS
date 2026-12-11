import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import type {
  PaperSize,
  PdfMarginSize,
  PdfOrientation,
  ReportColumnField,
  TemplateTableColumn,
  TemplateTableStyle,
  UploadedReportTemplate,
} from '../data/masterDataStore.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function createTemplateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tpl-${crypto.randomUUID()}`;
  }
  return `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const REPORT_COLUMN_FIELD_OPTIONS: ReadonlyArray<{
  field: ReportColumnField;
  label: string;
}> = [
  {field: 'no', label: 'No'},
  {field: 'date', label: 'Tanggal'},
  {field: 'refCode', label: 'Ref / Nota'},
  {field: 'category', label: 'Kategori'},
  {field: 'product', label: 'Produk'},
  {field: 'qty', label: 'Qty'},
  {field: 'unitPrice', label: 'Harga Satuan'},
  {field: 'total', label: 'Total Rp'},
  {field: 'txCount', label: 'Jml Transaksi'},
  {field: 'status', label: 'Status'},
  {field: 'note', label: 'Catatan'},
  {field: 'empty', label: 'Kosong / Lainnya'},
];

export const DEFAULT_WEEKLY_COLUMNS: TemplateTableColumn[] = [
  {header: 'No', field: 'no', widthRatio: 0.55, align: 'center', visible: true},
  {header: 'Tanggal', field: 'date', widthRatio: 1.45, align: 'left', visible: true},
  {header: 'Ref', field: 'refCode', widthRatio: 1.15, align: 'left', visible: true},
  {header: 'Produk', field: 'product', widthRatio: 1.9, align: 'left', visible: true},
  {header: 'Qty', field: 'qty', widthRatio: 0.75, align: 'right', visible: true},
  {header: 'Total (Rp)', field: 'total', widthRatio: 1.35, align: 'right', visible: true},
];

export const DEFAULT_MONTHLY_COLUMNS: TemplateTableColumn[] = [
  {header: 'No', field: 'no', widthRatio: 0.55, align: 'center', visible: true},
  {header: 'Produk', field: 'product', widthRatio: 1.9, align: 'left', visible: true},
  {header: 'Kategori', field: 'category', widthRatio: 1.25, align: 'left', visible: true},
  {header: 'Transaksi', field: 'txCount', widthRatio: 0.9, align: 'right', visible: true},
  {header: 'Terjual (pcs)', field: 'qty', widthRatio: 0.95, align: 'right', visible: true},
  {header: 'Pendapatan (Rp)', field: 'total', widthRatio: 1.4, align: 'right', visible: true},
];

const HEADER_KEYWORD_REGEX =
  /\b(no|nomor|tgl|tanggal|date|hari|bulan|periode|ref|kode|nota|faktur|invoice|produk|barang|item|menu|nama|kategori|category|qty|jumlah|jml|terjual|pcs|harga|price|satuan|total|nominal|omzet|pendapatan|subtotal|revenue|transaksi|trx|catatan|status)\b/i;

export function inferReportColumnField(headerText: string): ReportColumnField {
  const h = headerText.trim().toLowerCase();
  if (!h) return 'empty';
  if (/^(no\.?|#|nomor)$/.test(h)) return 'no';
  if (/(total|nominal|omzet|pendapatan|subtotal|revenue|amount|nilai|jumlah\s*\(?rp\)?)/.test(h)) {
    return 'total';
  }
  if (/(harga|price|satuan|tarif)/.test(h)) return 'unitPrice';
  if (/(tgl|tanggal|date|waktu|hari|bulan|minggu|periode)/.test(h)) return 'date';
  if (/(ref|kode|nota|faktur|invoice|struk|id\b)/.test(h)) return 'refCode';
  if (/(kategori|category|grup|jenis)/.test(h)) return 'category';
  if (/(transaksi|trx|order)/.test(h)) return 'txCount';
  if (/(qty|jumlah|jml|terjual|pcs|unit|kuantitas|banyak)/.test(h)) return 'qty';
  if (/(produk|barang|item|menu|nama)/.test(h)) return 'product';
  if (/(status)/.test(h)) return 'status';
  if (/(catatan|note|keterangan|ket|remark)/.test(h)) return 'note';
  return 'empty';
}

export function inferDefaultAlignForField(
  field: ReportColumnField,
): 'left' | 'center' | 'right' {
  if (field === 'no' || field === 'status') return 'center';
  if (
    field === 'qty' ||
    field === 'txCount' ||
    field === 'unitPrice' ||
    field === 'total'
  ) {
    return 'right';
  }
  return 'left';
}

export function inferDefaultWidthRatioForField(
  field: ReportColumnField,
): number {
  switch (field) {
    case 'no':
      return 0.55;
    case 'qty':
      return 0.75;
    case 'txCount':
      return 0.85;
    case 'status':
      return 0.9;
    case 'refCode':
      return 1.15;
    case 'unitPrice':
      return 1.2;
    case 'category':
      return 1.25;
    case 'total':
      return 1.35;
    case 'date':
      return 1.45;
    case 'note':
      return 1.5;
    case 'product':
      return 1.9;
    default:
      return 1.0;
  }
}

export function getColumnFieldLabel(field: ReportColumnField): string {
  return (
    REPORT_COLUMN_FIELD_OPTIONS.find((opt) => opt.field === field)?.label ??
    'Kolom'
  );
}

function detectPaperSizeFromMm(
  widthMm: number,
  heightMm: number,
): {paperSize: PaperSize; orientation: PdfOrientation} {
  const orientation: PdfOrientation =
    widthMm > heightMm * 1.05 ? 'landscape' : 'portrait';
  const shortSide = Math.min(widthMm, heightMm);
  const longSide = Math.max(widthMm, heightMm);

  if (shortSide <= 66) {
    return {paperSize: 'thermal-58', orientation: 'portrait'};
  }
  if (shortSide <= 92) {
    return {paperSize: 'thermal-80', orientation: 'portrait'};
  }

  const candidates: Array<{id: PaperSize; short: number; long: number}> = [
    {id: 'a5', short: 148, long: 210},
    {id: 'a4', short: 210, long: 297},
    {id: 'letter', short: 215.9, long: 279.4},
    {id: 'f4', short: 215, long: 330},
  ];

  let best = candidates[1];
  let bestDist = Infinity;
  for (const c of candidates) {
    const dist = Math.abs(c.short - shortSide) + Math.abs(c.long - longSide);
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }

  return {paperSize: best.id, orientation};
}

function classifyMarginMm(marginMm: number): PdfMarginSize {
  if (marginMm < 10.5) return 'narrow';
  if (marginMm > 17.5) return 'wide';
  return 'normal';
}

function classifyHeaderLines(lines: string[]): {
  detectedStoreName?: string;
  detectedTitle?: string;
  detectedSubtitle?: string;
} {
  const cleaned = lines.map((l) => l.trim()).filter(Boolean);
  if (cleaned.length === 0) return {};
  if (cleaned.length === 1) {
    return {detectedTitle: cleaned[0]};
  }
  if (cleaned.length === 2) {
    const firstLooksLikeReport = /(laporan|rekap|penjualan|report|ringkasan)/i.test(
      cleaned[0],
    );
    if (firstLooksLikeReport) {
      return {detectedTitle: cleaned[0], detectedSubtitle: cleaned[1]};
    }
    return {detectedStoreName: cleaned[0], detectedTitle: cleaned[1]};
  }
  return {
    detectedStoreName: cleaned[0],
    detectedTitle: cleaned[1],
    detectedSubtitle: cleaned.slice(2).join(' · '),
  };
}

function extractLayoutFromRows(
  rawRows: string[][],
  fallbackColumns: TemplateTableColumn[],
  explicitWidthRatios?: number[],
): {
  detectedStoreName?: string;
  detectedTitle?: string;
  detectedSubtitle?: string;
  columns: TemplateTableColumn[];
  detectedSampleValues?: string[];
  detectedRowCount: number;
} {
  const nonEmptyRows = rawRows
    .map((row) => row.map((cell) => String(cell ?? '').trim()))
    .filter((row) => row.some((cell) => cell.length > 0));

  if (nonEmptyRows.length === 0) {
    return {columns: fallbackColumns, detectedRowCount: 0};
  }

  let headerRowIndex = -1;
  let bestScore = -1;

  const searchLimit = Math.min(nonEmptyRows.length, 20);
  for (let i = 0; i < searchLimit; i++) {
    const cells = nonEmptyRows[i].filter((c) => c.length > 0);
    if (cells.length < 2) continue;
    const keywordHits = cells.filter((c) => HEADER_KEYWORD_REGEX.test(c)).length;
    const score = keywordHits * 10 + cells.length;
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = i;
    }
  }

  if (headerRowIndex === -1) {
    headerRowIndex = nonEmptyRows.findIndex(
      (row) => row.filter((c) => c.length > 0).length >= 2,
    );
  }

  const headerLines: string[] = [];
  if (headerRowIndex > 0) {
    for (let i = 0; i < headerRowIndex; i++) {
      const joined = nonEmptyRows[i].filter((c) => c.length > 0).join(' · ');
      if (joined) headerLines.push(joined);
    }
  } else if (headerRowIndex === -1 && nonEmptyRows.length > 0) {
    headerLines.push(
      nonEmptyRows[0].filter((c) => c.length > 0).join(' · '),
    );
  }

  const headerMeta = classifyHeaderLines(headerLines);

  const rawHeaderRow =
    headerRowIndex >= 0 ? nonEmptyRows[headerRowIndex] : [];
  const activeColIndices: number[] = [];
  rawHeaderRow.forEach((cell, idx) => {
    if (cell.trim().length > 0 && activeColIndices.length < 10) {
      activeColIndices.push(idx);
    }
  });

  const dataRows =
    headerRowIndex >= 0
      ? nonEmptyRows
          .slice(headerRowIndex + 1)
          .filter((r) => {
            const joined = r.join(' ').toLowerCase();
            return !/^(total|grand total|jumlah total)\b/.test(joined.trim());
          })
      : [];

  const firstSampleRow = dataRows[0] ?? [];

  const columns: TemplateTableColumn[] =
    activeColIndices.length >= 2
      ? activeColIndices.map((colIdx, orderIdx) => {
          const header = rawHeaderRow[colIdx].trim();
          const field = inferReportColumnField(header);
          const sampleVal = (firstSampleRow[colIdx] ?? '').trim();
          const baseRatio = inferDefaultWidthRatioForField(field);
          const explicitRatio = explicitWidthRatios?.[colIdx] ?? explicitWidthRatios?.[orderIdx];
          const textEstimatedRatio = Math.min(
            2.4,
            Math.max(
              0.55,
              Math.max(header.length, sampleVal.length) * 0.11,
            ),
          );
          const widthRatio = Number(
            (explicitRatio && explicitRatio > 0
              ? explicitRatio
              : Math.max(baseRatio, textEstimatedRatio)
            ).toFixed(2),
          );
          return {
            header,
            field,
            widthRatio,
            align: inferDefaultAlignForField(field),
            visible: true,
          };
        })
      : fallbackColumns;

  const detectedSampleValues =
    activeColIndices.length >= 2 && firstSampleRow.length > 0
      ? activeColIndices.map((colIdx) => (firstSampleRow[colIdx] ?? '').trim() || '-')
      : undefined;

  return {
    ...headerMeta,
    columns,
    detectedSampleValues,
    detectedRowCount: dataRows.length,
  };
}

function mapExcelPaperSize(code: number | undefined): PaperSize | undefined {
  switch (code) {
    case 9:
      return 'a4';
    case 11:
      return 'a5';
    case 1:
      return 'letter';
    case 5:
    case 14:
      return 'f4';
    default:
      return undefined;
  }
}

async function parseSpreadsheetTemplate(
  file: File,
  fileFormat: 'excel' | 'csv',
  fallbackColumns: TemplateTableColumn[],
): Promise<UploadedReportTemplate> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {type: 'array'});
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Sheet kosong');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: '',
  });
  const stringRows = rawMatrix.map((row) =>
    Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : [],
  );

  // Extract explicit column widths from !cols metadata if present
  const sheetCols = (sheet['!cols'] as Array<{wch?: number; wpx?: number}> | undefined) ?? [];
  const explicitWidthRatios: number[] = [];
  if (sheetCols.length > 0) {
    const rawWidths = sheetCols.map((c) => {
      if (typeof c?.wch === 'number' && c.wch > 0) return c.wch;
      if (typeof c?.wpx === 'number' && c.wpx > 0) return c.wpx / 7.5;
      return 12;
    });
    const avg =
      rawWidths.reduce((sum, w) => sum + w, 0) / Math.max(1, rawWidths.length);
    for (const w of rawWidths) {
      explicitWidthRatios.push(Math.min(2.6, Math.max(0.45, w / Math.max(8, avg))));
    }
  }

  const extracted = extractLayoutFromRows(
    stringRows,
    fallbackColumns,
    explicitWidthRatios.length > 0 ? explicitWidthRatios : undefined,
  );

  const pageSetup = (
    sheet as unknown as {
      '!pageSetup'?: {paperSize?: number; orientation?: 'portrait' | 'landscape'};
      '!margins'?: {left?: number; right?: number; top?: number; bottom?: number};
    }
  )['!pageSetup'];
  const sheetMargins = (
    sheet as unknown as {
      '!margins'?: {left?: number; right?: number};
    }
  )['!margins'];

  const detectedPaperSize =
    mapExcelPaperSize(pageSetup?.paperSize) ??
    (extracted.columns.length >= 7 ? 'a4' : 'a4');

  const detectedOrientation: PdfOrientation =
    pageSetup?.orientation === 'landscape' || pageSetup?.orientation === 'portrait'
      ? pageSetup.orientation
      : extracted.columns.length >= 7
        ? 'landscape'
        : 'portrait';

  const leftMarginInches = sheetMargins?.left ?? 0.55;
  const detectedMargin = classifyMarginMm(leftMarginInches * 25.4);
  const detectedTableStyle: TemplateTableStyle =
    fileFormat === 'excel' ? 'bordered' : 'striped';

  return {
    id: createTemplateId(),
    fileName: file.name,
    fileFormat,
    uploadedAt: new Date().toISOString(),
    detectedStoreName: extracted.detectedStoreName,
    detectedTitle: extracted.detectedTitle,
    detectedSubtitle: extracted.detectedSubtitle,
    detectedPaperSize,
    detectedOrientation,
    detectedMargin,
    detectedTableStyle,
    detectedSampleValues: extracted.detectedSampleValues,
    detectedRowCount: extracted.detectedRowCount,
    columns: extracted.columns,
  };
}

interface PositionedPdfToken {
  x: number;
  y: number;
  width: number;
  text: string;
}

async function parsePdfTemplate(
  file: File,
  fallbackColumns: TemplateTableColumn[],
): Promise<UploadedReportTemplate> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(buffer)});
  const pdfDoc = await loadingTask.promise;
  const page = await pdfDoc.getPage(1);
  const baseViewport = page.getViewport({scale: 1});

  // PDF points -> mm (1 pt = 0.352778 mm)
  const ptToMm = 25.4 / 72;
  const pageWidthMm = baseViewport.width * ptToMm;
  const pageHeightMm = baseViewport.height * ptToMm;
  const {paperSize: detectedPaperSize, orientation: detectedOrientation} =
    detectPaperSizeFromMm(pageWidthMm, pageHeightMm);

  const textContent = await page.getTextContent();

  const tokens: PositionedPdfToken[] = [];
  let minXPt = baseViewport.width;
  let maxRightPt = 0;

  for (const item of textContent.items) {
    if (!('str' in item) || !('transform' in item)) continue;
    const text = item.str.trim();
    if (!text) continue;
    const x = Number(item.transform[4]) || 0;
    const y = Number(item.transform[5]) || 0;
    const width = Number(item.width) || 0;
    minXPt = Math.min(minXPt, Math.max(0, x));
    maxRightPt = Math.max(maxRightPt, Math.min(baseViewport.width, x + width));
    tokens.push({x, y, width, text});
  }

  const leftMarginMm =
    tokens.length > 0 ? minXPt * ptToMm : 14;
  const rightMarginMm =
    tokens.length > 0 ? Math.max(4, (baseViewport.width - maxRightPt) * ptToMm) : 14;
  const avgHorizontalMarginMm = (leftMarginMm + rightMarginMm) / 2;
  const detectedMargin = classifyMarginMm(avgHorizontalMarginMm);

  // Group positioned text tokens by horizontal row (~4pt vertical tolerance)
  const rowsByY = new Map<number, PositionedPdfToken[]>();
  for (const token of tokens) {
    let matchedY: number | null = null;
    for (const existingY of rowsByY.keys()) {
      if (Math.abs(existingY - token.y) <= 4) {
        matchedY = existingY;
        break;
      }
    }
    if (matchedY !== null) {
      rowsByY.get(matchedY)!.push(token);
    } else {
      rowsByY.set(token.y, [token]);
    }
  }

  // Sort top-to-bottom (higher PDF Y = higher on page) and left-to-right
  const rowEntries = Array.from(rowsByY.entries()).sort((a, b) => b[0] - a[0]);
  const sortedRowsWithPositions: Array<Array<{text: string; x: number; endX: number}>> =
    rowEntries.map(([, rowTokens]) => {
      const sorted = [...rowTokens].sort((a, b) => a.x - b.x);
      const merged: Array<{text: string; x: number; endX: number}> = [];
      for (const tok of sorted) {
        if (merged.length === 0) {
          merged.push({text: tok.text, x: tok.x, endX: tok.x + tok.width});
        } else {
          const prev = merged[merged.length - 1];
          const gap = tok.x - prev.endX;
          if (gap > 8) {
            merged.push({text: tok.text, x: tok.x, endX: tok.x + tok.width});
          } else {
            prev.text = `${prev.text} ${tok.text}`.trim();
            prev.endX = Math.max(prev.endX, tok.x + tok.width);
          }
        }
      }
      return merged;
    });

  const sortedRows = sortedRowsWithPositions.map((cells) =>
    cells.map((c) => c.text),
  );

  // Estimate column width ratios from positioned header row spans
  const extractedBase = extractLayoutFromRows(sortedRows, fallbackColumns);
  let widthRatiosFromPdf: number[] | undefined;
  const headerIdx = sortedRows.findIndex(
    (r) =>
      r.length === extractedBase.columns.length &&
      r.every((c, idx) => c === extractedBase.columns[idx]?.header),
  );
  if (headerIdx >= 0 && sortedRowsWithPositions[headerIdx].length >= 2) {
    const posCells = sortedRowsWithPositions[headerIdx];
    const spans = posCells.map((cell, i) => {
      const nextX =
        i < posCells.length - 1 ? posCells[i + 1].x : maxRightPt;
      return Math.max(18, nextX - cell.x);
    });
    const avgSpan = spans.reduce((s, v) => s + v, 0) / spans.length;
    widthRatiosFromPdf = spans.map((s) =>
      Number(Math.min(2.6, Math.max(0.45, s / Math.max(20, avgSpan))).toFixed(2)),
    );
  }

  const finalColumns = widthRatiosFromPdf
    ? extractedBase.columns.map((col, idx) => ({
        ...col,
        widthRatio: widthRatiosFromPdf![idx] ?? col.widthRatio,
      }))
    : extractedBase.columns;

  // If the PDF had no extractable text layer (scanned PDF), render page 1 preview image
  let imageDataUrl: string | undefined;
  if (tokens.length === 0) {
    try {
      const viewport = page.getViewport({scale: 1.2});
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({canvas, canvasContext: ctx, viewport}).promise;
        imageDataUrl = canvas.toDataURL('image/png');
      }
    } catch {
      // Ignore canvas render errors
    }
  }

  return {
    id: createTemplateId(),
    fileName: file.name,
    fileFormat: 'pdf',
    uploadedAt: new Date().toISOString(),
    detectedStoreName: extractedBase.detectedStoreName,
    detectedTitle: extractedBase.detectedTitle,
    detectedSubtitle: extractedBase.detectedSubtitle,
    detectedPaperSize,
    detectedOrientation,
    detectedMargin,
    detectedTableStyle: 'striped',
    detectedSampleValues: extractedBase.detectedSampleValues,
    detectedRowCount: extractedBase.detectedRowCount,
    columns: finalColumns,
    imageDataUrl,
  };
}

export async function normalizeSignatureImage(
  file: File,
): Promise<{dataUrl: string; aspectRatio: number}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Unggah file gambar tanda tangan (PNG, JPG, atau WEBP)');
  }
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('Ukuran gambar tanda tangan maksimal 3 MB');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar tanda tangan'));
      el.src = objectUrl;
    });

    const maxW = 600;
    const maxH = 260;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia');
    }
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: Number((targetW / targetH).toFixed(3)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function normalizeBrandLogoImage(
  file: File,
): Promise<{dataUrl: string; aspectRatio: number}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Unggah file gambar logo (PNG, JPG, atau WEBP)');
  }
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('Ukuran gambar logo maksimal 3 MB');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar logo'));
      el.src = objectUrl;
    });

    const maxW = 480;
    const maxH = 240;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia');
    }
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: Number((targetW / targetH).toFixed(3)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function parseTemplateFile(
  file: File,
  mode: 'mingguan' | 'bulanan',
): Promise<UploadedReportTemplate> {
  const fallbackColumns =
    mode === 'mingguan' ? DEFAULT_WEEKLY_COLUMNS : DEFAULT_MONTHLY_COLUMNS;
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    return parseSpreadsheetTemplate(file, 'excel', fallbackColumns);
  }

  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    return parseSpreadsheetTemplate(file, 'csv', fallbackColumns);
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    return parsePdfTemplate(file, fallbackColumns);
  }

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text) as Partial<UploadedReportTemplate>;
    const cols: TemplateTableColumn[] = Array.isArray(parsed.columns)
      ? parsed.columns
          .filter(
            (c): c is TemplateTableColumn =>
              Boolean(c && typeof c.header === 'string'),
          )
          .map((c) => {
            const field = c.field || inferReportColumnField(c.header);
            return {
              header: c.header,
              field,
              widthRatio:
                c.widthRatio ?? inferDefaultWidthRatioForField(field),
              align: c.align ?? inferDefaultAlignForField(field),
              visible: c.visible !== false,
            };
          })
      : fallbackColumns;
    return {
      id: createTemplateId(),
      fileName: file.name,
      fileFormat: 'json',
      uploadedAt: new Date().toISOString(),
      detectedStoreName: parsed.detectedStoreName,
      detectedTitle: parsed.detectedTitle,
      detectedSubtitle: parsed.detectedSubtitle,
      detectedPaperSize: parsed.detectedPaperSize ?? 'a4',
      detectedOrientation: parsed.detectedOrientation ?? 'portrait',
      detectedMargin: parsed.detectedMargin ?? 'normal',
      detectedTableStyle: parsed.detectedTableStyle ?? 'striped',
      detectedSampleValues: parsed.detectedSampleValues,
      detectedRowCount: parsed.detectedRowCount,
      columns: cols.length > 0 ? cols : fallbackColumns,
    };
  }

  if (file.type.startsWith('image/')) {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error('Ukuran gambar template maksimal 2 MB');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca gambar'));
      reader.readAsDataURL(file);
    });
    return {
      id: createTemplateId(),
      fileName: file.name,
      fileFormat: 'image',
      uploadedAt: new Date().toISOString(),
      detectedPaperSize: 'a4',
      detectedOrientation: 'portrait',
      detectedMargin: 'normal',
      detectedTableStyle: 'striped',
      columns: fallbackColumns,
      imageDataUrl: dataUrl,
    };
  }

  throw new Error(
    'Format file tidak didukung. Gunakan Excel (.xlsx/.xls), CSV, PDF, JSON, atau gambar.',
  );
}
