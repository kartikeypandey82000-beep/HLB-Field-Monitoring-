import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import {
  formatAdobeTimestamp,
  formatDisplayTimestamp,
  formatFingerprint,
} from '../crypto/pdfSigner';
import { formatCurrentDateDdMmYyyy } from '../data/defaultEntries';
import { CENSUS_LOGO_PATH, getEnhancedEmblemDataUrl } from '../pdf/watermarkAsset';
import {
  EbEntry,
  HlbStatus,
  StoredSigningIdentity,
  SupervisorInfo,
  TableColumn,
} from '../types/census';

interface ReportPreviewSheetProps {
  supervisor: SupervisorInfo;
  entries: EbEntry[];
  columns: TableColumn[];
  previewTimestamp: Date;
  identity: StoredSigningIdentity | null;
}

function getStatusBadgeClasses(status: HlbStatus): string {
  switch (status) {
    case HlbStatus.COMPLETED:
      return 'bg-emerald-50/90 text-emerald-800 border border-emerald-300 font-bold';
    case HlbStatus.IN_PROGRESS:
      return 'bg-amber-50/90 text-amber-800 border border-amber-300 font-bold';
    case HlbStatus.NOT_STARTED:
      return 'bg-rose-50/90 text-rose-800 border border-rose-300 font-bold';
    default:
      return 'text-slate-500';
  }
}

function getCellValue(row: EbEntry, col: TableColumn): string {
  switch (col.kind) {
    case 'sno':
      return String(row.sno);
    case 'ebNo':
      return row.ebNo.trim() || '—';
    case 'village':
      return row.village.trim() || '—';
    case 'enumeratorName':
      return row.enumeratorName.trim() || '—';
    case 'mobile':
      return (row.mobile ?? '').trim() || '—';
    case 'synced':
      return row.synced.trim() || '—';
    case 'syncedBySupervisor':
      return (
        (row.syncedBySupervisor ?? '').trim() ||
        (row.customValues?.[col.id] ?? '').trim() ||
        '—'
      );
    case 'hlbStatus':
      return row.hlbStatus;
    case 'custom':
      return (row.customValues?.[col.id] ?? '').trim() || '—';
  }
}

