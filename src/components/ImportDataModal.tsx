import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { RawOpsDataset } from '../types/ops';
import {
  getSampleCsvTemplate,
  getSampleTallyXmlTemplate,
  importCsvOrXml,
} from '../services/dataService';
import { formatINR } from '../utils/financeCalculations';

interface ImportDataModalProps {
  isOpen: boolean;
  currentDataset: RawOpsDataset;
  onClose: () => void;
  onImportSuccess: (dataset: RawOpsDataset, notice: string) => void;
  onLoadSampleData: () => void;
}

export function ImportDataModal({
  isOpen,
  currentDataset,
  onClose,
  onImportSuccess,
  onLoadSampleData,
}: ImportDataModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lastSuccessSummary, setLastSuccessSummary] = useState<string | null>(
    null
  );

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    setErrors([]);
    setWarnings([]);
    setLastSuccessSummary(null);

    try {
      const content = await file.text();
      const result = importCsvOrXml(content, file.name, currentDataset);

      if (!result.success || !result.dataset || !result.summary) {
        setErrors(
          result.errors.length > 0
            ? result.errors
            : ['Unable to parse file. Please verify the CSV or Tally XML format.']
        );
        setWarnings(result.warnings);
        return;
      }

      const typeLabel =
        result.summary.sourceType === 'tally-xml' ? 'Tally XML' : 'CSV';
      const summaryMsg = `Imported ${result.summary.rowsParsed} invoices (${formatINR(result.summary.totalReceivablesAmount)}) from ${file.name} (${typeLabel}).`;
      setWarnings(result.warnings);
      setLastSuccessSummary(summaryMsg);
      onImportSuccess(result.dataset, summaryMsg);
    } catch {
      setErrors([
        `Failed to read "${file.name}". Please ensure it is a readable UTF-8 .csv or .xml file.`,
      ]);
    }
  };

  const handleFileInputChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleQuickTestLoad = (format: 'csv' | 'xml') => {
    setErrors([]);
    setWarnings([]);
    const content =
      format === 'csv' ? getSampleCsvTemplate() : getSampleTallyXmlTemplate();
    const fileName =
      format === 'csv'
        ? 'gujarat_distributor_receivables.csv'
        : 'tallyprime_sales_vouchers.xml';

    const result = importCsvOrXml(content, fileName, currentDataset);
    if (result.success && result.dataset && result.summary) {
      const summaryMsg = `Loaded ${result.summary.rowsParsed} invoices (${formatINR(result.summary.totalReceivablesAmount)}) via live ${format === 'csv' ? 'CSV' : 'Tally XML'} parser.`;
      setLastSuccessSummary(summaryMsg);
      onImportSuccess(result.dataset, summaryMsg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2
              id="import-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Import Tally XML or Excel CSV
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Parsed 100% locally in your browser. All KPIs, aging buckets, GST estimates, and Copilot context update instantly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border-2 border-dashed p-7 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/50'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-white border border-slate-200 text-indigo-600">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drag and drop a Tally <span className="font-mono">.xml</span> or Excel <span className="font-mono">.csv</span> export here
            </p>
            <p className="mt-1 text-xs text-slate-500">
              CSV columns: Party Name, City, GSTIN, Invoice No, Due Date, Amount Due · TallyPrime Vouchers XML supported
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xml,text/csv,application/xml,text/xml"
                onChange={handleFileInputChange}
                className="hidden"
                id="tally-csv-file-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Browse File</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrors([]);
                  setWarnings([]);
                  onLoadSampleData();
                  setLastSuccessSummary(
                    'Loaded full sample dataset for Apex Industrial Distributors, Ahmedabad (12 invoices, 10 SKUs).'
                  );
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Load Sample Indian Distributor Data</span>
              </button>
            </div>
          </div>

          {/* Validation Errors */}
          {errors.length > 0 && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-rose-900">
                    Validation failed — existing data was kept intact
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-rose-800">
                    {errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Success Notice */}
          {lastSuccessSummary && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium">{lastSuccessSummary}</p>
                  {warnings.length > 0 && (
                    <ul className="mt-1.5 list-disc pl-4 text-xs text-amber-800 space-y-0.5">
                      {warnings.slice(0, 3).map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live Demo Test Files & Templates */}
          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-700">
              Quick Demo & Export Templates
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Test the live parser directly or download formatted templates to inspect the expected schema.
            </p>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 truncate">
                      Excel Receivables CSV
                    </p>
                    <p className="text-[11px] text-slate-500">5 Gujarat/MH bills</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleQuickTestLoad('csv')}
                    aria-label="Parse sample Excel CSV"
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 transition-colors whitespace-nowrap"
                  >
                    Parse CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        getSampleCsvTemplate(),
                        'vyaparpulse_sample_receivables.csv',
                        'text/csv'
                      )
                    }
                    aria-label="Download sample CSV template"
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCode2 className="h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 truncate">
                      TallyPrime Sales XML
                    </p>
                    <p className="text-[11px] text-slate-500">4 Vouchers Envelope</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleQuickTestLoad('xml')}
                    aria-label="Parse sample Tally XML"
                    className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-200 transition-colors whitespace-nowrap"
                  >
                    Parse XML
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        getSampleTallyXmlTemplate(),
                        'vyaparpulse_tally_export.xml',
                        'application/xml'
                      )
                    }
                    aria-label="Download sample Tally XML template"
                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
