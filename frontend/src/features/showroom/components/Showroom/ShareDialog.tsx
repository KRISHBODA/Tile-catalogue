'use client';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { Check, Copy, Link2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '@/context';
import { isLive, showroomLinkService, type ShowroomLink } from '@/services/showroomLinkService';
import { useShowroomLinks } from '../../hooks/useShowroomLinks';
import styles from './showroom.module.css';

/** Creates, copies and revokes public showroom links. */
export function ShareDialog({ collections }: { collections: string[] }) {
  const { t } = useTranslation();
  const links = useShowroomLinks();
  const [name, setName] = useState('');
  const [collection, setCollection] = useState('');
  const [days, setDays] = useState(30);
  const [copied, setCopied] = useState('');
  const [qrFor, setQrFor] = useState('');
  const [error, setError] = useState('');

  const create = async () => {
    setError('');
    try {
      const link = await showroomLinkService.create({ name, collection, days });
      setName('');
      await copy(link);
    } catch {
      const msg = t('showroom.share.failed');
      setError(msg);
      toast.error(msg);
    }
  };
  const copy = async (link: ShowroomLink) => {
    try {
      await navigator.clipboard.writeText(showroomLinkService.linkUrl(link.token));
      setCopied(link.token);
      toast.success(t('showroom.share.copied'));
      window.setTimeout(() => setCopied((current) => (current === link.token ? '' : current)), 2000);
    } catch {
      const msg = t('showroom.share.copyFailed');
      setError(msg);
      toast.error(msg);
    }
  };
  const status = (link: ShowroomLink) =>
    link.revoked ? t('showroom.share.revoked') : !isLive(link) ? t('showroom.share.expired')
      : link.expiresAt ? t('showroom.share.until', { date: new Date(link.expiresAt).toLocaleDateString() }) : t('showroom.share.noExpiry');

  return (
    <div className={styles.share}>
      <p className={styles.shareNote}>{t('showroom.share.note')}</p>
      <div className={styles.shareForm}>
        <label>{t('showroom.share.name')}<input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('showroom.share.namePlaceholder')} /></label>
        <label>{t('showroom.share.show')}
          <select value={collection} onChange={(event) => setCollection(event.target.value)}>
            <option value="">{t('showroom.share.everything')}</option>
            {collections.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label>{t('showroom.share.expires')}
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
            <option value={7}>{t('showroom.share.days7')}</option>
            <option value={30}>{t('showroom.share.days30')}</option>
            <option value={90}>{t('showroom.share.days90')}</option>
            <option value={0}>{t('showroom.share.never')}</option>
          </select>
        </label>
        <button type="button" className={styles.applyButton} onClick={() => void create()}><Link2 size={16} />{t('showroom.share.create')}</button>
      </div>
      {error && <p role="alert" className={styles.errorText}>{error}</p>}
      {links.length === 0 ? <p>{t('showroom.share.none')}</p> : (
        <ul className={styles.likedList}>
          {links.map((link) => (
            <li key={link.token} className={styles.linkRow}>
              <span>
                <strong>{link.name || t('showroom.share.untitled')}</strong>
                <small>{[link.collection || t('showroom.share.everything'), status(link)].join(' · ')}</small>
                <small className={styles.linkUrl}>{`/s/${link.token}`}</small>
              </span>
              {isLive(link) && (
                <>
                  <button type="button" onClick={() => void copy(link)}>{copied === link.token ? <Check size={16} /> : <Copy size={16} />}{t(copied === link.token ? 'showroom.share.copied' : 'showroom.share.copy')}</button>
                  <button type="button" onClick={() => setQrFor(qrFor === link.token ? '' : link.token)} aria-expanded={qrFor === link.token}>{t('showroom.share.qr')}</button>
                  <button type="button" onClick={() => void showroomLinkService.revoke(link.token)}>{t('showroom.share.revoke')}</button>
                </>
              )}
              {!isLive(link) && <button type="button" onClick={() => void showroomLinkService.remove(link.token)}>{t('common.delete')}</button>}
              {qrFor === link.token && isLive(link) && (
                <span className={styles.qrBox}><QRCodeSVG value={showroomLinkService.linkUrl(link.token)} size={140} bgColor="#ffffff" fgColor="#111111" marginSize={2} /></span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
