import { catalogueService } from '@/services/catalogueService';
import type { CatalogueDesign } from '@/features/catalogue';

/**
 * Public showroom links.
 *
 * The backend has no public showroom endpoints yet, so links are kept in this browser and the designs come from the
 * signed-in catalogue API. That means a link only opens on this browser until the server side exists. Every call
 * returns a Promise, so moving to the real endpoints later only changes this file.
 */
export interface ShowroomLink {
  token: string;
  name: string;
  /** Only designs of this collection are shown. Empty means every design. */
  collection: string;
  createdAt: string;
  /** ISO time after which the link stops working. Empty means it never expires. */
  expiresAt: string;
  revoked: boolean;
}

const storageKey = 'tile-catalogue-showroom-links-v1';
const changeEvent = 'tile-catalogue-showroom-links';
const empty: ShowroomLink[] = [];
let cachedRaw: string | null = null;
let cachedLinks: ShowroomLink[] = empty;

function read(): ShowroomLink[] {
  if (typeof window === 'undefined') return empty;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return cachedLinks;
  }
  if (raw === cachedRaw) return cachedLinks;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedLinks = Array.isArray(parsed) ? (parsed as ShowroomLink[]).filter((link) => link && typeof link.token === 'string') : empty;
  } catch {
    cachedLinks = empty;
  }
  return cachedLinks;
}

function write(next: ShowroomLink[]) {
  localStorage.setItem(storageKey, JSON.stringify(next));
  window.dispatchEvent(new Event(changeEvent));
}

function newToken() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('').slice(0, 24);
}

export const isLive = (link: ShowroomLink) => !link.revoked && (!link.expiresAt || new Date(link.expiresAt).getTime() > Date.now());

export const showroomLinkService = {
  snapshot: read,
  serverSnapshot: () => empty,
  subscribe(onChange: () => void) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) onChange();
    };
    window.addEventListener(changeEvent, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(changeEvent, onChange);
      window.removeEventListener('storage', onStorage);
    };
  },
  async create(input: { name: string; collection: string; days: number }): Promise<ShowroomLink> {
    const link: ShowroomLink = {
      token: newToken(),
      name: input.name.trim(),
      collection: input.collection,
      createdAt: new Date().toISOString(),
      expiresAt: input.days > 0 ? new Date(Date.now() + input.days * 86400000).toISOString() : '',
      revoked: false,
    };
    write([link, ...read()]);
    return link;
  },
  async revoke(token: string) {
    write(read().map((link) => (link.token === token ? { ...link, revoked: true } : link)));
  },
  async remove(token: string) {
    write(read().filter((link) => link.token !== token));
  },
  /** The link for a token, or null when it is unknown, revoked or expired. */
  async resolve(token: string): Promise<ShowroomLink | null> {
    const link = read().find((item) => item.token === token);
    return link && isLive(link) ? link : null;
  },
  /** The designs a link may show. */
  async designs(link: ShowroomLink): Promise<CatalogueDesign[]> {
    const all = await catalogueService.list();
    return link.collection ? all.filter((d) => d.collection === link.collection) : all;
  },
  linkUrl: (token: string) => `${window.location.origin}/s/${token}`,
};
