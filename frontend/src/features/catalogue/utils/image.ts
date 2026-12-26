// The server accepts images up to 10 MB. Room/preview photos straight from a camera or renderer are often larger,
// so oversized images are re-encoded in the browser: first at full resolution with lower JPEG quality, then slightly
// smaller. Images already under the limit are never touched, so their quality stays exactly as supplied.
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
// Preview (room) photos may be picked up to 20 MB; they are shrunk to fit the server's 10 MB limit on upload.
export const MAX_PREVIEW_BYTES = 20 * 1024 * 1024;
const TARGET_BYTES = 9.4 * 1024 * 1024;

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

export async function fitImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= MAX_IMAGE_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  try {
    let scale = 1;
    for (let attempt = 0; attempt < 6; attempt++) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d');
      if (!context) break;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.95, 0.9, 0.85, 0.8]) {
        const blob = await toBlob(canvas, quality);
        if (blob && blob.size <= TARGET_BYTES) {
          return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
        }
      }
      scale *= 0.85;
    }
  } finally {
    bitmap.close();
  }
  return file;
}

// Fast import: photos are re-encoded to a screen- and catalogue-friendly size before they are sent.
const FAST_MAX_SIDE = 2560;
const FAST_QUALITY = 0.85;
const FAST_SKIP_BYTES = 700 * 1024;

export async function shrinkForFastUpload(file: File): Promise<File> {
  if (!/\.(png|jpe?g|webp)$/i.test(file.name) || file.size <= FAST_SKIP_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, FAST_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await toBlob(canvas, FAST_QUALITY);
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}
