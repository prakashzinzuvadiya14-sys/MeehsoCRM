import * as XLSX from 'xlsx';
import type {
  AdsChargeEntry,
  DashboardSummary,
  MeeshoOrder,
  MeeshoOrderPayment,
  OrderStatus,
  ParsedOrderWorkbook,
  ParsedPaymentWorkbook,
  PlatformChargeEntry,
  ReconciledOrder,
  SkuPerformance,
  TimeSeriesBucket,
} from '../types/crm';
import {
  makeAdsDocId,
  makePaymentDocId,
  makePlatformDocId,
  normalizeOrderIdKey,
} from './reconciliation';

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseNumeric(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined) return 0;
  const cleaned = String(value)
    .replace(/[₹$,%\s]/g, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'na' || cleaned.toLowerCase() === 'n/a') {
    return 0;
  }
  // Handle accounting parentheses like (125.50) -> -125.50
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    const inner = Number(cleaned.slice(1, -1));
    return Number.isFinite(inner) ? -inner : 0;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseDateToISO(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';

  // Handle JS Date objects
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }

  // Handle Excel serial numbers
  if (typeof value === 'number' && value > 20000 && value < 70000) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + Math.floor(value) * 86400000);
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  }

  const raw = String(value).trim();
  if (!raw) return '';

  // Match YYYY-MM-DD or YYYY/MM/DD (with optional time)
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Match DD-MM-YYYY or DD/MM/YYYY (very common in Indian Meesho exports)
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    let day = Number(dmyMatch[1]);
    let month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    // If second token > 12, it was MM/DD/YYYY
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Match DD MMM YYYY or DD-MMM-YYYY (e.g., 14 Nov 2026)
  const dMonYMatch = raw.match(/^(\d{1,2})[\s,-]+([a-zA-Z]+)[\s,-]+(\d{2,4})/);
  if (dMonYMatch) {
    const day = Number(dMonYMatch[1]);
    const month = MONTH_MAP[dMonYMatch[2].toLowerCase()];
    let year = Number(dMonYMatch[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return '';
}

export function normalizeOrderStatus(rawStatus: unknown): OrderStatus {
  const s = String(rawStatus ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ');

  if (s.includes('rto') || s.includes('return to origin') || s.includes('courier return') || s.includes('undelivered')) {
    return 'RTO';
  }
  if (s.includes('exchange') || s.includes('replaced')) {
    return 'EXCHANGE';
  }
  if (s.includes('customer return') || s.includes('returned') || s.includes('return')) {
    return 'CUSTOMER_RETURN';
  }
  if (s.includes('cancel')) {
    return 'CANCELLED';
  }
  if (s.includes('ready to ship') || s.includes('ready ship') || s.includes('rts') || s.includes('pending') || s.includes('packed')) {
    return 'READY_TO_SHIP';
  }
  if (s.includes('shipped') || s.includes('in transit') || s.includes('dispatched') || s.includes('out for delivery')) {
    return 'SHIPPED';
  }
  if (s.includes('deliver')) {
    return 'DELIVERED';
  }
  return 'READY_TO_SHIP';
}

export function normalizePaymentStatus(
  rawStatus: unknown,
  settlementAmount: number,
  paymentDate: string
): 'RECEIVED' | 'ON_HOLD' | 'DEDUCTED' {
  const s = String(rawStatus ?? '')
    .trim()
    .toLowerCase();

  if (s.includes('hold') || s.includes('pending') || s.includes('withheld') || s.includes('unpaid') || s.includes('due') || s.includes('upcoming')) {
    return 'ON_HOLD';
  }
  if (s.includes('deduct') || s.includes('recover') || s.includes('debit')) {
    return 'DEDUCTED';
  }
  if (settlementAmount < 0) {
    return 'DEDUCTED';
  }
  if (s.includes('paid') || s.includes('settled') || s.includes('received') || s.includes('credited') || s.includes('complete')) {
    return 'RECEIVED';
  }
  if (!paymentDate && settlementAmount === 0) {
    return 'ON_HOLD';
  }
  return 'RECEIVED';
}

function findHeaderRowIndex(rows: unknown[][], keywords: string[]): number {
  const maxScan = Math.min(rows.length, 15);
  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const normalizedCells = row.map(normalizeHeader).filter(Boolean);
    if (normalizedCells.length < 2) continue;

    let score = 0;
    for (const kw of keywords) {
      if (normalizedCells.some((cell) => cell.includes(kw))) {
        score++;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  // 1. Exact match first
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h === candidate);
    if (idx !== -1) return idx;
  }
  // 2. Substring match
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.includes(candidate));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseOrdersWorkbook(workbook: XLSX.WorkBook): ParsedOrderWorkbook {
  const warnings: string[] = [];
  const sheetName =
    workbook.SheetNames.find((name) => /order/i.test(name)) || workbook.SheetNames[0];

  if (!sheetName) {
    return {
      orders: [],
      sheetName: '',
      duplicatesSkipped: 0,
      warnings: ['No worksheet found in the uploaded Orders file.'],
    };
  }

  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  if (rows.length < 2) {
    return {
      orders: [],
      sheetName,
      duplicatesSkipped: 0,
      warnings: ['Orders worksheet appears empty.'],
    };
  }

  const headerIdx = findHeaderRowIndex(rows, [
    'sub order',
    'order id',
    'sku',
    'product',
    'status',
    'reason for credit',
    'order date',
  ]);
  const headers = (rows[headerIdx] || []).map(normalizeHeader);

  const idxOrderId = findColumnIndex(headers, [
    'sub order no',
    'sub order id',
    'sub order number',
    'order id',
    'order no',
    'order number',
  ]);
  const idxCatalogId = findColumnIndex(headers, ['catalog id', 'catalogue id', 'catalog']);
  const idxPacketId = findColumnIndex(headers, ['packet id', 'packet no']);
  const idxOrderDate = findColumnIndex(headers, [
    'order date',
    'order created',
    'created date',
    'date',
  ]);
  const idxProduct = findColumnIndex(headers, [
    'product name',
    'product title',
    'item name',
    'product',
    'title',
  ]);
  const idxSku = findColumnIndex(headers, ['sku', 'supplier sku', 'sku code', 'sku id']);
  const idxSize = findColumnIndex(headers, ['size', 'variant']);
  const idxQty = findColumnIndex(headers, ['quantity', 'qty', 'units']);
  const idxListedPrice = findColumnIndex(headers, [
    'supplier listed price',
    'listed price',
    'mrp',
    'selling price',
    'price',
  ]);
  const idxDiscountedPrice = findColumnIndex(headers, [
    'supplier discounted price',
    'discounted price',
    'net price',
    'sale price',
    'order value',
    'price',
  ]);
  const idxStatus = findColumnIndex(headers, [
    'reason for credit entry',
    'order status',
    'live order status',
    'status',
    'delivery status',
  ]);
  const idxState = findColumnIndex(headers, ['customer state', 'state', 'destination state']);

  if (idxOrderId === -1 && idxSku === -1) {
    warnings.push(
      'Could not find standard Order ID or SKU columns. Verify this is a Meesho Orders sheet.'
    );
    return { orders: [], sheetName, duplicatesSkipped: 0, warnings };
  }

  const dedupedMap = new Map<string, MeeshoOrder>();
  let duplicatesSkipped = 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

    const orderId = String(idxOrderId !== -1 ? row[idxOrderId] : `ROW-${r}`).trim();
    if (!orderId || orderId.toLowerCase() === 'total' || orderId.toLowerCase() === 'grand total') {
      continue;
    }

    const dedupeKey = normalizeOrderIdKey(orderId);
    if (!dedupeKey) continue;

    const sku = String(idxSku !== -1 ? row[idxSku] : 'UNKNOWN-SKU').trim() || 'UNKNOWN-SKU';
    const catalogId =
      idxCatalogId !== -1 ? String(row[idxCatalogId] ?? '').trim() : undefined;
    const packetId =
      idxPacketId !== -1 ? String(row[idxPacketId] ?? '').trim() : undefined;
    const productName =
      String(idxProduct !== -1 ? row[idxProduct] : sku).trim() || `Product (${sku})`;
    const orderDate =
      parseDateToISO(idxOrderDate !== -1 ? row[idxOrderDate] : '') ||
      new Date().toISOString().slice(0, 10);
    const quantity = Math.max(1, Math.round(parseNumeric(idxQty !== -1 ? row[idxQty] : 1) || 1));
    const listedPrice = parseNumeric(idxListedPrice !== -1 ? row[idxListedPrice] : 0);
    const rawDiscountedCell = idxDiscountedPrice !== -1 ? String(row[idxDiscountedPrice] ?? '').trim() : '';
    const discountedPrice =
      rawDiscountedCell !== ''
        ? parseNumeric(row[idxDiscountedPrice])
        : listedPrice;
    const rawStatus =
      String(idxStatus !== -1 ? row[idxStatus] : 'Delivered').trim() || 'Delivered';
    const status = normalizeOrderStatus(rawStatus);
    const size = idxSize !== -1 ? String(row[idxSize] ?? '').trim() : undefined;
    const customerState = idxState !== -1 ? String(row[idxState] ?? '').trim() : undefined;

    if (dedupedMap.has(dedupeKey)) {
      duplicatesSkipped++;
    }

    dedupedMap.set(dedupeKey, {
      orderId,
      orderDate,
      catalogId: catalogId || undefined,
      packetId: packetId || undefined,
      productName,
      sku,
      size: size || undefined,
      quantity,
      listedPrice,
      discountedPrice,
      status,
      rawStatus,
      customerState: customerState || undefined,
    });
  }

  return {
    orders: Array.from(dedupedMap.values()),
    sheetName,
    duplicatesSkipped,
    warnings,
  };
}

function classifyPaymentSheet(
  sheetName: string,
  headers: string[]
): 'order_payments' | 'ads_charges' | 'platform_charges' | 'ignored' {
  const nameLower = sheetName.toLowerCase();
  const joinedHeaders = headers.join(' ');

  if (
    nameLower.includes('ad') ||
    nameLower.includes('campaign') ||
    joinedHeaders.includes('ads cost') ||
    joinedHeaders.includes('campaign name') ||
    joinedHeaders.includes('ad cost') ||
    joinedHeaders.includes('ad spend')
  ) {
    return 'ads_charges';
  }

  const isExplicitPlatformTab =
    (nameLower.includes('platform') ||
      nameLower.includes('charge') ||
      nameLower.includes('penalt') ||
      nameLower.includes('other') ||
      nameLower.includes('referral') ||
      nameLower.includes('recovery') ||
      nameLower.includes('claim') ||
      nameLower.includes('compensation')) &&
    !nameLower.includes('order payment') &&
    !nameLower.includes('settlement');

  if (
    isExplicitPlatformTab ||
    ((joinedHeaders.includes('platform charge') ||
      joinedHeaders.includes('charge type') ||
      joinedHeaders.includes('penalty')) &&
      !joinedHeaders.includes('final settlement'))
  ) {
    return 'platform_charges';
  }

  if (
    nameLower.includes('order') ||
    nameLower.includes('payment') ||
    nameLower.includes('settlement') ||
    joinedHeaders.includes('sub order') ||
    joinedHeaders.includes('order id') ||
    joinedHeaders.includes('settlement') ||
    joinedHeaders.includes('sku')
  ) {
    return 'order_payments';
  }

  return 'ignored';
}

export function parsePaymentsWorkbook(workbook: XLSX.WorkBook): ParsedPaymentWorkbook {
  const orderPayments: MeeshoOrderPayment[] = [];
  const adsCharges: AdsChargeEntry[] = [];
  const platformCharges: PlatformChargeEntry[] = [];
  const detectedTabs: ParsedPaymentWorkbook['detectedTabs'] = [];
  const warnings: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    if (rows.length < 2) {
      detectedTabs.push({ name: sheetName, role: 'ignored', rowCount: 0 });
      continue;
    }

    const headerIdx = findHeaderRowIndex(rows, [
      'sub order',
      'order id',
      'settlement',
      'sku',
      'payment',
      'ads',
      'campaign',
      'charge',
      'penalty',
      'amount',
      'date',
    ]);
    const headers = (rows[headerIdx] || []).map(normalizeHeader);
    let role = classifyPaymentSheet(sheetName, headers);

    // If first tab wasn't clearly classified and we have no order payments yet, try order_payments
    if (role === 'ignored' && sheetName === workbook.SheetNames[0] && headers.length >= 3) {
      role = 'order_payments';
    }

    if (role === 'order_payments') {
      const idxOrderId = findColumnIndex(headers, [
        'sub order no',
        'sub order id',
        'order id',
        'order no',
      ]);
      const idxSku = findColumnIndex(headers, ['supplier sku', 'sku', 'sku code']);
      const idxProduct = findColumnIndex(headers, ['product name', 'product']);
      const idxOrderDate = findColumnIndex(headers, ['order date']);
      const idxPaymentDate = findColumnIndex(headers, [
        'payment date',
        'settlement date',
        'payout date',
        'date',
      ]);
      const idxTxId = findColumnIndex(headers, ['transaction id', 'utr', 'neft', 'reference']);
      const idxLiveStatus = findColumnIndex(headers, ['live order status', 'order status']);
      const idxSale = findColumnIndex(headers, [
        'total sale amount',
        'sale amount',
        'gross sale',
        'order value',
        'product price',
      ]);
      const idxShip = findColumnIndex(headers, ['shipping charge', 'forward shipping', 'shipping fee']);
      const idxReturnShip = findColumnIndex(headers, [
        'return shipping',
        'rto charge',
        'reverse shipping',
        'return charge',
      ]);
      const idxCommTax = findColumnIndex(headers, [
        'tcs',
        'tds',
        'commission',
        'gst',
        'tax',
      ]);
      const idxClaims = findColumnIndex(headers, ['claims', 'recovery', 'compensation', 'adjustment']);
      const idxSettlement = findColumnIndex(headers, [
        'final settlement amount',
        'settlement amount',
        'net payout',
        'bank settlement',
        'payable amount',
        'payment amount',
        'amount',
      ]);
      const idxPayStatus = findColumnIndex(headers, [
        'payment status',
        'settlement status',
        'payout status',
        'hold status',
        'status',
      ]);

      let count = 0;
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

        const orderId = String(idxOrderId !== -1 ? row[idxOrderId] : '').trim();
        if (!orderId || orderId.toLowerCase().includes('total')) continue;

        const sku = String(idxSku !== -1 ? row[idxSku] : '').trim();
        const productName = idxProduct !== -1 ? String(row[idxProduct] ?? '').trim() : undefined;
        const orderDate = idxOrderDate !== -1 ? parseDateToISO(row[idxOrderDate]) : undefined;
        const paymentDate = idxPaymentDate !== -1 ? parseDateToISO(row[idxPaymentDate]) : '';
        const transactionId = idxTxId !== -1 ? String(row[idxTxId] ?? '').trim() : undefined;
        const liveOrderStatus = idxLiveStatus !== -1 ? String(row[idxLiveStatus] ?? '').trim() : undefined;

        const saleAmount = parseNumeric(idxSale !== -1 ? row[idxSale] : 0);
        const shippingCharge = Math.abs(parseNumeric(idxShip !== -1 ? row[idxShip] : 0));
        const returnShippingCharge = Math.abs(parseNumeric(idxReturnShip !== -1 ? row[idxReturnShip] : 0));
        const commissionAndTax = Math.abs(parseNumeric(idxCommTax !== -1 ? row[idxCommTax] : 0));
        const claimsAndRecovery = parseNumeric(idxClaims !== -1 ? row[idxClaims] : 0);
        const settlementAmount = parseNumeric(idxSettlement !== -1 ? row[idxSettlement] : saleAmount - shippingCharge - returnShippingCharge - commissionAndTax);

        const rawPaymentStatus =
          idxPayStatus !== -1 ? String(row[idxPayStatus] ?? '').trim() : paymentDate ? 'Paid' : 'On Hold';
        const paymentStatus = normalizePaymentStatus(rawPaymentStatus, settlementAmount, paymentDate);

        orderPayments.push({
          orderId,
          sku,
          productName: productName || undefined,
          orderDate: orderDate || undefined,
          paymentDate: paymentDate || undefined,
          transactionId: transactionId || undefined,
          liveOrderStatus: liveOrderStatus || undefined,
          saleAmount,
          shippingCharge,
          returnShippingCharge,
          commissionAndTax,
          claimsAndRecovery,
          settlementAmount,
          paymentStatus,
          rawPaymentStatus,
        });
        count++;
      }
      detectedTabs.push({ name: sheetName, role: 'order_payments', rowCount: count });
    } else if (role === 'ads_charges') {
      const idxDate = findColumnIndex(headers, ['deduction date', 'date', 'deduction duration', 'billing date']);
      const idxCampaign = findColumnIndex(headers, ['campaign name', 'campaign', 'ad name', 'description']);
      const idxType = findColumnIndex(headers, ['ad type', 'type', 'category']);
      const idxAmount = findColumnIndex(headers, ['ads cost', 'ad cost', 'ad spend', 'base amount', 'amount']);
      const idxGst = findColumnIndex(headers, ['gst', 'tax']);
      const idxTotal = findColumnIndex(headers, ['total ads cost', 'total deduction', 'total amount', 'net deduction', 'total']);

      let count = 0;
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

        const campaignName = String(idxCampaign !== -1 ? row[idxCampaign] : `Ads Deduction #${count + 1}`).trim();
        if (campaignName.toLowerCase() === 'total' || campaignName.toLowerCase() === 'grand total') continue;

        const rawDate = idxDate !== -1 ? row[idxDate] : '';
        const date = parseDateToISO(rawDate) || new Date().toISOString().slice(0, 10);
        const adType = String(idxType !== -1 ? row[idxType] : 'CPC Ads').trim() || 'CPC Ads';
        const amount = Math.abs(parseNumeric(idxAmount !== -1 ? row[idxAmount] : 0));
        const gstAmount = Math.abs(parseNumeric(idxGst !== -1 ? row[idxGst] : 0));
        const rawTotal = Math.abs(parseNumeric(idxTotal !== -1 ? row[idxTotal] : 0));
        const totalDeduction = rawTotal > 0 ? rawTotal : amount + gstAmount;

        if (totalDeduction === 0 && amount === 0) continue;

        adsCharges.push({
          id: `ADS-${count + 1}`,
          date,
          campaignName: campaignName || `Ads Deduction #${count + 1}`,
          adType,
          amount: amount || totalDeduction - gstAmount,
          gstAmount,
          totalDeduction,
        });
        count++;
      }
      detectedTabs.push({ name: sheetName, role: 'ads_charges', rowCount: count });
    } else if (role === 'platform_charges') {
      const idxDate = findColumnIndex(headers, ['date', 'charge date', 'deduction date', 'transaction date']);
      const idxType = findColumnIndex(headers, ['charge type', 'platform charge', 'type', 'category', 'reason']);
      const idxOrderId = findColumnIndex(headers, ['sub order no', 'order id', 'reference']);
      const idxAmount = findColumnIndex(headers, ['amount', 'charge amount', 'deduction', 'fee', 'total']);
      const idxDesc = findColumnIndex(headers, ['description', 'remarks', 'notes', 'details']);

      let count = 0;
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

        const chargeType = String(idxType !== -1 ? row[idxType] : 'Platform Charge').trim();
        if (!chargeType || chargeType.toLowerCase() === 'total' || chargeType.toLowerCase() === 'grand total') {
          continue;
        }

        const date = parseDateToISO(idxDate !== -1 ? row[idxDate] : '') || new Date().toISOString().slice(0, 10);
        const orderId = idxOrderId !== -1 ? String(row[idxOrderId] ?? '').trim() : undefined;
        let amount = parseNumeric(idxAmount !== -1 ? row[idxAmount] : 0);
        if (amount === 0) continue;
        const isCredit = /credit|compensation|reimburs|refund to seller/i.test(chargeType);
        if (!isCredit && amount < 0) {
          amount = Math.abs(amount);
        } else if (isCredit && amount > 0) {
          amount = -amount;
        }
        const description = idxDesc !== -1 ? String(row[idxDesc] ?? '').trim() : undefined;

        platformCharges.push({
          id: `PLT-${count + 1}`,
          date,
          chargeType,
          orderId: orderId || undefined,
          amount,
          description: description || undefined,
        });
        count++;
      }
      detectedTabs.push({ name: sheetName, role: 'platform_charges', rowCount: count });
    } else {
      detectedTabs.push({ name: sheetName, role: 'ignored', rowCount: Math.max(0, rows.length - 1) });
    }
  }

  // Strictly deduplicate parsed payment, ads, and platform entities
  const payMap = new Map<string, MeeshoOrderPayment>();
  let duplicatesSkipped = 0;
  for (const p of orderPayments) {
    const key = makePaymentDocId(p);
    if (payMap.has(key)) duplicatesSkipped++;
    payMap.set(key, p);
  }

  const adsMap = new Map<string, AdsChargeEntry>();
  for (const a of adsCharges) {
    const key = makeAdsDocId(a);
    if (adsMap.has(key)) duplicatesSkipped++;
    adsMap.set(key, a);
  }

  const pltMap = new Map<string, PlatformChargeEntry>();
  for (const c of platformCharges) {
    const key = makePlatformDocId(c);
    if (pltMap.has(key)) duplicatesSkipped++;
    pltMap.set(key, c);
  }

  const uniquePayments = Array.from(payMap.values());
  const uniqueAds = Array.from(adsMap.values());
  const uniquePlatform = Array.from(pltMap.values());

  if (uniquePayments.length === 0 && uniqueAds.length === 0 && uniquePlatform.length === 0) {
    warnings.push('No recognizable Payment, Ads Cost, or Platform Charges rows were found in this workbook.');
  }

  return {
    orderPayments: uniquePayments,
    adsCharges: uniqueAds,
    platformCharges: uniquePlatform,
    duplicatesSkipped,
    detectedTabs,
    warnings,
  };
}

