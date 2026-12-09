import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Menu,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { EnrichedReceivable, RawOpsDataset, WorkspaceData } from './types/ops';
import {
  createSampleDataset,
  getDashboardData,
  importDataset,
  loadWorkspace,
  logFollowUp,
  resetDataset,
  syncSheets,
  syncTally,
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
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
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
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    loadWorkspace()
      .then((data) => setWorkspace(data))
      .catch((err) => {
        console.error('Failed to load workspace:', err);
        setWorkspace({
          dataset: createSampleDataset(),
          followUps: [],
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const dashboardData = useMemo(
    () => (workspace ? getDashboardData(workspace.dataset, workspace.followUps) : null),
    [workspace]
  );

  const allInvariantsPass = useMemo(
    () => dashboardData?.invariants.every((check) => check.passed) ?? true,
    [dashboardData?.invariants]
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

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  const handleImportSuccess = async (
    content: string,
    fileName: string,
    notice: string
  ) => {
    try {
      const result = await importDataset(content, fileName);
      setWorkspace(result);
      setReceivableFilter('all');
      setImportBanner(notice);
      showToast('Import successful', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed', 'error');
    }
  };

  const handleResetToSample = async () => {
    try {
      const result = await resetDataset();
      setWorkspace(result);
      setReceivableFilter('all');
      setInventoryFilter('all');
      setImportBanner(
        'Restored sample books for Apex Industrial Distributors, Ahmedabad.'
      );
      showToast('Sample data restored', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reset failed', 'error');
    }
  };

  const handleSyncTally = async () => {
    setLoading(true);
    try {
      const result = await syncTally();
      setWorkspace(result);
      showToast('TallyPrime sync completed', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Tally sync failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUpSubmit = async (
    receivable: EnrichedReceivable,
    channel: 'whatsapp' | 'email',
    subject: string,
    body: string
  ) => {
    try {
      await logFollowUp(receivable.id, channel, undefined, subject, body);
      // Refresh follow-ups
      const fresh = await loadWorkspace();
      setWorkspace(fresh);
      setSelectedFollowUp(null);
      showToast(`Follow-up logged via ${channel}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log follow-up', 'error');
    }
  };

  if (loading || !dashboardData) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent mx-auto" />
          <p className="text-slate-600">Loading VyaparPulse Ops…</p>
        </div>
      </div>
    );
  }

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
                onClick={handleSyncTally}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RotateCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Sync Tally</span>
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

          {/* Toast Notifications */}
          {toast && (
            <div
              className={`fixed bottom-4 right-4 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl transition-opacity ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
              role="alert"
            >
              {toast.message}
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
              <button
                type="button"
                onClick={handleSyncTally}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Sync Tally</span>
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
        currentDataset={workspace?.dataset ?? createSampleDataset()}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
        onLoadSampleData={handleResetToSample}
      />

      <FollowUpModal
        receivable={selectedFollowUp}
        companyName={dashboardData.company.name}
        onClose={() => setSelectedFollowUp(null)}
        onSubmit={handleFollowUpSubmit}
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
