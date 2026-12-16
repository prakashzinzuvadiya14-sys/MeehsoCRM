import React, { useRef, useState } from 'react';
import { Check, Database, Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import type {
  ParsedOrderWorkbook,
  ParsedPaymentWorkbook,
  SavedBatchSummary,
} from '../types/crm';
import {
  buildSampleOrdersWorkbook,
  buildSamplePaymentsWorkbook,
  downloadWorkbookFile,
  parseOrdersFile,
  parsePaymentsFile,
} from '../utils/meeshoParser';
import {
  createAttachedOrdersDataset,
  createSampleMeeshoDataset,
} from '../data/sampleMeeshoData';
import { formatINR } from '../utils/reconciliation';

export type ImportMode = 'merge' | 'replace';

interface UploadWorkspaceViewProps {
  onApplyParsedSheets: (payload: {
    orders?: ParsedOrderWorkbook;
    ordersFileName?: string;
    payments?: ParsedPaymentWorkbook;
    paymentsFileName?: string;
    batchLabel: string;
    saveSnapshot: boolean;
    importMode: ImportMode;
  }) => Promise<string | void>;
  savedBatches: SavedBatchSummary[];
  onDeleteBatch: (batch: SavedBatchSummary) => Promise<void>;
  onLoadAttachedDataset: () => void;
  onLoadMultiTabSample: () => void;
  onClearWorkspace: () => Promise<void>;
  onSyncCurrentToDatabase: () => Promise<string>;
  isSignedIn: boolean;
  isSyncingCloud: boolean;
  currentOrdersCount: number;
  currentPaymentsCount: number;
  currentAdsCount: number;
  currentPlatformCount: number;
}

export const UploadWorkspaceView: React.FC<UploadWorkspaceViewProps> = ({
  onApplyParsedSheets,
  savedBatches,
  onDeleteBatch,
  onLoadAttachedDataset,
  onLoadMultiTabSample,
  onClearWorkspace,
  onSyncCurrentToDatabase,
  isSignedIn,
  isSyncingCloud,
  currentOrdersCount,
  currentPaymentsCount,
  currentAdsCount,
  currentPlatformCount,
}) => {
  const ordersInputRef = useRef<HTMLInputElement>(null);
  const paymentsInputRef = useRef<HTMLInputElement>(null);

  const [ordersFileName, setOrdersFileName] = useState('');
  const [paymentsFileName, setPaymentsFileName] = useState('');
  const [parsedOrders, setParsedOrders] = useState<ParsedOrderWorkbook | null>(null);
  const [parsedPayments, setParsedPayments] = useState<ParsedPaymentWorkbook | null>(null);
  const [batchLabel, setBatchLabel] = useState(
    `Meesho Reconciliation (${new Date().toISOString().slice(0, 10)})`
  );
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [saveSnapshot, setSaveSnapshot] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const handleOrdersFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await parseOrdersFile(file);
      setOrdersFileName(file.name);
      setParsedOrders(result);
      if (result.warnings.length > 0 && result.orders.length === 0) {
        setErrorMsg(result.warnings.join(' '));
      }
    } catch (err) {
      setErrorMsg(
        `Could not read Orders file: ${err instanceof Error ? err.message : 'Invalid spreadsheet'}`
      );
    }
  };

  const handlePaymentsFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await parsePaymentsFile(file);
      setPaymentsFileName(file.name);
      setParsedPayments(result);
      if (
        result.warnings.length > 0 &&
        result.orderPayments.length === 0 &&
        result.adsCharges.length === 0 &&
        result.platformCharges.length === 0
      ) {
        setErrorMsg(result.warnings.join(' '));
      }
    } catch (err) {
      setErrorMsg(
        `Could not read Payments file: ${err instanceof Error ? err.message : 'Invalid spreadsheet'}`
      );
    }
  };

  const handleApply = async () => {
    if (!parsedOrders && !parsedPayments) {
      setErrorMsg('Select at least one Orders or Payments Excel/CSV file before applying.');
      return;
    }
    setIsApplying(true);
    setErrorMsg(null);
    try {
      const msg = await onApplyParsedSheets({
        orders: parsedOrders || undefined,
        ordersFileName: ordersFileName || undefined,
        payments: parsedPayments || undefined,
        paymentsFileName: paymentsFileName || undefined,
        batchLabel: batchLabel.trim() || 'Meesho Upload Batch',
        saveSnapshot,
        importMode,
      });
      setStatusMsg(msg || 'Sheets deduplicated, reconciled, and loaded into your CRM.');
      setParsedOrders(null);
      setParsedPayments(null);
      setOrdersFileName('');
      setPaymentsFileName('');
      if (ordersInputRef.current) ordersInputRef.current.value = '';
      if (paymentsInputRef.current) paymentsInputRef.current.value = '';
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply uploaded sheets.');
    } finally {
      setIsApplying(false);
    }
  };

  const handleManualSync = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const msg = await onSyncCurrentToDatabase();
      setStatusMsg(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save data to database.');
    }
  };

  const handleDownloadAttachedOrdersExcel = () => {
    const attached = createAttachedOrdersDataset();
    const wb = buildSampleOrdersWorkbook(attached.orders);
    downloadWorkbookFile(wb, 'Orders_Oct_2026_Clean_248.xlsx');
  };

  const handleDownloadSamplePayments = () => {
    const sample = createSampleMeeshoDataset();
    const wb = buildSamplePaymentsWorkbook(
      sample.payments,
      sample.adsCharges,
      sample.platformCharges
    );
    downloadWorkbookFile(wb, 'Meesho_Payments_MultiTab_Template.xlsx');
  };

  return (
    <div className="space-y-6">
      {/* Dual Upload Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Upload Meesho Orders & Payments Sheets (.xlsx, .xls, .csv)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Duplicate <span className="font-mono">Sub Order No</span> rows are automatically
              merged and deduplicated so totals are never double-counted. Sign in with Google to
              persist every row to Cloud Firestore.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAttachedOrdersExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Oct Orders.xlsx
            </button>
            <button
              type="button"
              onClick={handleDownloadSamplePayments}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Payments Template.xlsx
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Dropzone 1: Orders Excel/CSV Sheet */}
          <div className="border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  1. Orders CSV / Excel Sheet
                </span>
                <FileSpreadsheet className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Supports standard Meesho exports: Reason for Credit Entry, Sub Order No, Catalog
                ID, Order Date, Customer State, Product Name, SKU, Size, Quantity, Listed Price,
                Discounted Price, Packet Id.
              </p>
            </div>

            <div>
              <input
                ref={ordersInputRef}
                id="orders-sheet-input"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleOrdersFile(e.target.files?.[0])}
                className="sr-only"
              />
              <label
                htmlFor="orders-sheet-input"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {ordersFileName ? 'Replace Orders File' : 'Choose Orders CSV / Excel'}
              </label>

              {parsedOrders && (
                <div className="mt-3 pt-3 border-t border-slate-200 text-xs space-y-1">
                  <div className="font-medium text-emerald-700 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="truncate">{ordersFileName}</span>
                  </div>
                  <div className="text-slate-600 font-mono tabular-nums">
                    {parsedOrders.orders.length} unique orders parsed ·{' '}
                    {parsedOrders.duplicatesSkipped} duplicates skipped
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Dropzone 2: Multi-Tab Payment Excel Sheet */}
          <div className="border border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/60 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  2. Payments Excel Sheet (Multi-Tab)
                </span>
                <FileSpreadsheet className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Automatically detects Order Payments (Sub Order No, SKU, Settlement Amount, On
                Hold), Ads Cost tab, and Platform Charges / Penalties tab.
              </p>
            </div>

            <div>
              <input
                ref={paymentsInputRef}
                id="payments-sheet-input"
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handlePaymentsFile(e.target.files?.[0])}
                className="sr-only"
              />
              <label
                htmlFor="payments-sheet-input"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {paymentsFileName ? 'Replace Payments File' : 'Choose Payments Excel / CSV'}
              </label>

              {parsedPayments && (
                <div className="mt-3 pt-3 border-t border-slate-200 text-xs space-y-1.5">
                  <div className="font-medium text-emerald-700 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="truncate">{paymentsFileName}</span>
                  </div>
                  <div className="space-y-0.5 text-slate-600 font-mono tabular-nums">
                    {parsedPayments.detectedTabs.map((t) => (
                      <div key={t.name} className="flex items-center justify-between gap-2">
                        <span className="truncate">Tab "{t.name}"</span>
                        <span className="text-slate-500 shrink-0">
                          {t.role.replace('_', ' ')} ({t.rowCount})
                        </span>
                      </div>
                    ))}
                    <div className="text-slate-500 pt-0.5">
                      {parsedPayments.duplicatesSkipped} duplicate rows skipped
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Batch Label, Import Mode & Apply Action */}
        <div className="pt-3 border-t border-slate-200 flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 flex-1">
            <div className="flex-1 max-w-sm space-y-1.5">
              <label htmlFor="batch-label" className="block text-xs font-medium text-slate-700">
                Reconciliation Batch Label
              </label>
              <input
                id="batch-label"
                type="text"
                maxLength={120}
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
                placeholder="e.g., October 2026 Orders Reconciliation"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#8B1E5C]/25 focus:border-[#8B1E5C]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Deduplication Mode
              </span>
              <div
                role="group"
                aria-label="Deduplication mode"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  onClick={() => setImportMode('merge')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    importMode === 'merge'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Merge (No Duplicates)
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('replace')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    importMode === 'replace'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Replace Table
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={saveSnapshot}
                onChange={(e) => setSaveSnapshot(e.target.checked)}
                className="rounded border-slate-300 text-[#8B1E5C] focus:ring-[#8B1E5C]"
              />
              <span>Log batch summary</span>
            </label>

            <button
              type="button"
              disabled={isApplying || (!parsedOrders && !parsedPayments)}
              onClick={() => void handleApply()}
              className="px-5 py-2.5 text-xs font-medium text-white bg-[#8B1E5C] rounded-lg hover:bg-[#73174B] disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {isApplying
                ? isSignedIn
                  ? 'Saving to Database...'
                  : 'Reconciling...'
                : isSignedIn
                  ? 'Apply & Save to Database'
                  : 'Apply & Reconcile'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5"
          >
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div
            role="status"
            className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5"
          >
            {statusMsg}
          </div>
        )}
      </section>

      {/* Database & Workspace Quick Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#8B1E5C]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Database Tables & Dataset Presets
            </h3>
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {currentOrdersCount} Orders · {currentPaymentsCount} Order Payments · {currentAdsCount}{' '}
            Ads Deductions · {currentPlatformCount} Platform Charges
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSignedIn && (
            <button
              type="button"
              disabled={isSyncingCloud || currentOrdersCount === 0}
              onClick={() => void handleManualSync()}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              {isSyncingCloud ? 'Saving...' : 'Save All Rows to Database'}
            </button>
          )}
          <button
            type="button"
            onClick={onLoadAttachedDataset}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Load Oct 2026 Sheet (248 Orders)
          </button>
          <button
            type="button"
            onClick={onLoadMultiTabSample}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Load Demo Orders + Payments
          </button>
          <button
            type="button"
            onClick={() => void onClearWorkspace()}
            className="px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap"
          >
            Clear All
          </button>
        </div>
      </section>

      {/* Saved Upload Batch History */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Saved Reconciliation History</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSignedIn
                ? 'Synced with your Cloud Firestore database across sessions.'
                : 'Stored in browser storage. Sign in with Google to save in Cloud Firestore.'}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {savedBatches.length} saved
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-4">Batch Label</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Date Window</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Orders</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Returns / RTO</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">On Hold</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Ads & Fees</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Received</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {savedBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No saved upload batches yet. Upload your Meesho sheets above to log a batch.
                  </td>
                </tr>
              ) : (
                savedBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{b.label}</div>
                      <div className="text-[11px] text-slate-400">
                        {b.source === 'cloud' ? 'Cloud synced' : 'Local'} ·{' '}
                        {b.ordersFileName || b.paymentsFileName || 'Workspace snapshot'}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {b.dateFrom && b.dateTo ? `${b.dateFrom} → ${b.dateTo}` : 'All dates'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                      {b.totalOrders}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700">
                      {b.returnedOrders + b.rtoOrders}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                      {formatINR(b.paymentOnHold)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatINR(b.adsCharges + b.platformCharges)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(b.netBankPayout)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        aria-label={`Delete batch ${b.label}`}
                        onClick={() => void onDeleteBatch(b)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
