import type {ProductItem} from '../data/masterDataStore.ts';

export type NotificationHookSource =
  | 'auto'
  | 'qris'
  | 'gopay'
  | 'dana'
  | 'ovo'
  | 'shopeepay'
  | 'bank'
  | 'whatsapp'
  | 'whatsapp-business'
  | 'telegram'
  | 'custom';

export interface LinkedHookApp {
  id: string;
  name: string;
  packageName: string;
  source: NotificationHookSource;
  enabled: boolean;
}

export interface LinkedChatGroup {
  id: string;
  name: string;
  appId: string;
  enabled: boolean;
}

export interface MatchedHookLineItem {
  productId: string;
  productName: string;
  qty: number;
  unitPrice: number;
}

export interface NotificationHookSettings {
  enabled: boolean;
  autoRecordSales: boolean;
  defaultProductId: string;
  requiredKeywords: string;
  ignoredKeywords: string;
  customRegexPattern: string;
  preferredSources: NotificationHookSource[];
  linkedApps: LinkedHookApp[];
  linkedGroups: LinkedChatGroup[];
  onlySelectedGroupsForChat: boolean;
  productAliases: Record<string, string>;
  hookToken: string;
}

export interface NotificationHookEvent {
  id: string;
  receivedAt: string;
  source: NotificationHookSource;
  appPackage?: string;
  linkedAppName?: string;
  groupName?: string;
  title: string;
  body: string;
  parsedAmount: number | null;
  parsedCustomer?: string;
  matchedProductId?: string;
  matchedQty: number;
  matchedItems?: MatchedHookLineItem[];
  status: 'pending' | 'recorded' | 'ignored';
  recordedRefCode?: string;
  recordedTransactionId?: string;
  errorReason?: string;
}

export const NOTIFICATION_HOOK_SETTINGS_STORAGE_KEY =
  'epos_notification_hook_settings_v1';
export const NOTIFICATION_HOOK_LOGS_STORAGE_KEY =
  'epos_notification_hook_logs_v1';
export const NOTIFICATION_HOOK_CHANNEL_NAME = 'epos-notification-hook';

export const DEFAULT_LINKED_HOOK_APPS: LinkedHookApp[] = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    packageName: 'com.whatsapp',
    source: 'whatsapp',
    enabled: true,
  },
  {
    id: 'whatsapp-business',
    name: 'WhatsApp Business',
    packageName: 'com.whatsapp.w4b',
    source: 'whatsapp-business',
    enabled: true,
  },
  {
    id: 'telegram',
    name: 'Telegram',
    packageName: 'org.telegram.messenger',
    source: 'telegram',
    enabled: false,
  },
  {
    id: 'gobiz',
    name: 'GoBiz / GoPay',
    packageName: 'com.gojek.gobiz',
    source: 'gopay',
    enabled: true,
  },
  {
    id: 'dana',
    name: 'DANA Bisnis',
    packageName: 'id.dana',
    source: 'dana',
    enabled: true,
  },
];

export const DEFAULT_LINKED_CHAT_GROUPS: LinkedChatGroup[] = [
  {
    id: 'grp-order-toko',
    name: 'Grup Order Toko',
    appId: 'whatsapp',
    enabled: true,
  },
  {
    id: 'grp-kasir-cabang',
    name: 'Laporan Kasir & Transaksi',
    appId: 'whatsapp',
    enabled: true,
  },
];

export const NOTIFICATION_HOOK_SOURCES: ReadonlyArray<{
  id: NotificationHookSource;
  label: string;
  keywords: string[];
}> = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    keywords: ['com.whatsapp', 'whatsapp', 'wa grup', 'grup wa'],
  },
  {
    id: 'whatsapp-business',
    label: 'WA Business',
    keywords: ['com.whatsapp.w4b', 'whatsapp business', 'wa bisnis'],
  },
  {
    id: 'telegram',
    label: 'Telegram',
    keywords: ['org.telegram.messenger', 'telegram'],
  },
  {id: 'qris', label: 'QRIS', keywords: ['qris', 'qr payment', 'merchant qris']},
  {
    id: 'gopay',
    label: 'GoPay / GoBiz',
    keywords: ['gopay', 'gobiz', 'gojek', 'com.gojek.gobiz'],
  },
  {
    id: 'dana',
    label: 'DANA Bisnis',
    keywords: ['dana', 'dana bisnis', 'id.dana'],
  },
  {id: 'ovo', label: 'OVO Merchant', keywords: ['ovo', 'ovo merchant']},
  {
    id: 'shopeepay',
    label: 'ShopeePay',
    keywords: ['shopeepay', 'shopee partner', 'shopee'],
  },
  {
    id: 'bank',
    label: 'Bank Transfer',
    keywords: [
      'bca',
      'bri',
      'mandiri',
      'bni',
      'livin',
      'brimo',
      'seabank',
      'jago',
      'bsi',
      'transfer masuk',
      'mutasi kredit',
    ],
  },
  {id: 'custom', label: 'Custom / Lainnya', keywords: []},
];

function createDefaultHookToken(): string {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `HK-${suffix}`;
}

export const DEFAULT_NOTIFICATION_HOOK_SETTINGS: NotificationHookSettings = {
  enabled: false,
  autoRecordSales: false,
  defaultProductId: '',
  requiredKeywords: 'diterima, masuk, berhasil, pembayaran, paid, sukses, order, terjual',
  ignoredKeywords: 'gagal, batal, expired, refund, otp, kode verifikasi',
  customRegexPattern: '',
  preferredSources: [
    'whatsapp',
    'whatsapp-business',
    'qris',
    'gopay',
    'dana',
    'ovo',
    'shopeepay',
    'bank',
  ],
  linkedApps: DEFAULT_LINKED_HOOK_APPS,
  linkedGroups: DEFAULT_LINKED_CHAT_GROUPS,
  onlySelectedGroupsForChat: true,
  productAliases: {},
  hookToken: 'HK-EPOS01',
};

