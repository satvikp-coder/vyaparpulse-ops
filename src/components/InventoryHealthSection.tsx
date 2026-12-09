import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { InventoryHealthSummary, InventoryStatus } from '../types/ops';
import { formatINR } from '../utils/financeCalculations';

export type InventoryFilter = 'all' | 'low-stock' | InventoryStatus;

interface InventoryHealthSectionProps {
  inventoryHealth: InventoryHealthSummary;
  activeFilter: InventoryFilter;
  onFilterChange: (filter: InventoryFilter) => void;
}

export function InventoryHealthSection({
  inventoryHealth,
  activeFilter,
  onFilterChange,
}: InventoryHealthSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventoryHealth.items.filter((sku) => {
      if (activeFilter === 'low-stock' && sku.status === 'Healthy') {
        return false;
      }
      if (
        activeFilter !== 'all' &&
        activeFilter !== 'low-stock' &&
        sku.status !== activeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        sku.skuCode.toLowerCase().includes(q) ||
        sku.name.toLowerCase().includes(q) ||
        sku.category.toLowerCase().includes(q) ||
        sku.warehouseBin.toLowerCase().includes(q)
      );
    });
  }, [inventoryHealth.items, activeFilter, searchQuery]);

  const renderStatusBadge = (status: InventoryStatus) => {
    if (status === 'Critical') {
      return (
        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 border border-rose-200/80 whitespace-nowrap">
          Critical
        </span>
      );
    }
    if (status === 'Reorder') {
      return (
        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200/80 whitespace-nowrap">
          Reorder
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
        Healthy
      </span>
    );
  };

  return (
    <section
      id="inventory"
      aria-labelledby="inventory-heading"
      className="rounded-xl border border-slate-200 bg-white"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-5 border-b border-slate-200/80">
        <div>
          <h2
            id="inventory-heading"
            className="font-display text-lg font-semibold text-slate-900"
          >
            Low-Stock & Fast-Moving Inventory Health
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Stock cover tracked against 30-day dispatch velocity · Prioritize Critical SKUs for immediate PO release
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-slate-500">Stock Valuation</p>
          <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatINR(inventoryHealth.totalInventoryValue)}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between px-6 py-4 border-b border-slate-200/80 bg-slate-50/40">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search SKU code, item name, or category..."
            aria-label="Search inventory SKUs"
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear inventory search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: `All (${inventoryHealth.totalSkus})` },
              {
                id: 'low-stock',
                label: `Low-Stock (${inventoryHealth.lowStockAlertCount})`,
              },
              {
                id: 'Critical',
                label: `Critical (${inventoryHealth.criticalCount})`,
              },
              {
                id: 'Reorder',
                label: `Reorder (${inventoryHealth.reorderCount})`,
              },
              {
                id: 'Healthy',
                label: `Healthy (${inventoryHealth.healthyCount})`,
              },
            ] as Array<{ id: InventoryFilter; label: string }>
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

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-3 pl-6 pr-3 whitespace-nowrap">SKU & Item</th>
              <th className="px-3 py-3 whitespace-nowrap">Category</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">
                Current Stock
              </th>
              <th className="px-3 py-3 text-right whitespace-nowrap">
                Reorder Level
              </th>
              <th className="px-3 py-3 text-right whitespace-nowrap">
                Monthly Velocity
              </th>
              <th className="px-3 py-3 text-right whitespace-nowrap">
                Days of Cover
              </th>
              <th className="px-3 py-3 text-right whitespace-nowrap">
                Suggested PO
              </th>
              <th className="py-3 pl-3 pr-6 whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No SKUs match the active filter
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      onFilterChange('all');
                    }}
                    className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Show All SKUs
                  </button>
                </td>
              </tr>
            ) : (
              filteredItems.map((sku) => (
                <tr
                  key={sku.skuCode}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3.5 pl-6 pr-3">
                    <p className="font-medium text-slate-900 whitespace-nowrap">
                      {sku.name}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {sku.skuCode} · Bin {sku.warehouseBin}
                    </p>
                  </td>
                  <td className="px-3 py-3.5 text-slate-600 whitespace-nowrap">
                    {sku.category}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    <span
                      className={
                        sku.status === 'Critical'
                          ? 'text-rose-700'
                          : sku.status === 'Reorder'
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }
                    >
                      {sku.currentStock}
                    </span>{' '}
                    <span className="font-sans text-xs font-normal text-slate-500">
                      {sku.unit}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {sku.reorderLevel} {sku.unit}
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                    {sku.monthlyVelocity} / mo
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    <span
                      className={
                        sku.daysOfCover <= 10
                          ? 'font-semibold text-rose-700'
                          : sku.daysOfCover <= 20
                            ? 'font-medium text-amber-700'
                            : 'text-slate-600'
                      }
                    >
                      {sku.daysOfCover} days
                    </span>
                  </td>
                  <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {sku.suggestedReorderQty > 0
                      ? `+${sku.suggestedReorderQty} ${sku.unit}`
                      : '—'}
                  </td>
                  <td className="py-3.5 pl-3 pr-6 whitespace-nowrap">
                    {renderStatusBadge(sku.status)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
