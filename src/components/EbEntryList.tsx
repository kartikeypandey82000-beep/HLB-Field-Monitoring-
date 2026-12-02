import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_ENTRY_IDS, SUPERVISOR_UNLOCK_PIN } from '../data/defaultEntries';
import { EbEntry, HlbStatus, TableColumn } from '../types/census';

interface EbEntryListProps {
  entries: EbEntry[];
  columns: TableColumn[];
  onUpdateEntry: (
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
  ) => void;
  onAddEntry: (newEntry: {
    ebNo: string;
    village: string;
    enumeratorName: string;
    mobile?: string;
  }) => void;
  onMoveEntry: (rowId: string, direction: 'up' | 'down') => void;
  onDeleteEntry: (rowId: string) => void;
  onResetDailyFields: () => void;
  onRestoreDefaultEntries: () => void;
  onAddColumn: (label: string) => void;
  onMoveColumn: (columnId: string, direction: 'up' | 'down') => void;
  onDeleteColumn: (columnId: string) => void;
  onRestoreDefaultColumns: () => void;
}

type StatusFilter = 'ALL' | HlbStatus;

// NOT STARTED is intentionally omitted from the manual dropdown;
// entering 0 / 00 in Data Synced sets NOT STARTED automatically.
const STATUS_DROPDOWN_OPTIONS: HlbStatus[] = [
  HlbStatus.NONE,
  HlbStatus.COMPLETED,
  HlbStatus.IN_PROGRESS,
];

function getStatusSelectClasses(status: HlbStatus): string {
  switch (status) {
    case HlbStatus.COMPLETED:
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold';
    case HlbStatus.IN_PROGRESS:
      return 'bg-amber-50 text-amber-800 border-amber-300 font-semibold';
    case HlbStatus.NOT_STARTED:
      return 'bg-rose-50 text-rose-800 border-rose-300 font-semibold';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-300 font-medium';
  }
}

