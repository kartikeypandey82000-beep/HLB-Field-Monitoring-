import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileCheck2,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFingerprint,
  verifyPdfSignature,
} from '../crypto/pdfSigner';
import { SignatureVerificationResult, StoredSigningIdentity } from '../types/census';

interface SignatureVerifierModalProps {
  isOpen: boolean;
  onClose: () => void;
  identity: StoredSigningIdentity | null;
  lastGeneratedPdfBytes: Uint8Array | null;
  onRegenerateKeypair: () => Promise<void>;
}

export const SignatureVerifierModal: React.FC<SignatureVerifierModalProps> = ({
  isOpen,
  onClose,
  identity,
  lastGeneratedPdfBytes,
  onRegenerateKeypair,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [verification, setVerification] = useState<SignatureVerificationResult | null>(null);
  const [verifiedFileName, setVerifiedFileName] = useState<string>('');
  const [regenerating, setRegenerating] = useState(false);

  if (!isOpen) return null;

  const handleDownloadCertificate = () => {
    if (!identity) return;
    const blob = new Blob([identity.certificatePem], { type: 'application/x-pem-file' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Supervisor_${identity.supervisorId || 'Census'}_Cert.cer`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleVerifyBytes = (bytes: Uint8Array, label: string) => {
    const res = verifyPdfSignature(bytes);
    setVerification(res);
    setVerifiedFileName(label);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    handleVerifyBytes(new Uint8Array(buffer), file.name);
    e.target.value = '';
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await onRegenerateKeypair();
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
    >
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h2 id="sig-modal-title" className="text-base font-semibold text-slate-900">
                Cryptographic Digital Signature &amp; Verifier
              </h2>
              <p className="text-xs text-slate-500">
                PKCS#7 Detached RSA-2048 · SHA-256 PDF Integrity System
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Supervisor Active X.509 Certificate */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Your Signing Certificate (X.509 v3)
                </h3>
              </div>
              {identity && (
                <span className="text-xs font-medium text-emerald-700">Active Keypair</span>
              )}
            </div>

            {identity ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <span className="text-slate-500 block">Subject (CN)</span>
                  <span className="font-semibold text-slate-900">{identity.commonName}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Supervisor ID</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {identity.supervisorId}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Certificate Serial</span>
                  <span className="font-mono-tabular text-slate-800">{identity.serialNumber}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Algorithm</span>
                  <span className="font-mono-tabular text-slate-800">RSA-2048 · SHA-256</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">SHA-256 Public Key Fingerprint</span>
                  <span className="font-mono-tabular text-[11px] text-slate-700 break-all">
                    {formatFingerprint(identity.fingerprintSha256)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                A dedicated RSA-2048 signing certificate will be generated automatically when you
                export your first PDF report.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
              {identity && (
                <button
                  type="button"
                  onClick={handleDownloadCertificate}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Public Cert (.cer)
                </button>
              )}
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={regenerating}
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                {regenerating ? 'Generating RSA-2048 Key...' : 'Rotate Signing Keypair'}
              </button>
            </div>
          </div>

          {/* PDF Integrity Verifier */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Verify Signed PDF Integrity
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Check the embedded PKCS#7 ByteRange signature and SHA-256 digest of any generated
                Census Report PDF.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 min-h-[44px] text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload PDF to Verify
              </button>

              {lastGeneratedPdfBytes && (
                <button
                  type="button"
                  onClick={() =>
                    handleVerifyBytes(lastGeneratedPdfBytes, 'Latest Generated Census Report.pdf')
                  }
                  className="inline-flex items-center gap-2 px-4 min-h-[44px] text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
                >
                  <FileCheck2 className="w-4 h-4" />
                  Verify Last Exported PDF
                </button>
              )}
            </div>

            {verification && (
              <div
                className={`p-4 rounded-xl border ${
                  verification.valid
                    ? 'bg-emerald-50 border-emerald-500'
                    : 'bg-rose-50 border-rose-400'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white ${
                      verification.valid ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {verification.valid ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div>
                      <p
                        className={`text-sm font-bold ${
                          verification.valid ? 'text-emerald-900' : 'text-rose-900'
                        }`}
                      >
                        {verification.valid
                          ? 'Signature valid — Document has not been modified'
                          : 'Signature invalid or missing'}
                      </p>
                      <p className="text-xs text-slate-600 truncate">File: {verifiedFileName}</p>
                    </div>

                    {verification.error && (
                      <p className="text-xs font-medium text-rose-800">{verification.error}</p>
                    )}

                    {verification.hasSignature && (
                      <div className="pt-2 border-t border-black/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500 block">Signer</span>
                          <span className="font-semibold text-slate-900">
                            {verification.signerName || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Signed Timestamp</span>
                          <span className="font-mono-tabular text-slate-900">
                            {verification.signedAt || '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">SHA-256 Digest Match</span>
                          <span className="font-semibold text-slate-900">
                            {verification.digestMatches ? 'Verified (Exact Match)' : 'Mismatch'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">RSA Cryptographic Check</span>
                          <span className="font-semibold text-slate-900">
                            {verification.cryptoSignatureValid ? 'Verified (Authentic)' : 'Failed'}
                          </span>
                        </div>
                        {verification.documentSha256 && (
                          <div className="sm:col-span-2">
                            <span className="text-slate-500 block">Document SHA-256 Hash</span>
                            <span className="font-mono-tabular text-[11px] text-slate-700 break-all">
                              {verification.documentSha256}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