export const ReportPreviewSheet: React.FC<ReportPreviewSheetProps> = ({
  supervisor,
  entries,
  columns,
  previewTimestamp,
  identity,
}) => {
  const completedCount = entries.filter((e) => e.hlbStatus === HlbStatus.COMPLETED).length;
  const inProgressCount = entries.filter((e) => e.hlbStatus === HlbStatus.IN_PROGRESS).length;
  const notStartedCount = entries.filter((e) => e.hlbStatus === HlbStatus.NOT_STARTED).length;

  const [emblemWatermarkUrl, setEmblemWatermarkUrl] = useState<string>(CENSUS_LOGO_PATH);

  useEffect(() => {
    let active = true;
    getEnhancedEmblemDataUrl().then((url) => {
      if (active && url) setEmblemWatermarkUrl(url);
    });
    return () => {
      active = false;
    };
  }, []);

  const dateFormatted = formatCurrentDateDdMmYyyy(previewTimestamp);
  const generatedDisplay = formatDisplayTimestamp(previewTimestamp);
  const adobeDate = formatAdobeTimestamp(previewTimestamp);

  return (
    <div className="print-only-sheet relative bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs text-slate-900">
      {/* Soft Radial Sheen + Crisp Undistorted Census of India 2027 Background Watermark */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none select-none flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(224,236,252,0.2)_0%,rgba(255,255,255,0)_72%)]"
      >
        <img
          src={emblemWatermarkUrl}
          alt=""
          className="w-[90%] max-w-[560px] h-auto object-contain opacity-[0.09]"
        />
      </div>

      <div className="relative z-10 p-4 sm:p-7 space-y-4">
        {/* Top Banner with Emblem & Tricolor Bottom Accent */}
        <div className="bg-[#0C3663] text-white overflow-hidden">
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white p-1 border border-slate-200 flex items-center justify-center shrink-0">
                <img
                  src={CENSUS_LOGO_PATH}
                  alt="Census of India 2027"
                  className="w-full h-full object-contain rounded-full"
                />
              </span>
              <div>
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-blue-100 uppercase">
                  HLB Field Monitoring
                </p>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight mt-0.5">
                  CENSUS PROGRESS REPORT
                </h2>
              </div>
            </div>
            <div className="px-3 py-1.5 bg-[#0A2447] border border-blue-400/50 text-left sm:text-right font-mono-tabular">
              <p className="text-xs sm:text-sm font-semibold text-white">
                Date: {dateFormatted}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 h-1">
            <div className="bg-[#FF9933]" />
            <div className="bg-slate-50" />
            <div className="bg-[#138808]" />
          </div>
        </div>

        {/* Supervisor Details Grid (Translucent over watermark) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-400 border-l-4 border-l-[#0C3663] bg-white/50 text-xs">
          <div className="p-2.5 sm:p-3 border-b sm:border-r border-slate-300">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Supervisor Name
            </p>
            <p className="text-sm font-bold text-slate-900 mt-0.5">
              {supervisor.name.trim() || 'Kishor Kumar Pandey'}
            </p>
          </div>
          <div className="p-2.5 sm:p-3 border-b border-slate-300">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Supervisor ID
            </p>
            <p className="text-sm font-bold font-mono-tabular text-slate-900 mt-0.5">
              {supervisor.id.trim() || '—'}
            </p>
          </div>
          <div className="p-2.5 sm:p-3 border-b sm:border-b-0 sm:border-r border-slate-300">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Report Date
            </p>
            <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 font-mono-tabular">
              {dateFormatted}
            </p>
          </div>
          <div className="p-2.5 sm:p-3">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
              Report Generated On
            </p>
            <p className="text-xs sm:text-sm font-bold font-mono-tabular text-slate-900 mt-0.5">
              {generatedDisplay}
            </p>
          </div>
        </div>

        {/* Summary Tally Strip with Colored Top Accents */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-400 bg-slate-50/85 text-xs font-bold font-mono-tabular">
          <div className="py-2 px-2 text-center border-t-2 border-t-[#0C3663] border-b sm:border-b-0 border-r border-slate-300 text-[#0C3663]">
            Total EBs: {entries.length}
          </div>
          <div className="py-2 px-2 text-center border-t-2 border-t-emerald-600 border-b sm:border-b-0 sm:border-r border-slate-300 text-emerald-700">
            Completed: {completedCount}
          </div>
          <div className="py-2 px-2 text-center border-t-2 border-t-amber-600 border-r border-slate-300 text-amber-700">
            In Progress: {inProgressCount}
          </div>
          <div className="py-2 px-2 text-center border-t-2 border-t-rose-600 text-rose-700">
            Not Started: {notStartedCount}
          </div>
        </div>

        {/* Dynamic Progress Table (Translucent rows so watermark stays visible) */}
        <div className="overflow-x-auto border border-slate-400">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-white">
                {columns.map((col, idx) => {
                  const isLeft = col.kind === 'village' || col.kind === 'enumeratorName';
                  return (
                    <th
                      key={col.id}
                      className={`py-2 px-2.5 leading-tight ${
                        idx < columns.length - 1 ? 'border-r border-slate-600' : ''
                      } ${isLeft ? 'text-left' : 'text-center'}`}
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-300">
              {entries.map((row, idx) => (
                <tr
                  key={row.id}
                  className={idx % 2 === 1 ? 'bg-sky-50/20' : 'bg-transparent'}
                >
                  {columns.map((col, cIdx) => {
                    const val = getCellValue(row, col);
                    const borderClass =
                      cIdx < columns.length - 1 ? 'border-r border-slate-300' : '';

                    if (col.kind === 'hlbStatus') {
                      return (
                        <td
                          key={col.id}
                          className={`py-1.5 px-1.5 text-center text-[11px] whitespace-nowrap ${borderClass}`}
                        >
                          <span
                            className={`inline-block w-full py-1 px-1.5 ${getStatusBadgeClasses(
                              row.hlbStatus
                            )}`}
                          >
                            {val}
                          </span>
                        </td>
                      );
                    }

                    const isLeft = col.kind === 'village' || col.kind === 'enumeratorName';
                    const isMono =
                      col.kind === 'sno' || col.kind === 'ebNo' || col.kind === 'mobile';
                    const isBold =
                      col.kind === 'sno' ||
                      col.kind === 'ebNo' ||
                      col.kind === 'mobile' ||
                      col.kind === 'enumeratorName' ||
                      ((col.kind === 'synced' || col.kind === 'syncedBySupervisor') &&
                        val !== '—');

                    return (
                      <td
                        key={col.id}
                        className={`py-2 px-2.5 ${borderClass} ${
                          isLeft ? 'text-left' : 'text-center'
                        } ${isMono ? 'font-mono-tabular' : ''} ${
                          isBold ? 'font-bold text-slate-950' : 'font-medium text-slate-900'
                        }`}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer: Cert Serial + Key SHA-256 (Left) & Attractive Signature Valid Seal (Right) */}
        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
          <div className="font-mono-tabular text-[11px] text-slate-600 space-y-0.5 pb-1">
            {identity && (
              <>
                <p>Cert Serial: {identity.serialNumber}</p>
                <p className="break-all">
                  Key SHA-256: {formatFingerprint(identity.fingerprintSha256).slice(0, 39)}
                </p>
              </>
            )}
          </div>

          {/* Executive Adobe-Style Digital Signature Seal */}
          <div className="w-full sm:w-[290px] shrink-0 border-2 border-emerald-700 bg-[#F2FBF5]/95 p-1 relative overflow-hidden">
            <div className="border border-emerald-300">
              <div className="bg-[#E6F7EC] px-3 py-2 border-b border-emerald-200 flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-500 flex items-center justify-center shrink-0">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </span>
                <div>
                  <p className="text-sm font-bold text-emerald-900 leading-none">
                    Signature valid
                  </p>
                  <p className="text-[9px] font-bold tracking-wider text-emerald-700 uppercase mt-1">
                    Digitally Certified Document
                  </p>
                </div>
              </div>

              <div className="p-3 relative">
                <div
                  aria-hidden="true"
                  className="hidden sm:flex w-11 h-11 rounded-full border-2 border-emerald-200 items-center justify-center absolute right-2.5 bottom-2.5 pointer-events-none"
                >
                  <span className="w-8 h-8 rounded-full border border-emerald-200 flex items-center justify-center text-[7px] font-bold text-emerald-600/70 tracking-tighter">
                    VERIFIED
                  </span>
                </div>

                <p className="text-[10px] text-slate-500">Digitally signed by:</p>
                <p className="text-xs font-bold text-slate-900 truncate mt-0.5 pr-12">
                  {supervisor.name.trim() || 'Kishor Kumar Pandey'}
                </p>
                <p className="text-[11px] font-mono-tabular font-bold text-emerald-900 mt-1">
                  Supervisor ID: {supervisor.id.trim() || '—'}
                </p>
                <p className="text-[10px] font-mono-tabular text-slate-500 mt-0.5">
                  Date: {adobeDate}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

