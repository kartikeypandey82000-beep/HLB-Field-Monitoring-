import {
  formatAdobeTimestamp,
  formatDisplayTimestamp,
  formatFingerprint,
  getOrCreateSigningIdentity,
} from '../crypto/pdfSigner';
import { formatCurrentDateDdMmYyyy } from '../data/defaultEntries';
import { EbEntry, HlbStatus, SupervisorInfo, TableColumn } from '../types/census';
import { getEnhancedEmblemCanvas, loadCensusLogoImage } from './watermarkAsset';

function getColumnWeight(col: TableColumn): number {
  switch (col.kind) {
    case 'sno':
      return 25;
    case 'ebNo':
      return 48;
    case 'village':
      return 128;
    case 'enumeratorName':
      return 96;
    case 'mobile':
      return 66;
    case 'synced':
      return 66;
    case 'syncedBySupervisor':
      return 66;
    case 'hlbStatus':
      return 68;
    case 'custom':
    default:
      return 72;
  }
}

function getCellValue(entry: EbEntry, col: TableColumn): string {
  switch (col.kind) {
    case 'sno':
      return String(entry.sno);
    case 'ebNo':
      return entry.ebNo.trim() || '—';
    case 'village':
      return entry.village.trim() || '—';
    case 'enumeratorName':
      return entry.enumeratorName.trim() || '—';
    case 'mobile':
      return (entry.mobile ?? '').trim() || '—';
    case 'synced':
      return entry.synced.trim() || '—';
    case 'syncedBySupervisor':
      return (
        (entry.syncedBySupervisor ?? '').trim() ||
        (entry.customValues?.[col.id] ?? '').trim() ||
        '—'
      );
    case 'hlbStatus':
      return entry.hlbStatus;
    case 'custom':
      return (entry.customValues?.[col.id] ?? '').trim() || '—';
  }
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontWeight: string,
  baseSize: number,
  fontFamily: string,
  color: string,
  align: CanvasTextAlign = 'left'
) {
  let size = baseSize;
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  while (size > 18 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, maxWidth);
}

