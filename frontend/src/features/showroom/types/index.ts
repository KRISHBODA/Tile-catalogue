import type { CatalogueDesign } from '@/features/catalogue';

/** One page of the display stand. Two pages are shown side by side. */
export type Leaf =
  | { kind: 'cover'; key: string }
  | { kind: 'divider'; key: string; collection: string; surface: string; size: string }
  | { kind: 'design'; key: string; design: CatalogueDesign }
  | { kind: 'end'; key: string };

export type SortChoice = 'latest' | 'az' | 'za';
