import type {
  AdsChargeEntry,
  DashboardSummary,
  DateRangeFilter,
  GrowthMetric,
  MeeshoOrder,
  MeeshoOrderPayment,
  PlatformChargeEntry,
  ReconciledOrder,
  SkuPerformance,
  TimeGranularity,
  TimeSeriesBucket,
} from '../types/crm';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function normalizeOrderIdKey(id: string): string {
  return String(id ?? '').trim().toLowerCase().replace(/\s+/g, '');
}

export function normalizeSkuKey(sku: string): string {
  return (
    String(sku ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 120) || 'sku_default'
  );
}

function toSafeDocKey(raw: string, prefix: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 110);
  return cleaned ? `${prefix}_${cleaned}`.slice(0, 128) : `${prefix}_row`;
}

// Strict unique Sub Order entity key: never depends on SKU or status so updates upsert cleanly without duplicates
export function makeOrderDocId(order: Pick<MeeshoOrder, 'orderId'>): string {
  return toSafeDocKey(normalizeOrderIdKey(order.orderId), 'ord');
}

export function makePaymentDocId(
  payment: Pick<MeeshoOrderPayment, 'orderId' | 'paymentStatus' | 'transactionId' | 'settlementAmount'>
): string {
  const txPart =
    payment.transactionId || `${payment.paymentStatus}_${Math.round(payment.settlementAmount)}`;
  return toSafeDocKey(`${normalizeOrderIdKey(payment.orderId)}_${txPart}`, 'pay');
}

export function makeAdsDocId(
  ad: Pick<AdsChargeEntry, 'date' | 'campaignName' | 'totalDeduction'>
): string {
  return toSafeDocKey(`${ad.date}_${ad.campaignName}_${Math.round(ad.totalDeduction)}`, 'ads');
}

export function makePlatformDocId(
  charge: Pick<PlatformChargeEntry, 'date' | 'chargeType' | 'orderId' | 'amount'>
): string {
  return toSafeDocKey(
    `${charge.date}_${charge.chargeType}_${charge.orderId || 'gen'}_${Math.round(charge.amount)}`,
    'plt'
  );
}

export function deduplicateOrders(orders: MeeshoOrder[]): {
  uniqueOrders: MeeshoOrder[];
  duplicatesRemoved: number;
} {
  const map = new Map<string, MeeshoOrder>();
  let duplicatesRemoved = 0;
  for (const o of orders) {
    const key = normalizeOrderIdKey(o.orderId);
    if (!key) continue;
    if (map.has(key)) {
      duplicatesRemoved++;
    }
    map.set(key, o);
  }
  return { uniqueOrders: Array.from(map.values()), duplicatesRemoved };
}

export function mergeOrdersById(existing: MeeshoOrder[], incoming: MeeshoOrder[]): MeeshoOrder[] {
  const map = new Map<string, MeeshoOrder>();
  for (const o of existing) {
    const key = normalizeOrderIdKey(o.orderId);
    if (key) map.set(key, o);
  }
  for (const o of incoming) {
    const key = normalizeOrderIdKey(o.orderId);
    if (key) map.set(key, o);
  }
  return Array.from(map.values());
}

export function mergePaymentsById(
  existing: MeeshoOrderPayment[],
  incoming: MeeshoOrderPayment[]
): MeeshoOrderPayment[] {
  const map = new Map<string, MeeshoOrderPayment>();
  for (const p of existing) map.set(makePaymentDocId(p), p);
  for (const p of incoming) map.set(makePaymentDocId(p), p);
  return Array.from(map.values());
}

export function mergeAdsById(existing: AdsChargeEntry[], incoming: AdsChargeEntry[]): AdsChargeEntry[] {
  const map = new Map<string, AdsChargeEntry>();
  for (const a of existing) map.set(makeAdsDocId(a), a);
  for (const a of incoming) map.set(makeAdsDocId(a), a);
  return Array.from(map.values());
}

export function mergePlatformChargesById(
  existing: PlatformChargeEntry[],
  incoming: PlatformChargeEntry[]
): PlatformChargeEntry[] {
  const map = new Map<string, PlatformChargeEntry>();
  for (const c of existing) map.set(makePlatformDocId(c), c);
  for (const c of incoming) map.set(makePlatformDocId(c), c);
  return Array.from(map.values());
}

