import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FilterX,
  Upload,
} from 'lucide-react';
import type {
  DashboardSummary,
  DatePreset,
  DateRangeFilter,
  OrderStatus,
  TimeGranularity,
  TimeSeriesBucket,
} from '../types/crm';
import { formatINR } from '../utils/reconciliation';

interface OverviewDashboardProps {
  summary: DashboardSummary;
  timeSeries: TimeSeriesBucket[];
  dateRange: DateRangeFilter;
  onDateRangeChange: (next: DateRangeFilter) => void;
  granularity: TimeGranularity;
  onGranularityChange: (g: TimeGranularity) => void;
  availableSkus: string[];
  skuFilter: string;
  onSkuFilterChange: (sku: string) => void;
  statusFilter: OrderStatus | 'ALL';
  onStatusFilterChange: (status: OrderStatus | 'ALL') => void;
  onNavigateOrdersWithStatus: (status: OrderStatus | 'ALL') => void;
  onNavigatePaymentsTab: (tab: 'settled' | 'on_hold' | 'ads' | 'platform') => void;
  onOpenUpload: () => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
  resolvedBounds: { startDate: string; endDate: string };
  hasData: boolean;
  onLoadAttachedDataset: () => void;
}

const PRESETS: { id: DatePreset; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'custom', label: 'Custom' },
];

