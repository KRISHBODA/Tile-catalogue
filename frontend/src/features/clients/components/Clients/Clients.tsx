'use client';
import { useMemo, useRef, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useTranslation } from '@/context';
import { ConfirmDialog } from '@/components/common';
import { clientService } from '@/services/clientService';
import type { Client } from '../../types';
import { useClients } from '../../hooks/useClients';
import { clientMobile } from '../../utils/clientModel';
import { ClientForm } from '../ClientForm';
import { ClientLogo } from '../ClientLogo';
import styles from './clients.module.css';

export function Clients() {
  const { t } = useTranslation();
  const clients = useClients();
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string[]>([]);
  const [editor, setEditor] = useState<Client | null | undefined>(undefined);
  const [notice, setNotice] = useState('');
  const [deleting, setDeleting] = useState<Client[] | null>(null);
  const allRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return clients;
    return clients.filter((client) => [client.name, client.city, client.state, client.country, client.email, client.phone, client.gst].join(' ').toLowerCase().includes(needle));
  }, [clients, query]);
  const selected = useMemo(() => visible.filter((client) => selection.includes(client.id)), [visible, selection]);

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = selected.length > 0 && selected.length < visible.length;
  }, [selected.length, visible.length]);

  const remove = async (targets: Client[]) => {
    setDeleting(null);
    await clientService.remove(targets.map((client) => client.id));
    setSelection((current) => current.filter((id) => !targets.some((client) => client.id === id)));
    setNotice(t('clients.deleted', { count: targets.length }));
  };

  return (
    <section className={styles.clients} aria-label={t('clients.title')}>
      <div className={styles.toolbar}>
        <div className={styles.titleGroup}>
          <h1>{t('clients.title')}</h1>
          <span className={styles.total}>{clients.length}</span>
        </div>
        <button className={styles.primary} onClick={() => setEditor(null)}><Plus size={18} />{t('clients.add')}</button>
      </div>
      <div className={styles.toolbar}>
        <label className={styles.searchField}>
          <Search size={18} aria-hidden="true" />
          <input type="search" value={query} placeholder={t('clients.search')} aria-label={t('clients.search')} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {selected.length > 0 && (
          <>
            <strong>{t('clients.selectedCount', { count: selected.length })}</strong>
            <button onClick={() => setDeleting(selected)}><Trash2 size={16} />{t('common.delete')}</button>
            <button onClick={() => setSelection([])}>{t('common.clear')}</button>
          </>
        )}
      </div>
      {notice && <div role="status" className={styles.notice}>{notice}<button onClick={() => setNotice('')} aria-label={t('common.dismiss')}><X size={15} /></button></div>}
      {visible.length ? (
        <div className={styles.scroll} role="region" aria-label={t('clients.table')} tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th><input type="checkbox" ref={allRef} aria-label={t('clients.selectAll')} checked={selected.length === visible.length} onChange={(event) => setSelection(event.target.checked ? visible.map((client) => client.id) : [])} /></th>
                <th>{t('clients.fields.logo')}</th>
                <th>{t('clients.fields.name')}</th>
                <th>{t('clients.fields.country')}</th>
                <th>{t('clients.fields.state')}</th>
                <th>{t('clients.fields.city')}</th>
                <th>{t('clients.mobile')}</th>
                <th>{t('clients.fields.email')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((client) => (
                <tr key={client.id}>
                  <td><input type="checkbox" aria-label={t('clients.selectClient', { name: client.name })} checked={selection.includes(client.id)} onChange={(event) => setSelection((current) => (event.target.checked ? [...current, client.id] : current.filter((id) => id !== client.id)))} /></td>
                  <td>{client.logoId || client.whiteLogoId ? <span className={`${styles.thumb} ${client.logoId ? '' : styles.thumbDark}`}><ClientLogo id={client.logoId || client.whiteLogoId} alt={client.name} className={styles.thumbImage} /></span> : <span className={styles.none}>—</span>}</td>
                  <td><button className={styles.name} onClick={() => setEditor(client)}>{client.name}</button></td>
                  <td>{client.country || '—'}</td>
                  <td>{client.state || '—'}</td>
                  <td>{client.city || '—'}</td>
                  <td>{clientMobile(client) || '—'}</td>
                  <td>{client.email || '—'}</td>
                  <td className={styles.rowActions}>
                    <button aria-label={t('clients.editClient', { name: client.name })} onClick={() => setEditor(client)}><Pencil size={16} /></button>
                    <button aria-label={t('clients.deleteClient', { name: client.name })} onClick={() => setDeleting([client])}><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={styles.empty}>
          <h2>{t(clients.length ? 'clients.noMatch' : 'clients.empty')}</h2>
          <p>{t(clients.length ? 'clients.noMatchHelp' : 'clients.emptyHelp')}</p>
          {!clients.length && <button className={styles.primary} onClick={() => setEditor(null)}><Plus size={18} />{t('clients.add')}</button>}
        </div>
      )}
      {deleting && deleting.length > 0 && (
        <ConfirmDialog
          danger
          title={t('clients.deleteTitle')}
          message={deleting.length === 1 ? t('clients.deleteOne', { name: deleting[0].name }) : t('clients.deleteMany', { count: deleting.length })}
          confirmLabel={t('common.delete')}
          onConfirm={() => void remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
      {editor !== undefined && (
        <ClientForm
          client={editor}
          clients={clients}
          onClose={() => setEditor(undefined)}
          onSaved={(saved) => {
            setEditor(undefined);
            setNotice(t(editor ? 'clients.updated' : 'clients.created', { name: saved.name }));
          }}
        />
      )}
    </section>
  );
}
