import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  IndianRupee,
  PackageX,
  ReceiptIndianRupee,
} from 'lucide-react';
import type { DashboardData } from '../types/ops';
import { formatIndianDate, formatINR } from '../utils/financeCalculations';

export type KpiTarget = 'sales' | 'receivables' | 'inventory' | 'gst';

interface KpiStripProps {
  data: DashboardData;
  activeHighlight: KpiTarget | null;
  onSelectKpi: (target: KpiTarget) => void;
}

export function KpiStrip({
  data,
  activeHighlight,
  onSelectKpi,
}: KpiStripProps) {
  const { kpis, gstSummary } = data;
  const isSalesPositive = kpis.salesMomPercent >= 0;

  return (
    <section
      id="overview"
      aria-label="Executive KPI Summary"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {/* KPI 1: Total Monthly Sales */}
      <button
        type="button"
        onClick={() => onSelectKpi('sales')}
        className={`group text-left rounded-xl border bg-white p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
          activeHighlight === 'sales'
            ? 'border-indigo-500 ring-1 ring-indigo-500/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Total Monthly Sales
          </span>
          <IndianRupee
            className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-colors"
            aria-hidden="true"
          />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {formatINR(kpis.totalMonthlySales)}
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          <span
            className={`inline-flex items-center gap-0.5 font-mono font-medium tabular-nums ${
              isSalesPositive ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {isSalesPositive ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isSalesPositive ? '+' : ''}
            {kpis.salesMomPercent.toFixed(1)}%
          </span>
          <span className="text-slate-500">vs {kpis.previousMonthLabel}</span>
        </div>
      </button>

      {/* KPI 2: Total Pending Receivables */}
      <button
        type="button"
        onClick={() => onSelectKpi('receivables')}
        className={`group text-left rounded-xl border bg-white p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
          activeHighlight === 'receivables'
            ? 'border-indigo-500 ring-1 ring-indigo-500/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Total Pending Receivables
          </span>
          <Clock
            className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-colors"
            aria-hidden="true"
          />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {formatINR(kpis.totalPendingReceivables)}
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-mono font-medium text-rose-700 tabular-nums">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {formatINR(kpis.overdueReceivables)} overdue
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="text-slate-500 tabular-nums">
            {kpis.overdueInvoiceCount} bills
          </span>
        </div>
      </button>

      {/* KPI 3: Low-Stock SKU Alerts */}
      <button
        type="button"
        onClick={() => onSelectKpi('inventory')}
        className={`group text-left rounded-xl border bg-white p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
          activeHighlight === 'inventory'
            ? 'border-indigo-500 ring-1 ring-indigo-500/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Low-Stock SKU Alerts
          </span>
          <PackageX
            className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-colors"
            aria-hidden="true"
          />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {kpis.lowStockSkuAlerts}{' '}
          <span className="font-sans text-sm font-normal text-slate-500">
            SKUs
          </span>
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          <span className="font-medium text-rose-700 tabular-nums">
            {kpis.criticalSkuCount} Critical
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-medium text-amber-700 tabular-nums">
            {kpis.reorderSkuCount} Reorder
          </span>
        </div>
      </button>

      {/* KPI 4: Net GST Payable Estimate */}
      <button
        type="button"
        onClick={() => onSelectKpi('gst')}
        className={`group text-left rounded-xl border bg-white p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
          activeHighlight === 'gst'
            ? 'border-indigo-500 ring-1 ring-indigo-500/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            Net GST Payable Estimate
          </span>
          <ReceiptIndianRupee
            className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 transition-colors"
            aria-hidden="true"
          />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
          {formatINR(kpis.netGstPayable)}
        </p>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
          <span>GSTR-3B due</span>
          <span className="font-mono font-medium text-slate-700 tabular-nums">
            {formatIndianDate(gstSummary.filingDueDate)}
          </span>
        </div>
      </button>
    </section>
  );
}
