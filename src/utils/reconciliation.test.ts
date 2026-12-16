import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildSampleOrdersWorkbook,
  buildSamplePaymentsWorkbook,
  normalizeOrderStatus,
  parseDateToISO,
  parseOrdersWorkbook,
  parsePaymentsWorkbook,
} from './meeshoParser';
import {
  buildDashboardAnalytics,
  exportReconciledCsv,
  makeOrderDocId,
  mergeOrdersById,
  mergePaymentsById,
  reconcileOrdersAndPayments,
} from './reconciliation';
import { createSampleMeeshoDataset } from '../data/sampleMeeshoData';

test('parseDateToISO parses Indian DD-MM-YYYY, ISO, and Excel serial dates', () => {
  assert.equal(parseDateToISO('14-12-2026'), '2026-12-14');
  assert.equal(parseDateToISO('05/11/2026'), '2026-11-05');
  assert.equal(parseDateToISO('2026-10-03'), '2026-10-03');
  assert.equal(parseDateToISO('12 Nov 2026'), '2026-11-12');
  // Excel serial 46370 -> 2026-12-14
  assert.equal(parseDateToISO(46370), '2026-12-14');
});

test('normalizeOrderStatus classifies all Meesho order statuses accurately', () => {
  assert.equal(normalizeOrderStatus('DELIVERED'), 'DELIVERED');
  assert.equal(normalizeOrderStatus('SHIPPED'), 'SHIPPED');
  assert.equal(normalizeOrderStatus('READY_TO_SHIP'), 'READY_TO_SHIP');
  assert.equal(normalizeOrderStatus('Ready to Ship'), 'READY_TO_SHIP');
  assert.equal(normalizeOrderStatus('CANCELLED'), 'CANCELLED');
  assert.equal(normalizeOrderStatus('Customer Return'), 'CUSTOMER_RETURN');
  assert.equal(normalizeOrderStatus('RETURNED'), 'CUSTOMER_RETURN');
  assert.equal(normalizeOrderStatus('RTO_COMPLETE'), 'RTO');
  assert.equal(normalizeOrderStatus('Courier Return (RTO)'), 'RTO');
});

test('round-trip Excel workbook parsing handles Orders and multi-tab Payments (Order Payments + Ads Cost + Platform Charges)', () => {
  const sample = createSampleMeeshoDataset();

  const ordersWb = buildSampleOrdersWorkbook(sample.orders);
  const ordersBuf = XLSX.write(ordersWb, { type: 'buffer', bookType: 'xlsx' });
  const parsedOrders = parseOrdersWorkbook(XLSX.read(ordersBuf, { type: 'buffer' }));
  assert.equal(parsedOrders.orders.length, sample.orders.length);
  assert.equal(parsedOrders.orders[0].orderId, sample.orders[0].orderId);
  assert.equal(parsedOrders.orders[0].sku, sample.orders[0].sku);

  const paymentsWb = buildSamplePaymentsWorkbook(
    sample.payments,
    sample.adsCharges,
    sample.platformCharges
  );
  const payBuf = XLSX.write(paymentsWb, { type: 'buffer', bookType: 'xlsx' });
  const parsedPayments = parsePaymentsWorkbook(XLSX.read(payBuf, { type: 'buffer' }));

  assert.equal(parsedPayments.orderPayments.length, sample.payments.length);
  assert.equal(parsedPayments.adsCharges.length, sample.adsCharges.length);
  assert.equal(parsedPayments.platformCharges.length, sample.platformCharges.length);
  assert.equal(parsedPayments.detectedTabs.length, 3);
  assert.deepEqual(
    parsedPayments.detectedTabs.map((t) => t.role),
    ['order_payments', 'ads_charges', 'platform_charges']
  );
});