export function normalizeNotificationHookSettings(
  raw: Partial<NotificationHookSettings> | null | undefined,
): NotificationHookSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_NOTIFICATION_HOOK_SETTINGS,
      hookToken: createDefaultHookToken(),
    };
  }
  const validSources: NotificationHookSource[] = [
    'whatsapp',
    'whatsapp-business',
    'telegram',
    'qris',
    'gopay',
    'dana',
    'ovo',
    'shopeepay',
    'bank',
    'custom',
  ];
  const preferredSources = Array.isArray(raw.preferredSources)
    ? raw.preferredSources.filter((s): s is NotificationHookSource =>
        validSources.includes(s),
      )
    : DEFAULT_NOTIFICATION_HOOK_SETTINGS.preferredSources;

  const linkedApps: LinkedHookApp[] = Array.isArray(raw.linkedApps)
    ? (raw.linkedApps as unknown[])
        .filter((a): a is Partial<LinkedHookApp> =>
          Boolean(
            a &&
              typeof a === 'object' &&
              typeof (a as Partial<LinkedHookApp>).name === 'string',
          ),
        )
        .map((a, idx) => ({
          id:
            typeof a.id === 'string' && a.id.trim()
              ? a.id.trim()
              : `app-${idx + 1}`,
          name: (a.name ?? '').trim() || 'Aplikasi',
          packageName:
            typeof a.packageName === 'string' ? a.packageName.trim() : '',
          source: validSources.includes(a.source as NotificationHookSource)
            ? (a.source as NotificationHookSource)
            : 'custom',
          enabled: a.enabled !== false,
        }))
    : DEFAULT_LINKED_HOOK_APPS;

  const linkedGroups: LinkedChatGroup[] = Array.isArray(raw.linkedGroups)
    ? (raw.linkedGroups as unknown[])
        .filter((g): g is Partial<LinkedChatGroup> =>
          Boolean(
            g &&
              typeof g === 'object' &&
              typeof (g as Partial<LinkedChatGroup>).name === 'string',
          ),
        )
        .map((g, idx) => ({
          id:
            typeof g.id === 'string' && g.id.trim()
              ? g.id.trim()
              : `grp-${idx + 1}`,
          name: (g.name ?? '').trim() || `Grup ${idx + 1}`,
          appId:
            typeof g.appId === 'string' && g.appId.trim()
              ? g.appId.trim()
              : 'whatsapp',
          enabled: g.enabled !== false,
        }))
    : DEFAULT_LINKED_CHAT_GROUPS;

  const rawAliases =
    raw.productAliases &&
    typeof raw.productAliases === 'object' &&
    !Array.isArray(raw.productAliases)
      ? raw.productAliases
      : {};
  const productAliases: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawAliases)) {
    if (typeof k === 'string' && typeof v === 'string' && v.trim()) {
      productAliases[k] = v.trim();
    }
  }

  return {
    enabled:
      typeof raw.enabled === 'boolean'
        ? raw.enabled
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.enabled,
    autoRecordSales:
      typeof raw.autoRecordSales === 'boolean'
        ? raw.autoRecordSales
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.autoRecordSales,
    defaultProductId:
      typeof raw.defaultProductId === 'string' ? raw.defaultProductId : '',
    requiredKeywords:
      typeof raw.requiredKeywords === 'string'
        ? raw.requiredKeywords
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.requiredKeywords,
    ignoredKeywords:
      typeof raw.ignoredKeywords === 'string'
        ? raw.ignoredKeywords
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.ignoredKeywords,
    customRegexPattern:
      typeof raw.customRegexPattern === 'string' ? raw.customRegexPattern : '',
    preferredSources:
      preferredSources.length > 0
        ? preferredSources
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.preferredSources,
    linkedApps: linkedApps.length > 0 ? linkedApps : DEFAULT_LINKED_HOOK_APPS,
    linkedGroups,
    onlySelectedGroupsForChat:
      typeof raw.onlySelectedGroupsForChat === 'boolean'
        ? raw.onlySelectedGroupsForChat
        : DEFAULT_NOTIFICATION_HOOK_SETTINGS.onlySelectedGroupsForChat,
    productAliases,
    hookToken:
      typeof raw.hookToken === 'string' && raw.hookToken.trim()
        ? raw.hookToken.trim()
        : createDefaultHookToken(),
  };
}

export function normalizeNotificationHookEvents(
  raw: unknown,
): NotificationHookEvent[] {
  if (!Array.isArray(raw)) return [];
  const validStatuses: Array<NotificationHookEvent['status']> = [
    'pending',
    'recorded',
    'ignored',
  ];
  return raw
    .filter((item): item is Partial<NotificationHookEvent> =>
      Boolean(item && typeof item === 'object' && 'id' in item),
    )
    .slice(0, 100)
    .map((item, idx) => ({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id
          : `hook-${idx + 1}`,
      receivedAt:
        typeof item.receivedAt === 'string'
          ? item.receivedAt
          : new Date().toISOString(),
      source:
        typeof item.source === 'string'
          ? (item.source as NotificationHookSource)
          : 'custom',
      appPackage:
        typeof item.appPackage === 'string' ? item.appPackage : undefined,
      linkedAppName:
        typeof item.linkedAppName === 'string' ? item.linkedAppName : undefined,
      groupName:
        typeof item.groupName === 'string' ? item.groupName : undefined,
      title: typeof item.title === 'string' ? item.title : '',
      body: typeof item.body === 'string' ? item.body : '',
      parsedAmount:
        typeof item.parsedAmount === 'number' &&
        Number.isFinite(item.parsedAmount)
          ? item.parsedAmount
          : null,
      parsedCustomer:
        typeof item.parsedCustomer === 'string'
          ? item.parsedCustomer
          : undefined,
      matchedProductId:
        typeof item.matchedProductId === 'string'
          ? item.matchedProductId
          : undefined,
      matchedQty:
        typeof item.matchedQty === 'number' &&
        Number.isFinite(item.matchedQty) &&
        item.matchedQty > 0
          ? item.matchedQty
          : 1,
      matchedItems: Array.isArray(item.matchedItems)
        ? item.matchedItems.filter(
            (mi): mi is MatchedHookLineItem =>
              Boolean(
                mi &&
                  typeof mi === 'object' &&
                  typeof mi.productId === 'string' &&
                  typeof mi.qty === 'number',
              ),
          )
        : undefined,
      status: validStatuses.includes(
        item.status as NotificationHookEvent['status'],
      )
        ? (item.status as NotificationHookEvent['status'])
        : 'pending',
      recordedRefCode:
        typeof item.recordedRefCode === 'string'
          ? item.recordedRefCode
          : undefined,
      recordedTransactionId:
        typeof item.recordedTransactionId === 'string'
          ? item.recordedTransactionId
          : undefined,
      errorReason:
        typeof item.errorReason === 'string' ? item.errorReason : undefined,
    }));
}

