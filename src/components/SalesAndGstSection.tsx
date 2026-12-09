import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  GstSummary,
  MonthlySalesPoint,
  SalesTrendMetrics,
} from '../types/ops';
import { formatIndianDate, formatINR } from '../utils/financeCalculations';

interface SalesAndGstSectionProps {
  salesHistory: MonthlySalesPoint[];
  salesMetrics: SalesTrendMetrics;
  gstSummary: GstSummary;
  highlightGst: boolean;
}

export function SalesAndGstSection({
  salesHistory,
  salesMetrics,
  gstSummary,
  highlightGst,
}: SalesAndGstSectionProps) {
  return (
    <section
      id="sales-gst"
      aria-label="Sales Trend and GST Summary"
      className="grid grid-cols-1 gap-6 xl:grid-cols-3 items-stretch"
    >
      {/* Left 2 Columns: 6-Month Sales vs. Collections Chart */}
      <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white flex flex-col">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-5 border-b border-slate-200/80">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Monthly Sales vs. Collections
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Last 6 months billing velocity compared against realized bank receipts
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span
                className="h-2.5 w-2.5 rounded-xs bg-indigo-600"
                aria-hidden="true"
              />
              Sales
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
              <span
                className="h-2.5 w-2.5 rounded-xs bg-emerald-500"
                aria-hidden="true"
              />
              Collections
            </span>
          </div>
        </div>

        <div className="p-6 flex-1 flex flex-col justify-between gap-5">
          <div
            className="h-[270px] w-full"
            aria-label="Monthly sales versus collections chart"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={salesHistory}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="collectionsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E2E8F0"
                />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(value: number) =>
                    formatINR(value, { compact: true })
                  }
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const salesVal = Number(
                      payload.find((p) => p.dataKey === 'sales')?.value ?? 0
                    );
                    const collVal = Number(
                      payload.find((p) => p.dataKey === 'collections')?.value ?? 0
                    );
                    const gap = salesVal - collVal;
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-md text-xs space-y-1.5">
                        <p className="font-semibold text-slate-900">{label}</p>
                        <div className="flex items-center justify-between gap-5 font-mono tabular-nums">
                          <span className="font-sans text-slate-600">Sales</span>
                          <span className="font-semibold text-indigo-700">
                            {formatINR(salesVal)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-5 font-mono tabular-nums">
                          <span className="font-sans text-slate-600">
                            Collections
                          </span>
                          <span className="font-semibold text-emerald-700">
                            {formatINR(collVal)}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-5 font-mono tabular-nums">
                          <span className="font-sans text-slate-500">
                            Net Credit Gap
                          </span>
                          <span className="font-medium text-slate-800">
                            {formatINR(gap)}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="sales"
                  fill="#4F46E5"
                  radius={[5, 5, 0, 0]}
                  barSize={30}
                />
                <Area
                  type="monotone"
                  dataKey="collections"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#collectionsFill)"
                  activeDot={{ r: 5, fill: '#059669', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Bottom Trend Stats Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200/80">
            <div>
              <p className="text-xs text-slate-500">6-Month Total Sales</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatINR(salesMetrics.sixMonthTotalSales)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">6-Month Collections</p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                {formatINR(salesMetrics.sixMonthTotalCollections)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Collection Efficiency</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {salesMetrics.collectionEfficiencyPercent.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Net GST Payable Estimate Breakdown */}
      <div
        id="gst-summary"
        className={`rounded-xl border bg-white flex flex-col justify-between transition-colors ${
          highlightGst
            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
            : 'border-slate-200'
        }`}
      >
        <div>
          <div className="px-6 py-5 border-b border-slate-200/80">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              GST Liability Breakdown
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              GSTR-3B estimate · Effective rate{' '}
              <span className="font-mono font-medium text-slate-700">
                {gstSummary.effectiveGstRatePercent}%
              </span>
            </p>
          </div>

          <div className="px-6 py-5 space-y-3.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Taxable Turnover</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {formatINR(gstSummary.taxableTurnover)}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Output CGST (Intra-State)</span>
                <span className="font-mono text-slate-800 tabular-nums">
                  {formatINR(gstSummary.outputCgst)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Output SGST (Intra-State)</span>
                <span className="font-mono text-slate-800 tabular-nums">
                  {formatINR(gstSummary.outputSgst)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Output IGST (Inter-State)</span>
                <span className="font-mono text-slate-800 tabular-nums">
                  {formatINR(gstSummary.outputIgst)}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-800">
                  Total Output GST
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(gstSummary.totalOutputGst)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-emerald-700">Less: Eligible ITC</span>
                <span className="font-mono font-medium text-emerald-700 tabular-nums">
                  −{formatINR(gstSummary.inputTaxCredit)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Net Payable Footer */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-200/80 rounded-b-xl space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Net Cash GST Payable
            </span>
            <span className="font-mono text-xl font-bold text-indigo-700 tabular-nums">
              {formatINR(gstSummary.netGstPayable)}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Filing due by {formatIndianDate(gstSummary.filingDueDate)}
          </p>
        </div>
      </div>
    </section>
  );
}
