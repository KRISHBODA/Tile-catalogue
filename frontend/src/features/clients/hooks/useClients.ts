'use client';
import { useSyncExternalStore } from 'react';
import { clientService } from '@/services/clientService';

export function useClients() {
  return useSyncExternalStore(clientService.subscribe, clientService.snapshot, clientService.serverSnapshot);
}
