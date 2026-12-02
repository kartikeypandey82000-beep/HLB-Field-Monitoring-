import { EbEntry, HlbStatus, SupervisorInfo, TableColumn } from '../types/census';

export const DEFAULT_SUPERVISOR_NAME = 'Kishor Kumar Pandey';
export const DEFAULT_SUPERVISOR_ID = 'sv_1073002_kishorkuma';
export const SUPERVISOR_UNLOCK_PIN = '2218';

export const DEFAULT_SYNCED_LABEL = 'Data Synced By Enumerator';
export const DEFAULT_SYNCED_SUPERVISOR_LABEL = 'Data Synced By Supervisor';
export const DEFAULT_STATUS_LABEL = 'PE Status';

export const DEFAULT_COLUMNS: TableColumn[] = [
  { id: 'sno', label: 'S.No.', kind: 'sno' },
  { id: 'ebNo', label: 'EB / HLB No.', kind: 'ebNo' },
  { id: 'village', label: 'Village / Ward (Code)', kind: 'village' },
  { id: 'enumeratorName', label: 'Enumerator Name', kind: 'enumeratorName' },
  { id: 'mobile', label: 'Mobile No.', kind: 'mobile' },
  { id: 'synced', label: DEFAULT_SYNCED_LABEL, kind: 'synced' },
  {
    id: 'syncedBySupervisor',
    label: DEFAULT_SYNCED_SUPERVISOR_LABEL,
    kind: 'syncedBySupervisor',
  },
  { id: 'hlbStatus', label: DEFAULT_STATUS_LABEL, kind: 'hlbStatus' },
];

export const DEFAULT_EB_ENTRIES: EbEntry[] = [
  {
    id: 'eb-067202',
    sno: 1,
    ebNo: '067202',
    village: 'Shivsewak Patti (0261)',
    enumeratorName: 'Ajay Singh',
    mobile: '9415644389',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-067300',
    sno: 2,
    ebNo: '067300',
    village: 'Shivsewak Patti (0261)',
    enumeratorName: 'Ajay Singh',
    mobile: '9415644389',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-066700',
    sno: 3,
    ebNo: '066700',
    village: 'Sadashiv Patti (0258)',
    enumeratorName: 'Aradhana Pal',
    mobile: '7705033265',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-066801',
    sno: 4,
    ebNo: '066801',
    village: 'Sadashiv Patti (0258)',
    enumeratorName: 'Neeraj Kumar Tiwari',
    mobile: '8090191088',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-066802',
    sno: 5,
    ebNo: '066802',
    village: 'Sadashiv Patti (0258)',
    enumeratorName: 'Rajesh Kumar Bind',
    mobile: '7860229158',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-066900',
    sno: 6,
    ebNo: '066900',
    village: 'Sewak Patti (0259)',
    enumeratorName: 'Bharat Ram',
    mobile: '9621570386',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-067000',
    sno: 7,
    ebNo: '067000',
    village: 'Judaupur N Suryabhanpur (0260)',
    enumeratorName: 'Rahul Kumar',
    mobile: '7275838507',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-067100',
    sno: 8,
    ebNo: '067100',
    village: 'Shivsewak Patti (0261)',
    enumeratorName: 'Ramesh Kumar Tiwari',
    mobile: '9935626399',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
  {
    id: 'eb-067201',
    sno: 9,
    ebNo: '067201',
    village: 'Shivsewak Patti (0261)',
    enumeratorName: 'Satish Kumar',
    mobile: '9935369026',
    synced: '',
    syncedBySupervisor: '',
    hlbStatus: HlbStatus.NONE,
    customValues: {},
  },
];

export const DEFAULT_ENTRY_IDS = new Set(DEFAULT_EB_ENTRIES.map((e) => e.id));

const STORAGE_SUPERVISOR_KEY = 'census_supervisor_profile_v2';
const STORAGE_ENTRIES_KEY = 'census_eb_entries_v2';
const STORAGE_COLUMNS_KEY = 'census_table_columns_v2';
const LEGACY_ENTRIES_KEY = 'census_eb_entries_v1';
const LEGACY_SUPERVISOR_KEY = 'census_supervisor_profile_v1';

export function getIsoDateFromDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
  return getIsoDateFromDate(new Date());
}

