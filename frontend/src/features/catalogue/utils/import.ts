import { unzipSync } from 'fflate';
import type { MediaRole } from '../types';

export interface ImportItem {
  name: string;
  surface: string;
  files: { file: File; role: MediaRole }[];
}

const roles: Record<string, MediaRole> = {
  preview: 'preview',
  previews: 'preview',
  ambience: 'preview',
  live_photo: 'live-image',
  live_image: 'live-image',
  live_video: 'live-video',
  channel: 'channel',
  closeup: 'closeup',
  '360': '360',
  social_image: 'social-image',
  social_video: 'social-video',
  '3d': '3d',
};

const supported = /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico|tiff?|mp4|webm)$/i;
const isPdf = (name: string) => /\.pdf$/i.test(name);
const isSupportedMedia = (file: File, name = file.name) =>
  supported.test(name) || file.type.startsWith('image/') || file.type === 'video/mp4' || file.type === 'video/webm';

async function pdfToImages(
  file: File,
  basePath: string,
  onProgress?: (message: string) => void,
): Promise<{ path: string; file: File }[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;
  const result: { path: string; file: File }[] = [];
  const baseName = file.name.replace(/\.pdf$/i, '');
  const parts = basePath.split('/').filter(Boolean);
  const parentFolder = parts.length >= 2 ? parts[parts.length - 2] : '';
  const isRoleFolder = Boolean(parentFolder && roles[parentFolder.toLowerCase()]);
  const sameAsParent = Boolean(parentFolder && parentFolder.toLowerCase() === baseName.toLowerCase());
  const dir = basePath.includes('/') ? basePath.slice(0, basePath.lastIndexOf('/') + 1) : '';
  const virtualDir = dir && !isRoleFolder && !sameAsParent ? `${dir}${baseName}/` : dir;

  try {
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
      onProgress?.(`Converting ${file.name} (${pageNum}/${doc.numPages})…`);
      const page = await doc.getPage(pageNum);
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const maxSide = Math.max(baseViewport.width, baseViewport.height) || 1;
        const scale = Math.min(2, Math.max(1.25, 1800 / maxSide));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not initialize canvas for PDF rendering.');

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: context, viewport }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Could not convert PDF page to JPEG.'))),
            'image/jpeg',
            0.88,
          );
        });
        canvas.width = 0;
        canvas.height = 0;

        const imageName = doc.numPages === 1 ? `${baseName}.jpg` : `${baseName}_${pageNum}.jpg`;
        result.push({
          path: `${virtualDir}${imageName}`,
          file: new File([blob], imageName, { type: 'image/jpeg' }),
        });
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  return result;
}

export async function prepareImport(
  files: File[],
  onProgress?: (message: string) => void,
): Promise<{ items: ImportItem[]; ignored: number }> {
  const entries: { path: string; file: File }[] = [];
  let zipTotal = 0;
  let zipCount = 0;
  let ignored = 0;

  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      if (file.size > 500 * 1024 * 1024) throw new Error('IMPORT_LIMIT');
      const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter(info: { name: string; originalSize: number }) {
          if ((!supported.test(info.name) && !isPdf(info.name)) || info.name.includes('__MACOSX/')) {
            if (!info.name.endsWith('/')) ignored++;
            return false;
          }
          zipTotal += info.originalSize;
          zipCount++;
          if (zipCount > 2000 || zipTotal > 1024 * 1024 * 1024 || info.originalSize > 200 * 1024 * 1024) {
            throw new Error('IMPORT_LIMIT');
          }
          return true;
        },
      });

      for (const [name, bytes] of Object.entries(data)) {
        const extracted = new File([bytes as BlobPart], name.split('/').pop()!);
        if (isPdf(name)) {
          const pages = await pdfToImages(extracted, name, onProgress);
          entries.push(...pages);
        } else {
          entries.push({ path: name, file: extracted });
        }
      }
    } else if (isPdf(file.name) || file.type === 'application/pdf') {
      const pages = await pdfToImages(file, file.webkitRelativePath || file.name, onProgress);
      entries.push(...pages);
    } else if (isSupportedMedia(file)) {
      entries.push({ path: file.webkitRelativePath || file.name, file });
    } else {
      ignored++;
    }
  }

  const grouped = new Map<string, ImportItem>();
  for (const { path, file } of entries) {
    const parts = path.split('/').filter(Boolean);
    if (parts.some((s) => s === '..' || s.startsWith('.'))) {
      ignored++;
      continue;
    }
    let parent = parts.length - 2;
    let role: MediaRole = 'tile-face';
    if (parent >= 0 && roles[parts[parent].toLowerCase()]) {
      role = roles[parts[parent].toLowerCase()];
      parent--;
    }
    if (/\.(mp4|webm)$/i.test(file.name)) role = role === 'social-video' ? 'social-video' : 'live-video';
    const name = parent >= 0 ? parts[parent] : file.name.replace(/\.[^.]+$/, '').replace(/[_-](?:face[_-]?)?\d+$/i, '');
    const surface = parent > 0 ? parts[parent - 1] : '';
    const key = name.toLowerCase();
    if (!grouped.has(key)) grouped.set(key, { name, surface, files: [] });
    grouped.get(key)!.files.push({ file, role });
  }

  onProgress?.('');
  return { items: [...grouped.values()], ignored };
}
