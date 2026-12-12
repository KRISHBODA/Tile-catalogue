'use client';
import { useEffect, useState } from 'react';
import { useTranslation } from '@/context';
import { showroomLinkService, type ShowroomLink } from '@/services/showroomLinkService';
import { Showroom } from './Showroom';
import styles from './showroom.module.css';

/** The page a customer opens from a shared link. */
export function PublicShowroom({ token }: { token: string }) {
  const { t } = useTranslation();
  const [link, setLink] = useState<ShowroomLink | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    showroomLinkService.resolve(token).then((found) => { if (active) setLink(found); }).catch(() => { if (active) setLink(null); });
    return () => { active = false; };
  }, [token]);
  if (link === undefined) return <div className={`${styles.showroom} ${styles.status}`} role="status">{t('showroom.loading')}</div>;
  if (link === null) {
    return (
      <div className={`${styles.showroom} ${styles.status}`}>
        <h1>{t('showroom.share.unavailableTitle')}</h1>
        <p>{t('showroom.share.unavailable')}</p>
      </div>
    );
  }
  return <Showroom link={link} />;
}