export async function generateFullHdReportImage(
  supervisor: SupervisorInfo,
  entries: EbEntry[],
  columns: TableColumn[],
  signingDate: Date = new Date()
): Promise<Blob> {
  const identity = await getOrCreateSigningIdentity(supervisor);
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  // Full HD+ 300-DPI Canvas (2480px wide)
  const W = 2480;
  const margin = 128;
  const CW = W - margin * 2; // 2224

  const rowH = 114;
  const headerH = 122;
  const bannerH = 220;
  const supBoxH = 250;
  const tallyH = 114;
  const footerH = 380;

  const totalH = Math.max(
    1920,
    margin +
      bannerH +
      46 +
      supBoxH +
      46 +
      tallyH +
      46 +
      headerH +
      entries.length * rowH +
      84 +
      footerH +
      margin
  );

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for Full HD image export.');
  }

  const sansFont = '"Public Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const displayFont = '"Plus Jakarta Sans", "Noto Sans Devanagari", system-ui, sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, monospace';

  // Background + Radial Azure Sheen + High-DPI Undistorted Census of India 2027 Watermark
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, totalH);

  const grad = ctx.createRadialGradient(W / 2, totalH * 0.48, W * 0.05, W / 2, totalH * 0.48, W * 0.65);
  grad.addColorStop(0, 'rgba(224, 236, 252, 0.2)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, totalH);

  const [censusImg, enhancedEmblem] = await Promise.all([
    loadCensusLogoImage(),
    getEnhancedEmblemCanvas(),
  ]);
  if (enhancedEmblem) {
    const aspect = enhancedEmblem.width / (enhancedEmblem.height || 1);
    let drawW = W * 0.9;
    let drawH = drawW / aspect;
    const maxH = totalH * 0.66;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    const wmX = Math.round((W - drawW) / 2);
    const wmY = Math.round(totalH * 0.49 - drawH / 2);
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(enhancedEmblem, wmX, wmY, Math.round(drawW), Math.round(drawH));
    ctx.restore();
  }

  // Executive double-line outer page frame
  ctx.strokeStyle = '#BCCCE0';
  ctx.lineWidth = 4;
  ctx.strokeRect(58, 58, W - 116, totalH - 116);
  ctx.strokeStyle = '#DCE6F2';
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 72, W - 144, totalH - 144);

  let y = margin;

  // 1. Top Banner with Emblem & Tricolor Bottom Accent
  ctx.fillStyle = '#0C3663';
  ctx.fillRect(margin, y, CW, bannerH);

  ctx.fillStyle = 'rgba(10, 40, 78, 0.35)';
  ctx.fillRect(margin, y, CW, 66);

  // Tricolor accent bar at bottom of banner
  const thirdW = CW / 3;
  ctx.fillStyle = '#FF9933';
  ctx.fillRect(margin, y + bannerH - 10, thirdW, 10);
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(margin + thirdW, y + bannerH - 10, thirdW, 10);
  ctx.fillStyle = '#138808';
  ctx.fillRect(margin + thirdW * 2, y + bannerH - 10, thirdW, 10);

  let titleLeftX = margin + 54;
  if (censusImg) {
    const badgeR = 74;
    const badgeX = margin + 54 + badgeR;
    const badgeY = y + (bannerH - 10) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, badgeR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();
    ctx.clip();
    const imgAspect =
      (censusImg.naturalWidth || censusImg.width || 1) /
      (censusImg.naturalHeight || censusImg.height || 1);
    const maxBox = badgeR * 2 - 22;
    const bw = imgAspect >= 1 ? maxBox : maxBox * imgAspect;
    const bh = imgAspect >= 1 ? maxBox / imgAspect : maxBox;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(censusImg, badgeX - bw / 2, badgeY - bh / 2, bw, bh);
    ctx.restore();
    titleLeftX = badgeX + badgeR + 40;
  }

  ctx.fillStyle = '#BFDBFE';
  ctx.font = `700 32px ${displayFont}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HLB FIELD MONITORING', titleLeftX, y + 66);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 60px ${displayFont}`;
  ctx.fillText('CENSUS PROGRESS REPORT', titleLeftX, y + 140);

  const dateFormatted = formatCurrentDateDdMmYyyy(signingDate);
  const dateText = `Date: ${dateFormatted}`;
  ctx.font = `700 36px ${monoFont}`;
  const dateBoxW = ctx.measureText(dateText).width + 64;
  const dateBoxH = 74;
  const dateBoxX = W - margin - 48 - dateBoxW;
  const dateBoxY = y + (bannerH - 10 - dateBoxH) / 2;
  ctx.fillStyle = '#0A2447';
  ctx.fillRect(dateBoxX, dateBoxY, dateBoxW, dateBoxH);
  ctx.strokeStyle = '#528AC7';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(dateBoxX, dateBoxY, dateBoxW, dateBoxH);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(dateText, dateBoxX + dateBoxW / 2, dateBoxY + dateBoxH / 2);

  y += bannerH + 46;

  // 2. Supervisor Details Grid (translucent white)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fillRect(margin, y, CW, supBoxH);
  ctx.strokeStyle = '#7D91AB';
  ctx.lineWidth = 3;
  ctx.strokeRect(margin, y, CW, supBoxH);

  // Left navy accent stripe
  ctx.fillStyle = '#0C3663';
  ctx.fillRect(margin, y, 12, supBoxH);

  const midX = margin + CW * 0.52;
  const midY = y + supBoxH / 2;

  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(margin, midY);
  ctx.lineTo(margin + CW, midY);
  ctx.moveTo(midX, y);
  ctx.lineTo(midX, y + supBoxH);
  ctx.stroke();

  const labelColor = '#64748B';
  const inkColor = '#0F172A';

  // Cell 1
  ctx.fillStyle = labelColor;
  ctx.font = `700 28px ${sansFont}`;
  ctx.textAlign = 'left';
  ctx.fillText('SUPERVISOR NAME', margin + 46, y + 40);
  drawFittedText(
    ctx,
    supervisor.name.trim() || '—',
    margin + 46,
    y + 88,
    CW * 0.52 - 86,
    '700',
    40,
    displayFont,
    inkColor,
    'left'
  );

  // Cell 2
  ctx.fillStyle = labelColor;
  ctx.font = `700 28px ${sansFont}`;
  ctx.fillText('SUPERVISOR ID', midX + 40, y + 40);
  drawFittedText(
    ctx,
    supervisor.id.trim() || '—',
    midX + 40,
    y + 88,
    CW * 0.48 - 80,
    '700',
    40,
    monoFont,
    inkColor,
    'left'
  );

  // Cell 3
  ctx.fillStyle = labelColor;
  ctx.font = `700 28px ${sansFont}`;
  ctx.fillText('REPORT DATE', margin + 46, midY + 40);
  drawFittedText(
    ctx,
    dateFormatted,
    margin + 46,
    midY + 88,
    CW * 0.52 - 86,
    '700',
    38,
    monoFont,
    inkColor,
    'left'
  );

  // Cell 4
  const generatedDisplay = formatDisplayTimestamp(signingDate);
  ctx.fillStyle = labelColor;
  ctx.font = `700 28px ${sansFont}`;
  ctx.fillText('REPORT GENERATED ON', midX + 40, midY + 40);
  drawFittedText(
    ctx,
    generatedDisplay,
    midX + 40,
    midY + 88,
    CW * 0.48 - 80,
    '700',
    36,
    monoFont,
    inkColor,
    'left'
  );

  y += supBoxH + 46;

  // 3. Summary Tally Strip with Colored Top Accent Bars
  const completedCount = entries.filter((e) => e.hlbStatus === HlbStatus.COMPLETED).length;
  const inProgressCount = entries.filter((e) => e.hlbStatus === HlbStatus.IN_PROGRESS).length;
  const notStartedCount = entries.filter((e) => e.hlbStatus === HlbStatus.NOT_STARTED).length;

  ctx.fillStyle = 'rgba(241, 245, 249, 0.84)';
  ctx.fillRect(margin, y, CW, tallyH);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(margin, y, CW, tallyH);

  const tallyItems = [
    { label: `Total EBs: ${entries.length}`, color: '#0C3663', accent: '#0C3663' },
    { label: `Completed: ${completedCount}`, color: '#0F783C', accent: '#16A34A' },
    { label: `In Progress: ${inProgressCount}`, color: '#AD4F07', accent: '#D97706' },
    { label: `Not Started: ${notStartedCount}`, color: '#B91C1C', accent: '#DC2626' },
  ];

  const tallyColW = CW / tallyItems.length;
  tallyItems.forEach((item, idx) => {
    const cx = margin + idx * tallyColW;
    ctx.fillStyle = item.accent;
    ctx.fillRect(cx, y, tallyColW, 9);
    if (idx > 0) {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + tallyH);
      ctx.stroke();
    }
    ctx.fillStyle = item.color;
    ctx.font = `700 34px ${monoFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(item.label, cx + tallyColW / 2, y + tallyH / 2 + 4);
  });

  y += tallyH + 46;

  // 4. Table
  const activeCols = columns.length > 0 ? columns : [];
  const totalWeight = activeCols.reduce((sum, c) => sum + getColumnWeight(c), 0) || 1;
  const colWidths = activeCols.map((c) => (getColumnWeight(c) / totalWeight) * CW);

  const tableTop = y;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(margin, y, CW, headerH);

  let cx = margin;
  for (let c = 0; c < activeCols.length; c++) {
    const col = activeCols[c];
    const cw = colWidths[c];
    if (c > 0) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + headerH);
      ctx.stroke();
    }
    const isLeft = col.kind === 'village' || col.kind === 'enumeratorName';
    const baseSize = activeCols.length > 7 ? 27 : 31;
    const maxW = cw - 30;
    ctx.font = `700 ${baseSize}px ${sansFont}`;
    const words = col.label.trim().split(/\s+/);
    if (ctx.measureText(col.label).width > maxW && words.length > 1) {
      let bestLines: [string, string] = [col.label, ''];
      let bestMaxW = Infinity;
      for (let i = 1; i < words.length; i++) {
        const l1 = words.slice(0, i).join(' ');
        const l2 = words.slice(i).join(' ');
        const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width);
        if (w < bestMaxW) {
          bestMaxW = w;
          bestLines = [l1, l2];
        }
      }
      const lineSize = activeCols.length > 7 ? 25 : 28;
      drawFittedText(
        ctx,
        bestLines[0],
        isLeft ? cx + 22 : cx + cw / 2,
        y + headerH / 2 - 19,
        maxW,
        '700',
        lineSize,
        sansFont,
        '#FFFFFF',
        isLeft ? 'left' : 'center'
      );
      drawFittedText(
        ctx,
        bestLines[1],
        isLeft ? cx + 22 : cx + cw / 2,
        y + headerH / 2 + 19,
        maxW,
        '700',
        lineSize,
        sansFont,
        '#FFFFFF',
        isLeft ? 'left' : 'center'
      );
    } else {
      drawFittedText(
        ctx,
        col.label,
        isLeft ? cx + 22 : cx + cw / 2,
        y + headerH / 2,
        maxW,
        '700',
        baseSize,
        sansFont,
        '#FFFFFF',
        isLeft ? 'left' : 'center'
      );
    }
    cx += cw;
  }

  y += headerH;

  for (let r = 0; r < entries.length; r++) {
    const row = entries[r];
    if (r % 2 === 1) {
      ctx.fillStyle = 'rgba(224, 236, 252, 0.16)';
      ctx.fillRect(margin, y, CW, rowH);
    }

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(margin, y + rowH);
    ctx.lineTo(margin + CW, y + rowH);
    ctx.stroke();

    let vx = margin;
    for (let c = 0; c < activeCols.length; c++) {
      const col = activeCols[c];
      const cw = colWidths[c];
      if (c > 0) {
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(vx, y);
        ctx.lineTo(vx, y + rowH);
        ctx.stroke();
      }

      const val = getCellValue(row, col);

      if (col.kind === 'hlbStatus') {
        let bg = 'transparent';
        let bdr = 'transparent';
        let fg = '#64748B';
        if (row.hlbStatus === HlbStatus.COMPLETED) {
          bg = 'rgba(236, 253, 245, 0.9)';
          bdr = '#86EFAC';
          fg = '#15803D';
        } else if (row.hlbStatus === HlbStatus.IN_PROGRESS) {
          bg = 'rgba(255, 251, 235, 0.9)';
          bdr = '#FCD34D';
          fg = '#B45309';
        } else if (row.hlbStatus === HlbStatus.NOT_STARTED) {
          bg = 'rgba(254, 242, 242, 0.9)';
          bdr = '#FCA5A5';
          fg = '#B91C1C';
        }
        if (bg !== 'transparent') {
          ctx.fillStyle = bg;
          ctx.fillRect(vx + 10, y + 12, cw - 20, rowH - 24);
          ctx.strokeStyle = bdr;
          ctx.lineWidth = 2;
          ctx.strokeRect(vx + 10, y + 12, cw - 20, rowH - 24);
        }
        drawFittedText(
          ctx,
          val,
          vx + cw / 2,
          y + rowH / 2,
          cw - 28,
          row.hlbStatus === HlbStatus.NONE ? '500' : '700',
          row.hlbStatus === HlbStatus.NONE ? 34 : 28,
          sansFont,
          fg,
          'center'
        );
      } else {
        const isLeft = col.kind === 'village' || col.kind === 'enumeratorName';
        const isMono = col.kind === 'sno' || col.kind === 'ebNo' || col.kind === 'mobile';
        const isBold =
          col.kind === 'sno' ||
          col.kind === 'ebNo' ||
          col.kind === 'mobile' ||
          col.kind === 'enumeratorName' ||
          ((col.kind === 'synced' || col.kind === 'syncedBySupervisor') &&
            val !== '—');
        const fg = col.kind === 'sno' || val === '—' ? '#334155' : '#0A1224';
        drawFittedText(
          ctx,
          val,
          isLeft ? vx + 22 : vx + cw / 2,
          y + rowH / 2,
          cw - 32,
          isBold ? '700' : '600',
          col.kind === 'mobile' ? 30 : isMono ? 34 : 32,
          isMono ? monoFont : sansFont,
          fg,
          isLeft ? 'left' : 'center'
        );
      }
      vx += cw;
    }

    y += rowH;
  }

  // Outer Table Border
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(margin, tableTop, CW, y - tableTop);

  // 5. Footer: Cert Serial + Key SHA-256 (Left) & Attractive Signature Valid Seal (Right)
  const sigBoxW = 1040;
  const sigBoxH = 356;
  const sigBoxX = margin + CW - sigBoxW;
  const sigBoxY = y + 72;

  // Left: Cert Serial & Key SHA-256
  ctx.fillStyle = '#64748B';
  ctx.font = `500 30px ${monoFont}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Cert Serial: ${identity.serialNumber}`, margin, sigBoxY + sigBoxH - 90);
  ctx.fillText(
    `Key SHA-256: ${formatFingerprint(identity.fingerprintSha256).slice(0, 39)}`,
    margin,
    sigBoxY + sigBoxH - 42
  );

  // Right: Executive Signature Seal Card
  ctx.fillStyle = '#F2FBF5';
  ctx.fillRect(sigBoxX, sigBoxY, sigBoxW, sigBoxH);
  ctx.strokeStyle = '#15803D';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(sigBoxX, sigBoxY, sigBoxW, sigBoxH);

  // Inner double hairline border
  ctx.strokeStyle = '#A7E3BB';
  ctx.lineWidth = 2;
  ctx.strokeRect(sigBoxX + 12, sigBoxY + 12, sigBoxW - 24, sigBoxH - 24);

  // Top Header Band
  const sealHdrH = 114;
  ctx.fillStyle = '#E6F7EC';
  ctx.fillRect(sigBoxX + 12, sigBoxY + 12, sigBoxW - 24, sealHdrH);
  ctx.strokeStyle = '#A7E3BB';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sigBoxX + 12, sigBoxY + 12 + sealHdrH);
  ctx.lineTo(sigBoxX + sigBoxW - 12, sigBoxY + 12 + sealHdrH);
  ctx.stroke();

  // Halo + Green Checkmark Badge
  const bx = sigBoxX + 88;
  const by = sigBoxY + 12 + sealHdrH / 2;

  ctx.fillStyle = '#D1FAE5';
  ctx.beginPath();
  ctx.arc(bx, by, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#16A34A';
  ctx.beginPath();
  ctx.arc(bx, by, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx - 16, by + 1);
  ctx.lineTo(bx - 4, by + 14);
  ctx.lineTo(bx + 18, by - 13);
  ctx.stroke();

  // Watermark Seal Stamp on Right Bottom
  const wmx = sigBoxX + sigBoxW - 104;
  const wmy = sigBoxY + sigBoxH - 100;
  ctx.strokeStyle = '#CBEAD5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(wmx, wmy, 64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wmx, wmy, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#86C99E';
  ctx.font = `700 18px ${displayFont}`;
  ctx.textAlign = 'center';
  ctx.fillText('VERIFIED', wmx, wmy);

  // Header Text
  ctx.fillStyle = '#065F46';
  ctx.font = `700 44px ${displayFont}`;
  ctx.textAlign = 'left';
  ctx.fillText('Signature valid', sigBoxX + 160, by - 12);

  ctx.fillStyle = '#15803D';
  ctx.font = `700 22px ${displayFont}`;
  ctx.fillText('DIGITALLY CERTIFIED DOCUMENT', sigBoxX + 160, by + 26);

  // Signer Details
  const signerName = supervisor.name.trim() || 'Kishor Kumar Pandey';
  const supId = supervisor.id.trim() || '—';
  const adobeDate = formatAdobeTimestamp(signingDate);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 26px ${sansFont}`;
  ctx.fillText('Digitally signed by:', sigBoxX + 44, sigBoxY + 166);

  drawFittedText(
    ctx,
    signerName,
    sigBoxX + 44,
    sigBoxY + 210,
    sigBoxW - 220,
    '700',
    36,
    displayFont,
    '#0F172A',
    'left'
  );

  ctx.fillStyle = '#065F46';
  ctx.font = `700 30px ${monoFont}`;
  ctx.fillText(`Supervisor ID: ${supId}`, sigBoxX + 44, sigBoxY + 260);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 27px ${monoFont}`;
  ctx.fillText(`Date: ${adobeDate}`, sigBoxX + 44, sigBoxY + 306);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to render Full HD report image.'));
      },
      'image/png',
      1.0
    );
  });
}
