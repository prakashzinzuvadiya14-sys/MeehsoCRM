export type OrderStatus =
  | 'DELIVERED'
  | 'SHIPPED'
  | 'READY_TO_SHIP'
  | 'CANCELLED'
  | 'CUSTOMER_RETURN'
  | 'RTO'
  | 'EXCHANGE';

export type PaymentSettlementStatus =
  | 'RECEIVED'
  | 'ON_HOLD'
  | 'PENDING'
  | 'DEDUCTED'
  | 'CANCELLED';

export type TimeGranularity = 'day' | 'week' | 'month';

export type DatePreset = 'all' | '7d' | '30d' | '90d' | 'this_month' | 'last_month' | 'custom';

export interface MeeshoOrder {
  orderId: string;
  orderDate: string; // YYYY-MM-DD
  catalogId?: string;
  packetId?: string;
  productName: string;
  sku: string;
  size?: string;
  quantity: number;
  listedPrice: number;
  discountedPrice: number;
  status: OrderStatus;
  rawStatus: string;
  customerState?: string;
}

export interface MeeshoOrderPayment {
  orderId: string;
  sku: string;
  productName?: string;
  orderDate?: string; // YYYY-MM-DD
  paymentDate?: string; // YYYY-MM-DD
  transactionId?: string;
  liveOrderStatus?: string;
  saleAmount: number;
  shippingCharge: number;
  returnShippingCharge: number;
  commissionAndTax: number;
  claimsAndRecovery: number;
  settlementAmount: number; // Positive = payout, Negative = return recovery/deduction
  paymentStatus: 'RECEIVED' | 'ON_HOLD' | 'DEDUCTED';
  rawPaymentStatus: string;
}

export interface AdsChargeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  campaignName: string;
  adType: string;
  amount: number; // Positive magnitude of deduction
  gstAmount: number;
  totalDeduction: number;
  notes?: string;
}

export interface PlatformChargeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  chargeType: string;
  orderId?: string;
  amount: number; // Positive = charge deducted from seller; Negative = credit/compensation
  description?: string;
}

export interface ReconciledOrder extends MeeshoOrder {
  paymentStatus: PaymentSettlementStatus;
  paymentDate?: string;
  transactionId?: string;
  settledAmount: number;
  onHoldAmount: number;
  expectedSettlement: number;
  shippingDeduction: number;
  returnShippingDeduction: number;
  commissionAndTax: number;
  unitCost: number;
  netProfit: number;
  isMatchedInPaymentSheet: boolean;
}

export interface TimeSeriesBucket {
  key: string;
  label: string;
  sortDate: string;
  totalOrders: number;
  delivered: number;
  shipped: number;
  readyToShip: number;
  cancelled: number;
  customerReturn: number;
  rto: number;
  listedOrderValue: number;
  grossOrderValue: number;
  deliveredOrderValue: number;
  activePipelineValue: number;
  rtoCancelledValue: number;
  paymentReceived: number;
  paymentOnHold: number;
  adsCharges: number;
  platformCharges: number;
  netBankPayout: number;
}

export interface GrowthMetric {
  current: number;
  previous: number;
  deltaPercent: number | null;
  comparisonLabel: string;
}

export interface DashboardSummary {
  totalOrders: number;
  totalUnits: number;
  deliveredCount: number;
  shippedCount: number;
  readyToShipCount: number;
  cancelledCount: number;
  customerReturnCount: number;
  rtoCount: number;
  exchangeCount: number;
  hasPaymentSheetData: boolean;
  listedOrderValue: number;
  grossOrderValue: number;
  totalDiscountGiven: number;
  deliveredOrderValue: number;
  deliveredListedValue: number;
  shippedOrderValue: number;
  readyToShipOrderValue: number;
  rtoOrderValue: number;
  cancelledOrderValue: number;
  customerReturnOrderValue: number;
  grossOrderSettlementReceived: number;
  explicitOnHoldAmount: number;
  pendingUnsettledAmount: number;
  totalPaymentOnHold: number;
  returnDeductions: number;
  adsChargesTotal: number;
  platformChargesTotal: number;
  netBankReceived: number;
  totalCogs: number;
  estimatedNetProfit: number;
  returnRatePercent: number;
  customerReturnRatePercent: number;
  rtoRatePercent: number;
  cancellationRatePercent: number;
  growth: {
    orders: GrowthMetric;
    delivered: GrowthMetric;
    netReceived: GrowthMetric;
    returnRate: GrowthMetric;
  };
}

export interface SkuPerformance {
  sku: string;
  catalogId?: string;
  productName: string;
  totalOrders: number;
  totalUnits: number;
  delivered: number;
  inTransitOrRts: number;
  cancelled: number;
  customerReturn: number;
  rto: number;
  returnRatePercent: number;
  listedSales: number;
  grossSales: number;
  deliveredSales: number;
  paymentReceived: number;
  paymentOnHold: number;
  returnDeductions: number;
  unitCost: number;
  totalCost: number;
  netProfit: number;
  marginPercent: number;
}

export interface ParsedPaymentWorkbook {
  orderPayments: MeeshoOrderPayment[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
  duplicatesSkipped: number;
  detectedTabs: {
    name: string;
    role: 'order_payments' | 'ads_charges' | 'platform_charges' | 'ignored';
    rowCount: number;
  }[];
  warnings: string[];
}

export interface ParsedOrderWorkbook {
  orders: MeeshoOrder[];
  sheetName: string;
  duplicatesSkipped: number;
  warnings: string[];
}

export interface SavedBatchSummary {
  id: string;
  label: string;
  ordersFileName: string;
  paymentsFileName: string;
  dateFrom: string;
  dateTo: string;
  totalOrders: number;
  deliveredOrders: number;
  returnedOrders: number;
  rtoOrders: number;
  cancelledOrders: number;
  paymentReceived: number;
  paymentOnHold: number;
  adsCharges: number;
  platformCharges: number;
  netBankPayout: number;
  createdAt: string;
  source: 'cloud' | 'local';
}

export interface DateRangeFilter {
  preset: DatePreset;
  startDate: string;
  endDate: string;
}

export type ScreenSizeBreakpoint = 'mobile' | 'tablet' | 'desktop';

export type ImageFitMode = 'cover' | 'contain';

export interface ImageDimensionBox {
  width: number;
  height: number;
}

export interface SkuImageConfig {
  sku: string;
  imageDataUrl: string;
  objectFit: ImageFitMode;
  desktop: ImageDimensionBox;
  tablet: ImageDimensionBox;
  mobile: ImageDimensionBox;
  updatedAt?: string;
}

