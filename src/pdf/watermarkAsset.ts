export const CENSUS_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/file_0000000050a0821190ffd0b7160f3532_5edf8ddf.png`;

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
let cachedEnhancedCanvasPromise: Promise<HTMLCanvasElement | null> | null = null;
let cachedEnhancedDataUrlPromise: Promise<string | null> | null = null;

export function loadCensusLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = CENSUS_LOGO_PATH;
    });
  }
  return cachedLogoPromise;
}

/**
 * Prepares the uploaded high-res Census of India 2027 PNG as a crisp transparent
 * watermark emblem (preserving native 1302x1208 resolution and aspect ratio).
 */
export function getEnhancedEmblemCanvas(): Promise<HTMLCanvasElement | null> {
  if (typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (!cachedEnhancedCanvasPromise) {
    cachedEnhancedCanvasPromise = (async () => {
      const img = await loadCensusLogoImage();
      if (!img) return null;

      const srcW = img.naturalWidth || img.width || 1302;
      const srcH = img.naturalHeight || img.height || 1208;

      const work = document.createElement('canvas');
      work.width = srcW;
      work.height = srcH;
      const wCtx = work.getContext('2d');
      if (!wCtx) return null;

      wCtx.drawImage(img, 0, 0, srcW, srcH);
      const imageData = wCtx.getImageData(0, 0, srcW, srcH);
      const data = imageData.data;

      for (let i = 0; i < data.length; i += 4) {
        let r = data[i];
        let g = data[i + 1];
        let b = data[i + 2];

        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        // Cleanly strip white/near-white background while keeping crisp anti-aliased edges
        if (lum >= 245) {
          data[i + 3] = 0;
          continue;
        }

        const alphaFactor = lum > 218 ? (245 - lum) / (245 - 218) : 1;

        // Gentle vibrancy boost so navy ring and tricolor emblem stay rich when faded
        const avg = (r + g + b) / 3;
        const sat = 1.22;
        r = Math.min(255, Math.max(0, avg + (r - avg) * sat));
        g = Math.min(255, Math.max(0, avg + (g - avg) * sat));
        b = Math.min(255, Math.max(0, avg + (b - avg) * sat));

        data[i] = Math.round(r);
        data[i + 1] = Math.round(g);
        data[i + 2] = Math.round(b);
        data[i + 3] = Math.round(data[i + 3] * alphaFactor);
      }

      wCtx.putImageData(imageData, 0, 0);
      return work;
    })();
  }
  return cachedEnhancedCanvasPromise;
}

export function getEnhancedEmblemDataUrl(): Promise<string | null> {
  if (!cachedEnhancedDataUrlPromise) {
    cachedEnhancedDataUrlPromise = getEnhancedEmblemCanvas().then((c) =>
      c ? c.toDataURL('image/png') : null
    );
  }
  return cachedEnhancedDataUrlPromise;
}

/**
 * Generates a full-page high-DPI PNG watermark background with the uploaded
 * Census of India 2027 emblem centered cleanly across the page width.
 */
export async function buildStretchedFadedWatermarkPng(
  widthPx = 1488,
  heightPx = 2105,
  alpha = 0.09
): Promise<Uint8Array | null> {
  const emblem = await getEnhancedEmblemCanvas();
  if (!emblem) return null;

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const grad = ctx.createRadialGradient(
    widthPx / 2,
    heightPx * 0.49,
    widthPx * 0.05,
    widthPx / 2,
    heightPx * 0.49,
    widthPx * 0.65
  );
  grad.addColorStop(0, 'rgba(224, 236, 252, 0.2)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, widthPx, heightPx);

  // Preserve exact aspect ratio of the emblem while spanning page width cleanly
  const aspect = emblem.width / emblem.height;
  let drawW = widthPx * 0.9;
  let drawH = drawW / aspect;
  const maxH = heightPx * 0.66;
  if (drawH > maxH) {
    drawH = maxH;
    drawW = drawH * aspect;
  }

  const dx = Math.round((widthPx - drawW) / 2);
  const dy = Math.round(heightPx * 0.49 - drawH / 2);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(emblem, dx, dy, Math.round(drawW), Math.round(drawH));
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Generates a crisp circular white-backed Census of India 2027 emblem badge
 * for the top navy header banner.
 */
export async function buildBannerBadgePng(
  sizePx = 180
): Promise<Uint8Array | null> {
  const img = await loadCensusLogoImage();
  if (!img) return null;

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const r = sizePx / 2;
  ctx.clearRect(0, 0, sizePx, sizePx);

  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r - 4, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#E2E8F0';
  ctx.stroke();
  ctx.clip();

  const pad = Math.round(sizePx * 0.08);
  const aspect = (img.naturalWidth || img.width) / (img.naturalHeight || img.height || 1);
  const maxBox = sizePx - pad * 2;
  const drawW = aspect >= 1 ? maxBox : maxBox * aspect;
  const drawH = aspect >= 1 ? maxBox / aspect : maxBox;
  const drawX = (sizePx - drawW) / 2;
  const drawY = (sizePx - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}
