import {
  Activity,
  BarChart3,
  Building2,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  ReceiptIndianRupee,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CompanyProfile, ParserStatus } from '../types/ops';

export type NavSectionId =
  | 'overview'
  | 'receivables'
  | 'sales-gst'
  | 'inventory';

interface SidebarNavProps {
  company: CompanyProfile;
  parserStatus: ParserStatus;
  activeSection: NavSectionId;
  lowStockCount: number;
  overdueCount: number;
  invariantsPassing: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (section: NavSectionId) => void;
  onOpenImport: () => void;
  onOpenHealth: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
  { id: 'receivables', label: 'Receivables & Aging', icon: Clock },
  { id: 'sales-gst', label: 'Sales & GST Summary', icon: BarChart3 },
  { id: 'inventory', label: 'Inventory Health', icon: Package },
];

export function SidebarNav({
  company,
  parserStatus,
  activeSection,
  lowStockCount,
  overdueCount,
  invariantsPassing,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenImport,
  onOpenHealth,
}: SidebarNavProps) {
  const handleNavClick = (id: NavSectionId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand Wordmark */}
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Activity className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
            VyaparPulse Ops
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Company Context */}
      <div className="px-4 py-4 border-b border-slate-200/80">
        <div className="flex items-start gap-2.5">
          <Building2
            className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {company.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 truncate">
              {company.city}, {company.state} · {company.financialYear}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
              GSTIN {company.gstin}
            </p>
          </div>
        </div>
      </div>

      {/* Primary Section Links */}
      <nav aria-label="Dashboard sections" className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const countHint =
            item.id === 'receivables' && overdueCount > 0
              ? `${overdueCount}`
              : item.id === 'inventory' && lowStockCount > 0
                ? `${lowStockCount}`
                : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-indigo-600' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {countHint && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-indigo-700 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {countHint}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200/80">
          <button
            type="button"
            onClick={() => {
              onOpenImport();
              onCloseMobile();
            }}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span>Import Tally / CSV</span>
          </button>
        </div>
      </nav>

      {/* Bottom Data Source & System Health Trigger */}
      <div className="p-4 border-t border-slate-200/80 space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ReceiptIndianRupee className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate" title={parserStatus.sourceName}>
            Source: {parserStatus.sourceType === 'sample' ? 'Sample Books' : parserStatus.sourceName}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenHealth();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck
              className={`h-3.5 w-3.5 shrink-0 ${
                invariantsPassing ? 'text-emerald-600' : 'text-rose-600'
              }`}
              aria-hidden="true"
            />
            <span>System Health</span>
          </span>
          <span
            className={`font-mono text-[11px] ${
              invariantsPassing ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {invariantsPassing ? 'Checks OK' : 'Review'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
