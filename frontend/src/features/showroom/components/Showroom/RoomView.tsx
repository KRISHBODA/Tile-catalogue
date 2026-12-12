'use client';
import { useEffect } from 'react';
import { useTranslation } from '@/context';
import type { CatalogueDesign } from '@/features/catalogue';
import { ambienceOf, tileOf } from '../../utils/leaves';
import { ShowroomImage } from './ShowroomImage';
import styles from './showroom.module.css';

/** A large room photo with a strip of tiles to choose which one is shown. */
export function RoomView({ designs, selectedId, onSelect }: {
  designs: CatalogueDesign[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const index = Math.max(0, designs.findIndex((d) => d.id === selectedId));
  const design = designs[index];
  const room = ambienceOf(design);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if (document.querySelector('dialog[open]')) return;
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      const next = step ? designs[index + step] : undefined;
      if (next) onSelect(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [designs, index, onSelect]);

  return (
    <div className={styles.room}>
      <div className={styles.roomPhoto}>
        {room
          ? <ShowroomImage key={room.id} id={room.id} alt={t('showroom.roomAlt', { name: design.name })} contain />
          : <p>{t('showroom.noRoom', { name: design.name })}</p>}
      </div>
      <div className={styles.roomInfo}>
        <span className={styles.roomTile}><ShowroomImage key={design.id} id={tileOf(design)?.id} alt="" contain /></span>
        <span><strong>{design.name}</strong><small>{[design.collection, design.surface, design.size].filter(Boolean).join(' · ')}</small></span>
      </div>
      <ul className={styles.strip} aria-label={t('showroom.chooseTile')}>
        {designs.map((item) => (
          <li key={item.id}>
            <button type="button" aria-pressed={item.id === design.id} onClick={() => onSelect(item.id)} title={item.name}>
              <span className={styles.stripPhoto}><ShowroomImage id={tileOf(item)?.id} alt="" /></span>
              <span>{item.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
