/**
 * Image pipeline for chat pictures, stickers and card backgrounds.
 *
 * Everything here has to work on **iPhone/iPad** as well as on desktop, and iOS is the awkward
 * one:
 *
 * - `createImageBitmap()` did not exist before iOS 15, and the `File`/`Blob` overload is still
 *   flaky on Safari, so we fall back to an `<img>` with an object URL. iOS decodes **HEIC** (the
 *   camera-roll format) natively in an `<img>`, which is how iPhone photos can be sent at all.
 * - Safari **cannot encode WebP** from a canvas: `canvas.toDataURL("image/webp")` quietly returns
 *   a PNG. The old code waited for a `data:image/webp` prefix that never came and ended in
 *   "too large", which is exactly why iPhones could not send pictures or set a card background.
 *   Now the encoder is feature-detected once and we fall back to JPEG (opaque images) or PNG
 *   (images that really need their alpha channel).
 * - iOS caps canvas memory, so each attempt releases its canvas (`width = height = 0`) right after
 *   encoding, and the source bitmap is closed as soon as we are done with it.
 */

type Decoded = {
  /** anything `drawImage` accepts: an ImageBitmap or an <img> */
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

const IMAGE_EXT = /\.(jpe?g|jpe|png|webp|gif|avif|bmp|heic|heif)$/i;

/** iOS sometimes hands over a HEIC file with an empty `type`, so never trust it alone. */
function isImage(file: File): boolean {
  if (file.type) return file.type.startsWith("image/");
  return IMAGE_EXT.test(file.name || "");
}

function loadViaElement(file: File): Promise<Decoded> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error("decode"));
        return;
      }
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        release: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    img.src = url;
  });
}

async function decode(file: File): Promise<Decoded> {
  const anyWin = window as unknown as { createImageBitmap?: (f: File) => Promise<ImageBitmap> };
  if (typeof anyWin.createImageBitmap === "function") {
    try {
      const bitmap = await anyWin.createImageBitmap(file);
      if (bitmap.width && bitmap.height) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          release: () => { try { bitmap.close(); } catch { /* already closed */ } },
        };
      }
      try { bitmap.close(); } catch { /* ignore */ }
    } catch { /* Safari < 15, or a format it refuses: try the <img> path */ }
  }
  return loadViaElement(file);
}

let webpSupport: boolean | null = null;

/** Safari returns a PNG whatever you ask for, so detect it once instead of guessing per call. */
function canEncodeWebp(): boolean {
  if (webpSupport !== null) return webpSupport;
  try {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 1;
    webpSupport = c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    webpSupport = false;
  }
  return webpSupport;
}

/** True when the picture actually has transparent pixels (a sticker, a cut-out portrait…). */
function hasAlpha(dec: Decoded): boolean {
  try {
    const probe = 40;
    const k = Math.min(1, probe / Math.max(dec.width, dec.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(dec.width * k));
    c.height = Math.max(1, Math.round(dec.height * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return false;
    g.drawImage(dec.source, 0, 0, c.width, c.height);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    c.width = c.height = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
    return false;
  } catch {
    return false;
  }
}

/** Draws the picture at most `max` px on its longest side and encodes it. */
function encode(dec: Decoded, maxPx: number, mime: string, quality: number): string {
  const k = Math.min(1, maxPx / Math.max(dec.width, dec.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(dec.width * k));
  c.height = Math.max(1, Math.round(dec.height * k));
  const g = c.getContext("2d");
  if (!g) throw new Error("no-canvas");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(dec.source, 0, 0, c.width, c.height);
  let url = "";
  try {
    url = c.toDataURL(mime, quality);
  } finally {
    // free the pixels immediately: iOS Safari kills the tab when several big canvases pile up
    c.width = c.height = 0;
  }
  return url;
}

/** A real data URL, not the `data:,` that iOS returns when a canvas is too large for it. */
const usable = (url: string) => url.startsWith("data:image/") && url.length > 256;

/**
 * Downscales an image to a compact data URL so it can live in the Realtime Database.
 *
 * The alpha channel is preserved (WebP, or PNG where the browser cannot encode WebP), so a
 * PNG/WebP sticker or portrait sent without a background keeps its transparent background instead
 * of being flattened onto a solid colour. Opaque photos go to JPEG on those browsers.
 */
export async function compressImage(file: File, max = 1000, limit = 380000): Promise<string> {
  if (!isImage(file)) throw new Error("not-image");
  const dec = await decode(file);
  try {
    const alpha = hasAlpha(dec);
    const webp = canEncodeWebp();
    const mime = webp ? "image/webp" : alpha ? "image/png" : "image/jpeg";
    let size = max;
    for (let pass = 0; pass < 7; pass++) {
      // PNG ignores `quality`, so the size ladder is what makes it fit
      const qualities = mime === "image/png" ? [1] : [0.85, 0.75, 0.65, 0.55, 0.45];
      for (const quality of qualities) {
        const url = encode(dec, size, mime, quality);
        if (usable(url) && url.length < limit) return url;
      }
      size = Math.round(size * 0.8);
      if (size < 120) break;
    }
    // last resort: a lossless PNG at the smallest size (still transparent, just heavier)
    const png = encode(dec, Math.min(size, 320), "image/png", 1);
    if (usable(png) && png.length < Math.max(limit, 400000)) return png;
    throw new Error("too-large");
  } finally {
    dec.release();
  }
}

/**
 * Encodes a big photo (a member's card background) at the highest quality that still fits the
 * budget.
 *
 * Unlike `compressImage`, the resolution is kept and only the quality is lowered first: dropping
 * the pixel count is what makes a photo look soft and washed out, so it happens only when even the
 * lowest usable quality does not fit.
 */
export async function compressPhoto(file: File, max = 1200, limit = 200000): Promise<string> {
  if (!isImage(file)) throw new Error("not-image");
  const dec = await decode(file);
  try {
    const webp = canEncodeWebp();
    const alpha = webp ? false : hasAlpha(dec);
    // WebP keeps the alpha channel for free; JPEG cannot, so cut-outs stay PNG
    const mime = webp ? "image/webp" : alpha ? "image/png" : "image/jpeg";
    const QUALITIES = mime === "image/png" ? [1] : [0.94, 0.9, 0.86, 0.82, 0.78, 0.74, 0.68, 0.6];
    for (const scale of [1, 0.85, 0.7, 0.55]) {
      // always use the full requested size unless the user's file is smaller than it
      const px = Math.max(1, Math.round(max * scale));
      for (const quality of QUALITIES) {
        const url = encode(dec, px, mime, quality);
        if (usable(url) && url.length <= limit) return url;
      }
    }
    throw new Error("too-large");
  } finally {
    dec.release();
  }
}
