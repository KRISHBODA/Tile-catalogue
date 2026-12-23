'use client';

import { setPdfBasket, usePdfBasket } from '@/features/catalogue';
import { APP_ROUTES } from '@/constants/routes.constants';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, ArrowLeft, Copy, Eye, FilePlus2, Mail, Pencil, Search, Share2, Trash2, UserPlus } from 'lucide-react';
import { useTranslation } from '@/context';
import { ConfirmDialog } from '@/components/common';
import { useClients } from '@/features/clients';
import { clientService } from '@/services/clientService';
import { catalogueService, type CatalogueHistoryRecord } from '@/services/catalogueService';
import styles from './history.module.css';

const BUILDER_KEY = 'tile-catalogue-builder-v1';

export function CatalogueHistory() {
  const router = useRouter();
  const { t } = useTranslation();
  const clients = useClients();
  const basket = usePdfBasket();
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState<CatalogueHistoryRecord | null>(null);
  const [assignChoice, setAssignChoice] = useState('');
  const [sharing, setSharing] = useState<CatalogueHistoryRecord | null>(null);
  const [deleting, setDeleting] = useState<CatalogueHistoryRecord | null>(null);
  const [entries, setEntries] = useState<CatalogueHistoryRecord[]>([]);
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<CatalogueHistoryRecord | null>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  useEffect(() => {
    if (!notice) return;
    if (/could not|unable|failed/i.test(notice)) toast.error(notice);
    else toast.success(notice);
  }, [notice]);

  const refresh = async () => {
    try {
      setEntries(await catalogueService.history());
      setNotice('');
    } catch {
      setNotice('Catalogue History could not be loaded from the server. Check your connection and sign-in.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);
  useEffect(() => { setAssignments(clientService.assignments()); }, []);

  const clientFor = (entry: CatalogueHistoryRecord) => {
    const id = entry.id in assignments ? assignments[entry.id] : (typeof entry.config.client === 'string' ? entry.config.client : '');
    return clients.find((item) => item.id === id) ?? null;
  };
  const clientName = (entry: CatalogueHistoryRecord) => (entry.id in assignments ? clientFor(entry)?.name : entry.assignedTo) || '—';

  const filtered = useMemo(() => entries.filter((entry) =>
    `${entry.name} ${entry.generatedBy} ${clientName(entry)}`.toLowerCase().includes(query.toLowerCase()),
  ), [entries, query]);

  const openBuilder = (entry: CatalogueHistoryRecord, duplicate = false) => {
    try {
      // Editing or duplicating a catalogue starts from its own designs.
      const designs = entry.config.selected;
      if (Array.isArray(designs)) setPdfBasket(designs.filter((id): id is string => typeof id === 'string'));
      localStorage.setItem(BUILDER_KEY, JSON.stringify({
        ...entry.config,
        name: duplicate ? `${entry.name} copy` : entry.name,
      }));
    } catch {
      setNotice('Unable to prepare this catalogue in the builder.');
      return;
    }
    router.push('/catalogues/builder');
  };

  const openPreview = (entry: CatalogueHistoryRecord) => {
    try {
      localStorage.setItem(BUILDER_KEY, JSON.stringify(entry.config));
    } catch {
      setNotice('Unable to open this catalogue preview.');
      return;
    }
    router.push('/catalogues/builder?preview=1');
  };

  const remove = async (entry: CatalogueHistoryRecord) => {
    setDeleting(null);
    setBusyId(entry.id);
    try {
      await catalogueService.deleteHistory(entry.id);
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      setDetails(null);
      setNotice(t('history.deleted', { name: entry.name }));
    } catch {
      setNotice(t('history.deleteFailed'));
    } finally {
      setBusyId('');
    }
  };

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return <span className={styles.date}><span>{date.toLocaleDateString()}</span><span>{date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span></span>;
  };

  const statusLabel = (status: CatalogueHistoryRecord['status']) => {
    if (status === 'READY') return 'Ready';
    if (status === 'FAILED') return 'Failed';
    return 'Generating…';
  };

  return <main className={styles.page}>
    <header className={styles.header}>
      <div><span className={styles.eyebrow}>CATALOGUE STUDIO</span><h1>Catalogue History</h1><p>PDF catalogue records saved to your account.</p></div>
      <div className={styles.headerActions}><Link className={styles.secondary} href={APP_ROUTES.PRODUCTS}><ArrowLeft size={17}/>{t('history.backToProducts')}</Link><button className={styles.primary} onClick={() => router.push('/catalogues/builder')}><FilePlus2 size={17}/>{basket.ids.length ? t('history.createWithCount', { count: basket.ids.length }) : t('history.create')}</button></div>
    </header>

    {notice && <div className={styles.notice} role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss">×</button></div>}

    <div className={styles.tools}><label><Search size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search catalogue, client or creator" aria-label="Search history"/></label><span>{filtered.length} {filtered.length === 1 ? 'catalogue' : 'catalogues'}</span></div>

    {loading ? <p className={styles.loading}>Loading Catalogue History…</p> : filtered.length ? <div className={styles.tableWrap}><table>
      <thead><tr><th>Name</th><th>Date &amp; time</th><th>Generated by</th><th>Assigned to</th><th>PDF status</th><th>Quick actions</th></tr></thead>
      <tbody>{filtered.map((entry) => <tr key={entry.id}>
        <td><button className={styles.nameButton} onClick={() => setDetails(entry)}>{entry.name}</button><span className={styles.subline}>{Array.isArray(entry.config.selected) ? `${entry.config.selected.length} designs` : 'Catalogue'}</span></td>
        <td>{formatDate(entry.createdAt)}</td><td>{entry.generatedBy || '—'}</td><td>{clientName(entry)}</td>
        <td><span className={styles.pdfStatus}>{statusLabel(entry.status)}</span></td>
        <td><div className={styles.actions}>
          <button title="Preview PDF" aria-label={`Preview ${entry.name}`} onClick={() => openPreview(entry)}><Eye size={16}/></button>
          <button title="Edit catalogue" aria-label={`Edit ${entry.name}`} onClick={() => openBuilder(entry)}><Pencil size={16}/></button>
          <button title="Duplicate as a new draft" aria-label={`Duplicate ${entry.name}`} onClick={() => openBuilder(entry, true)}><Copy size={16}/></button>
          <button title={t('history.regenerate', { name: entry.name })} aria-label={t('history.regenerate', { name: entry.name })} onClick={() => openPreview(entry)}><ArrowDownToLine size={16}/></button>
          <button title={t('history.assignTitle')} aria-label={t('history.assign', { name: entry.name })} onClick={() => { setAssigning(entry); setAssignChoice(clientFor(entry)?.id ?? ''); }}><UserPlus size={16}/></button>
          <button title={t('history.shareTitle')} aria-label={t('history.share', { name: entry.name })} onClick={() => setSharing(entry)}><Share2 size={16}/></button>
          <button title="Delete history entry" aria-label={`Delete ${entry.name}`} disabled={busyId === entry.id} onClick={() => setDeleting(entry)}><Trash2 size={16}/></button>
        </div></td>
      </tr>)}</tbody>
    </table></div> : <section className={styles.empty}><div className={styles.emptyIcon}><FilePlus2 size={21}/></div><h2>{entries.length ? 'No matching catalogues' : 'No catalogues generated yet'}</h2><p>{entries.length ? 'Try another search term.' : t('history.emptyHelp')}</p>{!entries.length && <div className={styles.headerActions}><Link className={styles.secondary} href={APP_ROUTES.PRODUCTS}>{t('history.pickDesigns')}</Link><button onClick={() => router.push('/catalogues/builder')}>Open Catalogue Builder</button></div>}</section>}

    {details && <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetails(null); }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="history-detail-title"><header><div><span className={styles.eyebrow}>HISTORY DETAILS</span><h2 id="history-detail-title">{details.name}</h2></div><button className={styles.close} onClick={() => setDetails(null)} aria-label="Close">×</button></header><dl><div><dt>Date &amp; time</dt><dd>{formatDate(details.createdAt)}</dd></div><div><dt>Generated by</dt><dd>{details.generatedBy || '—'}</dd></div><div><dt>Assigned to</dt><dd>{clientName(details)}</dd></div><div><dt>Designs</dt><dd>{Array.isArray(details.config.selected) ? details.config.selected.length : 0}</dd></div><div><dt>PDF status</dt><dd>{statusLabel(details.status)}</dd></div></dl><footer><button onClick={() => setDeleting(details)}><Trash2 size={16}/>Delete entry</button><button className={styles.primary} onClick={() => openPreview(details)}><Eye size={16}/>Preview PDF</button></footer></section></div>}
    {deleting && <ConfirmDialog danger title={t('history.deleteTitle')} message={t('history.deleteConfirm', { name: deleting.name })} confirmLabel={t('common.delete')} onConfirm={() => void remove(deleting)} onCancel={() => setDeleting(null)} />}

    {assigning && <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAssigning(null); }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="history-assign-title"><header><div><h2 id="history-assign-title">{t('history.assignTitle')}</h2><p>{t('history.assignHelp')}</p></div><button className={styles.close} onClick={() => setAssigning(null)} aria-label={t('history.close')}>×</button></header>
      <label>{assigning.name}<select value={assignChoice} onChange={(event) => setAssignChoice(event.target.value)}><option value="">{t('history.noClient')}</option>{clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <footer><button onClick={() => setAssigning(null)}>{t('common.cancel')}</button><button className={styles.primary} onClick={() => { setAssignments(clientService.assign(assigning.id, assignChoice)); const found = clients.find((item) => item.id === assignChoice); setNotice(found ? t('history.assigned', { name: found.name }) : t('history.unassigned')); setAssigning(null); }}>{t('history.save')}</button></footer></section></div>}

    {sharing && (() => { const target = clientFor(sharing); const message = t('history.message', { name: sharing.name }); const mail = target?.email ? `mailto:${encodeURIComponent(target.email)}?subject=${encodeURIComponent(sharing.name)}&body=${encodeURIComponent(message)}` : ''; return <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSharing(null); }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="history-share-title"><header><div><h2 id="history-share-title">{t('history.shareTitle')}</h2><p>{t('history.shareHelp')}</p></div><button className={styles.close} onClick={() => setSharing(null)} aria-label={t('history.close')}>×</button></header>
      <footer>{mail ? <a className={styles.primary} href={mail}><Mail size={16}/>{t('history.emailClient')}</a> : <span role="note">{t('history.noEmail')}</span>}<button onClick={() => { navigator.clipboard.writeText(message).then(() => setNotice(t('history.copied')), () => setNotice(t('history.copyFailed'))); setSharing(null); }}><Copy size={16}/>{t('history.copyMessage')}</button></footer></section></div>; })()}
  </main>;
}
