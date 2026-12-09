import { CheckCircle2, ShieldCheck, X, XCircle } from 'lucide-react';
import type { DashboardData } from '../types/ops';
import { formatIndianDate } from '../utils/financeCalculations';

interface SystemHealthModalProps {
  isOpen: boolean;
  data: DashboardData;
  onClose: () => void;
}

export function SystemHealthModal({
  isOpen,
  data,
  onClose,
}: SystemHealthModalProps) {
  if (!isOpen) return null;

  const passedCount = data.invariants.filter((i) => i.passed).length;
  const allPassed = passedCount === data.invariants.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-health-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className={`h-5 w-5 ${
                allPassed ? 'text-emerald-600' : 'text-rose-600'
              }`}
              aria-hidden="true"
            />
            <div>
              <h2
                id="system-health-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                System Health & Calculation Invariants
              </h2>
              <p className="text-xs text-slate-500">
                Active dataset diagnostics and accounting reconciliation checks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close system health modal"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Dataset Row Counts & Parser Status */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Receivable Rows</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {data.receivables.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Sales Months</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {data.salesHistory.length}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Inventory SKUs</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {data.inventoryHealth.totalSkus}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-xs text-slate-500">Invariants Passed</p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  allPassed ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {passedCount}/{data.invariants.length}
              </p>
            </div>
          </div>

          {/* Parser Status */}
          <div className="rounded-lg border border-slate-200 p-4 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">Parser Status</span>
              <span className="font-mono text-slate-600">
                Mode: {data.parserStatus.sourceType}
              </span>
            </div>
            <p className="text-slate-600">
              Active Source:{' '}
              <span className="font-medium text-slate-900">
                {data.parserStatus.sourceName}
              </span>
            </p>
            <p className="text-slate-500 font-mono tabular-nums">
              As-of Date: {formatIndianDate(data.company.asOfDate)} · Rows Loaded:{' '}
              {data.parserStatus.rowsImported}
            </p>
            {data.parserStatus.warnings.length > 0 && (
              <div className="pt-2 mt-2 border-t border-slate-100 text-amber-800">
                <p className="font-medium">Parser Warnings:</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {data.parserStatus.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Invariants Checklist */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-2.5">
              Accounting & Calculation Invariants
            </h3>
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 overflow-hidden">
              {data.invariants.map((check) => (
                <div
                  key={check.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 bg-white text-xs"
                >
                  <div className="flex items-start gap-2">
                    {check.passed ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                        aria-hidden="true"
                      />
                    )}
                    <span className="font-medium text-slate-800">
                      {check.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pl-6 sm:pl-0 font-mono text-[11px] tabular-nums shrink-0">
                    <span className="text-slate-500">
                      Actual: <strong className="text-slate-900">{check.actual}</strong>
                    </span>
                    <span
                      className={`font-semibold ${
                        check.passed ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {check.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Close Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
}
