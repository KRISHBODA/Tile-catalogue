import type { Client, ClientDraft } from '@/features/clients';

/**
 * Client records for the catalogue PDFs.
 *
 * The backend has no client endpoints yet, so records are kept in this browser (logos are real uploads through
 * the existing media API). Every write returns a Promise, so moving to an API later only changes this file.
 */
const storageKey = 'tile-catalogue-clients-v1';
const changeEvent = 'tile-catalogue-clients';
const empty: Client[] = [];
let cachedRaw: string | null = null;
let cachedClients: Client[] = empty;

function read(): Client[] {
  if (typeof window === 'undefined') return empty;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return cachedClients;
  }
  if (raw === cachedRaw) return cachedClients;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedClients = Array.isArray(parsed) ? (parsed as Client[]).filter((client) => client && typeof client.id === 'string') : empty;
  } catch {
    cachedClients = empty;
  }
  return cachedClients;
}

function write(next: Client[]) {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(storageKey, raw);
  } catch {
    throw new Error('storage');
  }
  cachedRaw = raw;
  cachedClients = next;
  window.dispatchEvent(new Event(changeEvent));
}

const assignKey = 'tile-catalogue-history-clients-v1';

export const clientService = {
  /** History entry id -> client id. The backend cannot change a saved entry's client yet, so this is kept here. */
  assignments(): Record<string, string> {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(assignKey) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  },
  assign(historyId: string, clientId: string): Record<string, string> {
    const next = { ...clientService.assignments(), [historyId]: clientId };
    localStorage.setItem(assignKey, JSON.stringify(next));
    return next;
  },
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
  async save(draft: ClientDraft): Promise<Client> {
    const now = new Date().toISOString();
    const current = read();
    const existing = draft.id ? current.find((client) => client.id === draft.id) : undefined;
    const saved: Client = {
      ...draft,
      id: existing?.id ?? crypto.randomUUID(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    write(existing ? current.map((client) => (client.id === saved.id ? saved : client)) : [saved, ...current]);
    return saved;
  },
  async remove(ids: string[]): Promise<void> {
    write(read().filter((client) => !ids.includes(client.id)));
  },
};
