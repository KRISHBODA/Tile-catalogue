'use client';
import { useEffect, useState } from 'react';
import { catalogueService } from '@/services/catalogueService';

/** A client logo from the media store. Marks itself pending/ready/failed so the PDF waits for it. */
export function ClientLogo({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const [state, setState] = useState<{ id: string; url: string; failed: boolean }>({ id: '', url: '', failed: false });
  useEffect(() => {
    if (!id) return;
    let alive = true;
    catalogueService
      .url(id)
      .then((url) => {
        if (alive) setState({ id, url, failed: false });
      })
      .catch(() => {
        if (alive) setState({ id, url: '', failed: true });
      });
    return () => {
      alive = false;
    };
  }, [id]);
  if (!id) return null;
  const current = state.id === id ? state : { id, url: '', failed: false };
  if (current.failed) return <span className={className} data-print-image="failed" role="img" aria-label={alt} />;
  if (!current.url) return <span className={className} data-print-image="pending" role="img" aria-label={alt} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={current.url} alt={alt} data-print-image="ready" />;
}