export function detectNotificationSource(
  title: string,
  body: string,
  appPackage = '',
  hintSource?: NotificationHookSource,
  linkedApps: ReadonlyArray<LinkedHookApp> = DEFAULT_LINKED_HOOK_APPS,
): {source: NotificationHookSource; linkedApp?: LinkedHookApp} {
  const pkgLower = appPackage.trim().toLowerCase();
  if (pkgLower) {
    const byPkg = linkedApps.find(
      (a) => a.packageName && a.packageName.trim().toLowerCase() === pkgLower,
    );
    if (byPkg) {
      return {source: byPkg.source, linkedApp: byPkg};
    }
  }
  if (hintSource && hintSource !== 'auto') {
    const bySource = linkedApps.find((a) => a.source === hintSource);
    return {source: hintSource, linkedApp: bySource};
  }
  const hay = `${appPackage} ${title} ${body}`.toLowerCase();
  const byAppName = linkedApps.find(
    (a) =>
      a.name.trim().length >= 3 &&
      hay.includes(a.name.trim().toLowerCase()),
  );
  if (byAppName) {
    return {source: byAppName.source, linkedApp: byAppName};
  }
  for (const src of NOTIFICATION_HOOK_SOURCES) {
    if (src.keywords.some((kw) => hay.includes(kw))) {
      const bySource = linkedApps.find((a) => a.source === src.id);
      return {source: src.id, linkedApp: bySource};
    }
  }
  return {source: 'custom'};
}

function parseNumericAmountString(rawNum: string): number | null {
  let cleaned = rawNum.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  cleaned = cleaned.replace(/[,.]00$/, '');
  const digits = cleaned.replace(/[.,]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function parseIndonesianCurrencyAmount(
  text: string,
  customRegexPattern = '',
): number | null {
  if (customRegexPattern.trim()) {
    try {
      const customRe = new RegExp(customRegexPattern.trim(), 'i');
      const m = text.match(customRe);
      if (m) {
        const candidate = m[1] ?? m[0];
        const parsed = parseNumericAmountString(
          candidate.replace(/[^0-9.,]/g, ''),
        );
        if (parsed !== null) return parsed;
      }
    } catch {
      // Ignore invalid user regex and fall back to standard currency patterns
    }
  }

  const patterns = [
    /(?:rp|idr)\.?\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[,.][0-9]{2})?|[0-9]+(?:[,.][0-9]{2})?)/i,
    /(?:sebesar|nominal|total|nilai|jumlah|senilai)\s*(?:rp|idr)?\.?\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]{4,})/i,
  ];

  for (const re of patterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const parsed = parseNumericAmountString(match[1]);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

export function parseCustomerFromNotification(text: string): string {
  const m = text.match(
    /(?:dari|from|oleh|a\.n\.?|an\.?|pemesan|pembeli)\s+([A-Za-z0-9][A-Za-z0-9 .'-]{1,36}?)(?=\s*(?:via|melalui|sebesar|rp|idr|pada|jam|di\b|\.|,|-|\n|$))/i,
  );
  return m?.[1]?.trim() ?? '';
}

function extractChatGroupCandidate(title: string, explicitGroup?: string): string {
  if (explicitGroup?.trim()) return explicitGroup.trim();
  const cleanedTitle = title.trim();
  if (!cleanedTitle) return '';
  // WhatsApp notification titles often look like:
  // "Grup Order Toko (3 pesan): Budi" or "Grup Order Toko: Budi"
  const beforeColon = cleanedTitle.split(':')[0] ?? cleanedTitle;
  return beforeColon
    .replace(/\s*\(\d+\s*(?:pesan|messages?|chat)\)\s*$/i, '')
    .trim();
}

const SIZE_UNIT_TOKEN_RE =
  /^\d+(?:\.\d+)?(?:ml|l|g|kg|oz|pcs|btl|botol|klg|kaleng|cup|pack|dus|box|sachet|bks|bungkus)$/;

const QTY_UNIT_WORDS = new Set([
  'x',
  'qty',
  'pcs',
  'pc',
  'botol',
  'btl',
  'cup',
  'porsi',
  'box',
  'pack',
  'dus',
  'buah',
  'biji',
  'kaleng',
  'klg',
  'sachet',
  'bungkus',
  'bks',
]);

const CHAT_STOPWORDS = new Set([
  'order',
  'pesanan',
  'pesan',
  'beli',
  'catat',
  'transaksi',
  'masuk',
  'pembayaran',
  'bayar',
  'lunas',
  'paid',
  'qris',
  'gopay',
  'dana',
  'ovo',
  'shopeepay',
  'bank',
  'transfer',
  'tunai',
  'cash',
  'dari',
  'from',
  'oleh',
  'untuk',
  'via',
  'melalui',
  'dengan',
  'yang',
  'atau',
  'dan',
  'toko',
  'kasir',
  'grup',
  'group',
  'whatsapp',
  'admin',
  'customer',
  'pelanggan',
  'total',
  'nominal',
  'sebesar',
  'harga',
  'qty',
  'jumlah',
  'pcs',
  'botol',
  'cup',
  'porsi',
  'box',
  'pack',
  'dus',
  'buah',
  'biji',
  'hari',
  'ini',
]);

function normalizeProductPhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d+(?:\.\d+)?)\s*(?:liter|ltr|lt|l)\b/g, '$1l')
    .replace(/(\d+(?:\.\d+)?)\s*(?:mililiter|ml)\b/g, '$1ml')
    .replace(/(\d+(?:\.\d+)?)\s*(?:kilogram|kg)\b/g, '$1kg')
    .replace(/(\d+(?:\.\d+)?)\s*(?:gram|gr|g)\b/g, '$1g');
}

