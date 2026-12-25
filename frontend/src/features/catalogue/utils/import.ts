import { unzipSync } from 'fflate';
import type { MediaRole } from '../types';

export interface ImportItem {
  /** Unique per size + finish + name, so the same name under two finishes stays two designs. */
  key: string;
  name: string;
  size: string;
  thickness: string;
  surface: string;
  collection: string;
  files: { file: File; role: MediaRole }[];
}

const roles: Record<string, MediaRole> = {
  preview: 'preview',
  previews: 'preview',
  ambience: 'preview',
  live_photo: 'live-image',
  live_photos: 'live-image',
  live_image: 'live-image',
  live_images: 'live-image',
  live_video: 'live-video',
  live_videos: 'live-video',
  channel: 'channel',
  closeup: 'closeup',
  close_up: 'closeup',
  '360': '360',
  social_image: 'social-image',
  social_video: 'social-video',
  '3d': '360',
};
// "LIVE IMAGE", "live-image" and "live_image" are the same folder.
const roleOf = (folder: string): MediaRole | undefined => roles[folder.trim().toLowerCase().replace(/[\s_-]+/g, '_')];
// Folders that only group other folders and say nothing about a design.
const wrapperFolder = /^(?:new folder(?: with items)?|untitled folder|archive)(?:\s*\d+)?$/i;
const sizeFolder = /(\d{2,5})\s*[x×]\s*(\d{2,5})/i;
const junkFile = /^(?:thumbs\.db|desktop\.ini|\..*)$/i;
const tidy = (value: string) => value.replace(/\s+/g, ' ').trim();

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
  let ignored = 0;
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      const data = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter(info: { name: string; originalSize: number }) {
          if ((!supported.test(info.name) && !isPdf(info.name)) || info.name.includes('__MACOSX/')) {
            const base = info.name.split('/').pop() ?? '';
            if (!info.name.endsWith('/') && !junkFile.test(base) && !base.startsWith('.')) ignored++;
            return false;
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
    } else if (junkFile.test(file.name)) {
      // Windows/macOS folder housekeeping files are not worth reporting.
    } else {
      ignored++;
    }
  }

  const grouped = new Map<string, ImportItem>();
  for (const { path, file } of entries) {
    const parts = path.split('/').filter(Boolean);
    if (parts.some((s) => s === '..')) {
      ignored++;
      continue;
    }
    // Hidden files such as .DS_Store are folder housekeeping, not photos worth reporting.
    if (parts.some((s) => s.startsWith('.'))) continue;
    // Folders: [..., size, finish, design name, (photo type)] — e.g. 600x1200 / MATT / 9006 / PREVIEW / a.jpg.
    let dirs = parts.slice(0, -1).map(tidy).filter(Boolean);
    let role: MediaRole = 'tile-face';
    const typed = dirs.length ? roleOf(dirs[dirs.length - 1]) : undefined;
    if (typed) {
      role = typed;
      dirs = dirs.slice(0, -1);
    }
    if (/\.(mp4|webm)$/i.test(file.name)) role = role === 'social-video' ? 'social-video' : 'live-video';
    const levels = dirs.filter((folder) => !wrapperFolder.test(folder));
    const sizeAt = levels.findIndex((folder) => sizeFolder.test(folder));
    const designIsFolder = levels.length > 0 && levels.length - 1 !== sizeAt;
    const name = designIsFolder ? levels[levels.length - 1] : tidy(file.name.replace(/\.[^.]+$/, '').replace(/[_-](?:face[_-]?)?\d+$/i, ''));
    const above = designIsFolder ? levels.slice(0, -1) : levels;
    let size = '';
    let thickness = '';
    if (sizeAt >= 0) {
      const found = levels[sizeAt].match(sizeFolder)!;
      size = `${found[1]} × ${found[2]}`;
      thickness = levels[sizeAt].replace(sizeFolder, ' ').match(/(?:^|[^\d.])(\d{1,2}(?:\.\d+)?)\s*mm\b/i)?.[1] ?? '';
    }
    const after = sizeAt >= 0 ? above.slice(sizeAt + 1) : above;
    const surface = after[after.length - 1] ?? '';
    // Folders between the size and the finish (e.g. 600x1200 / ENDLESS / GLOSSY) name the collection.
    const collection = sizeAt >= 0 ? after.slice(0, -1).join(' ') : '';
    const key = [size, surface, name].join('|').toLowerCase();
    if (!grouped.has(key)) grouped.set(key, { key, name, size, thickness, surface, collection, files: [] });
    grouped.get(key)!.files.push({ file, role });
  }
  // Faces in name order (F1, F2, F3 … F10), whatever order the browser listed the folder in.
  for (const item of grouped.values()) item.files.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true }));

  onProgress?.('');
  return { items: [...grouped.values()], ignored };
}
