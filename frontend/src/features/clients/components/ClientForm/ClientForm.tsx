'use client';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { useTranslation } from '@/context';
import { catalogueService } from '@/services/catalogueService';
import { clientService } from '@/services/clientService';
import type { Client, ClientDraft, ClientField } from '../../types';
import { ClientLogo } from '../ClientLogo';
import { cleanClient, emptyClientDraft, isEmptyClient, logoTypes, maxLogoBytes, phoneCodes, validateClient, type ClientErrors } from '../../utils/clientModel';
import styles from '../Clients/clients.module.css';

type LogoKey = 'logoId' | 'whiteLogoId';

export function ClientForm({ client, clients, onClose, onSaved }: { client: Client | null; clients: Client[]; onClose: () => void; onSaved: (client: Client) => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<ClientDraft>(() => (client ? { ...client } : emptyClientDraft()));
  const [errors, setErrors] = useState<ClientErrors>({});
  const [busy, setBusy] = useState<LogoKey | 'save' | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const patch = (key: ClientField, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const field = (key: ClientField, labelKey: string, extra?: { required?: boolean; type?: string; placeholder?: string }) => (
    <label className={styles.field}>
      <span>{t(labelKey)}{extra?.required && <abbr title={t('clients.required')}> *</abbr>}</span>
      <input
        type={extra?.type ?? 'text'}
        value={draft[key]}
        placeholder={extra?.placeholder}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `client-${key}-error` : undefined}
        onChange={(event) => patch(key, event.target.value)}
      />
      {errors[key] && <small id={`client-${key}-error`} role="alert">{t('clients.errors.' + errors[key])}</small>}
    </label>
  );

  const phone = (codeKey: 'phoneCode' | 'phoneCode2', key: 'phone' | 'phone2', labelKey: string) => (
    <div className={styles.field}>
      <span>{t(labelKey)}</span>
      <div className={styles.phone}>
        <select aria-label={t('clients.countryCode')} value={draft[codeKey]} onChange={(event) => patch(codeKey, event.target.value)}>
          {phoneCodes.map((code) => <option key={code}>{code}</option>)}
        </select>
        <input
          inputMode="tel"
          aria-label={t(labelKey)}
          value={draft[key]}
          aria-invalid={!!errors[key]}
          onChange={(event) => patch(key, event.target.value)}
        />
      </div>
      {errors[key] && <small role="alert">{t('clients.errors.' + errors[key])}</small>}
    </div>
  );

  const upload = async (key: LogoKey, file: File | undefined) => {
    if (!file) return;
    setMessage('');
    if (!logoTypes.includes(file.type)) return setMessage(t('clients.errors.logoType'));
    if (file.size > maxLogoBytes) return setMessage(t('clients.errors.logoSize'));
    setBusy(key);
    try {
      const id = await catalogueService.upload(file);
      setDraft((current) => ({ ...current, [key]: id }));
    } catch {
      setMessage(t('clients.errors.logoUpload'));
    } finally {
      setBusy(null);
    }
  };

  const logo = (key: LogoKey, labelKey: string, helpKey: string, dark: boolean) => (
    <div className={styles.logoField}>
      <span>{t(labelKey)} <em>({t('clients.optional')})</em></span>
      <div className={`${styles.logoBox} ${dark ? styles.logoDark : ''}`}>
        {draft[key] ? (
          <>
            <ClientLogo id={draft[key]} alt={t(labelKey)} className={styles.logoImage} />
            <button type="button" className={styles.logoRemove} aria-label={t('clients.removeLogo')} onClick={() => patch(key, '')}><Trash2 size={14} /></button>
          </>
        ) : (
          <label className={styles.logoPick}>
            <ImagePlus size={22} aria-hidden="true" />
            <span>{busy === key ? t('clients.uploading') : t('clients.uploadLogo')}</span>
            <input type="file" accept={logoTypes.join(',')} disabled={busy !== null} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void upload(key, file); }} />
          </label>
        )}
      </div>
      <small className={styles.hint}>{t(helpKey)}</small>
    </div>
  );

  const submit = async () => {
    const cleaned = cleanClient(draft);
    const found = validateClient(cleaned, clients);
    setErrors(found);
    setMessage('');
    if (Object.keys(found).length) return;
    if (isEmptyClient(cleaned)) {
      setMessage(t('clients.errors.empty'));
      return;
    }
    setBusy('save');
    try {
      onSaved(await clientService.save({ ...cleaned, name: cleaned.name || t('clients.unnamed') }));
    } catch {
      setMessage(t('clients.errors.storage'));
      setBusy(null);
    }
  };

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby="client-form-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
      <header>
        <h2 id="client-form-title">{t(client ? 'clients.editTitle' : 'clients.profileTitle')}</h2>
        <button type="button" onClick={onClose} disabled={busy === 'save'} aria-label={t('common.close')}><X size={18} /></button>
      </header>
      <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className={styles.grid}>
          {field('name', 'clients.fields.name')}
          {field('website', 'clients.fields.website', { placeholder: 'www.example.com' })}
          {phone('phoneCode', 'phone', 'clients.fields.phone')}
          {phone('phoneCode2', 'phone2', 'clients.fields.phone2')}
          {field('email', 'clients.fields.email', { type: 'email' })}
          {field('email2', 'clients.fields.email2', { type: 'email' })}
          {field('country', 'clients.fields.country')}
          {field('state', 'clients.fields.state')}
          {field('city', 'clients.fields.city')}
          {field('gst', 'clients.fields.gst')}
          {field('cin', 'clients.fields.cin')}
        </div>
        <label className={styles.field}>
          <span>{t('clients.fields.address')}</span>
          <textarea rows={3} value={draft.address} onChange={(event) => patch('address', event.target.value)} />
        </label>
        <div className={styles.logos}>
          {logo('logoId', 'clients.fields.logo', 'clients.logoHelp', false)}
          {logo('whiteLogoId', 'clients.fields.whiteLogo', 'clients.whiteLogoHelp', true)}
        </div>
        {message && <p role="alert" className={styles.formError}>{message}</p>}
        <footer>
          <button type="button" onClick={onClose} disabled={busy === 'save'}>{t('common.cancel')}</button>
          <button type="submit" className={styles.primary} disabled={busy !== null}>{t(client ? 'clients.update' : 'clients.create')}</button>
        </footer>
      </form>
    </dialog>
  );
}