interface TokenWithSpan {
  text: string;
  start: number;
  end: number;
}

function tokenizeWithOffsets(normText: string): TokenWithSpan[] {
  const tokens: TokenWithSpan[] = [];
  const re = /[a-z]+|\d+(?:\.\d+)?[a-z]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(normText)) !== null) {
    tokens.push({
      text: m[0],
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function isPureIntegerQtyToken(
  token: TokenWithSpan,
  normSegment: string,
): number | null {
  const direct = token.text.match(/^(\d{1,3})$/);
  const withX = token.text.match(/^(\d{1,3})x$/);
  const rawNum = direct?.[1] ?? withX?.[1];
  if (!rawNum) return null;
  const qty = Number(rawNum);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 999) return null;

  // Reject thousands-formatted prices like "15.000" or "7.000"
  const afterSlice = normSegment.slice(token.end);
  if (/^[.,]\d{3}\b/.test(afterSlice)) return null;

  // Reject explicit currency prefixes like "rp 15" or "idr 15"
  const beforeSlice = normSegment.slice(Math.max(0, token.start - 6), token.start);
  if (/(?:rp|idr)\.?\s*$/i.test(beforeSlice)) return null;

  return qty;
}

function extractQtyAroundTokenSpan(
  segTokens: TokenWithSpan[],
  masked: boolean[],
  startIdx: number,
  endIdx: number,
  normSegment: string,
): {qty: number | null; consumedIndices: number[]} {
  // 1. Check right AFTER the matched product tokens (e.g. "Prima 1,5Lt. 1", "pocari x2", "pocari qty 2")
  const afterIdx = endIdx + 1;
  if (afterIdx < segTokens.length && !masked[afterIdx]) {
    const gap = normSegment.slice(segTokens[endIdx].end, segTokens[afterIdx].start);
    if (/^[\s.,:\-*×=]*$/.test(gap)) {
      const tokAfter = segTokens[afterIdx];
      const directQty = isPureIntegerQtyToken(tokAfter, normSegment);
      if (directQty !== null) {
        return {qty: directQty, consumedIndices: [afterIdx]};
      }
      if (
        (tokAfter.text === 'x' || tokAfter.text === 'qty') &&
        afterIdx + 1 < segTokens.length &&
        !masked[afterIdx + 1]
      ) {
        const gap2 = normSegment.slice(
          tokAfter.end,
          segTokens[afterIdx + 1].start,
        );
        if (/^[\s.:=\-]*$/.test(gap2)) {
          const nextQty = isPureIntegerQtyToken(
            segTokens[afterIdx + 1],
            normSegment,
          );
          if (nextQty !== null) {
            return {qty: nextQty, consumedIndices: [afterIdx, afterIdx + 1]};
          }
        }
      }
    }
  }

  // 2. Check right BEFORE the matched product tokens (e.g. "2x pocari", "2 pocari", "2 botol pocari")
  const beforeIdx = startIdx - 1;
  if (beforeIdx >= 0 && !masked[beforeIdx]) {
    const tokBefore = segTokens[beforeIdx];
    const gap = normSegment.slice(tokBefore.end, segTokens[startIdx].start);
    if (/^[\s.,:\-*×=]*$/.test(gap)) {
      const directQty = isPureIntegerQtyToken(tokBefore, normSegment);
      if (directQty !== null) {
        return {qty: directQty, consumedIndices: [beforeIdx]};
      }
      if (
        QTY_UNIT_WORDS.has(tokBefore.text) &&
        beforeIdx - 1 >= 0 &&
        !masked[beforeIdx - 1]
      ) {
        const prevQty = isPureIntegerQtyToken(
          segTokens[beforeIdx - 1],
          normSegment,
        );
        if (prevQty !== null) {
          return {qty: prevQty, consumedIndices: [beforeIdx - 1, beforeIdx]};
        }
      }
    }
  }

  return {qty: null, consumedIndices: []};
}

export function matchProductsFromNotification(
  text: string,
  parsedAmount: number | null,
  products: ReadonlyArray<ProductItem>,
  defaultProductId: string,
  productAliases: Record<string, string> = {},
): {
  items: MatchedHookLineItem[];
  primaryProductId: string | undefined;
  primaryQty: number;
  matchedFromDefault: boolean;
} {
  const activeProducts = products.filter((p) => p.isActive !== false);
  const productMeta = activeProducts.map((prod) => {
    const norm = normalizeProductPhrase(prod.name.trim());
    const tokens = tokenizeWithOffsets(norm).map((t) => t.text);
    const coreTokens = tokens.filter((t) => !SIZE_UNIT_TOKEN_RE.test(t));
    const sizeTokens = tokens.filter((t) => SIZE_UNIT_TOKEN_RE.test(t));
    return {prod, tokens, coreTokens, sizeTokens};
  });

  const aliasMeta: Array<{prod: ProductItem; tokens: string[]}> = [];
  for (const prod of activeProducts) {
    const rawAlias = productAliases[prod.id];
    if (!rawAlias) continue;
    for (const part of rawAlias.split(',')) {
      const clean = part.trim();
      if (!clean) continue;
      const tokens = tokenizeWithOffsets(normalizeProductPhrase(clean)).map(
        (t) => t.text,
      );
      if (tokens.length > 0) {
        aliasMeta.push({prod, tokens});
      }
    }
  }

  // Split by newlines, semicolons, pipes, or commas NOT followed by a digit (so "1,5Lt" is preserved)
  const segments = text
    .split(/(?:[\n;|]+|,(?!\d))/)
    .map((s) => s.trim())
    .filter(Boolean);

  const qtyMap = new Map<string, MatchedHookLineItem>();

  for (const segment of segments.length > 0 ? segments : [text]) {
    const normSegment = normalizeProductPhrase(segment);
    const segTokens = tokenizeWithOffsets(normSegment);
    if (segTokens.length === 0) continue;

    const masked = new Array<boolean>(segTokens.length).fill(false);

    while (true) {
      let bestMatch: {
        prod: ProductItem;
        startIdx: number;
        endIdx: number;
        score: number;
      } | null = null;

      for (let i = 0; i < segTokens.length; i++) {
        if (masked[i]) continue;

        // Rank 0: Custom explicit alias match
        for (const alias of aliasMeta) {
          if (i + alias.tokens.length > segTokens.length) continue;
          let ok = true;
          for (let k = 0; k < alias.tokens.length; k++) {
            if (masked[i + k] || segTokens[i + k].text !== alias.tokens[k]) {
              ok = false;
              break;
            }
          }
          if (ok) {
            const score = 2000 + alias.tokens.length * 100;
            if (!bestMatch || score > bestMatch.score) {
              bestMatch = {
                prod: alias.prod,
                startIdx: i,
                endIdx: i + alias.tokens.length - 1,
                score,
              };
            }
          }
        }

        // Ranks 1..3: Product name token matches
        for (const meta of productMeta) {
          if (meta.tokens.length === 0) continue;

          // Rank 1: Full product tokens match
          if (i + meta.tokens.length <= segTokens.length) {
            let fullOk = true;
            for (let k = 0; k < meta.tokens.length; k++) {
              if (masked[i + k] || segTokens[i + k].text !== meta.tokens[k]) {
                fullOk = false;
                break;
              }
            }
            if (fullOk) {
              const score =
                1000 + meta.tokens.length * 100 + meta.prod.name.length;
              if (!bestMatch || score > bestMatch.score) {
                bestMatch = {
                  prod: meta.prod,
                  startIdx: i,
                  endIdx: i + meta.tokens.length - 1,
                  score,
                };
              }
              continue;
            }
          }

          // Rank 2: Core tokens match (e.g. "pocari" -> "Pocari 500ml")
          if (
            meta.coreTokens.length > 0 &&
            i + meta.coreTokens.length <= segTokens.length &&
            !(
              meta.coreTokens.length === 1 &&
              (meta.coreTokens[0].length < 3 ||
                CHAT_STOPWORDS.has(meta.coreTokens[0]))
            )
          ) {
            let coreOk = true;
            for (let k = 0; k < meta.coreTokens.length; k++) {
              if (
                masked[i + k] ||
                segTokens[i + k].text !== meta.coreTokens[k]
              ) {
                coreOk = false;
                break;
              }
            }
            if (coreOk) {
              const nextTok = segTokens[i + meta.coreTokens.length];
              const conflictsWithSize =
                Boolean(nextTok) &&
                meta.sizeTokens.length > 0 &&
                SIZE_UNIT_TOKEN_RE.test(nextTok.text) &&
                !meta.sizeTokens.includes(nextTok.text);

              if (!conflictsWithSize) {
                const score =
                  600 +
                  meta.coreTokens.length * 100 -
                  meta.sizeTokens.length * 5;
                if (!bestMatch || score > bestMatch.score) {
                  bestMatch = {
                    prod: meta.prod,
                    startIdx: i,
                    endIdx: i + meta.coreTokens.length - 1,
                    score,
                  };
                }
                continue;
              }
            }
          }

          // Rank 3: Distinctive leading brand/prefix token match (e.g. "pocari" -> "Pocari Sweat 500ml")
          if (
            meta.coreTokens.length >= 2 &&
            meta.coreTokens[0].length >= 4 &&
            !CHAT_STOPWORDS.has(meta.coreTokens[0])
          ) {
            let prefixLen = 0;
            while (
              prefixLen < meta.coreTokens.length &&
              i + prefixLen < segTokens.length &&
              !masked[i + prefixLen] &&
              segTokens[i + prefixLen].text === meta.coreTokens[prefixLen]
            ) {
              prefixLen++;
            }
            if (prefixLen >= 1) {
              const nextTok = segTokens[i + prefixLen];
              const conflictsWithSize =
                Boolean(nextTok) &&
                meta.sizeTokens.length > 0 &&
                SIZE_UNIT_TOKEN_RE.test(nextTok.text) &&
                !meta.sizeTokens.includes(nextTok.text);
              if (!conflictsWithSize) {
                const score =
                  300 + prefixLen * 80 - meta.coreTokens.length * 5;
                if (!bestMatch || score > bestMatch.score) {
                  bestMatch = {
                    prod: meta.prod,
                    startIdx: i,
                    endIdx: i + prefixLen - 1,
                    score,
                  };
                }
              }
            }
          }
        }
      }

      if (!bestMatch) break;

      const {qty: extractedQty, consumedIndices} = extractQtyAroundTokenSpan(
        segTokens,
        masked,
        bestMatch.startIdx,
        bestMatch.endIdx,
        normSegment,
      );

      let finalQty = extractedQty ?? 0;
      if (finalQty <= 0) {
        if (
          segments.length === 1 &&
          parsedAmount &&
          bestMatch.prod.price > 0 &&
          parsedAmount >= bestMatch.prod.price &&
          parsedAmount % bestMatch.prod.price === 0
        ) {
          finalQty = Math.min(
            999,
            Math.max(1, Math.round(parsedAmount / bestMatch.prod.price)),
          );
        } else {
          finalQty = 1;
        }
      }

      const prev = qtyMap.get(bestMatch.prod.id);
      qtyMap.set(bestMatch.prod.id, {
        productId: bestMatch.prod.id,
        productName: bestMatch.prod.name,
        qty: (prev?.qty ?? 0) + finalQty,
        unitPrice: bestMatch.prod.price,
      });

      for (let k = bestMatch.startIdx; k <= bestMatch.endIdx; k++) {
        masked[k] = true;
      }
      for (const idx of consumedIndices) {
        masked[idx] = true;
      }
    }
  }

  const matchedItems = Array.from(qtyMap.values());
  if (matchedItems.length > 0) {
    return {
      items: matchedItems,
      primaryProductId: matchedItems[0].productId,
      primaryQty: matchedItems[0].qty,
      matchedFromDefault: false,
    };
  }

  const fallbackProduct = activeProducts.find((p) => p.id === defaultProductId);
  if (fallbackProduct) {
    let qty = 1;
    if (
      parsedAmount &&
      fallbackProduct.price > 0 &&
      parsedAmount >= fallbackProduct.price &&
      parsedAmount % fallbackProduct.price === 0
    ) {
      qty = Math.min(
        999,
        Math.max(1, Math.round(parsedAmount / fallbackProduct.price)),
      );
    }
    return {
      items: [
        {
          productId: fallbackProduct.id,
          productName: fallbackProduct.name,
          qty,
          unitPrice: fallbackProduct.price,
        },
      ],
      primaryProductId: fallbackProduct.id,
      primaryQty: qty,
      matchedFromDefault: true,
    };
  }

  return {
    items: [],
    primaryProductId: undefined,
    primaryQty: 1,
    matchedFromDefault: false,
  };
}

function splitKeywords(raw: string): string[] {
  return raw
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 0);
}

export function isChatAppSource(source: NotificationHookSource): boolean {
  return (
    source === 'whatsapp' ||
    source === 'whatsapp-business' ||
    source === 'telegram'
  );
}

export function parsePaymentNotification(
  input: {
    title: string;
    body: string;
    appPackage?: string;
    groupName?: string;
    hintSource?: NotificationHookSource;
  },
  settings: NotificationHookSettings,
  products: ReadonlyArray<ProductItem>,
): {
  event: NotificationHookEvent;
  shouldIgnore: boolean;
  ignoreReason?: string;
} {
  const title = input.title.trim();
  const body = input.body.trim();
  const combined = `${title}\n${body}`.trim();
  const combinedLower = combined.toLowerCase();

  const {source, linkedApp} = detectNotificationSource(
    title,
    body,
    input.appPackage,
    input.hintSource,
    settings.linkedApps,
  );

  const isChatSource = isChatAppSource(source);
  const groupCandidate = isChatSource
    ? extractChatGroupCandidate(title, input.groupName)
    : input.groupName?.trim() || '';

  let parsedAmount = parseIndonesianCurrencyAmount(
    combined,
    settings.customRegexPattern,
  );
  const parsedCustomer = parseCustomerFromNotification(combined) || undefined;

  // Prefer matching products in body first so sender/group headers in title don't interfere
  let matchResult = matchProductsFromNotification(
    body || combined,
    parsedAmount,
    products,
    settings.defaultProductId,
    settings.productAliases,
  );
  if (
    body &&
    title &&
    (matchResult.items.length === 0 || matchResult.matchedFromDefault)
  ) {
    const titleFallbackMatch = matchProductsFromNotification(
      combined,
      parsedAmount,
      products,
      settings.defaultProductId,
      settings.productAliases,
    );
    if (
      titleFallbackMatch.items.length > 0 &&
      !titleFallbackMatch.matchedFromDefault
    ) {
      matchResult = titleFallbackMatch;
    }
  }

  const {items, primaryProductId, primaryQty, matchedFromDefault} = matchResult;

  // For WhatsApp/Chat orders that name catalog products directly without an explicit "Rp ...", derive total amount
  if (
    parsedAmount === null &&
    items.length > 0 &&
    primaryProductId &&
    !matchedFromDefault
  ) {
    const derivedTotal = items.reduce(
      (sum, it) => sum + it.qty * it.unitPrice,
      0,
    );
    if (derivedTotal > 0) {
      parsedAmount = derivedTotal;
    }
  }

  const ignoredList = splitKeywords(settings.ignoredKeywords);
  const matchedIgnored = ignoredList.find((kw) => combinedLower.includes(kw));
  const requiredList = splitKeywords(settings.requiredKeywords);
  const hasRequired =
    requiredList.length === 0 ||
    requiredList.some((kw) => combinedLower.includes(kw));

  let shouldIgnore = false;
  let ignoreReason: string | undefined;

  if (linkedApp && !linkedApp.enabled) {
    shouldIgnore = true;
    ignoreReason = `Aplikasi "${linkedApp.name}" sedang dinonaktifkan di Kaitkan Aplikasi`;
  } else if (isChatSource && settings.onlySelectedGroupsForChat) {
    const enabledGroups = settings.linkedGroups.filter((g) => g.enabled);
    if (enabledGroups.length > 0) {
      const groupHay = `${groupCandidate} ${title}`.toLowerCase();
      const matchedGroup = enabledGroups.find((g) =>
        groupHay.includes(g.name.trim().toLowerCase()),
      );
      if (!matchedGroup) {
        shouldIgnore = true;
        ignoreReason = `Grup "${groupCandidate || title || 'Tidak diketahui'}" tidak termasuk grup yang dipilih`;
      }
    }
  }

  if (!shouldIgnore) {
    if (matchedIgnored) {
      shouldIgnore = true;
      ignoreReason = `Mengandung kata yang diabaikan: "${matchedIgnored}"`;
    } else if (!hasRequired && parsedAmount === null && items.length === 0) {
      shouldIgnore = true;
      ignoreReason = 'Tidak cocok dengan kata kunci transaksi masuk';
    } else if (parsedAmount === null && items.length === 0) {
      shouldIgnore = true;
      ignoreReason = 'Nominal Rupiah atau nama produk tidak terdeteksi';
    }
  }

  const event: NotificationHookEvent = {
    id: crypto.randomUUID(),
    receivedAt: new Date().toISOString(),
    source,
    appPackage: input.appPackage?.trim() || linkedApp?.packageName || undefined,
    linkedAppName: linkedApp?.name,
    groupName: groupCandidate || undefined,
    title: title || 'Notifikasi Pembayaran',
    body,
    parsedAmount,
    parsedCustomer,
    matchedProductId: primaryProductId,
    matchedQty: primaryQty,
    matchedItems: items.length > 0 ? items : undefined,
    status: shouldIgnore ? 'ignored' : 'pending',
    errorReason: ignoreReason,
  };

  return {event, shouldIgnore, ignoreReason};
}

export interface IncomingHookUrlPayload {
  title: string;
  body: string;
  appPackage?: string;
  groupName?: string;
  source?: NotificationHookSource;
  token?: string;
}

export function readNotificationHookFromUrl(): IncomingHookUrlPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    const hasHookFlag = params.get('hook') === '1';
    const hookText = params.get('hook_text')?.trim() || '';
    const hookTitle = params.get('hook_title')?.trim() || '';
    if (!hasHookFlag && !hookText) return null;

    const body = hookText || params.get('text')?.trim() || '';
    const title =
      hookTitle || params.get('title')?.trim() || 'Notifikasi Masuk';
    const appPackage = params.get('hook_pkg')?.trim() || undefined;
    const groupName = params.get('hook_group')?.trim() || undefined;
    const sourceRaw = params.get('hook_source')?.trim() as
      | NotificationHookSource
      | undefined;
    const token = params.get('hook_token')?.trim() || undefined;

    [
      'hook',
      'hook_title',
      'hook_text',
      'hook_pkg',
      'hook_group',
      'hook_source',
      'hook_token',
      'title',
      'text',
    ].forEach((k) => params.delete(k));
    window.history.replaceState(null, '', url.toString());

    if (!title && !body) return null;
    return {
      title,
      body,
      appPackage,
      groupName,
      source: sourceRaw || 'auto',
      token,
    };
  } catch {
    return null;
  }
}

