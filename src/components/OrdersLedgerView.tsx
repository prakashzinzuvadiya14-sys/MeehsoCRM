import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FilterX, Search } from 'lucide-react';
import type { OrderStatus, PaymentSettlementStatus, ReconciledOrder } from '../types/crm';
import { formatINR } from '../utils/reconciliation';

interface OrdersLedgerViewProps {
  orders: ReconciledOrder[];
  statusFilter: OrderStatus | 'ALL';
  onStatusFilterChange: (status: OrderStatus | 'ALL') => void;
  skuFilter: string;
  onSkuFilterChange: (sku: string) => void;
  hasPaymentSheetData: boolean;
  onExportCsv: (filtered: ReconciledOrder[]) => void;
  onExportExcel: (filtered: ReconciledOrder[]) => void;
}

type SortKey = 'date_desc' | 'date_asc' | 'value_desc' | 'value_asc' | 'sku_asc';

const STATUS_TABS: { id: OrderStatus | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All Orders' },
  { id: 'DELIVERED', label: 'Delivered' },
  { id: 'SHIPPED', label: 'Shipped' },
  { id: 'READY_TO_SHIP', label: 'Ready to Ship' },
  { id: 'RTO', label: 'RTO' },
  { id: 'CUSTOMER_RETURN', label: 'Cust. Return' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const PAYMENT_OPTIONS: { id: PaymentSettlementStatus | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All Payments' },
  { id: 'RECEIVED', label: 'Received' },
  { id: 'ON_HOLD', label: 'On Hold' },
  { id: 'PENDING', label: 'Pending Settlement' },
  { id: 'DEDUCTED', label: 'Deducted' },
  { id: 'CANCELLED', label: 'No Payout (Cancelled)' },
];

function orderStatusLabel(status: OrderStatus): { text: string; className: string } {
  switch (status) {
    case 'DELIVERED':
      return { text: 'Delivered', className: 'text-emerald-700 font-medium' };
    case 'SHIPPED':
      return { text: 'Shipped', className: 'text-sky-700 font-medium' };
    case 'READY_TO_SHIP':
      return { text: 'Ready to Ship', className: 'text-amber-700 font-medium' };
    case 'CUSTOMER_RETURN':
      return { text: 'Customer Return', className: 'text-rose-700 font-medium' };
    case 'RTO':
      return { text: 'RTO', className: 'text-orange-700 font-medium' };
    case 'CANCELLED':
      return { text: 'Cancelled', className: 'text-slate-500 font-medium' };
    case 'EXCHANGE':
      return { text: 'Exchange', className: 'text-indigo-700 font-medium' };
  }
}

function paymentStatusLabel(status: PaymentSettlementStatus): { text: string; className: string } {
  switch (status) {
    case 'RECEIVED':
      return { text: 'Received', className: 'text-emerald-700 font-medium' };
    case 'ON_HOLD':
      return { text: 'On Hold', className: 'text-amber-700 font-medium' };
    case 'PENDING':
      return { text: 'Pending', className: 'text-amber-600 font-medium' };
    case 'DEDUCTED':
      return { text: 'Deducted', className: 'text-red-700 font-medium' };
    case 'CANCELLED':
      return { text: 'No Payout', className: 'text-slate-400' };
  }
}

const PAGE_SIZE = 25;

export const OrdersLedgerView: React.FC<OrdersLedgerViewProps> = ({
  orders,
  statusFilter,
  onStatusFilterChange,
  skuFilter,
  onSkuFilterChange,
  hasPaymentSheetData,
  onExportCsv,
  onExportExcel,
}) => {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<PaymentSettlementStatus | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('date_desc');
  const [page, setPage] = useState(1);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: orders.length };
    for (const o of orders) {
      counts[o.status] = (counts[o.status] || 0) + 1;
    }
    return counts;
  }, [orders]);

  const skuOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) {
      map.set(o.sku, (map.get(o.sku) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [orders]);

  const stateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      if (o.customerState) set.add(o.customerState);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (skuFilter !== 'ALL' && o.sku !== skuFilter) return false;
      if (stateFilter !== 'ALL' && (o.customerState || '') !== stateFilter) return false;
      if (paymentFilter !== 'ALL' && o.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.sku.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        (o.catalogId || '').toLowerCase().includes(q) ||
        (o.packetId || '').toLowerCase().includes(q) ||
        (o.customerState || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'date_asc':
          return a.orderDate.localeCompare(b.orderDate);
        case 'value_desc':
          return b.discountedPrice * b.quantity - a.discountedPrice * a.quantity;
        case 'value_asc':
          return a.discountedPrice * a.quantity - b.discountedPrice * b.quantity;
        case 'sku_asc':
          return a.sku.localeCompare(b.sku);
        case 'date_desc':
        default:
          return b.orderDate.localeCompare(a.orderDate);
      }
    });
  }, [orders, statusFilter, skuFilter, stateFilter, paymentFilter, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredTotals = useMemo(() => {
    let units = 0;
    let listed = 0;
    let discounted = 0;
    let deliveredVal = 0;
    let settled = 0;
    let onHold = 0;
    for (const o of filtered) {
      units += o.quantity;
      listed += o.listedPrice * o.quantity;
      discounted += o.discountedPrice * o.quantity;
      if (o.status === 'DELIVERED' || o.status === 'EXCHANGE') {
        deliveredVal += o.discountedPrice * o.quantity;
      }
      if (o.paymentStatus === 'RECEIVED' || o.paymentStatus === 'DEDUCTED') {
        settled += o.settledAmount;
      } else if (o.paymentStatus === 'ON_HOLD' || o.paymentStatus === 'PENDING') {
        onHold += o.onHoldAmount;
      }
    }
    return { units, listed, discounted, deliveredVal, settled, onHold };
  }, [filtered]);

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    skuFilter !== 'ALL' ||
    stateFilter !== 'ALL' ||
    paymentFilter !== 'ALL' ||
    search.trim() !== '';

  const clearAllFilters = () => {
    onStatusFilterChange('ALL');
    onSkuFilterChange('ALL');
    setStateFilter('ALL');
    setPaymentFilter('ALL');
    setSearch('');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Status Tabs & Multi-Column Filters */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter orders by status"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {STATUS_TABS.map((tab) => {
              const count = statusCounts[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.id}
                  onClick={() => {
                    onStatusFilterChange(tab.id);
                    setPage(1);
                  }}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="font-mono text-[11px] text-slate-400 ml-0.5 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onExportExcel(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Excel ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => onExportCsv(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              CSV ({filtered.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5 pt-1">
          <div className="relative sm:col-span-2">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search orders by Order ID, Catalog ID, SKU, Product, or State"
              placeholder="Search Sub Order No, Catalog ID, SKU, product, state..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25 focus:border-[#8B1E5C]"
            />
          </div>

          <select
            aria-label="Filter by SKU"
            value={skuFilter}
            onChange={(e) => {
              onSkuFilterChange(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
          >
            <option value="ALL">All SKUs ({skuOptions.length})</option>
            {skuOptions.map(([sku, count]) => (
              <option key={sku} value={sku}>
                {sku} ({count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Customer State"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
          >
            <option value="ALL">All States ({stateOptions.length})</option>
            {stateOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            {hasPaymentSheetData ? (
              <select
                aria-label="Filter by payment status"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value as PaymentSettlementStatus | 'ALL');
                  setPage(1);
                }}
                className="flex-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
              >
                {PAYMENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Sort orders"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="flex-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
              >
                <option value="date_desc">Sort: Newest Date</option>
                <option value="date_asc">Sort: Oldest Date</option>
                <option value="value_desc">Sort: Highest Price</option>
                <option value="value_asc">Sort: Lowest Price</option>
                <option value="sku_asc">Sort: SKU (A-Z)</option>
              </select>
            )}
          </div>
        </div>

        {/* Summary Strip & Sort (when payment filter shown) */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 font-mono tabular-nums">
            <span>
              Rows: <strong className="text-slate-900">{filtered.length}</strong> ({filteredTotals.units}{' '}
              units)
            </span>
            <span>
              Listed: <strong className="text-slate-700">{formatINR(filteredTotals.listed)}</strong>
            </span>
            <span>
              Discounted:{' '}
              <strong className="text-slate-900">{formatINR(filteredTotals.discounted)}</strong>
            </span>
            {hasPaymentSheetData ? (
              <>
                <span>
                  Settled:{' '}
                  <strong className="text-emerald-700">{formatINR(filteredTotals.settled)}</strong>
                </span>
                <span>
                  Hold:{' '}
                  <strong className="text-amber-700">{formatINR(filteredTotals.onHold)}</strong>
                </span>
              </>
            ) : (
              <span>
                Delivered Val:{' '}
                <strong className="text-emerald-700">
                  {formatINR(filteredTotals.deliveredVal)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasPaymentSheetData && (
              <select
                aria-label="Sort orders"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
              >
                <option value="date_desc">Newest Date</option>
                <option value="date_asc">Oldest Date</option>
                <option value="value_desc">Highest Price</option>
                <option value="value_asc">Lowest Price</option>
                <option value="sku_asc">SKU (A-Z)</option>
              </select>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#8B1E5C] bg-[#8B1E5C]/8 hover:bg-[#8B1E5C]/15 rounded-lg transition-colors whitespace-nowrap"
              >
                <FilterX className="w-3.5 h-3.5" aria-hidden="true" />
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Desktop High-Density Orders Table */}
      <section className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Sub Order No</th>
                <th className="py-3 px-3 whitespace-nowrap">Order Date</th>
                <th className="py-3 px-3">Product & SKU</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Qty</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Listed</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Discounted</th>
                <th className="py-3 px-3 whitespace-nowrap">Order Status</th>
                <th className="py-3 px-3 whitespace-nowrap">Payment</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  {hasPaymentSheetData ? 'Settled / Hold' : 'State'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 px-4 text-center text-slate-500">
                    No matching orders found for your current filters.
                  </td>
                </tr>
              ) : (
                pageItems.map((order) => {
                  const os = orderStatusLabel(order.status);
                  const ps = paymentStatusLabel(order.paymentStatus);
                  return (
                    <tr key={order.orderId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                        <div>{order.orderId}</div>
                        {order.catalogId && (
                          <div className="text-[11px] text-slate-400">
                            Cat: {order.catalogId}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {order.orderDate}
                      </td>
                      <td className="py-2.5 px-3 max-w-[280px]">
                        <div className="font-medium text-slate-900 truncate" title={order.productName}>
                          {order.productName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 truncate">
                          {order.sku}
                          {order.size ? ` · ${order.size}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {order.quantity}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatINR(order.listedPrice * order.quantity)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatINR(order.discountedPrice * order.quantity)}
                      </td>
                      <td className={`py-2.5 px-3 whitespace-nowrap ${os.className}`}>{os.text}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className={ps.className}>{ps.text}</div>
                        {order.paymentDate && (
                          <div className="text-[11px] font-mono text-slate-400">
                            {order.paymentDate}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {hasPaymentSheetData ? (
                          order.settledAmount !== 0 ? (
                            <span
                              className={
                                order.settledAmount > 0
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-red-700 font-medium'
                              }
                            >
                              {formatINR(order.settledAmount)}
                            </span>
                          ) : order.onHoldAmount > 0 ? (
                            <span className="text-amber-700 font-medium">
                              {formatINR(order.onHoldAmount)} hold
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )
                        ) : (
                          <span className="font-sans text-slate-600">
                            {order.customerState || '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile Responsive Cards (<768px) */}
      <section className="md:hidden space-y-2.5">
        {pageItems.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            No matching orders found for your current filters.
          </div>
        ) : (
          pageItems.map((order) => {
            const os = orderStatusLabel(order.status);
            const ps = paymentStatusLabel(order.paymentStatus);
            return (
              <div
                key={order.orderId}
                className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-medium text-slate-900 truncate">
                      {order.orderId}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {order.orderDate}
                      {order.customerState ? ` · ${order.customerState}` : ''}
                    </div>
                  </div>
                  <span className={`shrink-0 ${os.className}`}>{os.text}</span>
                </div>

                <div>
                  <div className="font-medium text-slate-900 line-clamp-1">{order.productName}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    SKU: {order.sku} · Qty: {order.quantity}
                    {order.size ? ` · ${order.size}` : ''}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 font-mono tabular-nums">
                  <span className="text-slate-500">
                    MRP {formatINR(order.listedPrice * order.quantity)} →{' '}
                    <strong className="text-slate-900">
                      {formatINR(order.discountedPrice * order.quantity)}
                    </strong>
                  </span>
                  <span className={ps.className}>
                    {hasPaymentSheetData && order.settledAmount !== 0
                      ? formatINR(order.settledAmount)
                      : ps.text}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Pagination Footer */}
      {filtered.length > PAGE_SIZE && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} orders
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-slate-200 rounded-md bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 border border-slate-200 rounded-md bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
