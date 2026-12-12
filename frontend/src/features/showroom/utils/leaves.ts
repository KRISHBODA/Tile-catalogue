import type { CatalogueDesign } from '@/features/catalogue';
import type { Leaf } from '../types';

/** Designs a visitor may see: not removed, not private, not archived or switched off. */
export const showable = (design: CatalogueDesign) =>
  !design.deletedAt && !design.private && !['Archived', 'Inactive'].includes(design.status);

/** The ambience (room) photo of a design, if it has one. */
export const ambienceOf = (design: CatalogueDesign) =>
  design.media.find((m) => m.role === 'preview') ?? design.media.find((m) => m.role === 'live-image');

/** The flat tile photo of a design, if it has one. */
export const tileOf = (design: CatalogueDesign) => design.media.find((m) => m.role === 'tile-face');

/** Turns the designs into stand pages: a cover, a divider whenever the collection, surface or size changes, then the end page. */
export function buildLeaves(designs: CatalogueDesign[]): Leaf[] {
  const leaves: Leaf[] = [{ kind: 'cover', key: 'cover' }];
  let group = '';
  for (const design of designs) {
    const next = `${design.collection}|${design.surface}|${design.size}`;
    if (next !== group) {
      group = next;
      leaves.push({ kind: 'divider', key: `divider-${next}-${leaves.length}`, collection: design.collection, surface: design.surface, size: design.size });
    }
    leaves.push({ kind: 'design', key: design.id, design });
  }
  leaves.push({ kind: 'end', key: 'end' });
  return leaves;
}

/** Pairs the pages two at a time, as they sit side by side on the stand. */
export function buildSpreads(leaves: Leaf[]): Leaf[][] {
  const spreads: Leaf[][] = [];
  for (let i = 0; i < leaves.length; i += 2) spreads.push(leaves.slice(i, i + 2));
  return spreads;
}
