// Student-photo intake: runtime validation, EXIF-aware decode, centre-crop to the card's square frame and
// downscale, so a 40 MP phone photo never sits in memory (or in a GPU texture) at full size.
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;     // reject anything larger before decoding
export const PHOTO_MIN_SIDE = 64;                    // smaller than this looks broken in a 441 px frame
export const PHOTO_MAX_SIDE = 12000;                 // per-side sanity limit
export const PHOTO_MAX_PIXELS = 80e6;                // decoded-size limit (~320 MB RGBA)
export const PHOTO_OUT = 900;                        // output edge: the frame is 441 px, drawn at up to 2x

export type PhotoErrorCode = 'type' | 'size' | 'empty' | 'dimensions' | 'decode' | 'unsupported';
export class PhotoError extends Error {
  constructor(public code: PhotoErrorCode, message: string) { super(message); this.name = 'PhotoError'; }
}
export interface PhotoResult { canvas: HTMLCanvasElement; srcW: number; srcH: number; bytes: number; name: string; }

const mb = (n: number) => (n / 1048576).toFixed(1);

/** identify the real format from the first bytes (file.type is empty or wrong on some platforms) */
export function sniff(b: Uint8Array): 'jpeg' | 'png' | 'gif' | 'webp' | 'avif' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b.length >= 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif';
  const s = (o: number, n: number) => String.fromCharCode(...b.slice(o, o + n));
  if (b.length >= 12 && s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (b.length >= 12 && s(4, 4) === 'ftyp' && /^(avif|avis)$/.test(s(8, 4))) return 'avif';
  return null;
}

async function decode(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; free: () => void }> {
  const bad = () => new PhotoError('decode', 'That file could not be read as an image. It may be corrupted or in an unsupported format.');
  if (typeof createImageBitmap === 'function') {
    for (const opts of [{ imageOrientation: 'from-image' } as ImageBitmapOptions, undefined]) {   // 2nd try: older browsers reject the options object
      try {
        const bm = opts ? await createImageBitmap(file, opts) : await createImageBitmap(file);
        return { src: bm, w: bm.width, h: bm.height, free: () => bm.close() };
      } catch (e) {
        // InvalidStateError = the bytes cannot be decoded. Do not retry through <img>: it silently shows truncated/corrupt files.
        if (e instanceof DOMException && e.name === 'InvalidStateError') throw bad();
      }
    }
  }
  // no createImageBitmap (or it failed for another reason): decode through an <img>
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async';
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('img')); img.src = url; });
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, free: () => { } };
  } catch { throw bad(); }
  finally { URL.revokeObjectURL(url); }
}

export async function processPhoto(file: File): Promise<PhotoResult> {
  if (!file.size) throw new PhotoError('empty', 'That file is empty.');
  if (file.size > PHOTO_MAX_BYTES) throw new PhotoError('size', `That photo is ${mb(file.size)} MB. Please choose one under ${mb(PHOTO_MAX_BYTES)} MB.`);
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!sniff(head)) throw new PhotoError('type', 'Please choose a JPEG, PNG, WebP, GIF or AVIF image.');
  const d = await decode(file);
  try {
    const { w, h } = d;
    if (!w || !h) throw new PhotoError('decode', 'That image has no readable pixels.');
    if (w < PHOTO_MIN_SIDE || h < PHOTO_MIN_SIDE) throw new PhotoError('dimensions', `That image is only ${w} × ${h} px. Please use one at least ${PHOTO_MIN_SIDE} × ${PHOTO_MIN_SIDE} px.`);
    if (w > PHOTO_MAX_SIDE || h > PHOTO_MAX_SIDE || w * h > PHOTO_MAX_PIXELS) throw new PhotoError('dimensions', `That image is too large (${w} × ${h} px). Please use one under ${PHOTO_MAX_SIDE} px on each side.`);
    const side = Math.min(w, h), out = Math.min(PHOTO_OUT, side);       // centre square, the same crop the card applies
    const c = document.createElement('canvas'); c.width = c.height = out;
    const x = c.getContext('2d');
    if (!x) throw new PhotoError('unsupported', 'This browser cannot process images.');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff'; x.fillRect(0, 0, out, out);                   // transparent PNG/GIF/WebP sit on white, like the card
    x.drawImage(d.src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out);
    return { canvas: c, srcW: w, srcH: h, bytes: file.size, name: file.name };
  } finally { d.free(); }
}
