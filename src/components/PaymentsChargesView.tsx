import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Search, Upload } from 'lucide-react';
import type {
  AdsChargeEntry,
  DashboardSummary,
  PlatformChargeEntry,
  ReconciledOrder,
} from '../types/crm';
import { downloadCsvFile } from '../utils/meeshoParser';
import { formatINR } from '../utils/reconciliation';

export type PaymentsSubTab = 'settled' | 'on_hold' | 'ads' | 'platform';

interface PaymentsChargesViewProps {
  activeTab: PaymentsSubTab;
  onTabChange: (tab: PaymentsSubTab) => void;
  summary: DashboardSummary;
  orders: ReconciledOrder[];
  adsCharges: AdsChargeEntry[];
  platformCharges: PlatformChargeEntry[];
  onExportFullExcel: () => void;
  onOpenUpload: () => void;
}

export const PaymentsChargesView: React.FC<PaymentsChargesViewProps> = ({
  activeTab,
  onTabChange,
  summary,
  orders,
  adsCharges,
  platformCharges,
  onExportFullExcel,
  onOpenUpload,
}) => {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();

  const settledOrders = useMemo(
    () =>
      orders
        .filter((o) => o.paymentStatus === 'RECEIVED' || o.paymentStatus === 'DEDUCTED')
        .filter(
          (o) =>
            !q ||
            o.orderId.toLowerCase().includes(q) ||
            o.sku.toLowerCase().includes(q) ||
            (o.transactionId || '').toLowerCase().includes(q)
        )
        .sort((a, b) => (b.paymentDate || b.orderDate).localeCompare(a.paymentDate || a.orderDate)),
    [orders, q]
  );

  const onHoldOrders = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            (o.paymentStatus === 'ON_HOLD' || o.paymentStatus === 'PENDING') && o.onHoldAmount > 0
        )
        .filter(
          (o) =>
            !q ||
            o.orderId.toLowerCase().includes(q) ||
            o.sku.toLowerCase().includes(q) ||
            o.productName.toLowerCase().includes(q)
        )
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate)),
    [orders, q]
  );

  const filteredAds = useMemo(
    () =>
      adsCharges.filter(
        (a) =>
          !q ||
          a.campaignName.toLowerCase().includes(q) ||
          a.adType.toLowerCase().includes(q) ||
          a.date.includes(q)
      ),
    [adsCharges, q]
  );

  const filteredPlatform = useMemo(
    () =>
      platformCharges.filter(
        (c) =>
          !q ||
          c.chargeType.toLowerCase().includes(q) ||
          (c.orderId || '').toLowerCase().includes(q) ||
          (c.description || '').toLowerCase().includes(q)
      ),
    [platformCharges, q]
  );

  const tabs: { id: PaymentsSubTab; label: string; count: number }[] = [
    { id: 'settled', label: 'Order Settlements', count: settledOrders.length },
    { id: 'on_hold', label: 'On Hold & Pending', count: onHoldOrders.length },
    { id: 'ads', label: 'Ads Cost Tab', count: filteredAds.length },
    { id: 'platform', label: 'Platform Charges Tab', count: filteredPlatform.length },
  ];

  const handleExportTabCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (activeTab === 'settled') {
      const lines = [
        'Sub Order No,SKU,Payment Date,Transaction ID,Status,Order Value,Deductions,Net Settled',
        ...settledOrders.map((o) =>
          [
            o.orderId,
            o.sku,
            o.paymentDate || o.orderDate,
            o.transactionId || '',
            o.paymentStatus,
            o.discountedPrice * o.quantity,
            o.shippingDeduction + o.returnShippingDeduction + o.commissionAndTax,
            o.settledAmount,
          ].join(',')
        ),
      ];
      downloadCsvFile(lines.join('\n'), `meesho_settled_payments_${stamp}.csv`);
    } else if (activeTab === 'on_hold') {
      const lines = [
        'Sub Order No,Order Date,SKU,Order Status,Payment Status,Pending / Hold Amount',
        ...onHoldOrders.map((o) =>
          [o.orderId, o.orderDate, o.sku, o.status, o.paymentStatus, o.onHoldAmount].join(',')
        ),
      ];
      downloadCsvFile(lines.join('\n'), `meesho_on_hold_pending_${stamp}.csv`);
    } else if (activeTab === 'ads') {
      const lines = [
        'Date,Campaign Name,Ad Type,Ads Cost,GST,Total Deducted',
        ...filteredAds.map((a) =>
          [a.date, `"${a.campaignName.replace(/"/g, '""')}"`, a.adType, a.amount, a.gstAmount, a.totalDeduction].join(',')
        ),
      ];
      downloadCsvFile(lines.join('\n'), `meesho_ads_charges_${stamp}.csv`);
    } else {
      const lines = [
        'Date,Charge Type,Sub Order Ref,Amount,Description',
        ...filteredPlatform.map((c) =>
          [c.date, `"${c.chargeType.replace(/"/g, '""')}"`, c.orderId || '', c.amount, `"${(c.description || '').replace(/"/g, '""')}"`].join(',')
        ),
      ];
      downloadCsvFile(lines.join('\n'), `meesho_platform_charges_${stamp}.csv`);
    }
  };

  return (
    <div className="space-y-5">
      {!summary.hasPaymentSheetData && (
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            <strong className="text-slate-900">No Payments Excel Sheet uploaded yet.</strong>{' '}
            Delivered and active orders below show their exact discounted order value awaiting settlement. Upload your multi-tab Meesho Payments Excel sheet to reconcile UTR payouts, Ads Cost, and Platform Charges.
          </div>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] hover:bg-[#73174B] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload Payments Excel
          </button>
        </div>
      )}

      {/* Financial Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Order Payouts Settled</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(summary.grossOrderSettlementReceived)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Less {formatINR(summary.returnDeductions)} return fees
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Ads Charges Deducted</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-red-700 mt-1">
            -{formatINR(summary.adsChargesTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {adsCharges.length} campaign deductions
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Platform & Penalty Charges</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-red-700 mt-1">
            {summary.platformChargesTotal >= 0
              ? `-${formatINR(summary.platformChargesTotal)}`
              : `+${formatINR(Math.abs(summary.platformChargesTotal))}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {platformCharges.length} ledger entries
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Net Bank Received</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            {formatINR(summary.netBankReceived)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">After ads, fees & returns</div>
        </div>

        <div className="p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">
            {summary.hasPaymentSheetData ? 'Total On Hold / Pending' : 'Active & Delivered Value'}
          </div>
          <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 mt-1">
            {formatINR(summary.totalPaymentOnHold)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {onHoldOrders.length} orders awaiting payout
          </div>
        </div>
      </section>

      {/* Sub-Tabs, Search & Exports */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Payment ledger sections"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => onTabChange(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}{' '}
                <span className="font-mono text-[11px] text-slate-400 ml-0.5 tabular-nums">
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search payment rows"
                placeholder="Search ID, SKU, campaign..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
              />
            </div>

            <button
              type="button"
              onClick={onExportFullExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Excel Report
            </button>

            <button
              type="button"
              onClick={handleExportTabCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Tab CSV
            </button>
          </div>
        </div>

        {/* Tab 1: Settled Order Payments */}
        {activeTab === 'settled' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Sub Order No</th>
                  <th className="py-3 px-3 whitespace-nowrap">SKU</th>
                  <th className="py-3 px-3 whitespace-nowrap">Payment Date</th>
                  <th className="py-3 px-3 whitespace-nowrap">UTR / Txn ID</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Order Value</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Fees / Return</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Net Settled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {settledOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      No settled order payments found in this filter.
                    </td>
                  </tr>
                ) : (
                  settledOrders.map((o) => (
                    <tr key={`${o.orderId}-settled`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                        {o.orderId}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {o.sku}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {o.paymentDate || o.orderDate}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {o.transactionId || '—'}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-medium whitespace-nowrap ${
                          o.paymentStatus === 'RECEIVED' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {o.paymentStatus === 'RECEIVED' ? 'Credited' : 'Return Deduction'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(o.discountedPrice * o.quantity)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatINR(
                          o.shippingDeduction + o.returnShippingDeduction + o.commissionAndTax
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                          o.settledAmount >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatINR(o.settledAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: On Hold & Pending Settlements */}
        {activeTab === 'on_hold' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Sub Order No</th>
                  <th className="py-3 px-3 whitespace-nowrap">Order Date</th>
                  <th className="py-3 px-3">Product & SKU</th>
                  <th className="py-3 px-3 whitespace-nowrap">Order Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Settlement State</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {onHoldOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No payments currently on hold or pending in this period.
                    </td>
                  </tr>
                ) : (
                  onHoldOrders.map((o) => (
                    <tr key={`${o.orderId}-hold`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                        {o.orderId}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {o.orderDate}
                      </td>
                      <td className="py-2.5 px-3 max-w-[280px]">
                        <div className="font-medium text-slate-900 truncate">{o.productName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{o.sku}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {o.status.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {o.paymentStatus === 'ON_HOLD' ? (
                          <span className="font-medium text-amber-700">
                            Explicit Hold (Payment Sheet)
                          </span>
                        ) : (
                          <span className="text-slate-600">
                            Awaiting Settlement (Orders Sheet)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {formatINR(o.onHoldAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Ads Charges */}
        {activeTab === 'ads' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Deduction Date</th>
                  <th className="py-3 px-3">Campaign Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ad Type</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Ads Spend</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">GST</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total Deducted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No Ads Cost entries found. Upload a Payment sheet containing an Ads Cost tab.
                    </td>
                  </tr>
                ) : (
                  filteredAds.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {a.date}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{a.campaignName}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{a.adType}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(a.amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatINR(a.gstAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-red-700">
                        -{formatINR(a.totalDeduction)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: Platform Charges */}
        {activeTab === 'platform' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Date</th>
                  <th className="py-3 px-3 whitespace-nowrap">Charge / Claim Type</th>
                  <th className="py-3 px-3 whitespace-nowrap">Sub Order Ref</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Impact on Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredPlatform.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No Platform Charges or Recovery entries found in this filter.
                    </td>
                  </tr>
                ) : (
                  filteredPlatform.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {c.date}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {c.chargeType}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {c.orderId || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{c.description || '—'}</td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          c.amount > 0 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {c.amount > 0
                          ? `-${formatINR(c.amount)}`
                          : `+${formatINR(Math.abs(c.amount))}`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