export async function parseOrdersFile(file: File): Promise<ParsedOrderWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parseOrdersWorkbook(workbook);
}

export async function parsePaymentsFile(file: File): Promise<ParsedPaymentWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parsePaymentsWorkbook(workbook);
}

export function buildSampleOrdersWorkbook(orders: MeeshoOrder[]): XLSX.WorkBook {
  const rows = orders.map((o) => ({
    'Reason for Credit Entry': o.rawStatus,
    'Sub Order No': o.orderId,
    'Catalog ID': o.catalogId || '',
    'Order Date': o.orderDate,
    'Customer State': o.customerState || 'Gujarat',
    'Product Name': o.productName,
    SKU: o.sku,
    Size: o.size || 'Free Size',
    Quantity: o.quantity,
    'Supplier Listed Price (Incl. GST + Commission)': o.listedPrice,
    'Supplier Discounted Price (Incl GST and Commision)': o.discountedPrice,
    'Packet Id': o.packetId || '',
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  return wb;
}

export function buildSamplePaymentsWorkbook(
  payments: MeeshoOrderPayment[],
  ads: AdsChargeEntry[],
  platformCharges: PlatformChargeEntry[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const paymentRows = payments.map((p) => ({
    'Sub Order No': p.orderId,
    'Supplier SKU': p.sku,
    'Order Date': p.orderDate || '',
    'Payment Date': p.paymentDate || '',
    'Transaction ID': p.transactionId || '',
    'Live Order Status': p.liveOrderStatus || '',
    'Total Sale Amount': p.saleAmount,
    'Shipping Charge': p.shippingCharge,
    'Return Shipping Charge': p.returnShippingCharge,
    'Commission & Tax (TCS/TDS)': p.commissionAndTax,
    'Claims / Recovery': p.claimsAndRecovery,
    'Final Settlement Amount': p.settlementAmount,
    'Payment Status': p.rawPaymentStatus,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), 'Order Payments');

  const adsRows = ads.map((a) => ({
    'Deduction Date': a.date,
    'Campaign Name': a.campaignName,
    'Ad Type': a.adType,
    'Ads Cost': a.amount,
    GST: a.gstAmount,
    'Total Ads Cost': a.totalDeduction,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(adsRows), 'Ads Cost');

  const platformRows = platformCharges.map((c) => ({
    Date: c.date,
    'Charge Type': c.chargeType,
    'Sub Order No': c.orderId || '',
    Amount: c.amount,
    Description: c.description || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(platformRows), 'Platform Charges');

  return wb;
}

export function buildOrdersExportWorkbook(orders: ReconciledOrder[]): XLSX.WorkBook {
  const rows = orders.map((o) => ({
    'Sub Order No': o.orderId,
    'Order Date': o.orderDate,
    'Catalog ID': o.catalogId || '',
    'Product Name': o.productName,
    SKU: o.sku,
    Size: o.size || '',
    Quantity: o.quantity,
    'Customer State': o.customerState || '',
    'Order Status': o.status,
    'Raw Credit Reason': o.rawStatus,
    'Listed Price (INR)': o.listedPrice,
    'Discounted Price (INR)': o.discountedPrice,
    'Payment Status': o.paymentStatus,
    'Payment Date': o.paymentDate || '',
    'Transaction ID': o.transactionId || '',
    'Settled Amount (INR)': o.settledAmount,
    'On Hold / Pending (INR)': o.onHoldAmount,
    'Unit Cost (COGS)': o.unitCost,
    'Estimated Profit (INR)': o.netProfit,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Orders Ledger');
  return wb;
}

export function buildSkuExportWorkbook(skus: SkuPerformance[]): XLSX.WorkBook {
  const rows = skus.map((s) => ({
    SKU: s.sku,
    'Catalog ID': s.catalogId || '',
    'Product Name': s.productName,
    'Total Orders': s.totalOrders,
    'Total Units': s.totalUnits,
    Delivered: s.delivered,
    'Shipped / RTS': s.inTransitOrRts,
    RTO: s.rto,
    'Customer Return': s.customerReturn,
    Cancelled: s.cancelled,
    'Return + RTO %': s.returnRatePercent,
    'Listed Value (INR)': s.listedSales,
    'Discounted Value (INR)': s.grossSales,
    'Delivered Value (INR)': s.deliveredSales,
    'Received Payout (INR)': s.paymentReceived,
    'On Hold / Pending (INR)': s.paymentOnHold,
    'Unit Cost (INR)': s.unitCost,
    'Total COGS (INR)': s.totalCost,
    'Net Profit (INR)': s.netProfit,
    'Margin %': s.marginPercent,
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'SKU Performance');
  return wb;
}

export function buildFullCrmReportWorkbook(
  summary: DashboardSummary,
  timeSeries: TimeSeriesBucket[],
  orders: ReconciledOrder[],
  skus: SkuPerformance[],
  ads: AdsChargeEntry[],
  platformCharges: PlatformChargeEntry[]
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  const kpiRows = [
    { Metric: 'Total Unique Orders', Value: summary.totalOrders },
    { Metric: 'Total Units', Value: summary.totalUnits },
    { Metric: 'Delivered Orders', Value: summary.deliveredCount },
    { Metric: 'Shipped Orders', Value: summary.shippedCount },
    { Metric: 'Ready to Ship Orders', Value: summary.readyToShipCount },
    { Metric: 'RTO Orders', Value: summary.rtoCount },
    { Metric: 'Customer Returns', Value: summary.customerReturnCount },
    { Metric: 'Cancelled Orders', Value: summary.cancelledCount },
    { Metric: 'Listed MRP Value (INR)', Value: summary.listedOrderValue },
    { Metric: 'Discounted Order Value (INR)', Value: summary.grossOrderValue },
    { Metric: 'Total Discount Given (INR)', Value: summary.totalDiscountGiven },
    { Metric: 'Delivered Order Value (INR)', Value: summary.deliveredOrderValue },
    { Metric: 'Active Pipeline Value (INR)', Value: summary.shippedOrderValue + summary.readyToShipOrderValue },
    { Metric: 'RTO + Cancelled + Return Value (INR)', Value: summary.rtoOrderValue + summary.cancelledOrderValue + summary.customerReturnOrderValue },
    { Metric: 'Gross Bank Settlement Received (INR)', Value: summary.grossOrderSettlementReceived },
    { Metric: 'On Hold / Pending Settlement (INR)', Value: summary.totalPaymentOnHold },
    { Metric: 'Return Deductions (INR)', Value: summary.returnDeductions },
    { Metric: 'Ads Spend (INR)', Value: summary.adsChargesTotal },
    { Metric: 'Platform Charges & Claims (INR)', Value: summary.platformChargesTotal },
    { Metric: 'Net Bank Received (INR)', Value: summary.netBankReceived },
    { Metric: 'Estimated Net Profit (INR)', Value: summary.estimatedNetProfit },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kpiRows), 'Summary');

  const periodRows = timeSeries.map((b) => ({
    Period: b.label,
    Orders: b.totalOrders,
    Delivered: b.delivered,
    Shipped: b.shipped,
    'Ready to Ship': b.readyToShip,
    RTO: b.rto,
    'Customer Return': b.customerReturn,
    Cancelled: b.cancelled,
    'Listed Value (INR)': b.listedOrderValue,
    'Discounted Value (INR)': b.grossOrderValue,
    'Delivered Value (INR)': b.deliveredOrderValue,
    'Pipeline Value (INR)': b.activePipelineValue,
    'RTO / Cancel Value (INR)': b.rtoCancelledValue,
    'Net Bank Payout (INR)': b.netBankPayout,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(periodRows), 'Period Breakdown');

  const ordersWb = buildOrdersExportWorkbook(orders);
  XLSX.utils.book_append_sheet(wb, ordersWb.Sheets['Orders Ledger'], 'Orders Ledger');

  const skuWb = buildSkuExportWorkbook(skus);
  XLSX.utils.book_append_sheet(wb, skuWb.Sheets['SKU Performance'], 'SKU Performance');

  if (ads.length > 0) {
    const adsRows = ads.map((a) => ({
      Date: a.date,
      Campaign: a.campaignName,
      Type: a.adType,
      'Ads Cost': a.amount,
      GST: a.gstAmount,
      'Total Deduction': a.totalDeduction,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(adsRows), 'Ads Cost');
  }

  if (platformCharges.length > 0) {
    const pltRows = platformCharges.map((c) => ({
      Date: c.date,
      'Charge Type': c.chargeType,
      'Sub Order No': c.orderId || '',
      Amount: c.amount,
      Description: c.description || '',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pltRows), 'Platform Charges');
  }

  return wb;
}

export function downloadWorkbookFile(workbook: XLSX.WorkBook, fileName: string): void {
  XLSX.writeFile(workbook, fileName);
}

export function downloadCsvFile(csvText: string, fileName: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
