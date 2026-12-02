import forge from 'node-forge';
import {
  SignatureVerificationResult,
  SignedPdfMetadata,
  StoredSigningIdentity,
  SupervisorInfo,
} from '../types/census';

const IDENTITY_STORAGE_KEY = 'census_supervisor_x509_identity_v1';
const SIGNATURE_HEX_LENGTH = 16384; // 8192 bytes reserved for PKCS#7 DER

export const BYTERANGE_PLACEHOLDER = '0 9999999999 9999999999 9999999999';

function uint8ToBinaryString(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode.apply(null, Array.from(sub)));
  }
  return chunks.join('');
}

function binaryStringToUint8(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

export function formatFingerprint(hex: string): string {
  const upper = hex.toUpperCase();
  return upper.match(/.{1,4}/g)?.join(':') ?? upper;
}

export function computeCertFingerprint(cert: forge.pki.Certificate): string {
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  const md = forge.md.sha256.create();
  md.update(der, 'raw');
  return md.digest().toHex().toUpperCase();
}

function generateRsaKeyPairAsync(): Promise<forge.pki.rsa.KeyPair> {
  return new Promise((resolve, reject) => {
    forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 }, (err, keypair) => {
      if (err) {
        reject(err);
      } else {
        resolve(keypair);
      }
    });
  });
}

function toAsciiSafeName(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/[^\x20-\x7E]/g, '').trim();
  return cleaned || fallback;
}

function buildSelfSignedCertificate(
  privateKey: forge.pki.rsa.PrivateKey,
  publicKey: forge.pki.rsa.PublicKey,
  supervisor: SupervisorInfo
): { cert: forge.pki.Certificate; serialNumber: string } {
  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;

  const serialBytes = forge.random.getBytesSync(8);
  const serialNumber = forge.util.bytesToHex(serialBytes).toUpperCase();
  cert.serialNumber = serialNumber;

  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 60_000);
  cert.validity.notAfter = new Date(now.getTime());
  cert.validity.notAfter.setFullYear(now.getFullYear() + 5);

  const safeName = toAsciiSafeName(supervisor.name, 'HLB Supervisor');
  const safeId = toAsciiSafeName(supervisor.id, 'UNASSIGNED');

  const attrs = [
    {
      name: 'commonName',
      value: `${safeName} (${safeId})`,
    },
    {
      name: 'organizationName',
      value: 'HLB Field Monitoring',
    },
    {
      name: 'countryName',
      value: 'IN',
    },
  ];

  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    {
      name: 'basicConstraints',
      cA: false,
    },
    {
      name: 'keyUsage',
      digitalSignature: true,
      nonRepudiation: true,
    },
    {
      name: 'subjectKeyIdentifier',
    },
  ]);

  cert.sign(privateKey, forge.md.sha256.create());
  return { cert, serialNumber };
}

export function loadStoredIdentity(): StoredSigningIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSigningIdentity;
  } catch {
    return null;
  }
}

export async function getOrCreateSigningIdentity(
  supervisor: SupervisorInfo,
  forceNewKeypair = false
): Promise<StoredSigningIdentity> {
  const existing = !forceNewKeypair ? loadStoredIdentity() : null;
  const safeName = toAsciiSafeName(supervisor.name, 'HLB Supervisor');
  const safeId = toAsciiSafeName(supervisor.id, 'UNASSIGNED');
  const expectedCn = `${safeName} (${safeId})`;

  if (
    existing &&
    existing.commonName === expectedCn &&
    existing.supervisorId === safeId &&
    existing.privateKeyPem &&
    existing.certificatePem
  ) {
    return existing;
  }

  let privateKey: forge.pki.rsa.PrivateKey;
  let publicKey: forge.pki.rsa.PublicKey;

  if (existing && existing.privateKeyPem && !forceNewKeypair) {
    privateKey = forge.pki.privateKeyFromPem(existing.privateKeyPem);
    const oldCert = forge.pki.certificateFromPem(existing.certificatePem);
    publicKey = oldCert.publicKey as forge.pki.rsa.PublicKey;
  } else {
    const pair = await generateRsaKeyPairAsync();
    privateKey = pair.privateKey;
    publicKey = pair.publicKey;
  }

  const { cert, serialNumber } = buildSelfSignedCertificate(privateKey, publicKey, supervisor);
  const fingerprintSha256 = computeCertFingerprint(cert);

  const identity: StoredSigningIdentity = {
    privateKeyPem: forge.pki.privateKeyToPem(privateKey),
    certificatePem: forge.pki.certificateToPem(cert),
    commonName: expectedCn,
    supervisorId: safeId,
    serialNumber,
    fingerprintSha256,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };

  try {
    localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // ignore storage errors
  }

  return identity;
}

