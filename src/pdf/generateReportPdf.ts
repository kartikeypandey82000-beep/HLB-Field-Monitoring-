import {
  PDFArray,
  PDFDocument,
  PDFFont,
  PDFHexString,
  PDFName,
  PDFPage,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import {
  formatAdobeTimestamp,
  formatDisplayTimestamp,
  formatFingerprint,
  getOrCreateSigningIdentity,
  getSignaturePlaceholderHex,
  signPreparedPdfBytes,
} from '../crypto/pdfSigner';
import { formatCurrentDateDdMmYyyy } from '../data/defaultEntries';
import {
  EbEntry,
  HlbStatus,
  SignedPdfMetadata,
  SupervisorInfo,
  TableColumn,
} from '../types/census';
import {
  buildBannerBadgePng,
  buildStretchedFadedWatermarkPng,
} from './watermarkAsset';

function hasNonLatin1(text: string): boolean {
  return /[^\u0000-\u00FF]/.test(text);
}

function toWinAnsiSafe(text: string, fallback = '—'): string {
  const cleaned = text.replace(/[^\u0020-\u007E\u00A0-\u00FF]/g, '').trim();
  return cleaned || fallback;
}

function formatPdfDateString(date: Date): string {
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
  return `D:${yyyy}${mm}${dd}${hh}${min}${ss}${sign}${offH}'${offM}'`;
}

async function renderTextToPngBytes(
  text: string,
  options: {
    fontSizePx: number;
    fontWeight?: string;
    color?: string;
    maxWidthPx?: number;
    align?: 'left' | 'center' | 'right';
  }
): Promise<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }> {
  const scale = 4;
  const fontSize = options.fontSizePx;
  const weight = options.fontWeight ?? '600';
  const color = options.color ?? '#0F172A';
  const fontFamily = '"Noto Sans Devanagari", "Public Sans", sans-serif';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for text rendering.');
  }

  ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
  const measured = ctx.measureText(text);
  const paddingX = 4;
  const textWidth = Math.min(
    Math.ceil(measured.width) + paddingX * 2,
    options.maxWidthPx ?? 600
  );
  const textHeight = Math.ceil(fontSize * 1.45);

  canvas.width = Math.max(1, textWidth * scale);
  canvas.height = Math.max(1, textHeight * scale);

  ctx.scale(scale, scale);
  ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';

  let x = paddingX;
  if (options.align === 'center') {
    ctx.textAlign = 'center';
    x = textWidth / 2;
  } else if (options.align === 'right') {
    ctx.textAlign = 'right';
    x = textWidth - paddingX;
  } else {
    ctx.textAlign = 'left';
  }

  ctx.fillText(text, x, textHeight / 2 + 0.5, textWidth - paddingX * 2);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode text PNG.'));
    }, 'image/png');
  });

  const buffer = await blob.arrayBuffer();
  return {
    pngBytes: new Uint8Array(buffer),
    widthPt: textWidth,
    heightPt: textHeight,
  };
}

async function drawSmartText(
  pdfDoc: PDFDocument,
  page: PDFPage,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: Awaited<ReturnType<PDFDocument['embedFont']>>;
    color?: ReturnType<typeof rgb>;
    hexColor?: string;
    bold?: boolean;
    maxWidth?: number;
    align?: 'left' | 'center' | 'right';
  }
) {
  const safeText = text || '—';
  if (!hasNonLatin1(safeText)) {
    let drawX = opts.x;
    if (opts.align === 'center' && opts.maxWidth) {
      const w = opts.font.widthOfTextAtSize(safeText, opts.size);
      drawX = opts.x + (opts.maxWidth - w) / 2;
    } else if (opts.align === 'right' && opts.maxWidth) {
      const w = opts.font.widthOfTextAtSize(safeText, opts.size);
      drawX = opts.x + opts.maxWidth - w;
    }
    page.drawText(safeText, {
      x: drawX,
      y: opts.y,
      size: opts.size,
      font: opts.font,
      color: opts.color ?? rgb(0.06, 0.09, 0.16),
    });
    return;
  }

  const { pngBytes, widthPt, heightPt } = await renderTextToPngBytes(safeText, {
    fontSizePx: opts.size,
    fontWeight: opts.bold ? '700' : '500',
    color: opts.hexColor ?? '#0F172A',
    maxWidthPx: opts.maxWidth,
    align: opts.align,
  });
  const image = await pdfDoc.embedPng(pngBytes);
  let drawX = opts.x;
  if (opts.align === 'center' && opts.maxWidth) {
    drawX = opts.x + (opts.maxWidth - widthPt) / 2;
  } else if (opts.align === 'right' && opts.maxWidth) {
    drawX = opts.x + opts.maxWidth - widthPt;
  }
  page.drawImage(image, {
    x: drawX,
    y: opts.y - opts.size * 0.25,
    width: widthPt,
    height: heightPt,
  });
}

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