export function reconcileOrdersAndPayments(
  orders: MeeshoOrder[],
  payments: MeeshoOrderPayment[],
  skuCosts: Record<string, number>
): ReconciledOrder[] {
  const { uniqueOrders } = deduplicateOrders(orders);
  const dedupedPayments = mergePaymentsById([], payments);

  const paymentMap = new Map<string, MeeshoOrderPayment[]>();
  for (const p of dedupedPayments) {
    const key = normalizeOrderIdKey(p.orderId);
    const list = paymentMap.get(key) || [];
    list.push(p);
    paymentMap.set(key, list);
  }

  return uniqueOrders.map((order) => {
    const key = normalizeOrderIdKey(order.orderId);
    const matched = paymentMap.get(key) || [];
    const unitCost = skuCosts[order.sku] ?? skuCosts[normalizeSkuKey(order.sku)] ?? 0;
    const totalCost = unitCost * order.quantity;

    if (matched.length > 0) {
      let settledAmount = 0;
      let onHoldAmount = 0;
      let shippingDeduction = 0;
      let returnShippingDeduction = 0;
      let commissionAndTax = 0;
      let hasReceived = false;
      let hasOnHold = false;
      let hasDeducted = false;
      let paymentDate: string | undefined;
      let transactionId: string | undefined;

      for (const p of matched) {
        shippingDeduction += p.shippingCharge;
        returnShippingDeduction += p.returnShippingCharge;
        commissionAndTax += p.commissionAndTax;
        if (p.paymentDate) paymentDate = p.paymentDate;
        if (p.transactionId) transactionId = p.transactionId;

        if (p.paymentStatus === 'ON_HOLD') {
          hasOnHold = true;
          onHoldAmount += Math.max(0, p.settlementAmount || order.discountedPrice * order.quantity);
        } else if (p.paymentStatus === 'DEDUCTED' || p.settlementAmount < 0) {
          hasDeducted = true;
          settledAmount += p.settlementAmount;
        } else {
          hasReceived = true;
          settledAmount += p.settlementAmount;
        }
      }

      let paymentStatus: ReconciledOrder['paymentStatus'];
      if (hasOnHold && !hasReceived) {
        paymentStatus = 'ON_HOLD';
      } else if (settledAmount < 0 || (hasDeducted && !hasReceived)) {
        paymentStatus = 'DEDUCTED';
      } else if (hasReceived) {
        paymentStatus = 'RECEIVED';
      } else if (order.status === 'CANCELLED') {
        paymentStatus = 'CANCELLED';
      } else {
        paymentStatus = 'PENDING';
      }

      const expectedSettlement = paymentStatus === 'ON_HOLD' ? onHoldAmount : settledAmount;
      const cogsApplied = order.status === 'DELIVERED' || order.status === 'EXCHANGE' ? totalCost : 0;
      const netProfit =
        paymentStatus === 'RECEIVED' || paymentStatus === 'DEDUCTED'
          ? round2(settledAmount - cogsApplied)
          : round2(expectedSettlement - cogsApplied);

      return {
        ...order,
        paymentStatus,
        paymentDate,
        transactionId,
        settledAmount: round2(settledAmount),
        onHoldAmount: round2(onHoldAmount),
        expectedSettlement: round2(expectedSettlement),
        shippingDeduction: round2(shippingDeduction),
        returnShippingDeduction: round2(returnShippingDeduction),
        commissionAndTax: round2(commissionAndTax),
        unitCost,
        netProfit,
        isMatchedInPaymentSheet: true,
      };
    }

    const orderGross = round2(order.discountedPrice * order.quantity);
    if (order.status === 'CANCELLED') {
      return {
        ...order,
        paymentStatus: 'CANCELLED',
        settledAmount: 0,
        onHoldAmount: 0,
        expectedSettlement: 0,
        shippingDeduction: 0,
        returnShippingDeduction: 0,
        commissionAndTax: 0,
        unitCost,
        netProfit: 0,
        isMatchedInPaymentSheet: false,
      };
    }

    if (order.status === 'RTO' || order.status === 'CUSTOMER_RETURN') {
      return {
        ...order,
        paymentStatus: 'PENDING',
        settledAmount: 0,
        onHoldAmount: 0,
        expectedSettlement: 0,
        shippingDeduction: 0,
        returnShippingDeduction: 0,
        commissionAndTax: 0,
        unitCost,
        netProfit: 0,
        isMatchedInPaymentSheet: false,
      };
    }

    // If a Payment Sheet is present, estimate reserve on unmatched active orders;
    // when only an Orders Sheet is loaded, reflect the exact discounted order value cleanly without inventing deductions.
    const estimatedPayout =
      dedupedPayments.length > 0 ? round2(orderGross * 0.94) : orderGross;
    const cogsApplied = order.status === 'DELIVERED' || order.status === 'EXCHANGE' ? totalCost : 0;

    return {
      ...order,
      paymentStatus: 'PENDING',
      settledAmount: 0,
      onHoldAmount: estimatedPayout,
      expectedSettlement: estimatedPayout,
      shippingDeduction: 0,
      returnShippingDeduction: 0,
      commissionAndTax: 0,
      unitCost,
      netProfit: round2(estimatedPayout - cogsApplied),
      isMatchedInPaymentSheet: false,
    };
  });
}

