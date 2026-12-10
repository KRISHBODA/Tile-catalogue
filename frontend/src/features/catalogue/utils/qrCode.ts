import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import type { CatalogueDesign } from '../types';

/** What the QR code opens: the 360° / virtual link when there is one, otherwise a short spec sheet. */
export function qrValue(design: CatalogueDesign): string {
  const link = design.url360?.trim();
  if (link) return link;
  const variant = design.variants?.[0];
  return [
    `Product: ${design.name}`,
    `Collection: ${design.collection || design.availableCollection || '—'}`,
    `Surface: ${design.surface || variant?.surface || design.availableSurface || '—'}`,
    `Size: ${design.size || variant?.size || design.availableSize || '—'}`,
    `Thickness: ${design.thickness || variant?.thickness || design.availableThickness || '—'}`,
  ].join('\n');
}

export function qrSvg(value: string, size = 1024): string {
  const markup = renderToStaticMarkup(createElement(QRCodeSVG, { value, size, level: 'M', marginSize: 4, bgColor: '#ffffff', fgColor: '#000000' }));
  return markup.includes('xmlns=') ? markup : markup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
}

export async function qrPng(value: string, size = 1024): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([qrSvg(value, size)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.drawImage(image, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
