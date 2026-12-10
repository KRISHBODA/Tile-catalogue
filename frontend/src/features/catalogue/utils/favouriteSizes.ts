const storageKey = 'tile-catalogue-favourite-sizes-v1';

export function readFavouriteSizes(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

export function writeFavouriteSizes(sizes: string[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(sizes));
  } catch {
    // Storage can be blocked; the stars then last only until the filter window closes.
  }
}