function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function daysBetweenISO(startIso: string, endIso: string): number {
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.max(1, Math.round((t2 - t1) / 86400000) + 1);
}

export function resolveDateBounds(
  filter: DateRangeFilter,
  referenceMaxDate: string
): {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  comparisonLabel: string;
} {
  const anchor = referenceMaxDate || new Date().toISOString().slice(0, 10);

  if (filter.preset === 'all') {
    return {
      startDate: '',
      endDate: '',
      prevStartDate: '',
      prevEndDate: '',
      comparisonLabel: 'vs prior period',
    };
  }

  let startDate = filter.startDate;
  let endDate = filter.endDate;

  if (filter.preset === '7d') {
    endDate = anchor;
    startDate = addDaysISO(anchor, -6);
  } else if (filter.preset === '30d') {
    endDate = anchor;
    startDate = addDaysISO(anchor, -29);
  } else if (filter.preset === '90d') {
    endDate = anchor;
    startDate = addDaysISO(anchor, -89);
  } else if (filter.preset === 'this_month') {
    const [y, m] = anchor.split('-').map(Number);
    startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    endDate = anchor;
  } else if (filter.preset === 'last_month') {
    const [y, m] = anchor.split('-').map(Number);
    const firstOfThisMonth = new Date(Date.UTC(y, m - 1, 1));
    const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86400000);
    const prevY = lastOfPrevMonth.getUTCFullYear();
    const prevM = lastOfPrevMonth.getUTCMonth() + 1;
    startDate = `${prevY}-${String(prevM).padStart(2, '0')}-01`;
    endDate = lastOfPrevMonth.toISOString().slice(0, 10);
  }

  if (!startDate || !endDate) {
    return {
      startDate: startDate || '',
      endDate: endDate || '',
      prevStartDate: '',
      prevEndDate: '',
      comparisonLabel: 'vs prior period',
    };
  }

  if (startDate > endDate) {
    const tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  const spanDays = daysBetweenISO(startDate, endDate);
  const prevEndDate = addDaysISO(startDate, -1);
  const prevStartDate = addDaysISO(prevEndDate, -(spanDays - 1));

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    comparisonLabel: `vs prev ${spanDays}d`,
  };
}

function isInDateRange(date: string, startDate: string, endDate: string): boolean {
  if (!date) return false;
  if (startDate && date < startDate) return false;
  if (endDate && date > endDate) return false;
  return true;
}

export function getDatasetMaxDate(
  orders: MeeshoOrder[],
  ads: AdsChargeEntry[],
  platform: PlatformChargeEntry[]
): string {
  let maxDate = '';
  for (const o of orders) {
    if (o.orderDate > maxDate) maxDate = o.orderDate;
  }
  for (const a of ads) {
    if (a.date > maxDate) maxDate = a.date;
  }
  for (const p of platform) {
    if (p.date > maxDate) maxDate = p.date;
  }
  return maxDate || new Date().toISOString().slice(0, 10);
}

function calcGrowth(current: number, previous: number, comparisonLabel: string): GrowthMetric {
  if (previous === 0) {
    return {
      current: round2(current),
      previous: 0,
      deltaPercent: current === 0 ? null : 100,
      comparisonLabel,
    };
  }
  const deltaPercent = round2(((current - previous) / Math.abs(previous)) * 100);
  return {
    current: round2(current),
    previous: round2(previous),
    deltaPercent,
    comparisonLabel,
  };
}

