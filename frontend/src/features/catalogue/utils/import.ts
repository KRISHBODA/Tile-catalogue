import { unzipSync } from 'fflate';
import type { MediaRole } from '../types';

export interface ImportItem {
  /** Unique per collection + size + finish + name, so the same name in two collections or finishes stays two designs. */
  key: string;
  name: string;
  size: string;
  thickness: string;
  surface: string;
  body: string;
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
// Words that make up finish names; a folder built only from these ("MATT", "High Gloss") is a finish, not a design.
const finishWords = new Set(['liso', 'matt', 'matte', 'glossy', 'gloss', 'high', 'super', 'semi', 'polished', 'satin', 'carving', 'sugar', 'lappato', 'rustic', 'rocker', 'punch', 'structured', 'honed', 'finish', 'surface']);
const finishModifiers = new Set(['high', 'super', 'semi', 'finish', 'surface']);
const bodyNames = new Set(['porcelain', 'ceramic', 'full body', 'fullbody', 'white body', 'double charge', 'gvt', 'pgvt']);
const plain = (value: string) => value.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
const thicknessIn = (value: string) => value.match(/(?:^|[^\d.])(\d{1,2}(?:\.\d+)?)\s*mm\b/i)?.[1] ?? '';
const withoutThickness = (value: string) => tidy(value.replace(/(^|[^\d.])\d{1,2}(?:\.\d+)?\s*mm\b/gi, '$1').replace(/^[\s_-]+|[\s_-]+$/g, ''));
const faceSuffix = /(?:[_-](?:(?:face|random|f|r)[\s_-]*)?\d+|\s(?:face|f|r)\s?\d+)$/i;

/** Values already in the library, so its own finishes, bodies and collections are recognised in folder names. */
export interface KnownNames { surface: string[]; body: string[]; collection: string[] }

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
  known: KnownNames = { surface: [], body: [], collection: [] },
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

  const surfaces = new Set(known.surface.map(plain)), bodies = new Set(known.body.map(plain)), collections = new Set(known.collection.map(plain));
  const isFinish = (value: string) => {
    // Combined finishes are written with a sign, e.g. LISO+CARVING.
    const words = plain(value.replace(/[+&,]/g, ' ')).split(' ').filter(Boolean);
    return surfaces.has(plain(value)) || (words.every((w) => finishWords.has(w)) && words.some((w) => !finishModifiers.has(w)));
  };
  const isBody = (value: string) => bodies.has(plain(value)) || bodyNames.has(plain(value));
  // File names such as 1200X1800_9MM_CARVING_ATENA BEIGE_F1.jpg carry the same details as folders.
  const readFileName = (fileName: string) => {
    const base = fileName.replace(/\.[^.]+$/, '');
    const found = base.match(/^\s*(\d{2,5})\s*[x×]\s*(\d{2,5})(?:\s*mm)?(?:[\s_-]+|$)(.*)$/i);
    if (!found) return null;
    const words = found[3].split('_').map(tidy).filter(Boolean);
    let thickness = '', surface = '', body = '';
    while (words.length) {
      if (!thickness && /^\d{1,2}(?:\.\d+)?\s*mm$/i.test(words[0])) thickness = thicknessIn(words.shift()!);
      else if (!surface && isFinish(words[0])) surface = words.shift()!;
      else if (!body && isBody(words[0])) body = words.shift()!;
      else break;
    }
    const name = tidy(words.join('_').replace(faceSuffix, '').replace(/_/g, ' '));
    return { size: `${found[1]} × ${found[2]}`, thickness, surface, body, name: /^(?:face|random|f|r)?\s*\d{0,2}$/i.test(name) ? '' : name };
  };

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
    const coded = readFileName(file.name);
    // The last folder is the design, unless it only gives a size, thickness, finish or body, or the file name
    // carries a full description of a different design (many designs lying loose in one folder).
    const last = levels[levels.length - 1] ?? '';
    const describes = (folder: string) => isFinish(folder) || isBody(folder) || !withoutThickness(folder);
    const above = levels.slice(0, -1);
    const finishTwice = isFinish(last) && above.some(isFinish);
    const looseCoded = Boolean(sizeAt < 0 && coded?.name && !plain(coded.name).includes(plain(last)));
    const designIsFolder = levels.length > 0 && levels.length - 1 !== sizeAt && !looseCoded && (finishTwice || !describes(last));
    const name = designIsFolder ? last : coded?.name || tidy(file.name.replace(/\.[^.]+$/, '').replace(faceSuffix, ''));
    const spec = designIsFolder ? above : levels;
    let size = '', thickness = '', surface = '', body = '';
    const before: string[] = [], after: string[] = [];
    spec.forEach((folder, index) => {
      let rest = folder;
      if (index === sizeAt) {
        const found = folder.match(sizeFolder)!;
        size = `${found[1]} × ${found[2]}`;
        rest = folder.replace(sizeFolder, ' ').replace(/^\s*mm\b/i, ' ');
      }
      thickness = thicknessIn(rest) || thickness;
      rest = withoutThickness(rest);
      if (!rest) return;
      if (isFinish(rest)) surface = rest;
      else if (isBody(rest)) body = rest;
      // Other words beside the size ("1200x1800 PGVT NEW") are notes, not a collection.
      else if (index !== sizeAt) (sizeAt >= 0 && index > sizeAt ? after : before).push(rest);
    });
    // In size / finish / design, the folder right above the design is the finish even when its name is new to us.
    if (!surface && !coded?.surface && after.length && designIsFolder && !collections.has(plain(after[after.length - 1]))) surface = after.pop()!;
    if (!designIsFolder && coded) {
      size ||= coded.size;
      thickness ||= coded.thickness;
      surface ||= coded.surface;
      body ||= coded.body;
    }
    // Folders between the size and the finish (e.g. 600x1200 / ENDLESS / GLOSSY) name the collection, else the one above the size.
    const collection = after.join(' ') || before[before.length - 1] || '';
    const key = [collection, size, surface, name].join('|').toLowerCase();
    if (!grouped.has(key)) grouped.set(key, { key, name, size, thickness, surface, body, collection, files: [] });
    grouped.get(key)!.files.push({ file, role });
  }
  // Fill what the folders left out from the photos' own names.
  for (const item of grouped.values()) {
    for (const { file } of item.files) {
      const coded = readFileName(file.name);
      if (!coded) continue;
      item.size ||= coded.size;
      item.thickness ||= coded.thickness;
      item.surface ||= coded.surface;
      item.body ||= coded.body;
    }
  }
  // Faces in name order (F1, F2, F3 … F10), whatever order the browser listed the folder in.
  for (const item of grouped.values()) item.files.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true }));

  onProgress?.('');
  return { items: [...grouped.values()], ignored };
}