function splitHeaderLines(
  label: string,
  maxWidth: number,
  font: PDFFont,
  fontSize: number
): string[] {
  if (hasNonLatin1(label) || font.widthOfTextAtSize(label, fontSize) <= maxWidth) {
    return [label];
  }
  const words = label.trim().split(/\s+/);
  if (words.length <= 1) return [label];

  let bestLines: [string, string] = [label, ''];
  let bestMaxW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const w = Math.max(
      font.widthOfTextAtSize(l1, fontSize),
      font.widthOfTextAtSize(l2, fontSize)
    );
    if (w < bestMaxW) {
      bestMaxW = w;
      bestLines = [l1, l2];
    }
  }
  return bestLines[1] ? bestLines : [label];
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

export async function generateSignedReportPdf(
  supervisor: SupervisorInfo,
  entries: EbEntry[],
  columns: TableColumn[],
  signingDate: Date = new Date()
): Promise<{ pdfBytes: Uint8Array; metadata: SignedPdfMetadata }> {
  const identity = await getOrCreateSigningIdentity(supervisor);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('Census Progress Report - HLB Field Monitoring');
  pdfDoc.setAuthor(toWinAnsiSafe(supervisor.name, 'HLB Supervisor'));
  pdfDoc.setSubject('Census Daily HLB Progress Report');
  pdfDoc.setCreator('Census Progress Report Generator');
  pdfDoc.setCreationDate(signingDate);
  pdfDoc.setModificationDate(signingDate);

  // A4 Portrait (595.28 x 841.89 pt)
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 32;
  const contentWidth = pageWidth - margin * 2; // 531.28

  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const navy = rgb(0.05, 0.21, 0.39); // #0C3663
  const navyDeep = rgb(0.04, 0.16, 0.31);
  const ink = rgb(0.04, 0.07, 0.14); // #0A1224 - high contrast over watermark
  const muted = rgb(0.24, 0.3, 0.39); // #3D4D63
  const border = rgb(0.75, 0.81, 0.88);
  const borderDark = rgb(0.45, 0.53, 0.64);
  const rowAlt = rgb(0.93, 0.96, 0.99);
  const headerFill = rgb(0.94, 0.96, 0.99);
  const white = rgb(1, 1, 1);

  // 0. Stretched Faded Census of India 2027 Full-Page Background Watermark
  const [watermarkBytes, badgeBytes] = await Promise.all([
    buildStretchedFadedWatermarkPng(1488, 2105, 0.09),
    buildBannerBadgePng(180),
  ]);

  if (watermarkBytes) {
    const wmImg = await pdfDoc.embedPng(watermarkBytes);
    page.drawImage(wmImg, {
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
    });
  }

  // Executive double-line outer page frame
  page.drawRectangle({
    x: 15,
    y: 15,
    width: pageWidth - 30,
    height: pageHeight - 30,
    borderColor: rgb(0.74, 0.81, 0.9),
    borderWidth: 1,
  });
  page.drawRectangle({
    x: 18.5,
    y: 18.5,
    width: pageWidth - 37,
    height: pageHeight - 37,
    borderColor: rgb(0.86, 0.9, 0.95),
    borderWidth: 0.5,
  });

  let cursorY = pageHeight - margin;

  // 1. Top Official Banner with Emblem & Tricolor Accent Bar
  const bannerHeight = 60;
  page.drawRectangle({
    x: margin,
    y: cursorY - bannerHeight,
    width: contentWidth,
    height: bannerHeight,
    color: navy,
  });

  // Subtle top highlight band inside banner
  page.drawRectangle({
    x: margin,
    y: cursorY - 18,
    width: contentWidth,
    height: 18,
    color: navyDeep,
    opacity: 0.35,
  });

  // 3-part subtle Tricolor accent bar at bottom of banner
  const stripeH = 2.5;
  const thirdW = contentWidth / 3;
  page.drawRectangle({
    x: margin,
    y: cursorY - bannerHeight,
    width: thirdW,
    height: stripeH,
    color: rgb(1, 0.6, 0.2), // Saffron
  });
  page.drawRectangle({
    x: margin + thirdW,
    y: cursorY - bannerHeight,
    width: thirdW,
    height: stripeH,
    color: rgb(0.96, 0.98, 1), // White
  });
  page.drawRectangle({
    x: margin + thirdW * 2,
    y: cursorY - bannerHeight,
    width: thirdW,
    height: stripeH,
    color: rgb(0.07, 0.53, 0.03), // India Green
  });

  let titleLeftX = margin + 14;
  if (badgeBytes) {
    const badgeImg = await pdfDoc.embedPng(badgeBytes);
    const badgeSize = 40;
    page.drawImage(badgeImg, {
      x: margin + 12,
      y: cursorY - bannerHeight + (bannerHeight - badgeSize) / 2 + 1,
      width: badgeSize,
      height: badgeSize,
    });
    titleLeftX = margin + 62;
  }

  page.drawText('HLB FIELD MONITORING', {
    x: titleLeftX,
    y: cursorY - 20,
    size: 8.5,
    font: fontBold,
    color: rgb(0.75, 0.87, 0.99),
  });

  page.drawText('CENSUS PROGRESS REPORT', {
    x: titleLeftX,
    y: cursorY - 41,
    size: 16.5,
    font: fontBold,
    color: white,
  });

  const dateFormatted = formatCurrentDateDdMmYyyy(signingDate);
  const topRightDate = `Date: ${dateFormatted}`;
  const dateW = fontBold.widthOfTextAtSize(topRightDate, 9.5);
  const pillW = dateW + 18;
  page.drawRectangle({
    x: margin + contentWidth - pillW - 12,
    y: cursorY - 39,
    width: pillW,
    height: 20,
    color: rgb(0.04, 0.14, 0.28),
    borderColor: rgb(0.32, 0.54, 0.78),
    borderWidth: 0.7,
  });
  page.drawText(topRightDate, {
    x: margin + contentWidth - pillW - 3,
    y: cursorY - 32.5,
    size: 9.5,
    font: fontBold,
    color: white,
  });

  cursorY -= bannerHeight + 12;

  // 2. Supervisor Info Grid (translucent so background watermark shines through)
  const supBoxH = 64;
  page.drawRectangle({
    x: margin,
    y: cursorY - supBoxH,
    width: contentWidth,
    height: supBoxH,
    borderColor: borderDark,
    borderWidth: 0.9,
    borderOpacity: 1,
    color: white,
    opacity: 0.48,
  });

  // Left navy accent strip on Supervisor card
  page.drawRectangle({
    x: margin,
    y: cursorY - supBoxH,
    width: 3,
    height: supBoxH,
    color: navy,
  });

  const midX = margin + contentWidth * 0.52;
  const midY = cursorY - supBoxH / 2;

  page.drawLine({
    start: { x: margin, y: midY },
    end: { x: margin + contentWidth, y: midY },
    thickness: 0.7,
    color: border,
  });
  page.drawLine({
    start: { x: midX, y: cursorY },
    end: { x: midX, y: cursorY - supBoxH },
    thickness: 0.7,
    color: border,
  });

  // Cell 1: Supervisor Name
  page.drawText('SUPERVISOR NAME', {
    x: margin + 12,
    y: cursorY - 12,
    size: 7.2,
    font: fontBold,
    color: muted,
  });
  await drawSmartText(pdfDoc, page, supervisor.name.trim() || '—', {
    x: margin + 12,
    y: cursorY - 25,
    size: 10.5,
    font: fontBold,
    bold: true,
    maxWidth: contentWidth * 0.52 - 22,
  });

  // Cell 2: Supervisor ID
  page.drawText('SUPERVISOR ID', {
    x: midX + 10,
    y: cursorY - 12,
    size: 7.2,
    font: fontBold,
    color: muted,
  });
  await drawSmartText(pdfDoc, page, supervisor.id.trim() || '—', {
    x: midX + 10,
    y: cursorY - 25,
    size: 10.2,
    font: fontMonoBold,
    bold: true,
    maxWidth: contentWidth * 0.48 - 20,
  });

  // Cell 3: Report Date
  page.drawText('REPORT DATE', {
    x: margin + 12,
    y: midY - 12,
    size: 7.2,
    font: fontBold,
    color: muted,
  });
  await drawSmartText(pdfDoc, page, dateFormatted, {
    x: margin + 12,
    y: midY - 25,
    size: 10,
    font: fontMonoBold,
    bold: true,
    maxWidth: contentWidth * 0.52 - 22,
  });

  // Cell 4: Report Generated On
  const generatedDisplay = formatDisplayTimestamp(signingDate);
  page.drawText('REPORT GENERATED ON', {
    x: midX + 10,
    y: midY - 12,
    size: 7.2,
    font: fontBold,
    color: muted,
  });
  page.drawText(generatedDisplay, {
    x: midX + 10,
    y: midY - 25,
    size: 9.5,
    font: fontMonoBold,
    color: ink,
  });

  cursorY -= supBoxH + 12;

  // 3. Summary Tally Bar with Top Accent Colors
  const totalCount = entries.length;
  const completedCount = entries.filter((e) => e.hlbStatus === HlbStatus.COMPLETED).length;
  const inProgressCount = entries.filter((e) => e.hlbStatus === HlbStatus.IN_PROGRESS).length;
  const notStartedCount = entries.filter((e) => e.hlbStatus === HlbStatus.NOT_STARTED).length;

  const tallyH = 32;
  page.drawRectangle({
    x: margin,
    y: cursorY - tallyH,
    width: contentWidth,
    height: tallyH,
    color: headerFill,
    opacity: 0.82,
    borderColor: borderDark,
    borderWidth: 0.75,
  });

  const tallyItems = [
    { label: 'Total EBs', value: String(totalCount), color: navy, accent: navy },
    {
      label: 'Completed',
      value: String(completedCount),
      color: rgb(0.06, 0.47, 0.24),
      accent: rgb(0.08, 0.58, 0.29),
    },
    {
      label: 'In Progress',
      value: String(inProgressCount),
      color: rgb(0.68, 0.31, 0.03),
      accent: rgb(0.85, 0.47, 0.02),
    },
    {
      label: 'Not Started',
      value: String(notStartedCount),
      color: rgb(0.7, 0.11, 0.11),
      accent: rgb(0.82, 0.16, 0.16),
    },
  ];

  const tallyColW = contentWidth / tallyItems.length;
  tallyItems.forEach((item, idx) => {
    const cx = margin + idx * tallyColW;
    // Colored top accent bar per KPI cell
    page.drawRectangle({
      x: cx,
      y: cursorY - 2.2,
      width: tallyColW,
      height: 2.2,
      color: item.accent,
    });
    if (idx > 0) {
      page.drawLine({
        start: { x: cx, y: cursorY },
        end: { x: cx, y: cursorY - tallyH },
        thickness: 0.65,
        color: border,
      });
    }
    const text = `${item.label}: ${item.value}`;
    const tw = fontBold.widthOfTextAtSize(text, 8.6);
    page.drawText(text, {
      x: cx + (tallyColW - tw) / 2,
      y: cursorY - 20,
      size: 8.6,
      font: fontBold,
      color: item.color,
    });
  });

  cursorY -= tallyH + 12;

  // 4. Dynamic Table Columns & Rows
  const activeCols = columns.length > 0 ? columns : [];
  const totalWeight = activeCols.reduce((sum, c) => sum + getColumnWeight(c), 0) || 1;
  const colWidths = activeCols.map((c) => (getColumnWeight(c) / totalWeight) * contentWidth);

  const tableHeaderH = 34;
  page.drawRectangle({
    x: margin,
    y: cursorY - tableHeaderH,
    width: contentWidth,
    height: tableHeaderH,
    color: rgb(0.12, 0.16, 0.23), // #1E293B
    borderColor: rgb(0.12, 0.16, 0.23),
    borderWidth: 0.8,
  });

  let colX = margin;
  for (let c = 0; c < activeCols.length; c++) {
    const col = activeCols[c];
    const cw = colWidths[c];
    if (c > 0) {
      page.drawLine({
        start: { x: colX, y: cursorY },
        end: { x: colX, y: cursorY - tableHeaderH },
        thickness: 0.6,
        color: rgb(0.28, 0.33, 0.41),
      });
    }
    const align =
      col.kind === 'village' || col.kind === 'enumeratorName' ? 'left' : 'center';
    const maxHdrW = cw - 8;
    let hdrSize = activeCols.length > 7 ? 7.4 : 8.2;
    let lines = splitHeaderLines(col.label, maxHdrW, fontBold, hdrSize);

    if (!hasNonLatin1(col.label)) {
      while (
        hdrSize > 5.8 &&
        lines.some((line) => fontBold.widthOfTextAtSize(line, hdrSize) > maxHdrW)
      ) {
        hdrSize -= 0.3;
        lines = splitHeaderLines(col.label, maxHdrW, fontBold, hdrSize);
      }
    }

    if (lines.length === 2) {
      await drawSmartText(pdfDoc, page, lines[0], {
        x: colX + 4,
        y: cursorY - 13.5,
        size: hdrSize,
        font: fontBold,
        color: white,
        hexColor: '#FFFFFF',
        bold: true,
        maxWidth: maxHdrW,
        align,
      });
      await drawSmartText(pdfDoc, page, lines[1], {
        x: colX + 4,
        y: cursorY - 24.5,
        size: hdrSize,
        font: fontBold,
        color: white,
        hexColor: '#FFFFFF',
        bold: true,
        maxWidth: maxHdrW,
        align,
      });
    } else {
      await drawSmartText(pdfDoc, page, lines[0], {
        x: colX + 4,
        y: cursorY - 20,
        size: hdrSize,
        font: fontBold,
        color: white,
        hexColor: '#FFFFFF',
        bold: true,
        maxWidth: maxHdrW,
        align,
      });
    }
    colX += cw;
  }

  cursorY -= tableHeaderH;

  // Compute dynamic row height so up to ~16 rows fit comfortably above the signature seal
  const sigBoxH = 92;
  const reservedBottom = sigBoxH + margin + 32;
  const availableTableH = Math.max(180, cursorY - reservedBottom);
  const rowH = Math.min(34, Math.max(20, Math.floor(availableTableH / Math.max(1, entries.length))));

  for (let r = 0; r < entries.length; r++) {
    const row = entries[r];
    const rowTop = cursorY;
    const rowBottom = cursorY - rowH;

    if (r % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: rowBottom,
        width: contentWidth,
        height: rowH,
        color: rgb(0.88, 0.93, 0.99),
        opacity: 0.16,
      });
    }
    page.drawLine({
      start: { x: margin, y: rowBottom },
      end: { x: margin + contentWidth, y: rowBottom },
      thickness: 0.6,
      color: border,
    });

    let vx = margin;
    for (let c = 0; c < colWidths.length; c++) {
      if (c > 0) {
        page.drawLine({
          start: { x: vx, y: rowTop },
          end: { x: vx, y: rowBottom },
          thickness: 0.6,
          color: border,
        });
      }
      vx += colWidths[c];
    }

    const textY = rowBottom + rowH * 0.36;
    let cellX = margin;

    for (let c = 0; c < activeCols.length; c++) {
      const col = activeCols[c];
      const cw = colWidths[c];
      const val = getCellValue(row, col);

      if (col.kind === 'hlbStatus') {
        const status = row.hlbStatus;
        let statusBg = white;
        let statusBorder = border;
        let statusColor = muted;
        if (status === HlbStatus.COMPLETED) {
          statusBg = rgb(0.92, 0.99, 0.95);
          statusBorder = rgb(0.55, 0.85, 0.66);
          statusColor = rgb(0.06, 0.47, 0.24);
        } else if (status === HlbStatus.IN_PROGRESS) {
          statusBg = rgb(1.0, 0.97, 0.88);
          statusBorder = rgb(0.95, 0.78, 0.42);
          statusColor = rgb(0.68, 0.31, 0.03);
        } else if (status === HlbStatus.NOT_STARTED) {
          statusBg = rgb(1.0, 0.94, 0.94);
          statusBorder = rgb(0.94, 0.64, 0.64);
          statusColor = rgb(0.7, 0.11, 0.11);
        }

        if (status !== HlbStatus.NONE) {
          page.drawRectangle({
            x: cellX + 3,
            y: rowBottom + 3.5,
            width: cw - 6,
            height: rowH - 7,
            color: statusBg,
            opacity: 0.9,
            borderColor: statusBorder,
            borderWidth: 0.6,
          });
        }

        await drawSmartText(pdfDoc, page, status, {
          x: cellX + 4,
          y: textY,
          size: status === HlbStatus.NONE ? 9 : 7.1,
          font: status === HlbStatus.NONE ? fontRegular : fontBold,
          color: statusColor,
          maxWidth: cw - 8,
          align: 'center',
        });
      } else {
        const isLeft = col.kind === 'village' || col.kind === 'enumeratorName';
        const padX = isLeft ? 5 : 3.5;
        const maxCellW = cw - padX * 2;
        const baseFont =
          col.kind === 'sno' || col.kind === 'ebNo' || col.kind === 'mobile'
            ? fontMonoBold
            : col.kind === 'enumeratorName' ||
              ((col.kind === 'synced' || col.kind === 'syncedBySupervisor') &&
                val !== '—')
            ? fontBold
            : fontRegular;
        const baseColor =
          col.kind === 'sno' || val === '—' ? muted : ink;
        let fontSize =
          col.kind === 'ebNo'
            ? 8.8
            : col.kind === 'mobile'
            ? 7.8
            : col.kind === 'enumeratorName'
            ? 8.4
            : 8.1;

        if (!hasNonLatin1(val)) {
          while (fontSize > 6.0 && baseFont.widthOfTextAtSize(val, fontSize) > maxCellW) {
            fontSize -= 0.25;
          }
        }

        await drawSmartText(pdfDoc, page, val, {
          x: cellX + padX,
          y: textY,
          size: fontSize,
          font: baseFont,
          bold: baseFont === fontBold || baseFont === fontMonoBold,
          color: baseColor,
          hexColor: val === '—' ? '#3D4D63' : '#0A1224',
          maxWidth: maxCellW,
          align: isLeft ? 'left' : 'center',
        });
      }

      cellX += cw;
    }

    cursorY -= rowH;
  }

  // Outer crisp border around table
  const tableTotalH = tableHeaderH + entries.length * rowH;
  page.drawRectangle({
    x: margin,
    y: cursorY,
    width: contentWidth,
    height: tableTotalH,
    borderColor: borderDark,
    borderWidth: 1,
  });

  cursorY -= 22;

  // 5. Footer: Cert Serial & Key SHA-256 (Left) + Executive Adobe-Style Digital Signature Seal (Right)
  const sigBoxW = 262;
  const sigBoxX = margin + contentWidth - sigBoxW;
  const sigBoxY = Math.max(margin + 12, cursorY - sigBoxH);

  // Left: Cert Serial & Key SHA-256 ONLY (per user request)
  page.drawText(`Cert Serial: ${identity.serialNumber}`, {
    x: margin,
    y: sigBoxY + 26,
    size: 8,
    font: fontMono,
    color: muted,
  });
  page.drawText(
    `Key SHA-256: ${formatFingerprint(identity.fingerprintSha256).slice(0, 39)}`,
    {
      x: margin,
      y: sigBoxY + 13,
      size: 7.5,
      font: fontMono,
      color: muted,
    }
  );

  // Right: Elevated Adobe-Style Green Tick Digital Signature Seal
  const emeraldDark = rgb(0.02, 0.37, 0.27); // #065F46
  const emeraldPrimary = rgb(0.08, 0.58, 0.29); // #15944A
  const emeraldMid = rgb(0.13, 0.65, 0.34);
  const emeraldBorderSoft = rgb(0.65, 0.87, 0.73);
  const emeraldTint = rgb(0.95, 0.99, 0.96);

  // Outer seal card
  page.drawRectangle({
    x: sigBoxX,
    y: sigBoxY,
    width: sigBoxW,
    height: sigBoxH,
    color: emeraldTint,
    borderColor: emeraldPrimary,
    borderWidth: 1.25,
  });

  // Inner subtle double hairline frame
  page.drawRectangle({
    x: sigBoxX + 3,
    y: sigBoxY + 3,
    width: sigBoxW - 6,
    height: sigBoxH - 6,
    borderColor: emeraldBorderSoft,
    borderWidth: 0.6,
  });

  // Top emerald header band inside signature card
  const sealHeaderH = 30;
  page.drawRectangle({
    x: sigBoxX + 3,
    y: sigBoxY + sigBoxH - sealHeaderH - 3,
    width: sigBoxW - 6,
    height: sealHeaderH,
    color: rgb(0.91, 0.98, 0.93),
  });
  page.drawLine({
    start: { x: sigBoxX + 3, y: sigBoxY + sigBoxH - sealHeaderH - 3 },
    end: { x: sigBoxX + sigBoxW - 3, y: sigBoxY + sigBoxH - sealHeaderH - 3 },
    thickness: 0.75,
    color: emeraldBorderSoft,
  });

  // Decorative Seal Rosette + Halo + Green Checkmark Medallion
  const badgeCenterX = sigBoxX + 24;
  const badgeCenterY = sigBoxY + sigBoxH - 18;

  // Outer halo circle
  page.drawCircle({
    x: badgeCenterX,
    y: badgeCenterY,
    size: 13.5,
    color: rgb(0.84, 0.96, 0.88),
    borderColor: emeraldMid,
    borderWidth: 0.7,
  });

  // Main emerald circle
  page.drawCircle({
    x: badgeCenterX,
    y: badgeCenterY,
    size: 10,
    color: emeraldPrimary,
  });

  // Crisp white checkmark
  page.drawLine({
    start: { x: badgeCenterX - 4.6, y: badgeCenterY - 0.5 },
    end: { x: badgeCenterX - 1.2, y: badgeCenterY - 3.9 },
    thickness: 2.2,
    color: white,
  });
  page.drawLine({
    start: { x: badgeCenterX - 1.2, y: badgeCenterY - 3.9 },
    end: { x: badgeCenterX + 5.2, y: badgeCenterY + 3.9 },
    thickness: 2.2,
    color: white,
  });

  // Watermark-style subtle seal ring on right edge of signature card
  const wmX = sigBoxX + sigBoxW - 28;
  const wmY = sigBoxY + 26;
  page.drawCircle({
    x: wmX,
    y: wmY,
    size: 17,
    borderColor: rgb(0.82, 0.93, 0.86),
    borderWidth: 0.8,
  });
  page.drawCircle({
    x: wmX,
    y: wmY,
    size: 12,
    borderColor: rgb(0.82, 0.93, 0.86),
    borderWidth: 0.6,
  });
  const verifiedStampW = fontBold.widthOfTextAtSize('VERIFIED', 4.8);
  page.drawText('VERIFIED', {
    x: wmX - verifiedStampW / 2,
    y: wmY - 1.6,
    size: 4.8,
    font: fontBold,
    color: rgb(0.55, 0.8, 0.64),
  });

  // Signature Header Text
  page.drawText('Signature valid', {
    x: sigBoxX + 44,
    y: sigBoxY + sigBoxH - 17,
    size: 11.5,
    font: fontBold,
    color: emeraldDark,
  });
  page.drawText('DIGITALLY CERTIFIED DOCUMENT', {
    x: sigBoxX + 44,
    y: sigBoxY + sigBoxH - 27,
    size: 6.4,
    font: fontBold,
    color: emeraldPrimary,
  });

  const signerDisplay = toWinAnsiSafe(supervisor.name, 'Kishor Kumar Pandey');
  const supIdDisplay = toWinAnsiSafe(supervisor.id, '—');
  const adobeDate = formatAdobeTimestamp(signingDate);

  page.drawText('Digitally signed by:', {
    x: sigBoxX + 12,
    y: sigBoxY + sigBoxH - 44,
    size: 7.2,
    font: fontRegular,
    color: muted,
  });
  page.drawText(signerDisplay, {
    x: sigBoxX + 12,
    y: sigBoxY + sigBoxH - 55,
    size: 9.5,
    font: fontBold,
    color: ink,
  });
  page.drawText(`Supervisor ID: ${supIdDisplay}`, {
    x: sigBoxX + 12,
    y: sigBoxY + sigBoxH - 68,
    size: 8,
    font: fontMonoBold,
    color: emeraldDark,
  });
  page.drawText(`Date: ${adobeDate}`, {
    x: sigBoxX + 12,
    y: sigBoxY + sigBoxH - 80,
    size: 7.5,
    font: fontMono,
    color: muted,
  });

  // 6. Embed Real ISO 32000-1 /FT /Sig Dictionary & Widget Annotation
  const sigDict = pdfDoc.context.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: 'adbe.pkcs7.detached',
    ByteRange: [0, 9999999999, 9999999999, 9999999999],
    Contents: PDFHexString.of(getSignaturePlaceholderHex()),
    Name: PDFString.of(`${signerDisplay} (${supIdDisplay})`),
    M: PDFString.of(formatPdfDateString(signingDate)),
  });
  const sigDictRef = pdfDoc.context.register(sigDict);

  const widgetDict = pdfDoc.context.obj({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Sig',
    Rect: [sigBoxX, sigBoxY, sigBoxX + sigBoxW, sigBoxY + sigBoxH],
    V: sigDictRef,
    T: PDFString.of('SupervisorDigitalSignature'),
    F: 4,
    P: page.ref,
  });
  const widgetRef = pdfDoc.context.register(widgetDict);

  let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = pdfDoc.context.obj([]);
    page.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(widgetRef);

  const acroForm = pdfDoc.context.obj({
    Fields: [widgetRef],
    SigFlags: 3,
  });
  pdfDoc.catalog.set(PDFName.of('AcroForm'), pdfDoc.context.register(acroForm));

  // Save with useObjectStreams: false so ByteRange & Contents are plain PDF 1.7 bytes
  const rawPdfBytes = await pdfDoc.save({ useObjectStreams: false });
  const { signedPdfBytes, metadata } = signPreparedPdfBytes(rawPdfBytes, identity, signingDate);

  return { pdfBytes: signedPdfBytes, metadata };
}