function computeRawPeriodTotals(
  orders: ReconciledOrder[],
  ads: AdsChargeEntry[],
  platformCharges: PlatformChargeEntry[],
  hasPaymentSheetData: boolean
) {
  let totalUnits = 0;
  let deliveredCount = 0;
  let shippedCount = 0;
  let readyToShipCount = 0;
  let cancelledCount = 0;
  let customerReturnCount = 0;
  let rtoCount = 0;
  let exchangeCount = 0;

  let listedOrderValue = 0;
  let grossOrderValue = 0;
  let deliveredOrderValue = 0;
  let deliveredListedValue = 0;
  let shippedOrderValue = 0;
  let readyToShipOrderValue = 0;
  let rtoOrderValue = 0;
  let cancelledOrderValue = 0;
  let customerReturnOrderValue = 0;

  let grossOrderSettlementReceived = 0;
  let explicitOnHoldAmount = 0;
  let pendingUnsettledAmount = 0;
  let returnDeductions = 0;
  let totalCogs = 0;

  for (const o of orders) {
    const lineListed = o.listedPrice * o.quantity;
    const lineDiscounted = o.discountedPrice * o.quantity;
    totalUnits += o.quantity;
    listedOrderValue += lineListed;
    grossOrderValue += lineDiscounted;

    switch (o.status) {
      case 'DELIVERED':
        deliveredCount++;
        deliveredOrderValue += lineDiscounted;
        deliveredListedValue += lineListed;
        totalCogs += o.unitCost * o.quantity;
        break;
      case 'SHIPPED':
        shippedCount++;
        shippedOrderValue += lineDiscounted;
        break;
      case 'READY_TO_SHIP':
        readyToShipCount++;
        readyToShipOrderValue += lineDiscounted;
        break;
      case 'CANCELLED':
        cancelledCount++;
        cancelledOrderValue += lineDiscounted;
        break;
      case 'CUSTOMER_RETURN':
        customerReturnCount++;
        customerReturnOrderValue += lineDiscounted;
        break;
      case 'RTO':
        rtoCount++;
        rtoOrderValue += lineDiscounted;
        break;
      case 'EXCHANGE':
        exchangeCount++;
        deliveredOrderValue += lineDiscounted;
        deliveredListedValue += lineListed;
        totalCogs += o.unitCost * o.quantity;
        break;
    }

    if (o.paymentStatus === 'RECEIVED') {
      grossOrderSettlementReceived += o.settledAmount;
    } else if (o.paymentStatus === 'DEDUCTED') {
      returnDeductions += Math.abs(o.settledAmount);
    } else if (o.paymentStatus === 'ON_HOLD') {
      explicitOnHoldAmount += o.onHoldAmount;
    } else if (o.paymentStatus === 'PENDING') {
      pendingUnsettledAmount += o.onHoldAmount;
    }
  }

  const adsChargesTotal = ads.reduce((sum, a) => sum + a.totalDeduction, 0);
  const platformChargesTotal = platformCharges.reduce((sum, c) => sum + c.amount, 0);
  const netBankReceived =
    grossOrderSettlementReceived - returnDeductions - adsChargesTotal - platformChargesTotal;

  const dispatchedCount = orders.length - cancelledCount;
  const returnRatePercent =
    dispatchedCount > 0 ? round2(((customerReturnCount + rtoCount) / dispatchedCount) * 100) : 0;
  const customerReturnRatePercent =
    dispatchedCount > 0 ? round2((customerReturnCount / dispatchedCount) * 100) : 0;
  const rtoRatePercent =
    dispatchedCount > 0 ? round2((rtoCount / dispatchedCount) * 100) : 0;
  const cancellationRatePercent =
    orders.length > 0 ? round2((cancelledCount / orders.length) * 100) : 0;

  const revenueBaseForProfit = hasPaymentSheetData ? netBankReceived : deliveredOrderValue;

  return {
    totalOrders: orders.length,
    totalUnits,
    deliveredCount,
    shippedCount,
    readyToShipCount,
    cancelledCount,
    customerReturnCount,
    rtoCount,
    exchangeCount,
    hasPaymentSheetData,
    listedOrderValue: round2(listedOrderValue),
    grossOrderValue: round2(grossOrderValue),
    totalDiscountGiven: round2(Math.max(0, listedOrderValue - grossOrderValue)),
    deliveredOrderValue: round2(deliveredOrderValue),
    deliveredListedValue: round2(deliveredListedValue),
    shippedOrderValue: round2(shippedOrderValue),
    readyToShipOrderValue: round2(readyToShipOrderValue),
    rtoOrderValue: round2(rtoOrderValue),
    cancelledOrderValue: round2(cancelledOrderValue),
    customerReturnOrderValue: round2(customerReturnOrderValue),
    grossOrderSettlementReceived: round2(grossOrderSettlementReceived),
    explicitOnHoldAmount: round2(explicitOnHoldAmount),
    pendingUnsettledAmount: round2(pendingUnsettledAmount),
    totalPaymentOnHold: round2(explicitOnHoldAmount + pendingUnsettledAmount),
    returnDeductions: round2(returnDeductions),
    adsChargesTotal: round2(adsChargesTotal),
    platformChargesTotal: round2(platformChargesTotal),
    netBankReceived: round2(netBankReceived),
    totalCogs: round2(totalCogs),
    estimatedNetProfit: round2(revenueBaseForProfit - totalCogs),
    returnRatePercent,
    customerReturnRatePercent,
    rtoRatePercent,
    cancellationRatePercent,
  };
}