export function formatDateDdMmYyyy(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatCurrentDateDdMmYyyy(date: Date = new Date()): string {
  return formatDateDdMmYyyy(getIsoDateFromDate(date));
}

export function loadSupervisorInfo(): SupervisorInfo {
  const today = getTodayIsoDate();
  try {
    const raw =
      localStorage.getItem(STORAGE_SUPERVISOR_KEY) ??
      localStorage.getItem(LEGACY_SUPERVISOR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupervisorInfo>;
      return {
        name: parsed.name?.trim() ? parsed.name : DEFAULT_SUPERVISOR_NAME,
        id: parsed.id?.trim() ? parsed.id : DEFAULT_SUPERVISOR_ID,
        date: today,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    name: DEFAULT_SUPERVISOR_NAME,
    id: DEFAULT_SUPERVISOR_ID,
    date: today,
  };
}

export function saveSupervisorInfo(info: SupervisorInfo): void {
  try {
    localStorage.setItem(STORAGE_SUPERVISOR_KEY, JSON.stringify(info));
  } catch {
    // ignore storage errors
  }
}

export function loadTableColumns(): TableColumn[] {
  try {
    const raw = localStorage.getItem(STORAGE_COLUMNS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TableColumn[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const migrated = parsed.map((col) => {
          if (
            col.kind === 'synced' &&
            (col.label === 'सिंक किया गया' ||
              col.label === 'No. Self Enumeration Completed')
          ) {
            return { ...col, label: DEFAULT_SYNCED_LABEL };
          }
          if (col.kind === 'hlbStatus' && col.label === 'HLB Status') {
            return { ...col, label: DEFAULT_STATUS_LABEL };
          }
          if (
            col.kind === 'custom' &&
            col.label.trim().toLowerCase() === 'data synced by supervisor'
          ) {
            return {
              ...col,
              label: DEFAULT_SYNCED_SUPERVISOR_LABEL,
              kind: 'syncedBySupervisor' as const,
            };
          }
          return col;
        });
        // Auto-insert Mobile No. column for existing saved sessions if not yet present
        if (!migrated.some((c) => c.kind === 'mobile')) {
          const enumIdx = migrated.findIndex((c) => c.kind === 'enumeratorName');
          const insertIdx = enumIdx >= 0 ? enumIdx + 1 : migrated.length;
          migrated.splice(insertIdx, 0, {
            id: 'mobile',
            label: 'Mobile No.',
            kind: 'mobile',
          });
        }
        // Auto-insert Data Synced By Supervisor column if not yet present
        if (!migrated.some((c) => c.kind === 'syncedBySupervisor')) {
          const syncedIdx = migrated.findIndex((c) => c.kind === 'synced');
          const statusIdx = migrated.findIndex((c) => c.kind === 'hlbStatus');
          const insertIdx =
            syncedIdx >= 0
              ? syncedIdx + 1
              : statusIdx >= 0
              ? statusIdx
              : migrated.length;
          migrated.splice(insertIdx, 0, {
            id: 'syncedBySupervisor',
            label: DEFAULT_SYNCED_SUPERVISOR_LABEL,
            kind: 'syncedBySupervisor',
          });
        }
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COLUMNS.map((c) => ({ ...c }));
}

export function saveTableColumns(columns: TableColumn[]): void {
  try {
    localStorage.setItem(STORAGE_COLUMNS_KEY, JSON.stringify(columns));
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_MOBILE_BY_ID = new Map(DEFAULT_EB_ENTRIES.map((e) => [e.id, e.mobile]));

export function loadEbEntries(): EbEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_ENTRIES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as EbEntry[];
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => {
          const id = item.id || `eb-${item.ebNo || idx}`;
          const savedMobile = typeof item.mobile === 'string' ? item.mobile.trim() : '';
          return {
            id,
            sno: idx + 1,
            ebNo: String(item.ebNo ?? ''),
            village: String(item.village ?? ''),
            enumeratorName: String(item.enumeratorName ?? ''),
            mobile: savedMobile || DEFAULT_MOBILE_BY_ID.get(id) || '',
            synced: String(item.synced ?? ''),
            syncedBySupervisor: String(item.syncedBySupervisor ?? ''),
            hlbStatus: Object.values(HlbStatus).includes(item.hlbStatus)
              ? item.hlbStatus
              : HlbStatus.NONE,
            customValues:
              item.customValues && typeof item.customValues === 'object'
                ? item.customValues
                : {},
          };
        });
      }
    }

    // Migrate legacy v1 synced/hlbStatus values if present
    const legacyRaw = localStorage.getItem(LEGACY_ENTRIES_KEY);
    if (legacyRaw) {
      const legacyMap = JSON.parse(legacyRaw) as Record<
        string,
        { synced?: string; hlbStatus?: HlbStatus }
      >;
      return DEFAULT_EB_ENTRIES.map((base) => {
        const saved = legacyMap[base.ebNo];
        if (!saved) return { ...base, customValues: {} };
        return {
          ...base,
          synced: typeof saved.synced === 'string' ? saved.synced : '',
          syncedBySupervisor: '',
          hlbStatus: Object.values(HlbStatus).includes(saved.hlbStatus as HlbStatus)
            ? (saved.hlbStatus as HlbStatus)
            : HlbStatus.NONE,
          customValues: {},
        };
      });
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_EB_ENTRIES.map((item) => ({ ...item, customValues: {} }));
}

export function saveEbEntries(entries: EbEntry[]): void {
  try {
    localStorage.setItem(STORAGE_ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage errors
  }
}
