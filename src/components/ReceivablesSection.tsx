import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Clock,
  MessageSquare,
  Search,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AgingBucketKey,
  AgingBucketSummary,
  EnrichedReceivable,
} from '../types/ops';
import { formatIndianDate, formatINR } from '../utils/financeCalculations';

export type ReceivableFilter = 'all' | 'overdue' | AgingBucketKey;

type SortField = 'partyName' | 'dueDate' | 'daysOverdue' | 'amountDue';
type SortDirection = 'asc' | 'desc';

interface ReceivablesSectionProps {
  agingBuckets: AgingBucketSummary[];
  receivables: EnrichedReceivable[];
  totalPendingReceivables: number;
  activeFilter: ReceivableFilter;
  onFilterChange: (filter: ReceivableFilter) => void;
  onFollowUp: (receivable: EnrichedReceivable) => void;
}

const BUCKET_COLORS: Record<AgingBucketKey, string> = {
  '0-30': '#10B981',
  '31-60': '#F59E0B',
  '61-90': '#F97316',
  '90+': '#E11D48',
};

export function ReceivablesSection({
  agingBuckets,
  receivables,
  totalPendingReceivables,
  activeFilter,
  onFilterChange,
  onFollowUp,
}: ReceivablesSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('daysOverdue');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const stackedChartData = useMemo(() => {
    const row: Record<string, string | number> = { name: 'Pending Receivables' };
    for (const bucket of agingBuckets) {
      row[bucket.key] = bucket.amount;
    }
    return [row];
  }, [agingBuckets]);

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = receivables.filter((r) => {
      if (activeFilter === 'overdue' && r.daysOverdue <= 0) return false;
      if (
        activeFilter !== 'all' &&
        activeFilter !== 'overdue' &&
        r.agingBucket !== activeFilter
      ) {
        return false;
      }

      if (!q) return true;
      return (
        r.partyName.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.gstin.toLowerCase().includes(q) ||
        r.invoiceNo.toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'partyName') {
        cmp = a.partyName.localeCompare(b.partyName);
      } else if (sortField === 'dueDate') {
        cmp = a.dueDate.localeCompare(b.dueDate);
      } else if (sortField === 'daysOverdue') {
        cmp = a.daysOverdue - b.daysOverdue;
      } else {
        cmp = a.amountDue - b.amountDue;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return filtered;
  }, [receivables, activeFilter, searchQuery, sortField, sortDirection]);

  const filteredTotal = useMemo(
    () => filteredAndSorted.reduce((sum, r) => sum + r.amountDue, 0),
    [filteredAndSorted]
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'partyName' ? 'asc' : 'desc');
    }
  };

  const renderStatusBadge = (status: EnrichedReceivable['status']) => {
    if (status === 'Critical') {
      return (
        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 border border-rose-200/80 whitespace-nowrap">
          Critical
        </span>
      );
    }
    if (status === 'Overdue') {
      return (
        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200/80 whitespace-nowrap">
          Overdue
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
        Current
      </span>
    );
  };

  return (
    <section
      id="receivables"
      aria-labelledby="receivables-heading"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-5 border-b border-slate-200/80">
        <div>
          <h2
            id="receivables-heading"
            className="font-display text-lg font-semibold text-slate-900"
          >
            Pending Receivables & Party Aging Tracker
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Click any aging bucket to filter overdue ledgers · 1-click WhatsApp/Email reminders in English or Hinglish
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-slate-500">Total Outstanding</p>
          <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatINR(totalPendingReceivables)}
          </p>
        </div>
      </div>

      {/* Stacked Bar Aging Chart + 4-Bucket Summary Grid */}
      <div className="px-6 py-5 border-b border-slate-200/80 space-y-4">
        <div className="h-[74px] w-full" aria-label="Receivables aging distribution chart">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={stackedChartData}
              layout="vertical"
              margin={{ top: 4, right: 4, left: 4, bottom: 4 }}
              barSize={30}
            >
              <XAxis type="number" hide domain={[0, Math.max(1, totalPendingReceivables)]} />
              <YAxis type="category" dataKey="name" hide />
              <Tooltip
                cursor={{ fill: 'transparent' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  return (
                    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-md text-xs space-y-1.5">
                      <p className="font-semibold text-slate-900">
                        Aging Distribution
                      </p>
                      {payload.map((entry) => {
                        const bucketKey = String(entry.dataKey) as AgingBucketKey;
                        const bucket = agingBuckets.find((b) => b.key === bucketKey);
                        return (
                          <div
                            key={bucketKey}
                            className="flex items-center justify-between gap-4 font-mono tabular-nums"
                          >
                            <span className="flex items-center gap-1.5 font-sans text-slate-600">
                              <span
                                className="h-2.5 w-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: BUCKET_COLORS[bucketKey] }}
                              />
                              {bucket?.label ?? bucketKey}
                            </span>
                            <span className="font-medium text-slate-900">
                              {formatINR(Number(entry.value ?? 0))} ({bucket?.percentage ?? 0}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                }}
              />
              {agingBuckets.map((bucket, idx) => (
                <Bar
                  key={bucket.key}
                  dataKey={bucket.key}
                  stackId="aging"
                  fill={BUCKET_COLORS[bucket.key]}
                  radius={
                    idx === 0
                      ? [6, 0, 0, 6]
                      : idx === agingBuckets.length - 1
                        ? [0, 6, 6, 0]
                        : [0, 0, 0, 0]
                  }
                  onClick={() =>
                    onFilterChange(activeFilter === bucket.key ? 'all' : bucket.key)
                  }
                  className="cursor-pointer"
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Clickable Aging Bucket Breakdown Buttons */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {agingBuckets.map((bucket) => {
            const isSelected = activeFilter === bucket.key;
            return (
              <button
                key={bucket.key}
                type="button"
                onClick={() =>
                  onFilterChange(isSelected ? 'all' : bucket.key)
                }
                className={`text-left rounded-lg border px-3.5 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/50'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: BUCKET_COLORS[bucket.key] }}
                      aria-hidden="true"
                    />
                    {bucket.label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {bucket.percentage}%
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatINR(bucket.amount)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {bucket.count} {bucket.count === 1 ? 'invoice' : 'invoices'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between px-6 py-4 border-b border-slate-200/80 bg-slate-50/40">
        {/* Search Input */}
        <div className="relative w-full md:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search party, city, GSTIN, or invoice..."
            aria-label="Search receivables by party, city, GSTIN, or invoice"
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear receivable search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filter Segmented Bar */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: 'All Bills' },
              { id: 'overdue', label: 'Overdue' },
              { id: '0-30', label: '0–30d' },
              { id: '31-60', label: '31–60d' },
              { id: '61-90', label: '61–90d' },
              { id: '90+', label: '90+d' },
            ] as Array<{ id: ReceivableFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Party-Wise Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-3 pl-5 pr-2 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('partyName')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  <span>Party Name</span>
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="px-2 py-3 whitespace-nowrap">City</th>
              <th className="px-2 py-3 whitespace-nowrap">GSTIN</th>
              <th className="px-2 py-3 whitespace-nowrap">Invoice #</th>
              <th className="px-2 py-3 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('dueDate')}
                  className="inline-flex items-center gap-1 hover:text-slate-900"
                >
                  <span>Due Date</span>
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="px-2 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('daysOverdue')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900"
                >
                  <span>Overdue</span>
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="px-2 py-3 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => handleSort('amountDue')}
                  className="inline-flex items-center justify-end gap-1 hover:text-slate-900"
                >
                  <span>Amount Due</span>
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th className="px-2 py-3 whitespace-nowrap">Status</th>
              <th className="px-2 py-3 whitespace-nowrap">Last Followed Up</th>
              <th className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No matching receivable records found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try adjusting your search query or clearing the active aging bucket filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onFilterChange('all');
                    }}
                    className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Clear Filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row) => (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 pl-5 pr-2 font-medium text-slate-900 whitespace-nowrap">
                    {row.partyName}
                  </td>
                  <td className="px-2 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {row.city}
                  </td>
                  <td className="px-2 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {row.gstin}
                  </td>
                  <td className="px-2 py-3 font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                    {row.invoiceNo}
                  </td>
                  <td className="px-2 py-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {formatIndianDate(row.dueDate)}
                  </td>
                  <td className="px-2 py-3 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap">
                    <span
                      className={
                        row.daysOverdue > 60
                          ? 'text-rose-700'
                          : row.daysOverdue > 0
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }
                    >
                      {row.daysOverdue > 0 ? `${row.daysOverdue}d` : 'On time'}
                    </span>
                  </td>
                  <td className="px-2 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatINR(row.amountDue)}
                  </td>
                  <td className="px-2 py-3 whitespace-nowrap">
                    {renderStatusBadge(row.status)}
                  </td>
                  <td className="px-2 py-3 whitespace-nowrap">
                    {row.lastFollowUp ? (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 border border-slate-200/80 whitespace-nowrap"
                        title={
                          `${row.lastFollowUp.channel} · ${row.lastFollowUp.note ?? 'No note'}`
                        }
                      >
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        <span className="font-mono tabular-nums">
                          {formatIndianDate(row.lastFollowUp.sentAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {row.lastFollowUp.channel === 'whatsapp' ? '💬' : '📧'}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onFollowUp(row)}
                      aria-label={`Follow up with ${row.partyName}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Follow Up</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Table Footer Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 bg-slate-50/70 border-t border-slate-200/80 text-xs text-slate-500 rounded-b-xl">
        <span className="tabular-nums">
          Showing <strong className="text-slate-800">{filteredAndSorted.length}</strong> of{' '}
          <strong className="text-slate-800">{receivables.length}</strong> pending invoices
        </span>
        <span className="font-mono tabular-nums">
          Filtered Total:{' '}
          <strong className="text-slate-900">{formatINR(filteredTotal)}</strong>
        </span>
      </div>
    </section>
  );
}