export function buildDashboardAnalytics(
  allReconciledOrders: ReconciledOrder[],
  allAds: AdsChargeEntry[],
  allPlatformCharges: PlatformChargeEntry[],
  dateRange: DateRangeFilter,
  granularity: TimeGranularity
): {
  filteredOrders: ReconciledOrder[];
  filteredAds: AdsChargeEntry[];
  filteredPlatformCharges: PlatformChargeEntry[];
  summary: DashboardSummary;
  timeSeries: TimeSeriesBucket[];
  skuPerformance: SkuPerformance[];
  resolvedBounds: { startDate: string; endDate: string };
} {
  const hasPaymentSheetData =
    allReconciledOrders.some((o) => o.isMatchedInPaymentSheet) ||
    allAds.length > 0 ||
    allPlatformCharges.length > 0;

  const maxDate = getDatasetMaxDate(allReconciledOrders, allAds, allPlatformCharges);
  const bounds = resolveDateBounds(dateRange, maxDate);

  const filteredOrders =
    bounds.startDate || bounds.endDate
      ? allReconciledOrders.filter((o) => isInDateRange(o.orderDate, bounds.startDate, bounds.endDate))
      : allReconciledOrders;

  const filteredAds =
    bounds.startDate || bounds.endDate
      ? allAds.filter((a) => isInDateRange(a.date, bounds.startDate, bounds.endDate))
      : allAds;

  const filteredPlatformCharges =
    bounds.startDate || bounds.endDate
      ? allPlatformCharges.filter((c) => isInDateRange(c.date, bounds.startDate, bounds.endDate))
      : allPlatformCharges;

  const currentTotals = computeRawPeriodTotals(
    filteredOrders,
    filteredAds,
    filteredPlatformCharges,
    hasPaymentSheetData
  );

  const timeSeries = aggregateTimeSeries(
    filteredOrders,
    filteredAds,
    filteredPlatformCharges,
    granularity
  );

  let growth: DashboardSummary['growth'];
  if (bounds.prevStartDate && bounds.prevEndDate) {
    const prevOrders = allReconciledOrders.filter((o) =>
      isInDateRange(o.orderDate, bounds.prevStartDate, bounds.prevEndDate)
    );
    const prevAds = allAds.filter((a) =>
      isInDateRange(a.date, bounds.prevStartDate, bounds.prevEndDate)
    );
    const prevPlatform = allPlatformCharges.filter((c) =>
      isInDateRange(c.date, bounds.prevStartDate, bounds.prevEndDate)
    );
    const prevTotals = computeRawPeriodTotals(prevOrders, prevAds, prevPlatform, hasPaymentSheetData);

    growth = {
      orders: calcGrowth(currentTotals.totalOrders, prevTotals.totalOrders, bounds.comparisonLabel),
      delivered: calcGrowth(
        currentTotals.deliveredCount,
        prevTotals.deliveredCount,
        bounds.comparisonLabel
      ),
      netReceived: calcGrowth(
        hasPaymentSheetData ? currentTotals.netBankReceived : currentTotals.deliveredOrderValue,
        hasPaymentSheetData ? prevTotals.netBankReceived : prevTotals.deliveredOrderValue,
        bounds.comparisonLabel
      ),
      returnRate: calcGrowth(
        currentTotals.returnRatePercent,
        prevTotals.returnRatePercent,
        bounds.comparisonLabel
      ),
    };
  } else if (timeSeries.length >= 2) {
    const latest = timeSeries[timeSeries.length - 1];
    const prior = timeSeries[timeSeries.length - 2];
    const label = `${latest.label} vs ${prior.label}`;
    const latestDispatched = latest.totalOrders - latest.cancelled;
    const priorDispatched = prior.totalOrders - prior.cancelled;
    const latestRet =
      latestDispatched > 0
        ? ((latest.customerReturn + latest.rto) / latestDispatched) * 100
        : 0;
    const priorRet =
      priorDispatched > 0 ? ((prior.customerReturn + prior.rto) / priorDispatched) * 100 : 0;

    growth = {
      orders: calcGrowth(latest.totalOrders, prior.totalOrders, label),
      delivered: calcGrowth(latest.delivered, prior.delivered, label),
      netReceived: calcGrowth(
        hasPaymentSheetData ? latest.netBankPayout : latest.deliveredOrderValue,
        hasPaymentSheetData ? prior.netBankPayout : prior.deliveredOrderValue,
        label
      ),
      returnRate: calcGrowth(latestRet, priorRet, label),
    };
  } else {
    growth = {
      orders: {
        current: currentTotals.totalOrders,
        previous: 0,
        deltaPercent: null,
        comparisonLabel: 'Single period',
      },
      delivered: {
        current: currentTotals.deliveredCount,
        previous: 0,
        deltaPercent: null,
        comparisonLabel: 'Single period',
      },
      netReceived: {
        current: hasPaymentSheetData
          ? currentTotals.netBankReceived
          : currentTotals.deliveredOrderValue,
        previous: 0,
        deltaPercent: null,
        comparisonLabel: 'Single period',
      },
      returnRate: {
        current: currentTotals.returnRatePercent,
        previous: 0,
        deltaPercent: null,
        comparisonLabel: 'Single period',
      },
    };
  }

  const skuPerformance = aggregateSkuPerformance(filteredOrders, hasPaymentSheetData);

  let minOrderDate = '';
  for (const o of filteredOrders) {
    if (o.orderDate && (!minOrderDate || o.orderDate < minOrderDate)) minOrderDate = o.orderDate;
  }

  return {
    filteredOrders,
    filteredAds,
    filteredPlatformCharges,
    summary: { ...currentTotals, growth },
    timeSeries,
    skuPerformance,
    resolvedBounds: {
      startDate: bounds.startDate || minOrderDate,
      endDate: bounds.endDate || maxDate,
    },
  };
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getWeekStartISO(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function getBucketMeta(
  isoDate: string,
  granularity: TimeGranularity
): { key: string; label: string; sortDate: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (granularity === 'day') {
    return {
      key: isoDate,
      label: `${d} ${SHORT_MONTHS[(m || 1) - 1]}`,
      sortDate: isoDate,
    };
  }
  if (granularity === 'week') {
    const mondayIso = getWeekStartISO(isoDate);
    const [, wm, wd] = mondayIso.split('-').map(Number);
    return {
      key: `W-${mondayIso}`,
      label: `Wk ${wd} ${SHORT_MONTHS[(wm || 1) - 1]}`,
      sortDate: mondayIso,
    };
  }
  const key = `${y}-${String(m).padStart(2, '0')}`;
  return {
    key,
    label: `${SHORT_MONTHS[(m || 1) - 1]} ${y}`,
    sortDate: `${key}-01`,
  };
}

export function aggregateTimeSeries(
  orders: ReconciledOrder[],
  ads: AdsChargeEntry[],
  platformCharges: PlatformChargeEntry[],
  granularity: TimeGranularity
): TimeSeriesBucket[] {
  const map = new Map<string, TimeSeriesBucket>();

  function getOrCreate(isoDate: string): TimeSeriesBucket {
    const meta = getBucketMeta(isoDate, granularity);
    let bucket = map.get(meta.key);
    if (!bucket) {
      bucket = {
        key: meta.key,
        label: meta.label,
        sortDate: meta.sortDate,
        totalOrders: 0,
        delivered: 0,
        shipped: 0,
        readyToShip: 0,
        cancelled: 0,
        customerReturn: 0,
        rto: 0,
        listedOrderValue: 0,
        grossOrderValue: 0,
        deliveredOrderValue: 0,
        activePipelineValue: 0,
        rtoCancelledValue: 0,
        paymentReceived: 0,
        paymentOnHold: 0,
        adsCharges: 0,
        platformCharges: 0,
        netBankPayout: 0,
      };
      map.set(meta.key, bucket);
    }
    return bucket;
  }

  for (const o of orders) {
    if (!o.orderDate) continue;
    const b = getOrCreate(o.orderDate);
    const lineListed = o.listedPrice * o.quantity;
    const lineDiscounted = o.discountedPrice * o.quantity;
    b.totalOrders++;
    b.listedOrderValue += lineListed;
    b.grossOrderValue += lineDiscounted;

    if (o.status === 'DELIVERED' || o.status === 'EXCHANGE') {
      b.delivered++;
      b.deliveredOrderValue += lineDiscounted;
    } else if (o.status === 'SHIPPED') {
      b.shipped++;
      b.activePipelineValue += lineDiscounted;
    } else if (o.status === 'READY_TO_SHIP') {
      b.readyToShip++;
      b.activePipelineValue += lineDiscounted;
    } else if (o.status === 'CANCELLED') {
      b.cancelled++;
      b.rtoCancelledValue += lineDiscounted;
    } else if (o.status === 'CUSTOMER_RETURN') {
      b.customerReturn++;
      b.rtoCancelledValue += lineDiscounted;
    } else if (o.status === 'RTO') {
      b.rto++;
      b.rtoCancelledValue += lineDiscounted;
    }

    if (o.paymentStatus === 'RECEIVED' || o.paymentStatus === 'DEDUCTED') {
      b.paymentReceived += o.settledAmount;
    } else if (o.paymentStatus === 'ON_HOLD' || o.paymentStatus === 'PENDING') {
      b.paymentOnHold += o.onHoldAmount;
    }
  }

  for (const a of ads) {
    if (!a.date) continue;
    const b = getOrCreate(a.date);
    b.adsCharges += a.totalDeduction;
  }

  for (const c of platformCharges) {
    if (!c.date) continue;
    const b = getOrCreate(c.date);
    b.platformCharges += c.amount;
  }

  const buckets = Array.from(map.values()).sort((a, b) => a.sortDate.localeCompare(b.sortDate));
  for (const b of buckets) {
    b.listedOrderValue = round2(b.listedOrderValue);
    b.grossOrderValue = round2(b.grossOrderValue);
    b.deliveredOrderValue = round2(b.deliveredOrderValue);
    b.activePipelineValue = round2(b.activePipelineValue);
    b.rtoCancelledValue = round2(b.rtoCancelledValue);
    b.paymentReceived = round2(b.paymentReceived);
    b.paymentOnHold = round2(b.paymentOnHold);
    b.adsCharges = round2(b.adsCharges);
    b.platformCharges = round2(b.platformCharges);
    b.netBankPayout = round2(b.paymentReceived - b.adsCharges - b.platformCharges);
  }
  return buckets;
}

export function aggregateSkuPerformance(
  orders: ReconciledOrder[],
  hasPaymentSheetData = true
): SkuPerformance[] {
  const map = new Map<string, SkuPerformance>();

  for (const o of orders) {
    let entry = map.get(o.sku);
    if (!entry) {
      entry = {
        sku: o.sku,
        catalogId: o.catalogId,
        productName: o.productName,
        totalOrders: 0,
        totalUnits: 0,
        delivered: 0,
        inTransitOrRts: 0,
        cancelled: 0,
        customerReturn: 0,
        rto: 0,
        returnRatePercent: 0,
        listedSales: 0,
        grossSales: 0,
        deliveredSales: 0,
        paymentReceived: 0,
        paymentOnHold: 0,
        returnDeductions: 0,
        unitCost: o.unitCost,
        totalCost: 0,
        netProfit: 0,
        marginPercent: 0,
      };
      map.set(o.sku, entry);
    }

    const lineListed = o.listedPrice * o.quantity;
    const lineDiscounted = o.discountedPrice * o.quantity;
    entry.totalOrders++;
    entry.totalUnits += o.quantity;
    entry.listedSales += lineListed;
    entry.grossSales += lineDiscounted;
    if (!entry.catalogId && o.catalogId) entry.catalogId = o.catalogId;

    if (o.status === 'DELIVERED' || o.status === 'EXCHANGE') {
      entry.delivered++;
      entry.deliveredSales += lineDiscounted;
      entry.totalCost += o.unitCost * o.quantity;
    } else if (o.status === 'SHIPPED' || o.status === 'READY_TO_SHIP') {
      entry.inTransitOrRts++;
    } else if (o.status === 'CANCELLED') {
      entry.cancelled++;
    } else if (o.status === 'CUSTOMER_RETURN') {
      entry.customerReturn++;
    } else if (o.status === 'RTO') {
      entry.rto++;
    }

    if (o.paymentStatus === 'RECEIVED') {
      entry.paymentReceived += o.settledAmount;
    } else if (o.paymentStatus === 'DEDUCTED') {
      entry.returnDeductions += Math.abs(o.settledAmount);
    } else if (o.paymentStatus === 'ON_HOLD' || o.paymentStatus === 'PENDING') {
      entry.paymentOnHold += o.onHoldAmount;
    }
  }

  return Array.from(map.values())
    .map((e) => {
      const dispatched = e.totalOrders - e.cancelled;
      const returnRatePercent =
        dispatched > 0 ? round2(((e.customerReturn + e.rto) / dispatched) * 100) : 0;
      const revenueBase = hasPaymentSheetData
        ? round2(e.paymentReceived - e.returnDeductions)
        : round2(e.deliveredSales);
      const netProfit = round2(revenueBase - e.totalCost);
      const marginPercent =
        revenueBase > 0 ? round2((netProfit / revenueBase) * 100) : 0;

      return {
        ...e,
        listedSales: round2(e.listedSales),
        grossSales: round2(e.grossSales),
        deliveredSales: round2(e.deliveredSales),
        paymentReceived: round2(e.paymentReceived),
        paymentOnHold: round2(e.paymentOnHold),
        returnDeductions: round2(e.returnDeductions),
        totalCost: round2(e.totalCost),
        netProfit,
        returnRatePercent,
        marginPercent,
      };
    })
    .sort((a, b) => b.totalOrders - a.totalOrders);
}

export function formatINR(amount: number): string {
  const isNeg = amount < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
  return isNeg ? `-${formatted}` : formatted;
}

export function formatINRPrecise(amount: number): string {
  const isNeg = amount < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return isNeg ? `-${formatted}` : formatted;
}

function escapeCsvCell(v: unknown): string {
  const str = String(v ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportReconciledCsv(orders: ReconciledOrder[]): string {
  const headers = [
    'Sub Order No',
    'Order Date',
    'Catalog ID',
    'Product Name',
    'SKU',
    'Size',
    'Qty',
    'Customer State',
    'Order Status',
    'Listed Price',
    'Discounted Price',
    'Payment Status',
    'Payment Date',
    'Settled Amount',
    'On Hold / Pending Amount',
    'Unit Cost (COGS)',
    'Estimated Net Profit',
  ];

  const lines = [headers.join(',')];
  for (const o of orders) {
    lines.push(
      [
        o.orderId,
        o.orderDate,
        o.catalogId || '',
        o.productName,
        o.sku,
        o.size || '',
        o.quantity,
        o.customerState || '',
        o.status,
        o.listedPrice,
        o.discountedPrice,
        o.paymentStatus,
        o.paymentDate || '',
        o.settledAmount,
        o.onHoldAmount,
        o.unitCost,
        o.netProfit,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function exportSkuCsv(skus: SkuPerformance[]): string {
  const headers = [
    'SKU',
    'Catalog ID',
    'Product Name',
    'Total Orders',
    'Total Units',
    'Delivered',
    'Shipped / RTS',
    'RTO',
    'Customer Return',
    'Cancelled',
    'Return + RTO %',
    'Listed Value',
    'Discounted Value',
    'Delivered Value',
    'Unit Cost',
    'Total COGS',
    'Net Profit',
  ];

  const lines = [headers.join(',')];
  for (const s of skus) {
    lines.push(
      [
        s.sku,
        s.catalogId || '',
        s.productName,
        s.totalOrders,
        s.totalUnits,
        s.delivered,
        s.inTransitOrRts,
        s.rto,
        s.customerReturn,
        s.cancelled,
        s.returnRatePercent,
        s.listedSales,
        s.grossSales,
        s.deliveredSales,
        s.unitCost,
        s.totalCost,
        s.netProfit,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}
