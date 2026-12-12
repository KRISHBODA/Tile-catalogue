'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pause, Play, Search, Share2, SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from '@/context';
import { catalogueService } from '@/services/catalogueService';
import { showroomLinkService, type ShowroomLink } from '@/services/showroomLinkService';
import {
  emptyFilters, facetValues, matches, sortDesigns, swatchFor, usePdfBasket,
  type CatalogueDesign, type Filters,
} from '@/features/catalogue';
import type { Leaf } from '../../types';
import { ambienceOf, buildLeaves, buildSpreads, showable, tileOf } from '../../utils/leaves';
import { ShowroomImage } from './ShowroomImage';
import { ShareDialog } from './ShareDialog';
import { RoomView } from './RoomView';
import styles from './showroom.module.css';

const filterKeys = ['size', 'collection', 'surface', 'body', 'tags', 'thickness', 'colours'] as const;
const autoplayMs = 4000;

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === ref.current) onClose(); }}
    >
      <header><strong>{title}</strong><button type="button" onClick={onClose} aria-label={t('common.close')}><X size={18} /></button></header>
      <div className={styles.sheetBody}>{children}</div>
    </dialog>
  );
}

/** The display stand. With a `link` it is the public view a customer sees; without one it is the signed-in view. */
export function Showroom({ link }: { link?: ShowroomLink }) {
  const { t } = useTranslation();
  const basket = usePdfBasket();
  const [designs, setDesigns] = useState<CatalogueDesign[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [filtering, setFiltering] = useState(false);
  const [spread, setSpread] = useState(0);
  const [direction, setDirection] = useState<'next' | 'previous'>('next');
  const [playing, setPlaying] = useState(false);
  // The design shown in the room view; empty while the stand is showing.
  const [roomId, setRoomId] = useState('');
  const [detail, setDetail] = useState<CatalogueDesign | null>(null);
  const [sharing, setSharing] = useState(false);
  const isPublic = !!link;
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    (link ? showroomLinkService.designs(link) : catalogueService.list())
      .then((list) => { if (active) { setDesigns(list.filter(showable)); setState('ready'); } })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [link]);

  // The designs ticked in the Product Manager. While there are any, the stand shows only those.
  const selectedDesigns = useMemo(() => {
    const ids = new Set(basket.ids);
    return designs.filter((d) => ids.has(d.id));
  }, [designs, basket.ids]);
  const onlySelected = !isPublic && !showAll && selectedDesigns.length > 0;
  const pool = onlySelected ? selectedDesigns : designs;
  const visible = useMemo(
    () => sortDesigns(pool.filter((d) => matches(d, filters, search)), filters.sort),
    [pool, filters, search],
  );
  const spreads = useMemo(() => buildSpreads(buildLeaves(visible)), [visible]);
  const current = Math.min(spread, spreads.length - 1);
  const go = (to: number) => {
    const next = Math.max(0, Math.min(spreads.length - 1, to));
    if (next === current) return;
    setDirection(next > current ? 'next' : 'previous');
    setSpread(next);
  };

  useEffect(() => { setSpread(0); }, [filters, search, onlySelected]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setDirection('next');
      setSpread((index) => (index >= spreads.length - 1 ? 0 : index + 1));
    }, autoplayMs);
    return () => window.clearInterval(timer);
  }, [playing, spreads.length]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if (roomId || document.querySelector('dialog[open]')) return;
      if (event.key === 'ArrowRight') go(current + 1);
      if (event.key === 'ArrowLeft') go(current - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const options = useMemo(() => Object.fromEntries(filterKeys.map((key) => [
    key,
    [...new Set(pool.flatMap((d) => facetValues(d, key)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  ])), [pool]);
  const activeFilters = Object.values(filters.values).reduce((sum, list) => sum + list.length, 0);
  const toggleValue = (key: string, value: string) => setDraft((d) => {
    const list = d.values[key] ?? [];
    return { ...d, values: { ...d.values, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] } };
  });

  const leafView = (leaf: Leaf | undefined) => {
    const cls = styles.leaf;
    if (!leaf) return <div className={`${cls} ${styles.blank}`} />;
    if (leaf.kind === 'cover') {
      return (
        <div className={`${cls} ${styles.paper}`}>
          <h2>{t('showroom.welcomeTo')}</h2>
          <p className={styles.accent}>{t('showroom.brand')}</p>
          <p>{t('showroom.welcomeText')}</p>
        </div>
      );
    }
    if (leaf.kind === 'end') {
      return (
        <div className={`${cls} ${styles.paper}`}>
          <h2>{t('showroom.thanks')}</h2>
          <p>{t('showroom.thanksText')}</p>
          <button type="button" className={styles.textButton} onClick={() => go(0)}>{t('showroom.backToStart')}</button>
        </div>
      );
    }
    if (leaf.kind === 'divider') {
      return (
        <div className={`${cls} ${styles.dark}`}>
          <strong>{leaf.collection || t('showroom.allCollections')}</strong>
          <span>{t('showroom.collection')}</span>
          <i />
          <strong>{leaf.surface || '—'}</strong>
          <span>{t('showroom.surface')}</span>
          <i />
          <strong>{(leaf.size || '—').replace(/\s*[x×]\s*/i, ' × ')}</strong>
        </div>
      );
    }
    const { design } = leaf;
    return (
      <div className={cls}>
        <button type="button" className={styles.designButton} onClick={() => setDetail(design)} aria-label={t('showroom.openDesign', { name: design.name })}>
          <span className={styles.ambience}><ShowroomImage id={ambienceOf(design)?.id} alt="" /></span>
          <span className={styles.tile}><ShowroomImage id={tileOf(design)?.id} alt={design.name} /></span>
        </button>
        <figcaption><strong>{design.name}</strong><span>{[design.surface, design.size].filter(Boolean).join(' · ')}</span></figcaption>
      </div>
    );
  };

  const pair = spreads[current] ?? [];

  return (
    <section className={styles.showroom} aria-label={t('showroom.title')}>
      <header className={styles.bar}>
        <h1>{link?.name || t('showroom.title')}</h1>
        {!isPublic && selectedDesigns.length > 0 && (
          <div className={styles.scope} role="group" aria-label={t('showroom.scope')}>
            <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}>{t('showroom.selectedOnly', { count: selectedDesigns.length })}</button>
            <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}>{t('showroom.allDesigns')}</button>
          </div>
        )}
        <label className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input type="search" value={search} placeholder={t('showroom.search')} aria-label={t('showroom.search')} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button type="button" onClick={() => { setDraft(structuredClone(filters)); setFiltering((open) => !open); }} aria-expanded={filtering}>
          <SlidersHorizontal size={16} />{t('showroom.filters')}{activeFilters > 0 && <b>{activeFilters}</b>}
        </button>
        <button
          type="button"
          aria-pressed={!!roomId}
          title={t('showroom.ambienceToggle')}
          disabled={!visible.length}
          onClick={() => {
            if (roomId) { setRoomId(''); return; }
            // Start with a design from the pages on show.
            const onShow = (spreads[current] ?? []).find((leaf) => leaf.kind === 'design');
            setRoomId(onShow?.kind === 'design' ? onShow.design.id : visible[0].id);
            setPlaying(false);
          }}
        >
          <Eye size={16} />{t('showroom.ambience')}
        </button>
        <button type="button" onClick={() => setPlaying((on) => !on)} aria-pressed={playing} disabled={!!roomId}>
          {playing ? <Pause size={16} /> : <Play size={16} />}{t(playing ? 'showroom.pause' : 'showroom.autoplay')}
        </button>
        {!isPublic && <button type="button" onClick={() => setSharing(true)}><Share2 size={16} />{t('showroom.share.button')}</button>}
      </header>

      {state === 'loading' && <div className={styles.status} role="status">{t('showroom.loading')}</div>}
      {state === 'error' && <div className={styles.status} role="alert">{t('showroom.error')}</div>}
      {state === 'ready' && visible.length === 0 && (
        <div className={styles.status}>
          <p>{designs.length ? t('showroom.noMatch') : t('showroom.empty')}</p>
          {designs.length > 0 && <button type="button" onClick={() => { setSearch(''); setFilters(emptyFilters()); }}>{t('showroom.clearFilters')}</button>}
        </div>
      )}

      {state === 'ready' && visible.length > 0 && roomId && (
        <RoomView designs={visible} selectedId={roomId} onSelect={setRoomId} />
      )}

      {state === 'ready' && visible.length > 0 && !roomId && (
        <>
          <div className={styles.stage}>
            <button type="button" className={`${styles.arrow} ${styles.prev}`} onClick={() => go(current - 1)} disabled={current === 0} aria-label={t('common.previous')}><ChevronLeft /></button>
            <div key={`${current}-${direction}`} className={`${styles.stand} ${direction === 'next' ? styles.flipNext : styles.flipPrevious}`}>
              {leafView(pair[0])}
              {leafView(pair[1])}
            </div>
            <button type="button" className={`${styles.arrow} ${styles.nextArrow}`} onClick={() => go(current + 1)} disabled={current >= spreads.length - 1} aria-label={t('common.next')}><ChevronRight /></button>
          </div>
          <footer className={styles.foot}>
            <span role="status">{t('showroom.page', { current: current + 1, total: spreads.length })}</span>
            <input type="range" min={0} max={spreads.length - 1} value={current} aria-label={t('showroom.jump')} onChange={(event) => go(Number(event.target.value))} />
            <span>{t('showroom.designCount', { count: visible.length })}</span>
          </footer>
        </>
      )}

      {filtering && (
        <div className={styles.drawer} role="region" aria-label={t('showroom.filters')}>
          <div className={styles.columns}>
            {filterKeys.map((key) => (
              <section key={key}>
                <h3>{t('showroom.fields.' + key)}</h3>
                <div>
                  {options[key].map((value) => {
                    const on = (draft.values[key] ?? []).includes(value);
                    const swatch = key === 'colours' ? swatchFor(value) : '';
                    return (
                      <button type="button" key={value} aria-pressed={on} className={on ? styles.on : ''} onClick={() => toggleValue(key, value)}>
                        {swatch && <i style={{ background: swatch }} />}{value}
                      </button>
                    );
                  })}
                  {!options[key].length && <small>—</small>}
                </div>
              </section>
            ))}
            <section>
              <h3>{t('showroom.fields.sort')}</h3>
              <div>
                {(['latest', 'az', 'za'] as const).map((choice) => (
                  <button type="button" key={choice} aria-pressed={draft.sort === choice} className={draft.sort === choice ? styles.on : ''} onClick={() => setDraft((d) => ({ ...d, sort: choice }))}>
                    {t('showroom.sort.' + choice)}
                  </button>
                ))}
              </div>
            </section>
          </div>
          <div className={styles.drawerActions}>
            <button type="button" onClick={() => { setDraft(emptyFilters()); setFilters(emptyFilters()); setFiltering(false); }}>{t('showroom.clearFilters')}</button>
            <button type="button" className={styles.applyButton} onClick={() => { setFilters(draft); setFiltering(false); }}>{t('showroom.applyFilters')}</button>
          </div>
        </div>
      )}

      {detail && (
        <Sheet title={detail.name} onClose={() => setDetail(null)}>
          <div className={styles.detail}>
            <div className={styles.detailPhotos}>
              {ambienceOf(detail) && <span className={styles.detailAmbience}><ShowroomImage id={ambienceOf(detail)?.id} alt={detail.name} contain /></span>}
              {tileOf(detail) && <span className={styles.detailTile}><ShowroomImage id={tileOf(detail)?.id} alt={detail.name} contain /></span>}
            </div>
            <dl>
              {(['size', 'collection', 'surface', 'body', 'thickness', 'colours'] as const).map((key) => detail[key] ? (<div key={key}><dt>{t('showroom.fields.' + key)}</dt><dd>{detail[key]}</dd></div>) : null)}
            </dl>
          </div>
        </Sheet>
      )}

      {sharing && (
        <Sheet title={t('showroom.share.title')} onClose={() => setSharing(false)}>
          <ShareDialog collections={[...new Set(designs.map((d) => d.collection).filter(Boolean))].sort()} />
        </Sheet>
      )}

    </section>
  );
}