test('reconciliation computes received, on-hold, ads, platform charges, and net bank payout accurately', () => {
  const orders = [
    {
      orderId: 'ORD-1',
      orderDate: '2026-11-05',
      productName: 'Kurti',
      sku: 'SKU-A',
      quantity: 1,
      listedPrice: 550,
      discountedPrice: 500,
      status: 'DELIVERED' as const,
      rawStatus: 'DELIVERED',
    },
    {
      orderId: 'ORD-2',
      orderDate: '2026-11-12',
      productName: 'Kurti',
      sku: 'SKU-A',
      quantity: 1,
      listedPrice: 550,
      discountedPrice: 500,
      status: 'DELIVERED' as const,
      rawStatus: 'DELIVERED',
    },
    {
      orderId: 'ORD-3',
      orderDate: '2026-11-18',
      productName: 'Kurti',
      sku: 'SKU-A',
      quantity: 1,
      listedPrice: 550,
      discountedPrice: 500,
      status: 'CUSTOMER_RETURN' as const,
      rawStatus: 'RETURNED',
    },
    {
      orderId: 'ORD-4',
      orderDate: '2026-12-04',
      productName: 'Saree',
      sku: 'SKU-B',
      quantity: 1,
      listedPrice: 800,
      discountedPrice: 700,
      status: 'SHIPPED' as const,
      rawStatus: 'SHIPPED',
    },
  ];

  const payments = [
    {
      orderId: 'ORD-1',
      sku: 'SKU-A',
      paymentDate: '2026-11-13',
      saleAmount: 500,
      shippingCharge: 0,
      returnShippingCharge: 0,
      commissionAndTax: 25,
      claimsAndRecovery: 0,
      settlementAmount: 475,
      paymentStatus: 'RECEIVED' as const,
      rawPaymentStatus: 'Paid',
    },
    {
      orderId: 'ORD-2',
      sku: 'SKU-A',
      saleAmount: 500,
      shippingCharge: 0,
      returnShippingCharge: 0,
      commissionAndTax: 25,
      claimsAndRecovery: 0,
      settlementAmount: 475,
      paymentStatus: 'ON_HOLD' as const,
      rawPaymentStatus: 'On Hold',
    },
    {
      orderId: 'ORD-3',
      sku: 'SKU-A',
      paymentDate: '2026-11-26',
      saleAmount: 0,
      shippingCharge: 0,
      returnShippingCharge: 150,
      commissionAndTax: 0,
      claimsAndRecovery: 0,
      settlementAmount: -150,
      paymentStatus: 'DEDUCTED' as const,
      rawPaymentStatus: 'Deducted',
    },
  ];

  const ads = [
    {
      id: 'A1',
      date: '2026-11-15',
      campaignName: 'Test Campaign',
      adType: 'CPC',
      amount: 100,
      gstAmount: 18,
      totalDeduction: 118,
    },
  ];

  const platform = [
    {
      id: 'P1',
      date: '2026-11-20',
      chargeType: 'Late Dispatch Penalty',
      amount: 50,
    },
  ];

  const reconciled = reconcileOrdersAndPayments(orders, payments, { 'SKU-A': 200 });
  const analytics = buildDashboardAnalytics(
    reconciled,
    ads,
    platform,
    { preset: 'all', startDate: '', endDate: '' },
    'month'
  );

  assert.equal(analytics.summary.totalOrders, 4);
  assert.equal(analytics.summary.deliveredCount, 2);
  assert.equal(analytics.summary.customerReturnCount, 1);
  assert.equal(analytics.summary.shippedCount, 1);
  assert.equal(analytics.summary.grossOrderSettlementReceived, 475);
  assert.equal(analytics.summary.returnDeductions, 150);
  assert.equal(analytics.summary.adsChargesTotal, 118);
  assert.equal(analytics.summary.platformChargesTotal, 50);
  // Net bank received = 475 - 150 - 118 - 50 = 157
  assert.equal(analytics.summary.netBankReceived, 157);
  // Explicit hold = 475 (ORD-2), pending unsettled = 700 * 0.94 = 658 (ORD-4)
  assert.equal(analytics.summary.explicitOnHoldAmount, 475);
  assert.equal(analytics.summary.pendingUnsettledAmount, 658);
  assert.equal(analytics.summary.totalPaymentOnHold, 1133);
  assert.equal(analytics.timeSeries.length, 2); // Nov 2026 & Dec 2026
});

test('custom date range filtering and day/week/month granularity buckets behave deterministically', () => {
  const sample = createSampleMeeshoDataset();
  const reconciled = reconcileOrdersAndPayments(sample.orders, sample.payments, sample.skuCosts);

  const novOnly = buildDashboardAnalytics(
    reconciled,
    sample.adsCharges,
    sample.platformCharges,
    { preset: 'custom', startDate: '2026-11-01', endDate: '2026-11-30' },
    'week'
  );
  assert.equal(novOnly.summary.totalOrders, 22);
  assert.ok(novOnly.timeSeries.length >= 4);
  // Compares Nov (22 orders) vs preceding 30-day window in Oct
  assert.ok(novOnly.summary.growth.orders.deltaPercent !== null);
  assert.ok(novOnly.summary.growth.orders.deltaPercent! > 0);

  const csv = exportReconciledCsv(novOnly.filteredOrders);
  assert.ok(csv.startsWith('Sub Order No,Order Date,Catalog ID,Product Name'));
  assert.equal(csv.split('\n').length, 23); // 1 header + 22 rows
});