const GRANULARITIES: { id: TimeGranularity; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

const STATUS_FILTER_OPTIONS: { id: OrderStatus | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All Statuses' },
  { id: 'DELIVERED', label: 'Delivered' },
  { id: 'SHIPPED', label: 'Shipped' },
  { id: 'READY_TO_SHIP', label: 'Ready to Ship' },
  { id: 'RTO', label: 'RTO (Courier Return)' },
  { id: 'CUSTOMER_RETURN', label: 'Customer Return' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'EXCHANGE', label: 'Exchange' },
];

function GrowthInline({
  delta,
  label,
  invertGood = false,
}: {
  delta: number | null;
  label: string;
  invertGood?: boolean;
}) {
  if (delta === null) {
    return <span className="text-xs text-slate-500">{label}</span>;
  }
  const isPositive = delta > 0;
  const isGood = invertGood ? delta <= 0 : delta >= 0;
  const toneClass =
    delta === 0 ? 'text-slate-500' : isGood ? 'text-emerald-700' : 'text-red-700';

  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium tabular-nums ${toneClass}`}>
      {isPositive ? (
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : delta < 0 ? (
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : null}
      <span>
        {delta > 0 ? '+' : ''}
        {delta.toFixed(1)}%
      </span>
      <span className="text-slate-400 font-normal ml-1 truncate">{label}</span>
    </span>
  );
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  summary,
  timeSeries,
  dateRange,
  onDateRangeChange,
  granularity,
  onGranularityChange,
  availableSkus,
  skuFilter,
  onSkuFilterChange,
  statusFilter,
  onStatusFilterChange,
  onNavigateOrdersWithStatus,
  onNavigatePaymentsTab,
  onOpenUpload,
  onExportCsv,
  onExportExcel,
  resolvedBounds,
  hasData,
  onLoadAttachedDataset,
}) => {
  const [chartMode, setChartMode] = useState<'orders' | 'value' | 'payments'>(
    summary.hasPaymentSheetData ? 'orders' : 'value'
  );

  if (!hasData) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center max-w-2xl mx-auto mt-8">
        <h2 className="text-xl font-semibold text-slate-900">No Meesho sheets loaded yet</h2>
        <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
          Upload your Meesho Orders CSV/Excel sheet and multi-tab Payments Excel sheet to reconcile
          unique orders, net settlements, holds, ads cost, and SKU profit.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Upload Excel / CSV Sheets
          </button>
          <button
            type="button"
            onClick={onLoadAttachedDataset}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Load Oct 2026 Sheet (248 Orders)
          </button>
        </div>
      </div>
    );
  }

  const hasActiveFilters =
    dateRange.preset !== 'all' || skuFilter !== 'ALL' || statusFilter !== 'ALL';

  const handleClearFilters = () => {
    onDateRangeChange({ preset: 'all', startDate: '', endDate: '' });
    onSkuFilterChange('ALL');
    onStatusFilterChange('ALL');
  };

  const statusBreakdown: {
    status: OrderStatus;
    label: string;
    count: number;
    value: number;
    barClass: string;
    textClass: string;
  }[] = [
    {
      status: 'DELIVERED',
      label: 'Delivered',
      count: summary.deliveredCount,
      value: summary.deliveredOrderValue,
      barClass: 'bg-emerald-600',
      textClass: 'text-emerald-700',
    },
    {
      status: 'SHIPPED',
      label: 'Shipped (In Transit)',
      count: summary.shippedCount,
      value: summary.shippedOrderValue,
      barClass: 'bg-sky-600',
      textClass: 'text-sky-700',
    },
    {
      status: 'READY_TO_SHIP',
      label: 'Ready to Ship',
      count: summary.readyToShipCount,
      value: summary.readyToShipOrderValue,
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
    },
    {
      status: 'RTO',
      label: 'RTO (Courier Return)',
      count: summary.rtoCount,
      value: summary.rtoOrderValue,
      barClass: 'bg-orange-600',
      textClass: 'text-orange-700',
    },
    {
      status: 'CUSTOMER_RETURN',
      label: 'Customer Return',
      count: summary.customerReturnCount,
      value: summary.customerReturnOrderValue,
      barClass: 'bg-rose-600',
      textClass: 'text-rose-700',
    },
    {
      status: 'CANCELLED',
      label: 'Cancelled',
      count: summary.cancelledCount,
      value: summary.cancelledOrderValue,
      barClass: 'bg-slate-400',
      textClass: 'text-slate-600',
    },
  ];

  const activePipelineCount = summary.shippedCount + summary.readyToShipCount;
  const activePipelineValue = summary.shippedOrderValue + summary.readyToShipOrderValue;
  const lostOrderValue =
    summary.rtoOrderValue + summary.cancelledOrderValue + summary.customerReturnOrderValue;

  return (
    <div className="space-y-5">
      {/* Control Toolbar: Date Range, SKU & Status Filters, Granularity, Downloads */}
      <section
        aria-label="Date, SKU, status, and export controls"
        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          {/* Date Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Date range presets"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onDateRangeChange({
                      preset: p.id,
                      startDate:
                        p.id === 'custom'
                          ? dateRange.startDate || resolvedBounds.startDate
                          : dateRange.startDate,
                      endDate:
                        p.id === 'custom'
                          ? dateRange.endDate || resolvedBounds.endDate
                          : dateRange.endDate,
                    })
                  }
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    dateRange.preset === p.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {dateRange.preset === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <span>From</span>
                  <input
                    type="date"
                    aria-label="Custom start date"
                    value={dateRange.startDate}
                    onChange={(e) =>
                      onDateRangeChange({
                        ...dateRange,
                        preset: 'custom',
                        startDate: e.target.value,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <span>To</span>
                  <input
                    type="date"
                    aria-label="Custom end date"
                    value={dateRange.endDate}
                    onChange={(e) =>
                      onDateRangeChange({
                        ...dateRange,
                        preset: 'custom',
                        endDate: e.target.value,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/30 focus:border-[#8B1E5C]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Granularity + Downloads */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap">Group</span>
              <div
                role="group"
                aria-label="Chart time granularity"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                {GRANULARITIES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onGranularityChange(g.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      granularity === g.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                Download Excel
              </button>
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                CSV
              </button>
            </div>
          </div>
        </div>

        {/* Secondary Filter Row: SKU + Order Status + Active Bounds */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-700">SKU:</span>
              <select
                aria-label="Filter dashboard by SKU"
                value={skuFilter}
                onChange={(e) => onSkuFilterChange(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25 max-w-[200px]"
              >
                <option value="ALL">All SKUs ({availableSkus.length})</option>
                {availableSkus.map((sku) => (
                  <option key={sku} value={sku}>
                    {sku}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <span className="font-medium text-slate-700">Status:</span>
              <select
                aria-label="Filter dashboard by order status"
                value={statusFilter}
                onChange={(e) => onStatusFilterChange(e.target.value as OrderStatus | 'ALL')}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
              >
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#8B1E5C] bg-[#8B1E5C]/8 hover:bg-[#8B1E5C]/15 rounded-lg transition-colors whitespace-nowrap"
              >
                <FilterX className="w-3.5 h-3.5" aria-hidden="true" />
                Clear Filters
              </button>
            )}
          </div>

          {resolvedBounds.startDate && resolvedBounds.endDate && (
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {resolvedBounds.startDate} → {resolvedBounds.endDate} · {summary.totalOrders} unique orders
            </div>
          )}
        </div>
      </section>

      {/* Helpful Sheet Reconciliation Note when only Orders CSV/Excel is uploaded */}
      {!summary.hasPaymentSheetData && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-900 font-semibold">Orders Sheet Reconciled:</strong>{' '}
            Showing exact figures across <span className="font-mono font-medium text-slate-900">{summary.totalOrders}</span> unique Sub Orders (duplicates skipped automatically). Upload your Meesho Payments Excel sheet to calculate exact bank settlements, holds, ads spend, and platform fees.
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#8B1E5C] border border-[#8B1E5C]/30 bg-[#8B1E5C]/5 hover:bg-[#8B1E5C]/10 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Add Payments Sheet
          </button>
        </div>
      )}

      {/* Primary KPI Strip (Single-Elevation Hairline Grid) */}
      <section
        aria-label="Key financial and order metrics"
        className="border border-slate-200 rounded-xl overflow-hidden bg-slate-200 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-px"
      >
        <div className="bg-white p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Unique Orders</div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {summary.totalOrders.toLocaleString('en-IN')}
          </div>
          <div className="pt-0.5">
            <GrowthInline
              delta={summary.growth.orders.deltaPercent}
              label={summary.growth.orders.comparisonLabel}
            />
          </div>
          <div className="text-xs text-slate-500 tabular-nums pt-1">
            {summary.totalUnits} units · {summary.deliveredCount} delivered · {activePipelineCount} active
          </div>
        </div>

        <div className="bg-white p-5 space-y-1.5">
          <div className="text-xs font-medium text-slate-500">Discounted Order Value</div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatINR(summary.grossOrderValue)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums pt-0.5">
            Listed MRP {formatINR(summary.listedOrderValue)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums pt-1">
            Seller discount {formatINR(summary.totalDiscountGiven)}
          </div>
        </div>

        {summary.hasPaymentSheetData ? (
          <button
            type="button"
            onClick={() => onNavigatePaymentsTab('settled')}
            className="bg-white p-5 space-y-1.5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E5C]"
          >
            <div className="text-xs font-medium text-slate-500">Net Bank Received</div>
            <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatINR(summary.netBankReceived)}
            </div>
            <div className="pt-0.5">
              <GrowthInline
                delta={summary.growth.netReceived.deltaPercent}
                label={summary.growth.netReceived.comparisonLabel}
              />
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-1">
              Gross settled {formatINR(summary.grossOrderSettlementReceived)}
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigateOrdersWithStatus('DELIVERED')}
            className="bg-white p-5 space-y-1.5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E5C]"
          >
            <div className="text-xs font-medium text-slate-500">Delivered Order Value</div>
            <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatINR(summary.deliveredOrderValue)}
            </div>
            <div className="pt-0.5">
              <GrowthInline
                delta={summary.growth.delivered.deltaPercent}
                label={summary.growth.delivered.comparisonLabel}
              />
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-1">
              {summary.deliveredCount} delivered · MRP {formatINR(summary.deliveredListedValue)}
            </div>
          </button>
        )}

        {summary.hasPaymentSheetData ? (
          <button
            type="button"
            onClick={() => onNavigatePaymentsTab('on_hold')}
            className="bg-white p-5 space-y-1.5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E5C]"
          >
            <div className="text-xs font-medium text-slate-500">Payment On Hold & Pending</div>
            <div className="text-2xl font-semibold text-amber-700 font-mono tabular-nums">
              {formatINR(summary.totalPaymentOnHold)}
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-0.5">
              {formatINR(summary.explicitOnHoldAmount)} explicitly on hold
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-1">
              {formatINR(summary.pendingUnsettledAmount)} awaiting payout
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigateOrdersWithStatus('SHIPPED')}
            className="bg-white p-5 space-y-1.5 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E5C]"
          >
            <div className="text-xs font-medium text-slate-500">In-Transit & RTS Pipeline</div>
            <div className="text-2xl font-semibold text-sky-700 font-mono tabular-nums">
              {formatINR(activePipelineValue)}
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-0.5">
              {summary.shippedCount} shipped ({formatINR(summary.shippedOrderValue)})
            </div>
            <div className="text-xs text-slate-500 tabular-nums pt-1">
              {summary.readyToShipCount} ready to ship ({formatINR(summary.readyToShipOrderValue)})
            </div>
          </button>
        )}

        <div className="bg-white p-5 space-y-1.5 sm:col-span-2 xl:col-span-1">
          <div className="text-xs font-medium text-slate-500">Return & RTO Rate</div>
          <div className="text-2xl font-semibold text-red-700 font-mono tabular-nums">
            {summary.returnRatePercent.toFixed(1)}%
          </div>
          <div className="pt-0.5">
            <GrowthInline
              delta={summary.growth.returnRate.deltaPercent}
              label={summary.growth.returnRate.comparisonLabel}
              invertGood
            />
          </div>
          <div className="text-xs text-slate-500 tabular-nums pt-1">
            RTO {summary.rtoCount} · Cancel {summary.cancelledCount} · Lost {formatINR(lostOrderValue)}
          </div>
        </div>
      </section>

      {/* Main Analytics Split: Growth Trend Chart + Order/Payment Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Growth Chart */}
        <section
          aria-label="Order and value growth trend"
          className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {granularity === 'day'
                  ? 'Daily'
                  : granularity === 'week'
                    ? 'Weekly'
                    : 'Monthly'}{' '}
                {chartMode === 'orders'
                  ? 'Order Volume & Statuses'
                  : chartMode === 'value'
                    ? 'Order Value Breakdown (₹)'
                    : 'Settlements vs Charges (₹)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {resolvedBounds.startDate && resolvedBounds.endDate
                  ? `${resolvedBounds.startDate} to ${resolvedBounds.endDate} · ${timeSeries.length} ${granularity} buckets`
                  : `${timeSeries.length} ${granularity} buckets`}
              </p>
            </div>
            <div
              role="group"
              aria-label="Chart metric mode"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setChartMode('orders')}
                className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartMode === 'orders'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Order Count
              </button>
              <button
                type="button"
                onClick={() => setChartMode('value')}
                className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartMode === 'value'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Order Value
              </button>
              {summary.hasPaymentSheetData && (
                <button
                  type="button"
                  onClick={() => setChartMode('payments')}
                  className={`px-2.5 sm:px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    chartMode === 'payments'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Payouts
                </button>
              )}
            </div>
          </div>

          <div className="h-[300px] w-full">
            {timeSeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No orders fall inside the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'orders' ? (
                  <BarChart data={timeSeries} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar dataKey="delivered" name="Delivered" stackId="a" fill="#15803D" />
                    <Bar dataKey="shipped" name="Shipped" stackId="a" fill="#0284C7" />
                    <Bar dataKey="readyToShip" name="Ready to Ship" stackId="a" fill="#D97706" />
                    <Bar dataKey="customerReturn" name="Cust. Return" stackId="a" fill="#E11D48" />
                    <Bar dataKey="rto" name="RTO" stackId="a" fill="#EA580C" />
                    <Bar
                      dataKey="cancelled"
                      name="Cancelled"
                      stackId="a"
                      fill="#94A3B8"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                ) : chartMode === 'value' ? (
                  <BarChart data={timeSeries} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        `₹${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`
                      }
                    />
                    <Tooltip
                      formatter={(value) => formatINR(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar
                      dataKey="deliveredOrderValue"
                      name="Delivered Value"
                      stackId="val"
                      fill="#15803D"
                    />
                    <Bar
                      dataKey="activePipelineValue"
                      name="Shipped / RTS"
                      stackId="val"
                      fill="#0284C7"
                    />
                    <Bar
                      dataKey="rtoCancelledValue"
                      name="RTO / Cancelled"
                      stackId="val"
                      fill="#EA580C"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                ) : (
                  <BarChart data={timeSeries} margin={{ top: 8, right: 8, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`
                      }
                    />
                    <Tooltip
                      formatter={(value) => formatINR(Number(value ?? 0))}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar
                      dataKey="netBankPayout"
                      name="Net Bank Received"
                      fill="#15803D"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="paymentOnHold"
                      name="On Hold / Pending"
                      fill="#D97706"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="adsCharges"
                      name="Ads Cost"
                      fill="#8B1E5C"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Financial Waterfall Summary */}
        <section
          aria-label="Order value and settlement breakdown"
          className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
        >
          {summary.hasPaymentSheetData ? (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Payment Reconciliation</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Settlement flow from order sheets & multi-tab charges
                </p>

                <dl className="mt-5 divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Gross Order Settlements</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatINR(summary.grossOrderSettlementReceived)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Return Shipping Deductions</dt>
                    <dd className="font-mono font-medium text-red-700 tabular-nums">
                      -{formatINR(summary.returnDeductions)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Ads Cost (Ads Tab)</dt>
                    <dd className="font-mono font-medium text-red-700 tabular-nums">
                      -{formatINR(summary.adsChargesTotal)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Platform & Penalty Charges</dt>
                    <dd className="font-mono font-medium text-red-700 tabular-nums">
                      {summary.platformChargesTotal >= 0
                        ? `-${formatINR(summary.platformChargesTotal)}`
                        : `+${formatINR(Math.abs(summary.platformChargesTotal))}`}
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4 bg-slate-50 -mx-5 px-5">
                    <dt className="font-semibold text-slate-900">Net Payment Received</dt>
                    <dd className="font-mono font-semibold text-emerald-700 text-base tabular-nums">
                      {formatINR(summary.netBankReceived)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-200 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Explicitly On Hold</span>
                  <span className="font-mono font-medium text-amber-700 tabular-nums">
                    {formatINR(summary.explicitOnHoldAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Unsettled Active Pipeline</span>
                  <span className="font-mono font-medium text-amber-700 tabular-nums">
                    {formatINR(summary.pendingUnsettledAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-slate-700 font-medium">Est. Net Profit (after COGS)</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      summary.estimatedNetProfit >= 0 ? 'text-slate-900' : 'text-red-700'
                    }`}
                  >
                    {formatINR(summary.estimatedNetProfit)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Order Value Ledger</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Exact calculation across all {summary.totalOrders} unique Sub Orders
                </p>

                <dl className="mt-5 divide-y divide-slate-100 text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Listed Order Value (MRP)</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatINR(summary.listedOrderValue)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-600">Supplier Discount Offered</dt>
                    <dd className="font-mono font-medium text-slate-600 tabular-nums">
                      -{formatINR(summary.totalDiscountGiven)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4 bg-slate-50 -mx-5 px-5">
                    <dt className="font-semibold text-slate-900">Total Discounted Value</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatINR(summary.grossOrderValue)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-emerald-700 font-medium">
                      Delivered ({summary.deliveredCount})
                    </dt>
                    <dd className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatINR(summary.deliveredOrderValue)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-sky-700">
                      Shipped + Ready to Ship ({activePipelineCount})
                    </dt>
                    <dd className="font-mono font-medium text-sky-700 tabular-nums">
                      {formatINR(activePipelineValue)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-orange-700">
                      RTO ({summary.rtoCount}) & Cust. Return ({summary.customerReturnCount})
                    </dt>
                    <dd className="font-mono font-medium text-orange-700 tabular-nums">
                      {formatINR(summary.rtoOrderValue + summary.customerReturnOrderValue)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-500">Cancelled ({summary.cancelledCount})</dt>
                    <dd className="font-mono text-slate-500 tabular-nums">
                      {formatINR(summary.cancelledOrderValue)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="text-slate-700 font-medium">Delivered Net (after COGS)</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(summary.estimatedNetProfit)}
                </span>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Bottom Split: Order Status Breakdown + Period-by-Period Growth Table */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Order Status Breakdown */}
        <section
          aria-label="Order status breakdown"
          className="bg-white border border-slate-200 rounded-xl p-5"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Order Status Mix</h2>
              <p className="text-xs text-slate-500 mt-0.5">Click any status to inspect orders</p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {summary.totalOrders} total
            </span>
          </div>

          <div className="space-y-3">
            {statusBreakdown.map((item) => {
              const pct =
                summary.totalOrders > 0 ? (item.count / summary.totalOrders) * 100 : 0;
              return (
                <button
                  key={item.status}
                  type="button"
                  onClick={() => onNavigateOrdersWithStatus(item.status)}
                  className="w-full text-left group py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E5C] rounded"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                    <span className="font-medium text-slate-700 group-hover:text-slate-900 truncate">
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                      <strong className={item.textClass}>{item.count}</strong> ({pct.toFixed(1)}%) ·{' '}
                      {formatINR(item.value)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.barClass} rounded-full transition-all duration-300`}
                      style={{ width: `${Math.max(pct, item.count > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Period-wise Growth Table */}
        <section
          aria-label="Period-wise order and value growth table"
          className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
        >
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {granularity === 'day'
                  ? 'Day-wise'
                  : granularity === 'week'
                    ? 'Week-wise'
                    : 'Month-wise'}{' '}
                Performance Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Orders, growth %, delivered counts, returns/RTO, and discounted value
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 whitespace-nowrap">Period</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Orders</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Growth</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Delivered</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Shipped / RTS</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">RTO / Ret</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Order Value</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    {summary.hasPaymentSheetData ? 'Net Received' : 'Delivered Val.'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {timeSeries.map((bucket, idx) => {
                  const prev = idx > 0 ? timeSeries[idx - 1] : null;
                  const orderGrowth =
                    prev && prev.totalOrders > 0
                      ? ((bucket.totalOrders - prev.totalOrders) / prev.totalOrders) * 100
                      : null;
                  return (
                    <tr key={bucket.key} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {bucket.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {bucket.totalOrders}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {orderGrowth === null ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span
                            className={
                              orderGrowth >= 0
                                ? 'text-emerald-700 font-medium'
                                : 'text-red-700 font-medium'
                            }
                          >
                            {orderGrowth >= 0 ? '+' : ''}
                            {orderGrowth.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                        {bucket.delivered}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-700">
                        {bucket.shipped + bucket.readyToShip}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                        {bucket.customerReturn + bucket.rto}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(bucket.grossOrderValue)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(
                          summary.hasPaymentSheetData
                            ? bucket.netBankPayout
                            : bucket.deliveredOrderValue
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
