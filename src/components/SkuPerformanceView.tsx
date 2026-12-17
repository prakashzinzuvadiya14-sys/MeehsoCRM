import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, ImagePlus, Search, SlidersHorizontal } from 'lucide-react';
import type { SkuImageConfig, SkuPerformance } from '../types/crm';
import { formatINR } from '../utils/reconciliation';
import { buildResponsiveImageVars } from '../utils/skuImage';
import { SkuImageModal } from './SkuImageModal';

interface SkuPerformanceViewProps {
  skus: SkuPerformance[];
  hasPaymentSheetData: boolean;
  skuMedia: Record<string, SkuImageConfig>;
  onUpdateSkuCost: (sku: string, productName: string, unitCost: number) => void;
  onSaveSkuMedia: (config: SkuImageConfig) => Promise<void> | void;
  onRemoveSkuMedia: (sku: string) => Promise<void> | void;
  onExportCsv: (filtered: SkuPerformance[]) => void;
  onExportExcel: (filtered: SkuPerformance[]) => void;
}

type SkuSort = 'orders_desc' | 'sales_desc' | 'profit_desc' | 'return_desc' | 'sku_asc';

export const SkuPerformanceView: React.FC<SkuPerformanceViewProps> = ({
  skus,
  hasPaymentSheetData,
  skuMedia,
  onUpdateSkuCost,
  onSaveSkuMedia,
  onRemoveSkuMedia,
  onExportCsv,
  onExportExcel,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SkuSort>('orders_desc');
  const [draftCosts, setDraftCosts] = useState<Record<string, string>>({});
  const [editingSku, setEditingSku] = useState<{ sku: string; productName: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? skus.filter(
          (s) =>
            s.sku.toLowerCase().includes(q) ||
            s.productName.toLowerCase().includes(q) ||
            (s.catalogId || '').toLowerCase().includes(q)
        )
      : skus;

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'sales_desc':
          return b.grossSales - a.grossSales;
        case 'profit_desc':
          return b.netProfit - a.netProfit;
        case 'return_desc':
          return b.returnRatePercent - a.returnRatePercent;
        case 'sku_asc':
          return a.sku.localeCompare(b.sku);
        case 'orders_desc':
        default:
          return b.totalOrders - a.totalOrders;
      }
    });
  }, [skus, search, sortBy]);

  const commitCost = (sku: string, productName: string, rawVal: string) => {
    const num = Number(rawVal);
    if (!Number.isNaN(num) && num >= 0) {
      onUpdateSkuCost(sku, productName, Math.round(num * 100) / 100);
    }
    setDraftCosts((prev) => {
      const next = { ...prev };
      delete next[sku];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">SKU Reconciliation &amp; Profit</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unique SKU breakdown across {skus.length} SKUs. Upload product photos with per-screen
              sizes and enter unit procurement costs to compute net profit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onExportExcel(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Export Excel
            </button>
            <button
              type="button"
              onClick={() => onExportCsv(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search SKUs"
              placeholder="Filter by SKU, Catalog ID, or product name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25 focus:border-[#8B1E5C]"
            />
          </div>

          <select
            aria-label="Sort SKUs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SkuSort)}
            className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25"
          >
            <option value="orders_desc">Sort: Most Orders</option>
            <option value="sales_desc">Sort: Highest Order Value</option>
            <option value="profit_desc">Sort: Highest Net Profit</option>
            <option value="return_desc">Sort: Highest Return %</option>
            <option value="sku_asc">Sort: SKU (A-Z)</option>
          </select>
        </div>
      </section>

      {/* Desktop / Tablet SKU Table */}
      <section className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Product Image</th>
                <th className="py-3 px-4">SKU &amp; Product</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Orders</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Delivered</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Ship / RTS</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">RTO / Ret</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Return %</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Discounted Val.</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">
                  {hasPaymentSheetData ? 'Received' : 'Delivered Val.'}
                </th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Unit Cost (₹)</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-slate-500">
                    No SKU records available in the selected filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const inputVal =
                    draftCosts[item.sku] !== undefined
                      ? draftCosts[item.sku]
                      : String(item.unitCost);
                  const media = skuMedia[item.sku];

                  return (
                    <tr key={item.sku} className="hover:bg-slate-50/70 align-middle">
                      <td className="py-3 px-4">
                        {media?.imageDataUrl ? (
                          <div className="inline-flex flex-col items-start gap-1.5">
                            <button
                              type="button"
                              aria-label={`Edit image and size for ${item.sku}`}
                              onClick={() =>
                                setEditingSku({ sku: item.sku, productName: item.productName })
                              }
                              style={buildResponsiveImageVars(media) as React.CSSProperties}
                              className="w-[var(--sku-w-sm)] h-[var(--sku-h-sm)] md:w-[var(--sku-w-md)] md:h-[var(--sku-h-md)] lg:w-[var(--sku-w-lg)] lg:h-[var(--sku-h-lg)] max-w-[360px] rounded-lg border border-slate-200 bg-slate-50 overflow-hidden hover:border-[#8B1E5C] transition-colors shrink-0 block"
                            >
                              <img
                                src={media.imageDataUrl}
                                alt={item.productName || item.sku}
                                referrerPolicy="no-referrer"
                                className={`w-full h-full ${
                                  media.objectFit === 'contain' ? 'object-contain' : 'object-cover'
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              aria-label={`Adjust image size for ${item.sku}`}
                              onClick={() =>
                                setEditingSku({ sku: item.sku, productName: item.productName })
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#8B1E5C] whitespace-nowrap"
                            >
                              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                              <span className="font-mono tabular-nums lg:hidden">
                                {media.tablet.width}×{media.tablet.height}
                              </span>
                              <span className="hidden lg:inline font-mono tabular-nums">
                                {media.desktop.width}×{media.desktop.height}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Upload image for ${item.sku}`}
                            onClick={() =>
                              setEditingSku({ sku: item.sku, productName: item.productName })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-dashed border-slate-300 hover:border-[#8B1E5C] hover:text-[#8B1E5C] rounded-lg transition-colors whitespace-nowrap"
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Upload</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        <div className="font-mono font-medium text-slate-900">
                          {item.sku}
                          {item.catalogId && (
                            <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                              ({item.catalogId})
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[11px] text-slate-500 truncate mt-0.5"
                          title={item.productName}
                        >
                          {item.productName}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                        {item.totalOrders}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {item.delivered}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-700">
                        {item.inTransitOrRts}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-700">
                        {item.rto} / {item.customerReturn}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          item.returnRatePercent >= 20
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.returnRatePercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatINR(item.grossSales)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {formatINR(
                          hasPaymentSheetData ? item.paymentReceived : item.deliveredSales
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          aria-label={`Unit cost for ${item.sku}`}
                          value={inputVal}
                          onChange={(e) =>
                            setDraftCosts((prev) => ({ ...prev, [item.sku]: e.target.value }))
                          }
                          onBlur={() => commitCost(item.sku, item.productName, inputVal)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.currentTarget as HTMLInputElement).blur();
                            }
                          }}
                          className="w-20 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-200 rounded bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25 focus:border-[#8B1E5C]"
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          className={`font-semibold ${
                            item.netProfit >= 0 ? 'text-slate-900' : 'text-red-700'
                          }`}
                        >
                          {formatINR(item.netProfit)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.marginPercent.toFixed(1)}% margin
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mobile SKU Cards (<768px) */}
      <section className="md:hidden space-y-2.5">
        {filtered.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
            No SKU records available in the selected filter.
          </div>
        ) : (
          filtered.map((item) => {
            const inputVal =
              draftCosts[item.sku] !== undefined ? draftCosts[item.sku] : String(item.unitCost);
            const media = skuMedia[item.sku];

            return (
              <div
                key={item.sku}
                className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-slate-900">{item.sku}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-1">{item.productName}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="font-semibold text-slate-900">{item.totalOrders} orders</div>
                    <div className="text-[11px] text-emerald-700">{item.delivered} delivered</div>
                  </div>
                </div>

                {/* Mobile Product Image & Screen-Size Adjuster */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                  {media?.imageDataUrl ? (
                    <div
                      style={buildResponsiveImageVars(media) as React.CSSProperties}
                      className="w-[var(--sku-w-sm)] h-[var(--sku-h-sm)] max-w-full rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shrink-0"
                    >
                      <img
                        src={media.imageDataUrl}
                        alt={item.productName || item.sku}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full ${
                          media.objectFit === 'contain' ? 'object-contain' : 'object-cover'
                        }`}
                      />
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">No product image</span>
                  )}

                  <button
                    type="button"
                    aria-label={
                      media?.imageDataUrl
                        ? `Edit image and size for ${item.sku}`
                        : `Upload image for ${item.sku}`
                    }
                    onClick={() =>
                      setEditingSku({ sku: item.sku, productName: item.productName })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:border-[#8B1E5C] hover:text-[#8B1E5C] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {media?.imageDataUrl ? (
                      <>
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          Image ({media.mobile.width}×{media.mobile.height})
                        </span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Upload Image</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 font-mono tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">Order Val.</div>
                    <div className="font-medium text-slate-900">{formatINR(item.grossSales)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-sans">RTO / Ret</div>
                    <div className="text-rose-700">
                      {item.rto + item.customerReturn} ({item.returnRatePercent.toFixed(0)}%)
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400 font-sans">Net Profit</div>
                    <div className="font-semibold text-emerald-700">{formatINR(item.netProfit)}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-slate-600">Unit Cost (₹)</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    aria-label={`Unit cost for ${item.sku}`}
                    value={inputVal}
                    onChange={(e) =>
                      setDraftCosts((prev) => ({ ...prev, [item.sku]: e.target.value }))
                    }
                    onBlur={() => commitCost(item.sku, item.productName, inputVal)}
                    className="w-24 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-200 rounded bg-white text-slate-900"
                  />
                </div>
              </div>
            );
          })
        )}
      </section>

      {editingSku && (
        <SkuImageModal
          sku={editingSku.sku}
          productName={editingSku.productName}
          initialConfig={skuMedia[editingSku.sku]}
          onClose={() => setEditingSku(null)}
          onSave={onSaveSkuMedia}
          onRemove={onRemoveSkuMedia}
        />
      )}
    </div>
  );
};
