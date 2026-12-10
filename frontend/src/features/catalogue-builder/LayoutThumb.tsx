'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './builder.module.css';

const pageWidth = 1020;

/** Shows a real catalogue page, shrunk to fit its card. It is for looking at only, so it cannot be tabbed into or clicked. */
export function LayoutThumb({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return;
    const update = () => setScale(node.clientWidth / pageWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div className={styles.layoutPreview} ref={frame} aria-hidden="true">
      <div className={styles.layoutPreviewPage} style={{ width: pageWidth, transform: `scale(${scale})` }} inert>
        {children}
      </div>
    </div>
  );
}
