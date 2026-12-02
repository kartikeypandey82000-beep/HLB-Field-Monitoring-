import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  ImageDown,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { EbEntryList } from './components/EbEntryList';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportPreviewSheet } from './components/ReportPreviewSheet';
import { SignatureVerifierModal } from './components/SignatureVerifierModal';
import { SupervisorHeaderCard } from './components/SupervisorHeaderCard';
import { getOrCreateSigningIdentity, loadStoredIdentity } from './crypto/pdfSigner';
import {
  DEFAULT_COLUMNS,
  DEFAULT_EB_ENTRIES,
  getIsoDateFromDate,
  loadEbEntries,
  loadSupervisorInfo,
  loadTableColumns,
  saveEbEntries,
  saveSupervisorInfo,
  saveTableColumns,
} from './data/defaultEntries';
import { generateFullHdReportImage } from './pdf/generateReportImage';
import { generateSignedReportPdf } from './pdf/generateReportPdf';
import {
  EbEntry,
  HlbStatus,
  SignedPdfMetadata,
  StoredSigningIdentity,
  SupervisorInfo,
  TableColumn,
} from './types/census';

type ActiveTab = 'entries' | 'preview';

export default function App() {
  const [supervisor, setSupervisor] = useState<SupervisorInfo>(() => loadSupervisorInfo());
  const [columns, setColumns] = useState<TableColumn[]>(() => loadTableColumns());
  const [entries, setEntries] = useState<EbEntry[]>(() => loadEbEntries());
  const [activeTab, setActiveTab] = useState<ActiveTab>('entries');
  const [previewTimestamp, setPreviewTimestamp] = useState<Date>(() => new Date());

  const [identity, setIdentity] = useState<StoredSigningIdentity | null>(() =>
    loadStoredIdentity()
  );
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [lastGeneratedPdfBytes, setLastGeneratedPdfBytes] = useState<Uint8Array | null>(null);
  const [lastExportMeta, setLastExportMeta] = useState<SignedPdfMetadata | null>(null);
  const [imageDownloadedNotice, setImageDownloadedNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isVerifierOpen, setIsVerifierOpen] = useState(false);

  // Persist supervisor details, columns, and entries automatically
  useEffect(() => {
    saveSupervisorInfo(supervisor);
  }, [supervisor]);

  useEffect(() => {
    saveTableColumns(columns);
  }, [columns]);

  useEffect(() => {
    saveEbEntries(entries);
  }, [entries]);

  // Ensure an X.509 signing identity is ready in the background
  useEffect(() => {
    let cancelled = false;
    getOrCreateSigningIdentity(supervisor)
      .then((id) => {
        if (!cancelled) setIdentity(id);
      })
      .catch(() => {
        // Will retry on export if needed
      });
    return () => {
      cancelled = true;
    };
  }, [supervisor.name, supervisor.id]);

  // Always stamp current date on browser Ctrl+P / native print
  useEffect(() => {
    const onBeforePrint = () => {
      const now = new Date();
      const todayIso = getIsoDateFromDate(now);
      setPreviewTimestamp(now);
      setSupervisor((prev) =>
        prev.date === todayIso ? prev : { ...prev, date: todayIso }
      );
    };
    window.addEventListener('beforeprint', onBeforePrint);
    return () => window.removeEventListener('beforeprint', onBeforePrint);
  }, []);

  const handleUpdateEntry = (
    rowId: string,
    patch: Partial<
      Pick<
        EbEntry,
        | 'ebNo'
        | 'village'
        | 'enumeratorName'
        | 'mobile'
        | 'synced'
        | 'syncedBySupervisor'
        | 'hlbStatus'
        | 'customValues'
      >
    >
  ) => {
    setEntries((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const updated = { ...row, ...patch };
        if (patch.synced !== undefined || patch.syncedBySupervisor !== undefined) {
          const vals = [
            updated.synced.trim(),
            (updated.syncedBySupervisor ?? '').trim(),
          ].filter(Boolean);
          const numericVals = vals
            .filter((v) => /^\d+$/.test(v))
            .map((v) => Number.parseInt(v, 10));

          if (numericVals.some((n) => n >= 1)) {
            if (row.hlbStatus !== HlbStatus.COMPLETED) {
              updated.hlbStatus = HlbStatus.IN_PROGRESS;
            }
          } else if (numericVals.some((n) => n === 0)) {
            updated.hlbStatus = HlbStatus.NOT_STARTED;
          } else if (row.hlbStatus === HlbStatus.NOT_STARTED) {
            updated.hlbStatus = HlbStatus.NONE;
          }
        }
        return updated;
      })
    );
  };

  const handleAddEntry = (newEntry: {
    ebNo: string;
    village: string;
    enumeratorName: string;
    mobile?: string;
  }) => {
    setEntries((prev) => {
      const next: EbEntry = {
        id: `eb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sno: prev.length + 1,
        ebNo: newEntry.ebNo,
        village: newEntry.village,
        enumeratorName: newEntry.enumeratorName,
        mobile: (newEntry.mobile ?? '').trim(),
        synced: '',
        syncedBySupervisor: '',
        hlbStatus: HlbStatus.NONE,
        customValues: {},
      };
      return [...prev, next];
    });
  };

  const handleDeleteEntry = (rowId: string) => {
    setEntries((prev) =>
      prev
        .filter((row) => row.id !== rowId)
        .map((row, idx) => ({ ...row, sno: idx + 1 }))
    );
  };

  const handleMoveEntry = (rowId: string, direction: 'up' | 'down') => {
    setEntries((prev) => {
      const idx = prev.findIndex((r) => r.id === rowId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next.map((row, index) => ({ ...row, sno: index + 1 }));
    });
  };

  const handleRestoreDefaultEntries = () => {
    setEntries(DEFAULT_EB_ENTRIES.map((item) => ({ ...item, customValues: {} })));
  };

  const handleAddColumn = (label: string) => {
    const colId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setColumns((prev) => [...prev, { id: colId, label, kind: 'custom' }]);
  };

  const handleMoveColumn = (columnId: string, direction: 'up' | 'down') => {
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.id === columnId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleDeleteColumn = (columnId: string) => {
    setColumns((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((c) => c.id !== columnId);
    });
  };

  const handleRestoreDefaultColumns = () => {
    setColumns(DEFAULT_COLUMNS.map((c) => ({ ...c })));
  };

  const handleResetDailyFields = () => {
    setEntries((prev) =>
      prev.map((row) => ({
        ...row,
        synced: '',
        syncedBySupervisor: '',
        hlbStatus: HlbStatus.NONE,
      }))
    );
  };

  const syncTodayAndTimestamp = () => {
    const now = new Date();
    const todayIso = getIsoDateFromDate(now);
    setPreviewTimestamp(now);
    setSupervisor((prev) =>
      prev.date === todayIso ? prev : { ...prev, date: todayIso }
    );
    return { now, todayIso, currentSupervisor: { ...supervisor, date: todayIso } };
  };

  const handleSwitchTab = (tab: ActiveTab) => {
    if (tab === 'preview') {
      syncTodayAndTimestamp();
    }
    setActiveTab(tab);
  };

  const handlePrintReport = () => {
    syncTodayAndTimestamp();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setExportError(null);
    setImageDownloadedNotice(null);
    const { now, todayIso, currentSupervisor } = syncTodayAndTimestamp();

    try {
      const { pdfBytes, metadata } = await generateSignedReportPdf(
        currentSupervisor,
        entries,
        columns,
        now
      );
      setLastGeneratedPdfBytes(pdfBytes);
      setLastExportMeta(metadata);

      const updatedIdentity = loadStoredIdentity();
      if (updatedIdentity) setIdentity(updatedIdentity);

      const safeSupId = (currentSupervisor.id.trim() || 'Report').replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );
      const fileName = `HLB_Census_Report_${safeSupId}_${todayIso}.pdf`;

      const arrayBuffer = pdfBytes.buffer.slice(
        pdfBytes.byteOffset,
        pdfBytes.byteOffset + pdfBytes.byteLength
      ) as ArrayBuffer;
      const blob = new Blob([arrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to generate signed PDF report.'
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadFullHdImage = async () => {
    setIsGeneratingImage(true);
    setExportError(null);
    setLastExportMeta(null);
    const { now, todayIso, currentSupervisor } = syncTodayAndTimestamp();

    try {
      const blob = await generateFullHdReportImage(
        currentSupervisor,
        entries,
        columns,
        now
      );
      const updatedIdentity = loadStoredIdentity();
      if (updatedIdentity) setIdentity(updatedIdentity);

      const safeSupId = (currentSupervisor.id.trim() || 'Report').replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );
      const fileName = `HLB_Census_Report_${safeSupId}_${todayIso}_FullHD.png`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setImageDownloadedNotice(`Full HD Report Image downloaded (${fileName})`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to generate Full HD report image.'
      );
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleRegenerateKeypair = async () => {
    const newId = await getOrCreateSigningIdentity(supervisor, true);
    setIdentity(newId);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar (3-zone contract, hidden on print) */}
      <header className="no-print bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Title */}
          <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Census Progress Report
          </span>

          {/* Zone 2: Single-line Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Primary workspace"
          >
            <button
              type="button"
              onClick={() => handleSwitchTab('entries')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'entries'
                  ? 'border-[#0F3D6E] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Fill Entries
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('preview')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'preview'
                  ? 'border-[#0F3D6E] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Report Preview
            </button>
            <button
              type="button"
              onClick={handlePrintReport}
              className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Print Report
            </button>
            <button
              type="button"
              onClick={() => setIsVerifierOpen(true)}
              className="py-1 border-b-2 border-transparent hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Verify Signature
            </button>
          </nav>

          {/* Zone 3: Install as App + Primary CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className="hidden sm:inline-flex items-center gap-2 px-4 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isGeneratingPdf ? 'Signing PDF...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Segmented Switcher (hidden on md+ and on print) */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-4 py-2">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => handleSwitchTab('entries')}
            className={`flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'entries'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Entries
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('preview')}
            className={`flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeTab === 'preview'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Report
          </button>
          <button
            type="button"
            onClick={() => setIsVerifierOpen(true)}
            className="flex items-center justify-center gap-1.5 min-h-[40px] text-xs font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            Verify
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {/* Export Success / Error Notice */}
        {exportError && (
          <div
            role="alert"
            className="no-print p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-900 flex items-center justify-between gap-3"
          >
            <span>{exportError}</span>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="text-xs font-semibold underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {lastExportMeta && !exportError && (
          <div className="no-print p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Signed PDF downloaded ({lastExportMeta.documentId}) · Timestamp:{' '}
                <span className="font-mono-tabular font-semibold">
                  {lastExportMeta.generatedAtDisplay}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsVerifierOpen(true)}
              className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline whitespace-nowrap cursor-pointer"
            >
              Verify Signature
            </button>
          </div>
        )}

        {imageDownloadedNotice && !exportError && (
          <div className="no-print p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{imageDownloadedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setImageDownloadedNotice(null)}
              className="text-xs font-semibold text-emerald-800 underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Interactive Workspace (Hidden on Print) */}
        <div className={activeTab === 'entries' ? 'no-print space-y-4 sm:space-y-5' : 'hidden'}>
          <SupervisorHeaderCard
            supervisor={supervisor}
            onChange={setSupervisor}
            onOpenCertificate={() => setIsVerifierOpen(true)}
          />

          <EbEntryList
            entries={entries}
            columns={columns}
            onUpdateEntry={handleUpdateEntry}
            onAddEntry={handleAddEntry}
            onMoveEntry={handleMoveEntry}
            onDeleteEntry={handleDeleteEntry}
            onResetDailyFields={handleResetDailyFields}
            onRestoreDefaultEntries={handleRestoreDefaultEntries}
            onAddColumn={handleAddColumn}
            onMoveColumn={handleMoveColumn}
            onDeleteColumn={handleDeleteColumn}
            onRestoreDefaultColumns={handleRestoreDefaultColumns}
          />
        </div>

        {/* Report Preview + Print Sheet */}
        <div className={activeTab === 'preview' ? 'space-y-4' : 'hidden print:block'}>
          <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Final Report Output
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                Generated: {previewTimestamp.toLocaleString()} · Download as Full HD Image or Signed PDF
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintReport}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print
              </button>
              <button
                type="button"
                onClick={handleDownloadFullHdImage}
                disabled={isGeneratingImage}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[42px] text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <ImageDown className="w-4 h-4 text-emerald-700" />
                {isGeneratingImage ? 'Rendering HD...' : 'Download Full HD Image'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isGeneratingPdf}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] rounded-xl transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {isGeneratingPdf ? 'Signing...' : 'Download PDF'}
              </button>
            </div>
          </div>

          <ReportPreviewSheet
            supervisor={supervisor}
            entries={entries}
            columns={columns}
            previewTimestamp={previewTimestamp}
            identity={identity}
          />
        </div>
      </main>

      {/* Highlighted Bottom Credit Footer */}
      <footer className="no-print pb-20 md:pb-6 pt-2 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="bg-[#0F3D6E] text-white rounded-2xl px-4 py-3.5 text-center shadow-xs">
            <p className="text-xs sm:text-sm font-medium tracking-wide">
              Designed and Developed by{' '}
              <span className="inline-block bg-amber-300 text-slate-950 font-bold px-2.5 py-0.5 rounded-md ml-1">
                Kartikey Pandey
              </span>
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Action Bar (< 10% viewport height, thumb zone) */}
      <div className="no-print md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrintReport}
          className="inline-flex items-center justify-center gap-1 px-3 min-h-[44px] text-xs font-semibold text-slate-800 bg-slate-100 active:bg-slate-200 rounded-xl whitespace-nowrap shrink-0"
          aria-label="Print Report"
        >
          <Printer className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleDownloadFullHdImage}
          disabled={isGeneratingImage}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 active:bg-emerald-100 rounded-xl disabled:opacity-60 whitespace-nowrap"
        >
          <ImageDown className="w-4 h-4 text-emerald-700" />
          {isGeneratingImage ? 'HD...' : 'Full HD Image'}
        </button>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={isGeneratingPdf}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] text-xs font-semibold text-white bg-[#0F3D6E] active:bg-[#0B2E54] rounded-xl disabled:opacity-60 whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          {isGeneratingPdf ? 'PDF...' : 'Download PDF'}
        </button>
      </div>

      {/* Cryptographic Certificate & Verifier Modal */}
      <SignatureVerifierModal
        isOpen={isVerifierOpen}
        onClose={() => setIsVerifierOpen(false)}
        identity={identity}
        lastGeneratedPdfBytes={lastGeneratedPdfBytes}
        onRegenerateKeypair={handleRegenerateKeypair}
      />
    </div>
  );
}
