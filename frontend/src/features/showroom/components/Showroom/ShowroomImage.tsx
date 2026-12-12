'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { useTranslation } from '@/context';
import { catalogueService } from '@/services/catalogueService';
import styles from './showroom.module.css';

/** A photo that fills its box. Shows a soft placeholder until the picture has loaded. */
export function ShowroomImage({ id, alt, contain = false }: { id: string | undefined; alt: string; contain?: boolean }) {
  const [url, setUrl] = useState('');
  const [failedId, setFailedId] = useState('');
  const { t } = useTranslation();
  useEffect(() => {
    if (!id) return;
    let active = true;
    catalogueService.url(id).then((value) => { if (active) setUrl(value); }).catch(() => { if (active) setFailedId(id); });
    return () => { active = false; };
  }, [id]);
  if (id && failedId === id) {
    return <span className={styles.imageMissing} title={t('showroom.photoMissing')}><ImageOff size={20} aria-label={t('showroom.photoMissing')} /></span>;
  }
  if (!id || !url) return <span className={styles.imagePlaceholder} aria-hidden="true" />;
  return <Image src={url} alt={alt} fill unoptimized sizes="400px" className={contain ? styles.contain : styles.cover} />;
}
