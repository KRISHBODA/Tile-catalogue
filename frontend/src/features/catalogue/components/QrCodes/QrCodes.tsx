'use client';
import { useState } from 'react';
import { zipSync } from 'fflate';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from '@/context';
import type { CatalogueDesign } from '../../types';
import { safeFileName, saveBlob } from '../../utils/model';
import { qrPng, qrSvg, qrValue } from '../../utils/qrCode';
import { Dialog } from '../Workspace/Dialog';
import styles from '../Workspace/Workspace.module.css';

type Format = 'png' | 'svg';

export function QrCodes({ designs, onClose }: { designs: CatalogueDesign[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<Format>('png');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fileFor = async (design: CatalogueDesign) => {
    const value = qrValue(design);
    const bytes = format === 'svg' ? new TextEncoder().encode(qrSvg(value)) : new Uint8Array(await (await qrPng(value)).arrayBuffer());
    return { name: `${safeFileName(`${design.name}-qr`)}.${format}`, bytes };
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const files = await Promise.all(designs.map(fileFor));
      if (files.length === 1) {
        saveBlob(new Blob([files[0].bytes as BlobPart], { type: format === 'svg' ? 'image/svg+xml' : 'image/png' }), files[0].name);
      } else {
        const used = new Map<string, number>();
        const entries: Record<string, Uint8Array> = {};
        for (const file of files) {
          const count = used.get(file.name) ?? 0;
          used.set(file.name, count + 1);
          entries[count ? file.name.replace(/\.(png|svg)$/, `-${count + 1}.$1`) : file.name] = file.bytes;
        }
        saveBlob(new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type: 'application/zip' }), 'tile-catalogue-qr-codes.zip');
      }
      onClose();
    } catch {
      setError(t('catalogue.qr.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('catalogue.actions.qr')}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <span className={styles.count}>{t('catalogue.selectedCount', { count: designs.length })}</span>
          <button disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
          <button className={styles.primary} disabled={busy} onClick={() => void download()}>
            {busy ? t('catalogue.working') : t(designs.length === 1 ? 'catalogue.qr.download' : 'catalogue.qr.downloadZip')}
          </button>
        </>
      }
    >
      {error && <div role="alert" className={styles.error}>{error}</div>}
      <p className={styles.subtle}>{t('catalogue.qr.help')}</p>
      <div className={styles.options} role="radiogroup" aria-label={t('catalogue.qr.format')}>
        {(['png', 'svg'] as const).map((value) => (
          <label key={value}>
            <input type="radio" name="qr-format" checked={format === value} onChange={() => setFormat(value)} />
            {value.toUpperCase()}
          </label>
        ))}
      </div>
      <ul className={styles.qrList}>
        {designs.slice(0, 12).map((design) => (
          <li key={design.id}>
            <QRCodeSVG value={qrValue(design)} size={96} level="M" marginSize={2} aria-label={design.name} role="img" />
            <span><strong>{design.name}</strong><small>{design.url360?.trim() ? t('catalogue.qr.opensLink') : t('catalogue.qr.opensDetails')}</small></span>
          </li>
        ))}
      </ul>
      {designs.length > 12 && <p className={styles.subtle}>{t('catalogue.qr.more', { count: designs.length - 12 })}</p>}
    </Dialog>
  );
}