export function buildNotificationHookTemplateUrl(hookToken: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('hook', '1');
  url.searchParams.set('hook_token', hookToken);
  url.searchParams.set('hook_source', 'auto');
  url.searchParams.set('hook_pkg', '[not_app_package]');
  url.searchParams.set('hook_group', '[not_title]');
  url.searchParams.set('hook_title', '[not_title]');
  url.searchParams.set('hook_text', '[not_text]');
  return url.toString();
}

export const NOTIFICATION_HOOK_SAMPLES: ReadonlyArray<{
  id: string;
  label: string;
  source: NotificationHookSource;
  appPackage?: string;
  groupName?: string;
  title: string;
  body: string;
}> = [
  {
    id: 'whatsapp-group',
    label: 'Simulasi Grup WhatsApp',
    source: 'whatsapp',
    appPackage: 'com.whatsapp',
    groupName: 'Grup Order Toko',
    title: 'Grup Order Toko: Budi',
    body: 'Catat transaksi order masuk 2x Produk Kopi Susu Gula Aren Rp 45.000 dari Budi',
  },
  {
    id: 'qris',
    label: 'Simulasi QRIS',
    source: 'qris',
    title: 'Pembayaran QRIS Diterima',
    body: 'Transaksi QRIS berhasil diterima sebesar Rp 45.000 dari Budi Santoso',
  },
  {
    id: 'gopay',
    label: 'Simulasi GoPay',
    source: 'gopay',
    appPackage: 'com.gojek.gobiz',
    title: 'GoBiz · Pembayaran GoPay Masuk',
    body: 'Dana masuk Rp 72.000 dari Siti Rahma untuk pesanan kasir',
  },
  {
    id: 'bank',
    label: 'Simulasi Transfer Bank',
    source: 'bank',
    title: 'm-BCA · Transfer Masuk',
    body: 'Transfer masuk IDR 120.000 dari Andi Wijaya berhasil diterima',
  },
];