test('mergeOrdersById and mergePaymentsById upsert existing rows without duplicates and produce safe Firestore doc IDs', () => {
  const existingOrders = [
    {
      orderId: '849201_1',
      orderDate: '2026-12-01',
      productName: 'Kurti',
      sku: 'SKU/A 01',
      quantity: 1,
      listedPrice: 550,
      discountedPrice: 500,
      status: 'SHIPPED' as const,
      rawStatus: 'SHIPPED',
    },
  ];
  const incomingOrders = [
    {
      orderId: '849201_1',
      orderDate: '2026-12-01',
      productName: 'Kurti',
      sku: 'SKU/A 01',
      quantity: 1,
      listedPrice: 550,
      discountedPrice: 500,
      status: 'DELIVERED' as const,
      rawStatus: 'DELIVERED',
    },
    {
      orderId: '849202_1',
      orderDate: '2026-12-02',
      productName: 'Saree',
      sku: 'SKU-B',
      quantity: 1,
      listedPrice: 800,
      discountedPrice: 750,
      status: 'READY_TO_SHIP' as const,
      rawStatus: 'READY_TO_SHIP',
    },
  ];

  const merged = mergeOrdersById(existingOrders, incomingOrders);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((o) => o.orderId === '849201_1')?.status, 'DELIVERED');
  // Doc ID depends strictly on Sub Order No so SKU or status changes never duplicate entities
  assert.equal(
    makeOrderDocId({ orderId: '849201_1' }),
    makeOrderDocId({ orderId: ' 849201_1 ' })
  );
  assert.match(makeOrderDocId(existingOrders[0]), /^[a-zA-Z0-9_-]{1,128}$/);

  const mergedPay = mergePaymentsById(
    [
      {
        orderId: '849201_1',
        sku: 'SKU/A 01',
        transactionId: 'UTR100',
        saleAmount: 500,
        shippingCharge: 0,
        returnShippingCharge: 0,
        commissionAndTax: 25,
        claimsAndRecovery: 0,
        settlementAmount: 475,
        paymentStatus: 'RECEIVED',
        rawPaymentStatus: 'Paid',
      },
    ],
    [
      {
        orderId: '849201_1',
        sku: 'SKU/A 01',
        transactionId: 'UTR100',
        saleAmount: 500,
        shippingCharge: 0,
        returnShippingCharge: 0,
        commissionAndTax: 25,
        claimsAndRecovery: 0,
        settlementAmount: 475,
        paymentStatus: 'RECEIVED',
        rawPaymentStatus: 'Paid',
      },
    ]
  );
  assert.equal(mergedPay.length, 1);
});

test('parseOrdersWorkbook skips duplicate Sub Order No entries and calculates attached Oct 2026 CSV accurately', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Orders_2026-10-01_2026-10-28_2026-10-28_10_42-10_47_3528765_281bb302.csv'
  );
  const rawCsv = fs.readFileSync(csvPath, 'utf8');
  const wb = XLSX.read(rawCsv, { type: 'string' });
  const parsed = parseOrdersWorkbook(wb);

  assert.equal(parsed.orders.length, 248);
  assert.equal(parsed.duplicatesSkipped, 0);

  const reconciled = reconcileOrdersAndPayments(parsed.orders, [], {});
  const analytics = buildDashboardAnalytics(
    reconciled,
    [],
    [],
    { preset: 'all', startDate: '', endDate: '' },
    'day'
  );

  assert.equal(analytics.summary.hasPaymentSheetData, false);
  assert.equal(analytics.summary.totalOrders, 248);
  assert.equal(analytics.summary.deliveredCount, 154);
  assert.equal(analytics.summary.shippedCount, 50);
  assert.equal(analytics.summary.readyToShipCount, 3);
  assert.equal(analytics.summary.cancelledCount, 26);
  assert.equal(analytics.summary.rtoCount, 15);
  assert.equal(analytics.summary.listedOrderValue, 58188);
  assert.equal(analytics.summary.grossOrderValue, 49708);
  assert.equal(analytics.summary.totalDiscountGiven, 8480);
  assert.equal(analytics.summary.deliveredOrderValue, 30307);
  assert.equal(analytics.summary.shippedOrderValue + analytics.summary.readyToShipOrderValue, 11157);
  assert.equal(analytics.skuPerformance.length, 9);

  // Verify duplicate rows in an uploaded sheet are deduplicated cleanly
  const dupWb = buildSampleOrdersWorkbook([...parsed.orders.slice(0, 5), parsed.orders[0], parsed.orders[1]]);
  const dupParsed = parseOrdersWorkbook(dupWb);
  assert.equal(dupParsed.orders.length, 5);
  assert.equal(dupParsed.duplicatesSkipped, 2);
});