export const EbEntryList: React.FC<EbEntryListProps> = ({
  entries,
  columns,
  onUpdateEntry,
  onAddEntry,
  onMoveEntry,
  onDeleteEntry,
  onResetDailyFields,
  onRestoreDefaultEntries,
  onAddColumn,
  onMoveColumn,
  onDeleteColumn,
  onRestoreDefaultColumns,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [confirmReset, setConfirmReset] = useState(false);

  // Add Row panel
  const [showAddRow, setShowAddRow] = useState(false);
  const [newEbNo, setNewEbNo] = useState('');
  const [newVillage, setNewVillage] = useState('');
  const [newEnumName, setNewEnumName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [rowError, setRowError] = useState('');

  // Add / Arrange Columns panel
  const [showManageColumns, setShowManageColumns] = useState(false);
  const [newColName, setNewColName] = useState('');

  // PIN-protected deletion modal for the 9 pre-filled rows
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<EbEntry | null>(null);
  const [deletePinInput, setDeletePinInput] = useState('');
  const [deletePinError, setDeletePinError] = useState('');

  const counts = useMemo(() => {
    return {
      total: entries.length,
      completed: entries.filter((e) => e.hlbStatus === HlbStatus.COMPLETED).length,
      inProgress: entries.filter((e) => e.hlbStatus === HlbStatus.IN_PROGRESS).length,
      notStarted: entries.filter((e) => e.hlbStatus === HlbStatus.NOT_STARTED).length,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (statusFilter !== 'ALL' && item.hlbStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.ebNo.toLowerCase().includes(q) ||
        item.village.toLowerCase().includes(q) ||
        item.enumeratorName.toLowerCase().includes(q) ||
        (item.mobile ?? '').toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, statusFilter]);

  const entryIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    entries.forEach((e, idx) => map.set(e.id, idx));
    return map;
  }, [entries]);

  const customColumns = useMemo(
    () => columns.filter((c) => c.kind === 'custom'),
    [columns]
  );

  const mobileCol = columns.find((c) => c.kind === 'mobile');
  const syncedCol = columns.find((c) => c.kind === 'synced');
  const syncedBySupervisorCol = columns.find((c) => c.kind === 'syncedBySupervisor');
  const statusCol = columns.find((c) => c.kind === 'hlbStatus');

  const hasMobileCol = Boolean(mobileCol);
  const hasSyncedCol = Boolean(syncedCol);
  const hasSyncedBySupervisorCol = Boolean(syncedBySupervisorCol);
  const hasStatusCol = Boolean(statusCol);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    onResetDailyFields();
    setConfirmReset(false);
  };

  const handleCreateRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEbNo.trim() || !newVillage.trim() || !newEnumName.trim()) {
      setRowError('Please fill EB No., Village, and Enumerator Name.');
      return;
    }
    onAddEntry({
      ebNo: newEbNo.trim(),
      village: newVillage.trim(),
      enumeratorName: newEnumName.trim(),
      mobile: newMobile.trim(),
    });
    setNewEbNo('');
    setNewVillage('');
    setNewEnumName('');
    setNewMobile('');
    setRowError('');
    setShowAddRow(false);
  };

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newColName.trim();
    if (!label) return;
    onAddColumn(label);
    setNewColName('');
  };

  const handleCustomCellChange = (entry: EbEntry, colId: string, val: string) => {
    onUpdateEntry(entry.id, {
      customValues: {
        ...(entry.customValues ?? {}),
        [colId]: val,
      },
    });
  };

  const handleRequestDeleteRow = (entry: EbEntry) => {
    if (DEFAULT_ENTRY_IDS.has(entry.id)) {
      setPendingDeleteEntry(entry);
      setDeletePinInput('');
      setDeletePinError('');
      return;
    }
    onDeleteEntry(entry.id);
  };

  const handleConfirmProtectedDelete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDeleteEntry) return;
    if (deletePinInput.trim() === SUPERVISOR_UNLOCK_PIN) {
      onDeleteEntry(pendingDeleteEntry.id);
      setPendingDeleteEntry(null);
      setDeletePinInput('');
      setDeletePinError('');
    } else {
      setDeletePinError('Incorrect password. Please enter valid PIN.');
    }
  };

  const renderStatusControl = (entry: EbEntry, idAttr?: string, compact = false) => {
    const vals = [
      entry.synced.trim(),
      (entry.syncedBySupervisor ?? '').trim(),
    ].filter(Boolean);
    const numericVals = vals
      .filter((v) => /^\d+$/.test(v))
      .map((v) => Number.parseInt(v, 10));
    const isZeroSynced =
      numericVals.some((n) => n === 0) && !numericVals.some((n) => n >= 1);
    const minHeightClass = compact ? 'min-h-[38px]' : 'min-h-[44px]';
    const textClass = compact ? 'text-xs' : 'text-xs sm:text-sm';
    const radiusClass = compact ? 'rounded-lg' : 'rounded-xl';

    if (entry.hlbStatus === HlbStatus.NOT_STARTED) {
      if (isZeroSynced) {
        return (
          <div
            title="Auto-marked NOT STARTED because synced count is 00"
            className={`w-full ${minHeightClass} px-2.5 py-1.5 ${textClass} border ${radiusClass} bg-rose-50 text-rose-800 border-rose-300 font-semibold flex items-center justify-between gap-1.5`}
          >
            <span className="truncate">NOT STARTED</span>
            <span className="text-[10px] font-medium text-rose-700 shrink-0">Auto (00)</span>
          </div>
        );
      }

      return (
        <button
          type="button"
          onClick={() => onUpdateEntry(entry.id, { hlbStatus: HlbStatus.NONE })}
          title={`Click to select another ${statusCol?.label ?? 'PE Status'}`}
          className={`w-full ${minHeightClass} px-2.5 py-1.5 ${textClass} border ${radiusClass} bg-rose-50 text-rose-800 border-rose-300 font-semibold flex items-center justify-between gap-1.5 cursor-pointer`}
        >
          <span className="truncate">NOT STARTED</span>
          <span className="text-[10px] underline shrink-0">Change</span>
        </button>
      );
    }

    return (
      <select
        id={idAttr}
        aria-label={`${statusCol?.label ?? 'PE Status'} for EB ${entry.ebNo}`}
        value={entry.hlbStatus}
        onChange={(e) =>
          onUpdateEntry(entry.id, {
            hlbStatus: e.target.value as HlbStatus,
          })
        }
        className={`w-full ${minHeightClass} px-2.5 py-1.5 ${textClass} border ${radiusClass} focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer ${getStatusSelectClasses(
          entry.hlbStatus
        )}`}
      >
        {STATUS_DROPDOWN_OPTIONS.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Summary & Toolbar */}
      <div className="p-4 sm:px-5 sm:py-4 border-b border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Enumeration Blocks ({entries.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
              <span>{counts.total} Total</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="text-emerald-700 font-medium">{counts.completed} Completed</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="text-amber-700 font-medium">{counts.inProgress} In Progress</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="text-rose-700 font-medium">{counts.notStarted} Not Started</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowAddRow((prev) => !prev);
                setShowManageColumns(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                showAddRow
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>

            <button
              type="button"
              onClick={() => {
                setShowManageColumns((prev) => !prev);
                setShowAddRow(false);
              }}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                showManageColumns
                  ? 'bg-blue-50 text-blue-800 border-blue-300'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Add / Arrange Columns
            </button>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetClick}
                  className="px-3 min-h-[40px] text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Confirm Clear Status
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleResetClick}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                title="Clears only Data Synced and PE Status fields for a new day"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Daily Status
              </button>
            )}
          </div>
        </div>

        {/* Add New Row Panel */}
        {showAddRow && (
          <form
            onSubmit={handleCreateRow}
            className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-800">
                Add New EB / Enumerator Row
              </h3>
              <button
                type="button"
                onClick={onRestoreDefaultEntries}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
              >
                Restore 9 Default Rows
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newEbNo}
                onChange={(e) => {
                  setNewEbNo(e.target.value);
                  setRowError('');
                }}
                placeholder="EB / HLB No. (e.g. 067400)"
                className="min-h-[42px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="text"
                value={newVillage}
                onChange={(e) => {
                  setNewVillage(e.target.value);
                  setRowError('');
                }}
                placeholder="Village / Ward (Code)"
                className="min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="text"
                value={newEnumName}
                onChange={(e) => {
                  setNewEnumName(e.target.value);
                  setRowError('');
                }}
                placeholder="Enumerator Name"
                className="min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="tel"
                inputMode="numeric"
                value={newMobile}
                onChange={(e) => {
                  setNewMobile(e.target.value);
                  setRowError('');
                }}
                placeholder="Mobile No. (10 digits)"
                className="min-h-[42px] px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {rowError && <p className="text-xs text-rose-700 font-medium">{rowError}</p>}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 min-h-[40px] text-xs font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] rounded-xl transition-colors cursor-pointer"
              >
                Add Entry
              </button>
              <button
                type="button"
                onClick={() => setShowAddRow(false)}
                className="px-3 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </form>
        )}

        {/* Add, Delete & Arrange Columns Panel */}
        {showManageColumns && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-800">
                  Add, Delete & Arrange Columns (Up / Down)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Use Up / Down arrows to set column order in both the table and final report.
                </p>
              </div>
              <button
                type="button"
                onClick={onRestoreDefaultColumns}
                className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
              >
                Restore Default Columns
              </button>
            </div>

            <form onSubmit={handleCreateColumn} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="New column name (e.g. Remarks, Total Houses)"
                className="flex-1 min-h-[42px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={!newColName.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Column
              </button>
            </form>

            <div className="space-y-1.5">
              {columns.map((col, idx) => (
                <div
                  key={col.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-slate-100 text-slate-600 font-mono-tabular font-semibold text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-slate-800 truncate">{col.label}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onMoveColumn(col.id, 'up')}
                      disabled={idx === 0}
                      title="Move column up"
                      aria-label={`Move column ${col.label} up`}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:text-blue-800 hover:bg-blue-50 disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveColumn(col.id, 'down')}
                      disabled={idx === columns.length - 1}
                      title="Move column down"
                      aria-label={`Move column ${col.label} down`}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:text-blue-800 hover:bg-blue-50 disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteColumn(col.id)}
                      disabled={columns.length <= 1}
                      title={
                        columns.length <= 1
                          ? 'At least one column is required'
                          : `Delete ${col.label} column`
                      }
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 transition-colors cursor-pointer"
                      aria-label={`Delete column ${col.label}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Interactive Segmented Filter */}
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by EB No., Village, or Enumerator..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
            role="tablist"
            aria-label="Filter by HLB Status"
          >
            {(
              [
                { key: 'ALL', label: 'All' },
                { key: HlbStatus.COMPLETED, label: 'Completed' },
                { key: HlbStatus.IN_PROGRESS, label: 'In Progress' },
                { key: HlbStatus.NOT_STARTED, label: 'Not Started' },
                { key: HlbStatus.NONE, label: 'Unmarked' },
              ] as { key: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Empty Filter / Empty Table State */}
      {filteredEntries.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-3">
          <p className="text-sm font-medium text-slate-700">
            {entries.length === 0
              ? 'No enumeration block rows available.'
              : 'No matching enumeration blocks found.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {entries.length === 0 ? (
              <button
                type="button"
                onClick={onRestoreDefaultEntries}
                className="px-4 min-h-[40px] text-xs font-semibold text-white bg-[#0F3D6E] hover:bg-[#0B2E54] rounded-xl transition-colors cursor-pointer"
              >
                Restore 9 Default Entries
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className="px-4 min-h-[40px] text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer"
              >
                Show All {entries.length} Entries
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Thumb-Zone Card List (< lg) */}
          <div className="divide-y divide-slate-100 lg:hidden">
            {filteredEntries.map((entry) => {
              const rowIdx = entryIndexMap.get(entry.id) ?? 0;
              return (
                <div key={entry.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                        <span className="font-semibold text-slate-700">#{entry.sno}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-blue-900">EB {entry.ebNo}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5 truncate">
                        {entry.enumeratorName}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        {entry.village}
                        {hasMobileCol && entry.mobile ? (
                          <span className="font-mono-tabular text-slate-500">
                            {' · '}
                            {entry.mobile}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveEntry(entry.id, 'up')}
                        disabled={rowIdx === 0}
                        className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 transition-colors cursor-pointer"
                        aria-label={`Move EB ${entry.ebNo} up`}
                        title="Move row up"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveEntry(entry.id, 'down')}
                        disabled={rowIdx === entries.length - 1}
                        className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 transition-colors cursor-pointer"
                        aria-label={`Move EB ${entry.ebNo} down`}
                        title="Move row down"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestDeleteRow(entry)}
                        className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                        aria-label={`Delete row EB ${entry.ebNo}`}
                        title={
                          DEFAULT_ENTRY_IDS.has(entry.id)
                            ? 'Password required to delete'
                            : 'Delete row'
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    {hasMobileCol && (
                      <div className="col-span-2 flex flex-col justify-end">
                        <label
                          htmlFor={`m-mobile-${entry.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1"
                        >
                          Mobile No.
                        </label>
                        <input
                          id={`m-mobile-${entry.id}`}
                          type="tel"
                          inputMode="numeric"
                          value={entry.mobile}
                          onChange={(e) =>
                            onUpdateEntry(entry.id, { mobile: e.target.value })
                          }
                          placeholder="10-digit mobile"
                          className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                        />
                      </div>
                    )}

                    {hasSyncedCol && (
                      <div className="flex flex-col justify-end">
                        <label
                          htmlFor={`m-synced-${entry.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1 leading-snug"
                        >
                          {syncedCol?.label ?? 'Data Synced By Enumerator'}
                        </label>
                        <input
                          id={`m-synced-${entry.id}`}
                          type="text"
                          inputMode="numeric"
                          value={entry.synced}
                          onChange={(e) =>
                            onUpdateEntry(entry.id, { synced: e.target.value })
                          }
                          placeholder="e.g. 00 or 01"
                          className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                        />
                      </div>
                    )}

                    {hasSyncedBySupervisorCol && (
                      <div className="flex flex-col justify-end">
                        <label
                          htmlFor={`m-synced-sup-${entry.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1 leading-snug"
                        >
                          {syncedBySupervisorCol?.label ?? 'Data Synced By Supervisor'}
                        </label>
                        <input
                          id={`m-synced-sup-${entry.id}`}
                          type="text"
                          inputMode="numeric"
                          value={entry.syncedBySupervisor ?? ''}
                          onChange={(e) =>
                            onUpdateEntry(entry.id, {
                              syncedBySupervisor: e.target.value,
                            })
                          }
                          placeholder="e.g. 00 or 01"
                          className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                        />
                      </div>
                    )}

                    {hasStatusCol && (
                      <div className="col-span-2 flex flex-col justify-end">
                        <label
                          htmlFor={`m-status-${entry.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1 leading-snug"
                        >
                          {statusCol?.label ?? 'PE Status'}
                        </label>
                        {renderStatusControl(entry, `m-status-${entry.id}`, false)}
                      </div>
                    )}

                    {customColumns.map((col) => (
                      <div key={col.id}>
                        <label
                          htmlFor={`m-custom-${entry.id}-${col.id}`}
                          className="block text-xs font-medium text-slate-700 mb-1 truncate"
                        >
                          {col.label}
                        </label>
                        <input
                          id={`m-custom-${entry.id}-${col.id}`}
                          type="text"
                          value={entry.customValues?.[col.id] ?? ''}
                          onChange={(e) =>
                            handleCustomCellChange(entry, col.id, e.target.value)
                          }
                          placeholder="—"
                          className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop High-Density Dynamic Table (>= lg) */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  {columns.map((col) => (
                    <th
                      key={col.id}
                      className={`py-3 px-3 ${
                        col.kind === 'sno'
                          ? 'w-14 text-center'
                          : col.kind === 'ebNo'
                          ? 'w-24'
                          : col.kind === 'mobile'
                          ? 'w-32'
                          : col.kind === 'synced' || col.kind === 'syncedBySupervisor'
                          ? 'w-36'
                          : col.kind === 'hlbStatus'
                          ? 'w-40'
                          : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="py-3 px-3 w-28 text-center">Order / Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredEntries.map((entry) => {
                  const rowIdx = entryIndexMap.get(entry.id) ?? 0;
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      {columns.map((col) => {
                        if (col.kind === 'sno') {
                          return (
                            <td
                              key={col.id}
                              className="py-2.5 px-4 text-center font-mono-tabular text-slate-500 font-medium"
                            >
                              {entry.sno}
                            </td>
                          );
                        }
                        if (col.kind === 'ebNo') {
                          return (
                            <td
                              key={col.id}
                              className="py-2.5 px-4 font-mono-tabular font-semibold text-slate-900"
                            >
                              {entry.ebNo}
                            </td>
                          );
                        }
                        if (col.kind === 'village') {
                          return (
                            <td key={col.id} className="py-2.5 px-4 text-slate-700">
                              {entry.village}
                            </td>
                          );
                        }
                        if (col.kind === 'enumeratorName') {
                          return (
                            <td
                              key={col.id}
                              className="py-2.5 px-4 font-medium text-slate-900"
                            >
                              {entry.enumeratorName}
                            </td>
                          );
                        }
                        if (col.kind === 'mobile') {
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              <input
                                type="tel"
                                inputMode="numeric"
                                aria-label={`Mobile No. for EB ${entry.ebNo}`}
                                value={entry.mobile}
                                onChange={(e) =>
                                  onUpdateEntry(entry.id, { mobile: e.target.value })
                                }
                                placeholder="—"
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tabular text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </td>
                          );
                        }
                        if (col.kind === 'synced') {
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${col.label} for EB ${entry.ebNo}`}
                                value={entry.synced}
                                onChange={(e) =>
                                  onUpdateEntry(entry.id, { synced: e.target.value })
                                }
                                placeholder="—"
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </td>
                          );
                        }
                        if (col.kind === 'syncedBySupervisor') {
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${col.label} for EB ${entry.ebNo}`}
                                value={entry.syncedBySupervisor ?? ''}
                                onChange={(e) =>
                                  onUpdateEntry(entry.id, {
                                    syncedBySupervisor: e.target.value,
                                  })
                                }
                                placeholder="—"
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                              />
                            </td>
                          );
                        }
                        if (col.kind === 'hlbStatus') {
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              {renderStatusControl(entry, undefined, true)}
                            </td>
                          );
                        }
                        return (
                          <td key={col.id} className="py-2.5 px-4">
                            <input
                              type="text"
                              aria-label={`${col.label} for EB ${entry.ebNo}`}
                              value={entry.customValues?.[col.id] ?? ''}
                              onChange={(e) =>
                                handleCustomCellChange(entry, col.id, e.target.value)
                              }
                              placeholder="—"
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                        );
                      })}

                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onMoveEntry(entry.id, 'up')}
                            disabled={rowIdx === 0}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 transition-colors cursor-pointer"
                            aria-label={`Move EB ${entry.ebNo} up`}
                            title="Move row up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMoveEntry(entry.id, 'down')}
                            disabled={rowIdx === entries.length - 1}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-25 transition-colors cursor-pointer"
                            aria-label={`Move EB ${entry.ebNo} down`}
                            title="Move row down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteRow(entry)}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                            aria-label={`Delete row EB ${entry.ebNo}`}
                            title={
                              DEFAULT_ENTRY_IDS.has(entry.id)
                                ? 'Password required to delete'
                                : 'Delete row'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Password Modal for Deleting Pre-filled 9 Entries */}
      {pendingDeleteEntry && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-pin-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
                <div>
                  <h3 id="delete-pin-title" className="text-sm font-semibold text-slate-900">
                    Password Required to Delete
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Protected pre-filled entry
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingDeleteEntry(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-0.5">
              <p className="font-semibold text-slate-900">
                {pendingDeleteEntry.enumeratorName}
              </p>
              <p className="text-slate-600 font-mono-tabular">
                #{pendingDeleteEntry.sno} · EB {pendingDeleteEntry.ebNo} · {pendingDeleteEntry.village}
              </p>
            </div>

            <form onSubmit={handleConfirmProtectedDelete} className="space-y-3">
              <div>
                <label
                  htmlFor="delete-row-pin"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Enter Password to Delete Entry
                </label>
                <input
                  id="delete-row-pin"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={deletePinInput}
                  onChange={(e) => {
                    setDeletePinInput(e.target.value);
                    setDeletePinError('');
                  }}
                  placeholder="Enter password"
                  className="w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {deletePinError && (
                  <p className="text-xs font-medium text-rose-700 mt-1.5">
                    {deletePinError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteEntry(null)}
                  className="px-4 min-h-[42px] text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 min-h-[42px] text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-xl transition-colors cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