export type HookAppCatalogCategory =
  | 'chat'
  | 'ewallet'
  | 'bank'
  | 'delivery';

export interface CatalogHookApp {
  id: string;
  name: string;
  packageName: string;
  source: NotificationHookSource;
  category: HookAppCatalogCategory;
  description: string;
  fromDevice?: boolean;
}

export const KNOWN_HOOK_APP_CATALOG: ReadonlyArray<CatalogHookApp> = [
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    packageName: 'com.whatsapp',
    source: 'whatsapp',
    category: 'chat',
    description: 'Pesan & grup chat order pelanggan',
  },
  {
    id: 'whatsapp-business',
    name: 'WhatsApp Business',
    packageName: 'com.whatsapp.w4b',
    source: 'whatsapp-business',
    category: 'chat',
    description: 'WhatsApp toko & grup pencatatan order',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    packageName: 'org.telegram.messenger',
    source: 'telegram',
    category: 'chat',
    description: 'Bot, channel, & grup order Telegram',
  },
  {
    id: 'line',
    name: 'LINE',
    packageName: 'jp.naver.line.android',
    source: 'custom',
    category: 'chat',
    description: 'Notifikasi chat pesanan masuk',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    packageName: 'com.instagram.android',
    source: 'custom',
    category: 'chat',
    description: 'DM pesanan masuk dari Instagram',
  },
  {
    id: 'gobiz',
    name: 'GoBiz / GoPay',
    packageName: 'com.gojek.gobiz',
    source: 'gopay',
    category: 'ewallet',
    description: 'Notifikasi QRIS & transaksi GoFood/GoPay',
  },
  {
    id: 'gopay-app',
    name: 'GoPay',
    packageName: 'com.gojek.gopay',
    source: 'gopay',
    category: 'ewallet',
    description: 'Notifikasi saldo & transfer masuk GoPay',
  },
  {
    id: 'dana',
    name: 'DANA Bisnis',
    packageName: 'id.dana',
    source: 'dana',
    category: 'ewallet',
    description: 'Notifikasi pembayaran QRIS & DANA masuk',
  },
  {
    id: 'ovo',
    name: 'OVO / OVO Merchant',
    packageName: 'ovo.id',
    source: 'ovo',
    category: 'ewallet',
    description: 'Notifikasi pembayaran OVO masuk',
  },
  {
    id: 'shopee-partner',
    name: 'Shopee Partner',
    packageName: 'com.shopee.merchant.id',
    source: 'shopeepay',
    category: 'ewallet',
    description: 'Notifikasi QRIS & pesanan ShopeePay/Food',
  },
  {
    id: 'shopeepay',
    name: 'ShopeePay / Shopee',
    packageName: 'com.shopee.id',
    source: 'shopeepay',
    category: 'ewallet',
    description: 'Notifikasi pembayaran ShopeePay masuk',
  },
  {
    id: 'linkaja',
    name: 'LinkAja',
    packageName: 'com.telkom.mwallet',
    source: 'qris',
    category: 'ewallet',
    description: 'Notifikasi transaksi QRIS LinkAja',
  },
  {
    id: 'livin-merchant',
    name: "Livin' Merchant",
    packageName: 'id.bmri.livinmerchant',
    source: 'qris',
    category: 'ewallet',
    description: 'Notifikasi QRIS merchant Bank Mandiri',
  },
  {
    id: 'bri-merchant',
    name: 'BRImerchant',
    packageName: 'id.co.bri.merchant',
    source: 'qris',
    category: 'ewallet',
    description: 'Notifikasi QRIS merchant BRI',
  },
  {
    id: 'bca-merchant',
    name: 'Merchant BCA',
    packageName: 'com.bca.merchant',
    source: 'qris',
    category: 'ewallet',
    description: 'Notifikasi QRIS EDC / Merchant BCA',
  },
  {
    id: 'bca-mobile',
    name: 'BCA mobile',
    packageName: 'com.bca',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi mutasi & transfer masuk BCA',
  },
  {
    id: 'mybca',
    name: 'myBCA',
    packageName: 'com.bca.mybca.omni.android',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transfer & QRIS myBCA',
  },
  {
    id: 'brimo',
    name: 'BRImo',
    packageName: 'id.co.bri.brimo',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transfer & mutasi rekening BRI',
  },
  {
    id: 'livin-mandiri',
    name: "Livin' by Mandiri",
    packageName: 'id.bmri.livin',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transfer & QRIS Mandiri',
  },
  {
    id: 'wondr-bni',
    name: 'wondr by BNI',
    packageName: 'id.bni.wondr',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transaksi masuk BNI',
  },
  {
    id: 'bni-mobile',
    name: 'BNI Mobile Banking',
    packageName: 'src.com.bni',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transfer masuk BNI',
  },
  {
    id: 'seabank',
    name: 'SeaBank',
    packageName: 'id.co.bankbkemobile.digitalbank',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi dana masuk SeaBank',
  },
  {
    id: 'bank-jago',
    name: 'Bank Jago',
    packageName: 'com.jago.digitalBanking',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi uang masuk Bank Jago',
  },
  {
    id: 'bsi-mobile',
    name: 'BSI Mobile',
    packageName: 'com.bsm.activity2',
    source: 'bank',
    category: 'bank',
    description: 'Notifikasi transfer masuk Bank Syariah Indonesia',
  },
  {
    id: 'grab-merchant',
    name: 'GrabMerchant',
    packageName: 'com.grab.merchant',
    source: 'custom',
    category: 'delivery',
    description: 'Notifikasi order GrabFood / GrabMart',
  },
  {
    id: 'tokopedia-seller',
    name: 'Tokopedia Seller',
    packageName: 'com.tokopedia.sellerapp',
    source: 'custom',
    category: 'delivery',
    description: 'Notifikasi pesanan masuk Tokopedia',
  },
];

