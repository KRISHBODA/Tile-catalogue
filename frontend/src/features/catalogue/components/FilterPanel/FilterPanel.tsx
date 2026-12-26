'use client';
import {useState} from 'react';
import {Star} from 'lucide-react';
import {swatchFor} from '../../utils/colours';
import {readFavouriteSizes,writeFavouriteSizes} from '../../utils/favouriteSizes';
import {useTranslation} from '@/context';
import type {CatalogueDesign} from '../../types';
import {facetValues,emptyFilters,matches,type Filters,shownMediaRoles} from '../../utils/model';
import {Dialog} from '../Workspace/Dialog';
import styles from '../Workspace/Workspace.module.css';
export function FilterPanel({designs,filters,searchText,onApply,onClose}:{designs:CatalogueDesign[];filters:Filters;searchText:string;onApply:(v:Filters)=>void;onClose:()=>void}) {
 const [draft,setDraft]=useState(()=>structuredClone(filters));const {t}=useTranslation();const [search,setSearch]=useState<Record<string,string>>({});const [favourites,setFavourites]=useState<string[]>(readFavouriteSizes);
 const star=(size:string)=>setFavourites(current=>{const next=current.includes(size)?current.filter(v=>v!==size):[...current,size];writeFavouriteSizes(next);return next;});
 const keys=['size','collection','surface','body','tags','thickness','alternateName','colours','status'];
 const extra=['showInPdf','private','has360',...shownMediaRoles.map(r=>'media:'+r),'availableSize','availableCollection','availableSurface','availableBody','availableThickness','inDisplay','bookmatch','border','borderShadow','background','hsnCode'];
 const toggle=(key:string,value:string)=>setDraft(d=>({...d,values:{...d.values,[key]:(d.values[key]||[]).includes(value)?d.values[key].filter(v=>v!==value):[...(d.values[key]||[]),value]}}));
 return <Dialog title={t('catalogue.filters')} onClose={onClose} footer={<><span className={styles.count}>{t('catalogue.matchCount',{count:designs.filter(d=>matches(d,draft,searchText)).length})}</span><button onClick={()=>setDraft(emptyFilters())}>{t('catalogue.clearFilters')}</button><button className={styles.primary} onClick={()=>onApply(draft)}>{t('catalogue.applyFilters')}</button></>}><div className={styles.filters}>{keys.map(key=>{
 // One entry per value whatever its capitals; matching ignores them too.
 const values=[...new Map(designs.flatMap(d=>facetValues(d,key)).filter(Boolean).reverse().map(v=>[v.toLowerCase(),v])).values()].sort((a,b)=>key==='size'&&favourites.includes(a)!==favourites.includes(b)?(favourites.includes(a)?-1:1):a.localeCompare(b,undefined,{numeric:true}));
 return <section className={styles.list} key={key}><h3>{t('catalogue.fields.'+key)}</h3><input type="search" aria-label={t('catalogue.searchOption',{group:t('catalogue.fields.'+key)})} placeholder={t('common.search')} value={search[key]||''} onChange={e=>setSearch({...search,[key]:e.target.value})}/><div className={styles.listValues}>{values.filter(v=>v.toLowerCase().includes((search[key]||'').toLowerCase())).map(value=>{const colour=key==='colours'?swatchFor(value):'';const choice=<button key={value} aria-pressed={draft.values[key]?.includes(value)||false} onClick={()=>toggle(key,value)}>{colour&&<span className={styles.swatch} style={{background:colour}} aria-hidden="true"/>}{value}</button>;return key==='size'?<span key={value} className={styles.sizeChoice}>{choice}<button className={styles.starButton} aria-pressed={favourites.includes(value)} aria-label={t(favourites.includes(value)?'catalogue.unstarSize':'catalogue.starSize',{size:value})} onClick={()=>star(value)}><Star size={14} fill={favourites.includes(value)?'currentColor':'none'}/></button></span>:choice;})}</div></section>;
 })}<section className={styles.list}><h3>{t('catalogue.extraFilters')}</h3><div className={styles.listValues}>{extra.map(key=><label key={key}>{t(key.startsWith('media:')?'catalogue.roles.'+key.slice(6):'catalogue.fields.'+key)}<select aria-label={t('catalogue.presence',{field:t(key.startsWith('media:')?'catalogue.roles.'+key.slice(6):'catalogue.fields.'+key)})} value={draft.presence[key]||'all'} onChange={e=>setDraft({...draft,presence:{...draft.presence,[key]:e.target.value}})}>{['all','yes','no'].map(v=><option key={v} value={v}>{t('common.'+v)}</option>)}</select></label>)}</div></section></div></Dialog>;
}
