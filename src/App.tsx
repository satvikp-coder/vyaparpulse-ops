import { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Menu,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { EnrichedReceivable, RawOpsDataset } from './types/ops';
import {
  createSampleDataset,
  getDashboardData,
} from './services/dataService';
import { formatIndianDate } from './utils/financeCalculations';
import { SidebarNav, type NavSectionId } from './components/SidebarNav';
import { KpiStrip, type KpiTarget } from './components/KpiStrip';
import {
  ReceivablesSection,
  type ReceivableFilter,
} from './components/ReceivablesSection';
import { SalesAndGstSection } from './components/SalesAndGstSection';
import {
  InventoryHealthSection,
  type InventoryFilter,
} from './components/InventoryHealthSection';
import { ImportDataModal } from './components/ImportDataModal';
import { FollowUpModal } from './components/FollowUpModal';
import { CopilotDrawer } from './components/CopilotDrawer';
import { SystemHealthModal } from './components/SystemHealthModal';

export default function App() {
  const [rawDataset, setRawDataset] = useState<RawOpsDataset>(() =>
    createSampleDataset()
  );
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [kpiHighlight, setKpiHighlight] = useState<KpiTarget | null>(null);
  const [receivableFilter, setReceivableFilter] =
    useState<ReceivableFilter>('all');
  const [inventoryFilter, setInventoryFilter] =
    useState<InventoryFilter>('all');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [selectedFollowUp, setSelectedFollowUp] =
    useState<EnrichedReceivable | null>(null);
  const [importBanner, setImportBanner] = useState<string | null>(null);

  const dashboardData = useMemo(
    () => getDashboardData(rawDataset),
    [rawDataset]
  );

  const allInvariantsPass = useMemo(
    () => dashboardData.invariants.every((check) => check.passed),
    [dashboardData.invariants]
  );

  const scrollToElement = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleNavigate = (section: NavSectionId) => {
    setActiveSection(section);
    scrollToElement(section);
  };

  const handleSelectKpi = (target: KpiTarget) => {
    setKpiHighlight(target);
    if (target === 'sales') {
      setActiveSection('sales-gst');
      scrollToElement('sales-gst');
    } else if (target === 'receivables') {
      setActiveSection('receivables');
      setReceivableFilter('overdue');
      scrollToElement('receivables');
    } else if (target === 'inventory') {
      setActiveSection('inventory');
      setInventoryFilter('low-stock');
      scrollToElement('inventory');
    } else if (target === 'gst') {
      setActiveSection('sales-gst');
      scrollToElement('gst-summary');
    }
  };

  const handleImportSuccess = (nextDataset: RawOpsDataset, notice: string) => {
    setRawDataset(nextDataset);
    setReceivableFilter('all');
    setImportBanner(notice);
  };

  const handleResetToSample = () => {
    setRawDataset(createSampleDataset());
    setReceivableFilter('all');
    setInventoryFilter('all');
    setImportBanner(
      'Restored sample books for Apex Industrial Distributors, Ahmedabad.'
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Responsive Sidebar & Mobile Drawer */}
      <SidebarNav
        company={dashboardData.company}
        parserStatus={dashboardData.parserStatus}
        activeSection={activeSection}
        lowStockCount={dashboardData.kpis.lowStockSkuAlerts}
        overdueCount={dashboardData.kpis.overdueInvoiceCount}
        invariantsPassing={allInvariantsPass}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        onOpenImport={() => setImportModalOpen(true)}
        onOpenHealth={() => setHealthModalOpen(true)}
      />

      {/* Main Content Shell */}
      <div className="lg:pl-64 flex min-h-screen flex-col">
        {/* Top Contextual Header */}
        <header className="sticky top-0 z-20 h-16 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
                  {dashboardData.company.name}
                </h1>
                <p className="hidden sm:block text-xs text-slate-500 truncate">
                  {dashboardData.company.city} · {dashboardData.company.financialYear} · Books as of{' '}
                  <span className="font-mono tabular-nums">
                    {formatIndianDate(dashboardData.company.asOfDate)}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <span>Import Data</span>
              </button>

              <button
                type="button"
                onClick={() => setCopilotOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                <span>Ask Your Books</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Import Confirmation Banner */}
          {importBanner && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="text-xs sm:text-sm font-medium">
                  {importBanner}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {dashboardData.parserStatus.sourceType !== 'sample' && (
                  <button
                    type="button"
                    onClick={handleResetToSample}
                    className="inline-flex items-center gap-1 rounded-md bg-white border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100/60 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Sample</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setImportBanner(null)}
                  aria-label="Dismiss import notice"
                  className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Module 1: Executive KPI Strip */}
          <KpiStrip
            data={dashboardData}
            activeHighlight={kpiHighlight}
            onSelectKpi={handleSelectKpi}
          />

          {/* Compact Live Tally XML / Excel CSV Action Strip */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-white px-5 py-3.5">
            <div className="text-xs sm:text-sm text-slate-600">
              <span className="font-semibold text-slate-900">
                Active Books:
              </span>{' '}
              {dashboardData.parserStatus.sourceName}{' '}
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>{' '}
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {dashboardData.receivables.length} pending invoices
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {dashboardData.parserStatus.sourceType !== 'sample' && (
                <button
                  type="button"
                  onClick={handleResetToSample}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load Sample Data</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Drop Tally XML / Excel CSV</span>
              </button>
            </div>
          </div>

          {/* Module 3: Pending Receivables & Party Aging Tracker */}
          <ReceivablesSection
            agingBuckets={dashboardData.agingBuckets}
            receivables={dashboardData.receivables}
            totalPendingReceivables={dashboardData.kpis.totalPendingReceivables}
            activeFilter={receivableFilter}
            onFilterChange={setReceivableFilter}
            onFollowUp={(rec) => setSelectedFollowUp(rec)}
          />

          {/* Module 4A: Sales Trend & GST Liability Breakdown */}
          <SalesAndGstSection
            salesHistory={dashboardData.salesHistory}
            salesMetrics={dashboardData.salesMetrics}
            gstSummary={dashboardData.gstSummary}
            highlightGst={kpiHighlight === 'gst'}
          />

          {/* Module 4B: Low-Stock & Fast-Moving Inventory Health */}
          <InventoryHealthSection
            inventoryHealth={dashboardData.inventoryHealth}
            activeFilter={inventoryFilter}
            onFilterChange={setInventoryFilter}
          />
        </main>

        {/* Clean Enterprise Footer with System Health / Debug Modal Trigger */}
        <footer className="mt-8 border-t border-slate-200 bg-white">
          <div className="mx-auto flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between max-w-[1440px] px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500">
            <p>
              VyaparPulse Ops · Operations & Finance Command Center ·{' '}
              {dashboardData.company.name}, {dashboardData.company.city}
            </p>
            <button
              type="button"
              onClick={() => setHealthModalOpen(true)}
              className="inline-flex items-center gap-1.5 self-start sm:self-auto font-medium text-slate-600 hover:text-indigo-700 transition-colors whitespace-nowrap"
            >
              <ShieldCheck
                className={`h-3.5 w-3.5 ${
                  allInvariantsPass ? 'text-emerald-600' : 'text-rose-600'
                }`}
                aria-hidden="true"
              />
              <span>System Health & Invariants</span>
            </button>
          </div>
        </footer>
      </div>

      {/* Modals & Drawers */}
      <ImportDataModal
        isOpen={importModalOpen}
        currentDataset={rawDataset}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
        onLoadSampleData={handleResetToSample}
      />

      <FollowUpModal
        receivable={selectedFollowUp}
        companyName={dashboardData.company.name}
        onClose={() => setSelectedFollowUp(null)}
      />

      <CopilotDrawer
        isOpen={copilotOpen}
        data={dashboardData}
        onClose={() => setCopilotOpen(false)}
      />

      <SystemHealthModal
        isOpen={healthModalOpen}
        data={dashboardData}
        onClose={() => setHealthModalOpen(false)}
      />
    </div>
  );
}