interface NativeAndroidAppsBridge {
  getInstalledApps?: () => string | Array<{name?: string; packageName?: string}>;
}

export async function scanDeviceInstalledApps(): Promise<{
  apps: CatalogHookApp[];
  fromDeviceBridge: boolean;
}> {
  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      EposAndroidBridge?: NativeAndroidAppsBridge;
      Android?: NativeAndroidAppsBridge;
    };
    const bridge = win.EposAndroidBridge ?? win.Android;
    if (bridge && typeof bridge.getInstalledApps === 'function') {
      try {
        const raw = bridge.getInstalledApps();
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed) && parsed.length > 0) {
          const catalogByPkg = new Map(
            KNOWN_HOOK_APP_CATALOG.map((c) => [c.packageName.toLowerCase(), c]),
          );
          const scanned: CatalogHookApp[] = parsed
            .filter(
              (item): item is {name?: string; packageName?: string} =>
                Boolean(item && typeof item === 'object' && item.packageName),
            )
            .map((item, idx) => {
              const pkg = String(item.packageName).trim();
              const known = catalogByPkg.get(pkg.toLowerCase());
              return {
                id: known?.id ?? `scan-${idx + 1}`,
                name: String(item.name || known?.name || pkg).trim(),
                packageName: pkg,
                source: known?.source ?? 'custom',
                category: known?.category ?? 'ewallet',
                description:
                  known?.description ?? 'Terdeteksi terpasang di perangkat',
                fromDevice: true,
              };
            });
          if (scanned.length > 0) {
            return {apps: scanned, fromDeviceBridge: true};
          }
        }
      } catch {
        // Fallback to ready-to-pick catalog
      }
    }
  }

  return {
    apps: [...KNOWN_HOOK_APP_CATALOG],
    fromDeviceBridge: false,
  };
}
