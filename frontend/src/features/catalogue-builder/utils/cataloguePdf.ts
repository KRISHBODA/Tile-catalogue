import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import { PDFDocument, PDFName, PDFString, type PDFPage, type PDFRef } from 'pdf-lib';

const pointsPerMm = 72 / 25.4;
const longSideMm = 390;
const shortSideMm = 275.52;
// About 200 dpi on the 390 mm side: sharp on screens and in print without huge files.
const longSidePixels = 3072;
const jpegQuality = 0.9;

export interface PdfSaveTarget {
  write: (blob: Blob) => Promise<void>;
}

type FilePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<{ createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;
};

export function pdfFileName(name: string) {
  const safe = name.trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `${safe || 'Catalogue'}.pdf`;
}

/**
 * Asks where to save before the PDF is made: the browser only shows its Save dialog right after a click.
 * Returns null when the person cancels the dialog.
 */
export async function chooseSaveTarget(fileName: string): Promise<PdfSaveTarget | null> {
  const picker = (window as FilePickerWindow).showSaveFilePicker;
  if (!picker) {
    return {
      write: async (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
    };
  }
  try {
    const handle = await picker.call(window, {
      suggestedName: fileName,
      types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
    });
    return {
      write: async (blob) => {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
      },
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

interface PageLink {
  rect: [number, number, number, number];
  target: { page: number } | { url: string };
}

function pageLinks(pages: HTMLElement[], page: HTMLElement, widthPt: number, heightPt: number): PageLink[] {
  const box = page.getBoundingClientRect();
  const scaleX = widthPt / box.width;
  const scaleY = heightPt / box.height;
  const links: PageLink[] = [];
  page.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    let target: PageLink['target'] | null = null;
    if (href.startsWith('#')) {
      const element = document.getElementById(decodeURIComponent(href.slice(1)));
      const owner = element?.closest<HTMLElement>('[data-catalogue-page]');
      const index = owner ? pages.indexOf(owner) : -1;
      if (index >= 0) target = { page: index };
    } else if (/^(https?:|mailto:|tel:)/i.test(href)) {
      target = { url: anchor.href };
    }
    if (!target) return;
    const rect = anchor.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const left = (rect.left - box.left) * scaleX;
    const right = (rect.right - box.left) * scaleX;
    const top = heightPt - (rect.top - box.top) * scaleY;
    const bottom = heightPt - (rect.bottom - box.top) * scaleY;
    links.push({ rect: [left, bottom, right, top], target });
  });
  return links;
}

function addLinks(document: PDFDocument, page: PDFPage, links: PageLink[], pageRefs: PDFRef[]) {
  if (!links.length) return;
  const annotations = links.map(({ rect, target }) =>
    document.context.register(
      document.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: rect,
        Border: [0, 0, 0],
        ...('page' in target
          ? { Dest: [pageRefs[target.page], PDFName.of('Fit')] }
          : { A: { Type: 'Action', S: 'URI', URI: PDFString.of(target.url) } }),
      }),
    ),
  );
  page.node.set(PDFName.of('Annots'), document.context.obj(annotations));
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? blob.arrayBuffer().then(resolve, reject) : reject(new Error('Could not draw a catalogue page.'))),
      'image/jpeg',
      jpegQuality,
    );
  });
}

/** Draws every catalogue page as it looks in the preview and puts them in one PDF, keeping the page links. */
export async function createCataloguePdf(
  pages: HTMLElement[],
  title: string,
  onProgress: (done: number, total: number) => void,
): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator('Tile Catalogue');
  // Collect fonts from every page at once; the first page alone may have no text.
  const fontRoot = pages[0]?.closest<HTMLElement>('[data-print-sheet]') ?? pages[0]?.parentElement ?? pages[0];
  const fontEmbedCSS = fontRoot ? await getFontEmbedCSS(fontRoot) : '';
  const sizes = pages.map((page) => {
    const { width, height } = page.getBoundingClientRect();
    const portrait = height > width;
    return {
      widthPt: (portrait ? shortSideMm : longSideMm) * pointsPerMm,
      heightPt: (portrait ? longSideMm : shortSideMm) * pointsPerMm,
      pixelRatio: longSidePixels / Math.max(width, height),
    };
  });
  const pdfPages = sizes.map(({ widthPt, heightPt }) => pdf.addPage([widthPt, heightPt]));
  const pageRefs = pdfPages.map((page) => page.ref);

  for (let index = 0; index < pages.length; index++) {
    onProgress(index, pages.length);
    const element = pages[index];
    const { widthPt, heightPt, pixelRatio } = sizes[index];
    const canvas = await toCanvas(element, {
      pixelRatio,
      fontEmbedCSS,
      backgroundColor: '#ffffff',
      cacheBust: false,
      style: { margin: '0', boxShadow: 'none' },
    });
    const image = await pdf.embedJpg(await canvasToJpeg(canvas));
    canvas.width = 0;
    canvas.height = 0;
    pdfPages[index].drawImage(image, { x: 0, y: 0, width: widthPt, height: heightPt });
    addLinks(pdf, pdfPages[index], pageLinks(pages, element, widthPt, heightPt), pageRefs);
  }
  onProgress(pages.length, pages.length);
  const bytes = await pdf.save({ useObjectStreams: false });
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
