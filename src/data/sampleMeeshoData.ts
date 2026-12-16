import type {
  AdsChargeEntry,
  MeeshoOrder,
  MeeshoOrderPayment,
  OrderStatus,
  PlatformChargeEntry,
} from '../types/crm';
import { ATTACHED_ORDERS_SEED } from './attachedOrdersSeed';

export function createAttachedOrdersDataset(): {
  orders: MeeshoOrder[];
  payments: MeeshoOrderPayment[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
  skuCosts: Record<string, number>;
} {
  return {
    orders: ATTACHED_ORDERS_SEED.map((o) => ({ ...o })),
    payments: [],
    adsCharges: [],
    platformCharges: [],
    skuCosts: {},
  };
}

export const DEFAULT_SAMPLE_SKU_COSTS: Record<string, number> = {
  'KRT-ANK-MRN-M': 235,
  'BED-COT-JPR-KG': 310,
  'JHM-OXD-SLV-01': 72,
  'TSH-OVR-BLK-L': 175,
  'KTC-JAR-12PC': 195,
  'SAR-SLK-EMR-FS': 360,
};

interface CatalogSku {
  sku: string;
  productName: string;
  size: string;
  listedPrice: number;
  discountedPrice: number;
}

const CATALOG: CatalogSku[] = [
  {
    sku: 'KRT-ANK-MRN-M',
    productName: 'Jaipuri Rayon Anarkali Kurti Set (Maroon)',
    size: 'M',
    listedPrice: 549,
    discountedPrice: 499,
  },
  {
    sku: 'BED-COT-JPR-KG',
    productName: 'Pure Cotton King Bedsheet with 2 Pillow Covers',
    size: 'King',
    listedPrice: 699,
    discountedPrice: 629,
  },
  {
    sku: 'JHM-OXD-SLV-01',
    productName: 'Oxidised Silver Afghani Jhumka Earrings Combo',
    size: 'Free Size',
    listedPrice: 249,
    discountedPrice: 219,
  },
  {
    sku: 'TSH-OVR-BLK-L',
    productName: 'Men Heavyweight 240GSM Oversized T-Shirt (Black)',
    size: 'L',
    listedPrice: 429,
    discountedPrice: 389,
  },
  {
    sku: 'KTC-JAR-12PC',
    productName: 'Airtight Kitchen Storage Container Set (12 Pcs)',
    size: '12 Pc',
    listedPrice: 479,
    discountedPrice: 439,
  },
  {
    sku: 'SAR-SLK-EMR-FS',
    productName: 'Banarasi Soft Silk Festive Saree with Blouse',
    size: 'Free Size',
    listedPrice: 849,
    discountedPrice: 779,
  },
];

const STATES = [
  'Maharashtra',
  'Gujarat',
  'Uttar Pradesh',
  'Karnataka',
  'Delhi',
  'Tamil Nadu',
  'Rajasthan',
  'West Bengal',
  'Madhya Pradesh',
  'Telangana',
];

function rawStatusFor(status: OrderStatus): string {
  switch (status) {
    case 'DELIVERED':
      return 'DELIVERED';
    case 'SHIPPED':
      return 'SHIPPED';
    case 'READY_TO_SHIP':
      return 'READY_TO_SHIP';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'CUSTOMER_RETURN':
      return 'RETURNED';
    case 'RTO':
      return 'RTO_COMPLETE';
    case 'EXCHANGE':
      return 'EXCHANGE';
  }
}

function addDays(baseIso: string, delta: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

// Deterministic realistic dataset across Oct, Nov, and Dec 2026 showing clear growth
export function createSampleMeeshoDataset(): {
  orders: MeeshoOrder[];
  payments: MeeshoOrderPayment[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
  skuCosts: Record<string, number>;
} {
  const orders: MeeshoOrder[] = [];
  const payments: MeeshoOrderPayment[] = [];

  // Plan: 16 orders in Oct, 22 orders in Nov, 26 orders in Dec (up to Dec 14, 2026) -> clear upward order growth
  const schedule: {
    date: string;
    skuIdx: number;
    qty: number;
    status: OrderStatus;
    payMode: 'RECEIVED' | 'ON_HOLD' | 'UNSETTLED' | 'DEDUCTED' | 'NONE';
  }[] = [
    // October 2026 (16 orders)
    { date: '2026-10-03', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-05', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-07', skuIdx: 2, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-09', skuIdx: 3, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-10-11', skuIdx: 4, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-12', skuIdx: 5, qty: 1, status: 'RTO', payMode: 'NONE' },
    { date: '2026-10-14', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-16', skuIdx: 2, qty: 1, status: 'CANCELLED', payMode: 'NONE' },
    { date: '2026-10-18', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-20', skuIdx: 3, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-22', skuIdx: 4, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-10-24', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-26', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-28', skuIdx: 2, qty: 1, status: 'RTO', payMode: 'NONE' },
    { date: '2026-10-29', skuIdx: 3, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-10-31', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },

    // November 2026 (22 orders)
    { date: '2026-11-02', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-03', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-05', skuIdx: 2, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-06', skuIdx: 4, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-08', skuIdx: 1, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-11-10', skuIdx: 3, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-11', skuIdx: 0, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-13', skuIdx: 2, qty: 1, status: 'CANCELLED', payMode: 'NONE' },
    { date: '2026-11-14', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-16', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-17', skuIdx: 4, qty: 1, status: 'RTO', payMode: 'NONE' },
    { date: '2026-11-19', skuIdx: 3, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-20', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-21', skuIdx: 2, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-11-22', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-24', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-25', skuIdx: 4, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-26', skuIdx: 3, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-27', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },
    { date: '2026-11-28', skuIdx: 2, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-11-29', skuIdx: 5, qty: 1, status: 'RTO', payMode: 'NONE' },
    { date: '2026-11-30', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },

    // December 2026 (26 orders up to Dec 14, 2026)
    { date: '2026-12-01', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-01', skuIdx: 3, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-02', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-02', skuIdx: 2, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-03', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-03', skuIdx: 4, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-12-04', skuIdx: 0, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-05', skuIdx: 3, qty: 1, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-05', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },
    { date: '2026-12-06', skuIdx: 2, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-07', skuIdx: 1, qty: 1, status: 'CANCELLED', payMode: 'NONE' },
    { date: '2026-12-07', skuIdx: 4, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },
    { date: '2026-12-08', skuIdx: 0, qty: 2, status: 'DELIVERED', payMode: 'RECEIVED' },
    { date: '2026-12-08', skuIdx: 3, qty: 1, status: 'RTO', payMode: 'NONE' },
    { date: '2026-12-09', skuIdx: 5, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },
    { date: '2026-12-09', skuIdx: 2, qty: 1, status: 'DELIVERED', payMode: 'ON_HOLD' },
    { date: '2026-12-10', skuIdx: 1, qty: 1, status: 'DELIVERED', payMode: 'UNSETTLED' },
    { date: '2026-12-10', skuIdx: 0, qty: 1, status: 'CUSTOMER_RETURN', payMode: 'DEDUCTED' },
    { date: '2026-12-11', skuIdx: 4, qty: 1, status: 'SHIPPED', payMode: 'UNSETTLED' },
    { date: '2026-12-11', skuIdx: 3, qty: 1, status: 'SHIPPED', payMode: 'UNSETTLED' },
    { date: '2026-12-12', skuIdx: 5, qty: 1, status: 'SHIPPED', payMode: 'UNSETTLED' },
    { date: '2026-12-12', skuIdx: 0, qty: 1, status: 'SHIPPED', payMode: 'UNSETTLED' },
    { date: '2026-12-13', skuIdx: 1, qty: 1, status: 'READY_TO_SHIP', payMode: 'UNSETTLED' },
    { date: '2026-12-13', skuIdx: 2, qty: 2, status: 'READY_TO_SHIP', payMode: 'UNSETTLED' },
    { date: '2026-12-14', skuIdx: 4, qty: 1, status: 'READY_TO_SHIP', payMode: 'UNSETTLED' },
    { date: '2026-12-14', skuIdx: 0, qty: 1, status: 'READY_TO_SHIP', payMode: 'UNSETTLED' },
  ];

  schedule.forEach((item, idx) => {
    const prod = CATALOG[item.skuIdx];
    const orderId = `84920${String(101 + idx)}_1`;
    orders.push({
      orderId,
      orderDate: item.date,
      productName: prod.productName,
      sku: prod.sku,
      size: prod.size,
      quantity: item.qty,
      listedPrice: prod.listedPrice,
      discountedPrice: prod.discountedPrice,
      status: item.status,
      rawStatus: rawStatusFor(item.status),
      customerState: STATES[idx % STATES.length],
    });

    const saleTotal = prod.discountedPrice * item.qty;
    const taxAndFees = Math.round(saleTotal * 0.045);

    if (item.payMode === 'RECEIVED') {
      const settlement = saleTotal - taxAndFees;
      payments.push({
        orderId,
        sku: prod.sku,
        productName: prod.productName,
        orderDate: item.date,
        paymentDate: addDays(item.date, 8),
        transactionId: `NEFT26${String(41000 + idx)}`,
        liveOrderStatus: 'Delivered',
        saleAmount: saleTotal,
        shippingCharge: 0,
        returnShippingCharge: 0,
        commissionAndTax: taxAndFees,
        claimsAndRecovery: 0,
        settlementAmount: settlement,
        paymentStatus: 'RECEIVED',
        rawPaymentStatus: 'Paid',
      });
    } else if (item.payMode === 'ON_HOLD') {
      const settlement = saleTotal - taxAndFees;
      payments.push({
        orderId,
        sku: prod.sku,
        productName: prod.productName,
        orderDate: item.date,
        paymentDate: '',
        transactionId: '',
        liveOrderStatus: 'Delivered',
        saleAmount: saleTotal,
        shippingCharge: 0,
        returnShippingCharge: 0,
        commissionAndTax: taxAndFees,
        claimsAndRecovery: 0,
        settlementAmount: settlement,
        paymentStatus: 'ON_HOLD',
        rawPaymentStatus: 'On Hold',
      });
    } else if (item.payMode === 'DEDUCTED') {
      const returnFee = 148;
      payments.push({
        orderId,
        sku: prod.sku,
        productName: prod.productName,
        orderDate: item.date,
        paymentDate: addDays(item.date, 10),
        transactionId: `ADJ26${String(2200 + idx)}`,
        liveOrderStatus: 'Return',
        saleAmount: 0,
        shippingCharge: 0,
        returnShippingCharge: returnFee,
        commissionAndTax: 0,
        claimsAndRecovery: 0,
        settlementAmount: -returnFee,
        paymentStatus: 'DEDUCTED',
        rawPaymentStatus: 'Deducted',
      });
    }
  });

  const adsCharges: AdsChargeEntry[] = [
    {
      id: 'ADS-1',
      date: '2026-10-15',
      campaignName: 'Festive Kurti Smart CPC',
      adType: 'Catalog Boost',
      amount: 650,
      gstAmount: 117,
      totalDeduction: 767,
    },
    {
      id: 'ADS-2',
      date: '2026-10-28',
      campaignName: 'Diwali Saree High-Intent Ads',
      adType: 'Search Ads',
      amount: 520,
      gstAmount: 94,
      totalDeduction: 614,
    },
    {
      id: 'ADS-3',
      date: '2026-11-12',
      campaignName: 'Winter Bedsheet & Apparel Push',
      adType: 'Catalog Boost',
      amount: 880,
      gstAmount: 158,
      totalDeduction: 1038,
    },
    {
      id: 'ADS-4',
      date: '2026-11-25',
      campaignName: 'Wedding Season Saree Retarget',
      adType: 'Smart Campaign',
      amount: 740,
      gstAmount: 133,
      totalDeduction: 873,
    },
    {
      id: 'ADS-5',
      date: '2026-12-06',
      campaignName: 'December Mega Sale Kurti Ads',
      adType: 'Catalog Boost',
      amount: 950,
      gstAmount: 171,
      totalDeduction: 1121,
    },
    {
      id: 'ADS-6',
      date: '2026-12-12',
      campaignName: 'Kitchen & Accessories Discovery',
      adType: 'Search Ads',
      amount: 480,
      gstAmount: 86,
      totalDeduction: 566,
    },
  ];

  const platformCharges: PlatformChargeEntry[] = [
    {
      id: 'PLT-1',
      date: '2026-10-19',
      chargeType: 'Late Dispatch Penalty',
      orderId: '84920107_1',
      amount: 85,
      description: 'SLA breach beyond 48h pickup window',
    },
    {
      id: 'PLT-2',
      date: '2026-11-09',
      chargeType: 'Meesho Mall / Platform Fee',
      amount: 210,
      description: 'Monthly platform visibility & catalog handling',
    },
    {
      id: 'PLT-3',
      date: '2026-11-22',
      chargeType: 'Packaging & Barcode Recovery',
      orderId: '84920129_1',
      amount: 64,
      description: 'Courier barcode reprint charge',
    },
    {
      id: 'PLT-4',
      date: '2026-12-04',
      chargeType: 'Wrong Return Claim Credit',
      orderId: '84920144_1',
      amount: -180,
      description: 'Approved SPF claim reimbursement',
    },
    {
      id: 'PLT-5',
      date: '2026-12-10',
      chargeType: 'Platform Convenience & Settlement Fee',
      amount: 245,
      description: 'December billing cycle platform fee',
    },
  ];

  return {
    orders,
    payments,
    adsCharges,
    platformCharges,
    skuCosts: { ...DEFAULT_SAMPLE_SKU_COSTS },
  };
}
