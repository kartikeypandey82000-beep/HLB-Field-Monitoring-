export enum HlbStatus {
  NONE = '—',
  COMPLETED = 'COMPLETED',
  IN_PROGRESS = 'IN PROGRESS',
  NOT_STARTED = 'NOT STARTED',
}

export type ColumnKind =
  | 'sno'
  | 'ebNo'
  | 'village'
  | 'enumeratorName'
  | 'mobile'
  | 'synced'
  | 'syncedBySupervisor'
  | 'hlbStatus'
  | 'custom';

export interface TableColumn {
  id: string;
  label: string;
  kind: ColumnKind;
}

export interface EbEntry {
  id: string;
  sno: number;
  ebNo: string;
  village: string;
  enumeratorName: string;
  mobile: string;
  synced: string;
  syncedBySupervisor: string;
  hlbStatus: HlbStatus;
  customValues: Record<string, string>;
}

export interface SupervisorInfo {
  name: string;
  id: string;
  date: string;
}

export interface StoredSigningIdentity {
  privateKeyPem: string;
  certificatePem: string;
  commonName: string;
  supervisorId: string;
  serialNumber: string;
  fingerprintSha256: string;
  createdAt: string;
}

export interface SignedPdfMetadata {
  generatedAtIso: string;
  generatedAtDisplay: string;
  adobeDate: string;
  documentId: string;
  sha256Digest: string;
  fingerprintSha256: string;
  certSerial: string;
  signerName: string;
  signerId: string;
}

export interface SignatureVerificationResult {
  valid: boolean;
  hasSignature: boolean;
  digestMatches: boolean;
  cryptoSignatureValid: boolean;
  signerName: string;
  signerOrganization: string;
  signerUnit: string;
  certSerial: string;
  fingerprintSha256: string;
  signedAt: string;
  reason: string;
  location: string;
  documentSha256: string;
  byteRange: [number, number, number, number] | null;
  error?: string;
}
