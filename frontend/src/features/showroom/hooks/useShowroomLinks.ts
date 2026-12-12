'use client';
import { useSyncExternalStore } from 'react';
import { showroomLinkService } from '@/services/showroomLinkService';

export function useShowroomLinks() {
  return useSyncExternalStore(showroomLinkService.subscribe, showroomLinkService.snapshot, showroomLinkService.serverSnapshot);
}