export function formatAdobeTimestamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offH = String(Math.floor(absOffset / 60)).padStart(2, '0');
  const offM = String(absOffset % 60).padStart(2, '0');
  return `${yyyy}.${mm}.${dd} ${hh}:${min}:${ss} ${sign}${offH}'${offM}'`;
}

export function formatDisplayTimestamp(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = months[date.getMonth()];
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${dd} ${mmm} ${yyyy}, ${hh}:${min}:${ss}`;
}

export function getSignaturePlaceholderHex(): string {
  return '0'.repeat(SIGNATURE_HEX_LENGTH);
}

function findBytesIndex(haystack: Uint8Array, needle: Uint8Array, startFrom = 0): number {
  outer: for (let i = startFrom; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

export function signPreparedPdfBytes(
  rawPdfBytes: Uint8Array,
  identity: StoredSigningIdentity,
  signingDate: Date
): { signedPdfBytes: Uint8Array; metadata: SignedPdfMetadata } {
  const pdfBytes = new Uint8Array(rawPdfBytes);
  const encoder = new TextEncoder();

  const placeholderHex = getSignaturePlaceholderHex();
  const contentsNeedle = encoder.encode(`<${placeholderHex}>`);
  const contentsOpenIdx = findBytesIndex(pdfBytes, contentsNeedle);
  if (contentsOpenIdx === -1) {
    throw new Error('Could not locate PDF signature contents placeholder.');
  }
  const contentsCloseIdx = contentsOpenIdx + contentsNeedle.length - 1;

  const byteRangePrefixNeedle = encoder.encode('/ByteRange');
  const byteRangeKeyIdx = findBytesIndex(pdfBytes, byteRangePrefixNeedle);
  if (byteRangeKeyIdx === -1) {
    throw new Error('Could not locate PDF /ByteRange placeholder.');
  }

  // Locate the enclosing [ ... ] of /ByteRange
  const openBracketCode = '['.charCodeAt(0);
  const closeBracketCode = ']'.charCodeAt(0);
  let bracketStart = -1;
  let bracketEnd = -1;
  for (let i = byteRangeKeyIdx; i < Math.min(pdfBytes.length, byteRangeKeyIdx + 120); i++) {
    if (pdfBytes[i] === openBracketCode && bracketStart === -1) {
      bracketStart = i;
    } else if (pdfBytes[i] === closeBracketCode && bracketStart !== -1) {
      bracketEnd = i;
      break;
    }
  }
  if (bracketStart === -1 || bracketEnd === -1) {
    throw new Error('Malformed PDF /ByteRange array.');
  }

  const b0 = 0;
  const b1 = contentsOpenIdx;
  const b2 = contentsCloseIdx + 1;
  const b3 = pdfBytes.length - b2;

  const exactByteRange = `[${b0} ${b1} ${b2} ${b3}]`;
  const slotLength = bracketEnd - bracketStart + 1;
  if (exactByteRange.length > slotLength) {
    throw new Error('Computed ByteRange exceeds placeholder width.');
  }

  const paddedByteRange = exactByteRange.padEnd(slotLength, ' ');
  const byteRangeEncoded = encoder.encode(paddedByteRange);
  pdfBytes.set(byteRangeEncoded, bracketStart);

  // Extract signed slices: [0, contentsOpenIdx) and [contentsCloseIdx + 1, end)
  const part1 = pdfBytes.subarray(b0, b0 + b1);
  const part2 = pdfBytes.subarray(b2, b2 + b3);
  const combinedSigned = new Uint8Array(part1.length + part2.length);
  combinedSigned.set(part1, 0);
  combinedSigned.set(part2, part1.length);

  const signedBinary = uint8ToBinaryString(combinedSigned);

  // Document SHA-256 digest
  const docMd = forge.md.sha256.create();
  docMd.update(signedBinary, 'raw');
  const sha256Digest = docMd.digest().toHex().toUpperCase();

  // Sign with PKCS#7 detached SignedData
  const privateKey = forge.pki.privateKeyFromPem(identity.privateKeyPem);
  const cert = forge.pki.certificateFromPem(identity.certificatePem);

  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(signedBinary, 'raw');
  p7.addCertificate(cert);
  p7.addSigner({
    key: privateKey,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      {
        type: forge.pki.oids.contentType,
        value: forge.pki.oids.data,
      },
      {
        type: forge.pki.oids.messageDigest,
      },
      {
        type: forge.pki.oids.signingTime,
        value: signingDate as unknown as string,
      },
    ],
  });
  p7.sign({ detached: true });

  const derBytes = forge.asn1.toDer(p7.toAsn1()).getBytes();
  const sigHex = forge.util.bytesToHex(derBytes).toUpperCase();

  if (sigHex.length > SIGNATURE_HEX_LENGTH) {
    throw new Error('Generated PKCS#7 signature exceeds reserved PDF hex buffer.');
  }

  const paddedHex = sigHex.padEnd(SIGNATURE_HEX_LENGTH, '0');
  const sigHexEncoded = encoder.encode(paddedHex);
  pdfBytes.set(sigHexEncoded, contentsOpenIdx + 1);

  return {
    signedPdfBytes: pdfBytes,
    metadata: {
      generatedAtIso: signingDate.toISOString(),
      generatedAtDisplay: formatDisplayTimestamp(signingDate),
      adobeDate: formatAdobeTimestamp(signingDate),
      documentId: `CPR-${sha256Digest.slice(0, 12)}`,
      sha256Digest,
      fingerprintSha256: identity.fingerprintSha256,
      certSerial: identity.serialNumber,
      signerName: identity.commonName,
      signerId: identity.supervisorId,
    },
  };
}

function getDerTotalLength(bytes: Uint8Array): number {
  if (bytes.length < 2 || bytes[0] !== 0x30) return bytes.length;
  const lenByte = bytes[1];
  if ((lenByte & 0x80) === 0) {
    return 2 + lenByte;
  }
  const numBytes = lenByte & 0x7f;
  if (numBytes === 0 || numBytes > 4 || 2 + numBytes > bytes.length) {
    return bytes.length;
  }
  let len = 0;
  for (let i = 0; i < numBytes; i++) {
    len = (len << 8) | bytes[2 + i];
  }
  return 2 + numBytes + len;
}

export function verifyPdfSignature(pdfBytes: Uint8Array): SignatureVerificationResult {
  const decoder = new TextDecoder('latin1');
  const pdfText = decoder.decode(pdfBytes);

  const byteRangeMatch = pdfText.match(
    /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/
  );
  const contentsMatch = pdfText.match(/\/Contents\s*<([0-9a-fA-F]+)>/);

  if (!byteRangeMatch || !contentsMatch) {
    return {
      valid: false,
      hasSignature: false,
      digestMatches: false,
      cryptoSignatureValid: false,
      signerName: '',
      signerOrganization: '',
      signerUnit: '',
      certSerial: '',
      fingerprintSha256: '',
      signedAt: '',
      reason: '',
      location: '',
      documentSha256: '',
      byteRange: null,
      error: 'No PKCS#7 PDF digital signature dictionary (/ByteRange & /Contents) found in this file.',
    };
  }

  const b0 = Number(byteRangeMatch[1]);
  const b1 = Number(byteRangeMatch[2]);
  const b2 = Number(byteRangeMatch[3]);
  const b3 = Number(byteRangeMatch[4]);
  const byteRange: [number, number, number, number] = [b0, b1, b2, b3];

  const reasonMatch = pdfText.match(/\/Reason\s*\(([^)]*)\)/);
  const locationMatch = pdfText.match(/\/Location\s*\(([^)]*)\)/);

  if (b0 + b1 > pdfBytes.length || b2 + b3 > pdfBytes.length) {
    return {
      valid: false,
      hasSignature: true,
      digestMatches: false,
      cryptoSignatureValid: false,
      signerName: '',
      signerOrganization: '',
      signerUnit: '',
      certSerial: '',
      fingerprintSha256: '',
      signedAt: '',
      reason: reasonMatch?.[1] ?? '',
      location: locationMatch?.[1] ?? '',
      documentSha256: '',
      byteRange,
      error: 'PDF ByteRange extends past end of file (file may be truncated or corrupted).',
    };
  }

  try {
    const hex = contentsMatch[1];
    const rawDerBinary = forge.util.hexToBytes(hex);
    const rawDerBytes = binaryStringToUint8(rawDerBinary);
    const derLength = getDerTotalLength(rawDerBytes);
    const trimmedDer = rawDerBinary.slice(0, derLength);

    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(trimmedDer, 'raw'));
    const p7 = forge.pkcs7.messageFromAsn1(asn1) as unknown as {
      certificates: forge.pki.Certificate[];
      rawCapture: {
        authenticatedAttributes: forge.asn1.Asn1[];
        signature: string;
      };
    };

    const cert = p7.certificates?.[0];
    if (!cert) {
      throw new Error('No X.509 signer certificate embedded in PKCS#7 container.');
    }

    const cnAttr = cert.subject.getField('CN');
    const oAttr = cert.subject.getField('O');
    const ouAttr = cert.subject.getField('OU');
    const fingerprintSha256 = computeCertFingerprint(cert);

    // Recompute SHA-256 of signed ByteRange segments
    const part1 = pdfBytes.subarray(b0, b0 + b1);
    const part2 = pdfBytes.subarray(b2, b2 + b3);
    const combinedSigned = new Uint8Array(part1.length + part2.length);
    combinedSigned.set(part1, 0);
    combinedSigned.set(part2, part1.length);

    const docMd = forge.md.sha256.create();
    docMd.update(uint8ToBinaryString(combinedSigned), 'raw');
    const computedDocDigestBytes = docMd.digest().getBytes();
    const documentSha256 = forge.util.bytesToHex(computedDocDigestBytes).toUpperCase();

    // Extract messageDigest and signingTime from authenticatedAttributes
    const authAttrs = p7.rawCapture?.authenticatedAttributes ?? [];
    let embeddedDigestBytes = '';
    let signedAt = '';

    for (const attr of authAttrs) {
      const children = attr.value as forge.asn1.Asn1[];
      if (!Array.isArray(children) || children.length < 2) continue;
      const oid = forge.asn1.derToOid(children[0].value as string);
      if (oid === forge.pki.oids.messageDigest) {
        const setChildren = children[1].value as forge.asn1.Asn1[];
        if (Array.isArray(setChildren) && setChildren[0]) {
          embeddedDigestBytes = setChildren[0].value as string;
        }
      } else if (oid === forge.pki.oids.signingTime) {
        const setChildren = children[1].value as forge.asn1.Asn1[];
        if (Array.isArray(setChildren) && setChildren[0]) {
          const timeVal = setChildren[0];
          try {
            if (timeVal.type === forge.asn1.Type.UTCTIME) {
              signedAt = formatDisplayTimestamp(forge.asn1.utcTimeToDate(timeVal.value as string));
            } else if (timeVal.type === forge.asn1.Type.GENERALIZEDTIME) {
              signedAt = formatDisplayTimestamp(
                forge.asn1.generalizedTimeToDate(timeVal.value as string)
              );
            }
          } catch {
            signedAt = String(timeVal.value ?? '');
          }
        }
      }
    }

    const digestMatches =
      Boolean(embeddedDigestBytes) && embeddedDigestBytes === computedDocDigestBytes;

    // Verify RSA signature over DER-encoded SET of authenticatedAttributes
    const attrsSet = forge.asn1.create(
      forge.asn1.Class.UNIVERSAL,
      forge.asn1.Type.SET,
      true,
      authAttrs
    );
    const attrsDer = forge.asn1.toDer(attrsSet).getBytes();
    const attrsMd = forge.md.sha256.create();
    attrsMd.update(attrsDer, 'raw');

    const rsaPublicKey = cert.publicKey as forge.pki.rsa.PublicKey;
    const cryptoSignatureValid = rsaPublicKey.verify(
      attrsMd.digest().getBytes(),
      p7.rawCapture.signature
    );

    const valid = digestMatches && cryptoSignatureValid;

    return {
      valid,
      hasSignature: true,
      digestMatches,
      cryptoSignatureValid,
      signerName: String(cnAttr?.value ?? 'Unknown Signer'),
      signerOrganization: String(oAttr?.value ?? ''),
      signerUnit: String(ouAttr?.value ?? ''),
      certSerial: cert.serialNumber?.toUpperCase() ?? '',
      fingerprintSha256,
      signedAt,
      reason: reasonMatch?.[1] ?? '',
      location: locationMatch?.[1] ?? '',
      documentSha256,
      byteRange,
      error: valid
        ? undefined
        : !digestMatches
        ? 'Document bytes were modified after signing (SHA-256 digest mismatch).'
        : 'Cryptographic RSA signature verification failed.',
    };
  } catch (err) {
    return {
      valid: false,
      hasSignature: true,
      digestMatches: false,
      cryptoSignatureValid: false,
      signerName: '',
      signerOrganization: '',
      signerUnit: '',
      certSerial: '',
      fingerprintSha256: '',
      signedAt: '',
      reason: reasonMatch?.[1] ?? '',
      location: locationMatch?.[1] ?? '',
      documentSha256: '',
      byteRange,
      error: err instanceof Error ? err.message : 'Failed to parse PKCS#7 signature structure.',
    };
  }
}
