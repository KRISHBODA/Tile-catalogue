'use client';
import {useEffect,useState,useRef,useMemo} from 'react';
import Link from 'next/link';
import {FileText,Rows3,StretchHorizontal,Plus,SlidersHorizontal,Columns3,Pencil,Upload,MoreHorizontal,Trash2,X,Check,Search,Presentation} from 'lucide-react';
import {useTranslation,useAuth} from '@/context';
import {toast} from 'react-toastify';
import {usePdfBasket} from '../../hooks/usePdfBasket';
import {APP_ROUTES} from '@/constants/routes.constants';
import {catalogueService} from '@/services/catalogueService';
import {mediaRoles} from '../../types';
import type {CatalogueDesign,CatalogueOption,CatalogueMedia} from '../../types';
import {defaultColumns,tableColumnKeys,display,emptyFilters,matches,sortDesigns,valid,type Filters,mainFields,textFields,boolFields,statuses,withCurrentStatus} from '../../utils/model';
import {DesignEditor} from '../DesignEditor/DesignEditor';
import {FilterPanel} from '../FilterPanel/FilterPanel';
import {BatchImport} from '../BatchImport/BatchImport';
import {Actions,type ActionMode} from '../Actions/Actions';
import {QrCodes} from '../QrCodes/QrCodes';
import {GettingStarted} from '../GettingStarted/GettingStarted';
import {Gallery,Thumb} from '../Gallery/Gallery';
import styles from './Workspace.module.css';
const storageKey='tile-catalogue-columns-v4';
export function Workspace(){
 const {t}=useTranslation();const {isAuthenticated}=useAuth();
 const [designs,setDesigns]=useState<CatalogueDesign[]>([]),[options,setOptions]=useState<CatalogueOption[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [columns,setColumns]=useState(defaultColumns),[filters,setFilters]=useState<Filters>(emptyFilters),[search,setSearch]=useState(''),[trashSelection,setTrashSelection]=useState<string[]>([]),[trash]=useState(false);
 // Outside Trash the ticked designs are the PDF basket: they stay ticked across searches and filters, and on every page.
 const basket=usePdfBasket();const selection=trash?trashSelection:basket.ids;
 const setSelection=(next:string[]|((current:string[])=>string[]))=>{if(trash)setTrashSelection(next);else basket.set(next);};
 const resetSelection=()=>setTrashSelection([]);
 const [editor,setEditor]=useState<CatalogueDesign|null|undefined>(undefined),[qrOpen,setQrOpen]=useState(false),[filterOpen,setFilterOpen]=useState(false),[importOpen,setImportOpen]=useState(false),[action,setAction]=useState<ActionMode|null>(null),[gallery,setGallery]=useState<{assets:CatalogueMedia[];title:string}|null>(null);
 const [inline,setInline]=useState<Record<string,CatalogueDesign>|null>(null),[busy,setBusy]=useState(false);const allRef=useRef<HTMLInputElement>(null);
 // A <details> menu stays open until its summary is clicked again, so close it on an outside click or Escape.
 const menuRef=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{const close=(e:Event)=>{const menu=menuRef.current;if(menu?.open&&(e instanceof KeyboardEvent?e.key==='Escape':!menu.contains(e.target as Node)))menu.open=false;};
  document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};},[]);
 const scrollRef=useRef<HTMLDivElement>(null);const [viewport,setViewport]=useState({top:0,height:700});
 const [compact,setCompact]=useState(true);
 const [page,setPage]=useState(1);
 const [pageSize,setPageSize]=useState(15);
 useEffect(()=>{Promise.resolve().then(()=>{try{setCompact(localStorage.getItem('tile-catalogue-compact-rows-v1')!=='false');}catch{/* keep the default */}});},[]);
 const toggleCompact=()=>setCompact(v=>{const next=!v;try{localStorage.setItem('tile-catalogue-compact-rows-v1',String(next));}catch{/* the choice then lasts only for this visit */}return next;});
 const [guideHidden,setGuideHidden]=useState(true);
 useEffect(()=>{Promise.resolve().then(()=>{try{setGuideHidden(localStorage.getItem('tile-catalogue-guide-hidden-v1')==='true');}catch{setGuideHidden(false);}});},[]);
 const setGuide=(hidden:boolean)=>{setGuideHidden(hidden);try{localStorage.setItem('tile-catalogue-guide-hidden-v1',String(hidden));}catch{/* the choice then lasts only for this visit */}};
 const virtualized=false;
 // Drop ticks for designs that are gone or in Trash (e.g. removed on another device), so the Create PDF count matches the list.
 useEffect(()=>{if(loading||error)return;const live=new Set(designs.filter(d=>!d.deletedAt).map(d=>d.id));if(basket.ids.some(id=>!live.has(id)))basket.set(current=>current.filter(id=>live.has(id)));},[designs,loading,error,basket]);
 const source=useMemo(()=>designs.filter(d=>trash?!!d.deletedAt:!d.deletedAt),[designs,trash]);
 const visible=useMemo(()=>sortDesigns(source.filter(d=>matches(d,filters,search)),filters.sort),[source,filters,search]);
 const totalPages=Math.max(1,Math.ceil(visible.length/pageSize));
 const currentPage=Math.min(page,totalPages);
 const start=(currentPage-1)*pageSize;
 const end=Math.min(visible.length,start+pageSize);
 const selectionSet=useMemo(()=>new Set(selection),[selection]);
 const selected=useMemo(()=>visible.filter(d=>selectionSet.has(d.id)),[visible,selectionSet]);
 const rendered=visible.slice(start,end);const targets=selected.length?selected:visible;
 async function deleteForever(ids:string[]){if(!ids.length||!window.confirm(t('catalogue.deleteForeverConfirm',{count:ids.length})))return;setBusy(true);setError('');try{for(let i=0;i<ids.length;i+=100)await catalogueService.deleteForever(ids.slice(i,i+100));const gone=new Set(ids);setDesigns(old=>old.filter(d=>!gone.has(d.id)));setTrashSelection(s=>s.filter(id=>!gone.has(id)));setNotice(t('catalogue.deletedForever',{count:ids.length}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const merge=(saved:CatalogueDesign[])=>setDesigns(old=>[...saved,...old.filter(d=>!saved.some(s=>s.id===d.id))]);
 async function load(){setLoading(true);setError('');void catalogueService.options().then(setOptions).catch(e=>setError((e as Error).message));try{setDesigns(await catalogueService.list());}catch(e){setError((e as Error).message);}finally{setLoading(false);}}
 useEffect(()=>{if(!isAuthenticated)return;let active=true;catalogueService.list().then(d=>{if(active)setDesigns(d);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});catalogueService.options().then(o=>{if(active)setOptions(o);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;catalogueService.clearMedia();};},[isAuthenticated]);
 useEffect(()=>{Promise.resolve().then(()=>{try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(Array.isArray(saved))setColumns(['name',...saved.filter((k:unknown)=>typeof k==='string'&&k!=='name'&&tableColumnKeys.includes(k))]);}catch{}});},[]);
 useEffect(()=>{if(allRef.current)allRef.current.indeterminate=selected.length>0&&selected.length<visible.length;},[selected.length,visible.length]);
 const applyColumns=(keys:string[])=>{setColumns(keys);localStorage.setItem(storageKey,JSON.stringify(keys));};
 const resetScroll=()=>{if(scrollRef.current)scrollRef.current.scrollTop=0;setViewport(v=>({...v,top:0}));};
 const changeSearch=(value:string)=>{resetScroll();setPage(1);setSearch(value);resetSelection();};
 const applyFilters=(next:Filters)=>{resetScroll();setPage(1);setFilters(next);resetSelection();setFilterOpen(false);};
 // The server takes 100 designs per request, so larger selections are sent in groups. Each group is shown as soon as it is saved.
 async function save(changes:CatalogueDesign[]){for(let i=0;i<changes.length;i+=100){const saved=await catalogueService.save(changes.slice(i,i+100));merge(saved);basket.remove(saved.filter(d=>d.deletedAt).map(d=>d.id));}setNotice(t('catalogue.saved',{count:changes.length}));resetSelection();}
 async function saveInline(){if(!inline)return;setBusy(true);setError('');try{const changed=Object.values(inline).filter(d=>JSON.stringify(d)!==JSON.stringify(designs.find(x=>x.id===d.id)));if(changed.some(d=>!valid(d)))throw new Error(t('catalogue.invalid'));if(changed.length)await save(changed);setInline(null);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const patchInline=(id:string,key:string,value:string)=>setInline(current=>current?{...current,[id]:{...current[id],[key]:value}}:current);
 const openAction=(mode:ActionMode)=>{if(mode!=='columns'&&!targets.length)return;setAction(mode);};
 const label=(k:string)=>mediaRoles.includes(k as never)?t('catalogue.roles.'+k):t('catalogue.fields.'+k);
 const cell=(d:CatalogueDesign,k:string)=>{
  if(mediaRoles.includes(k as never)){const current=inline?.[d.id]||d;const assets=current.media.filter(m=>m.role===k);return <div><Thumb assets={assets} onOpen={()=>setGallery({assets,title:d.name+' · '+label(k)})}/>{inline&&k==='preview'&&<div className={styles.inlineMedia}><label>{t('catalogue.replacePreview')}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setBusy(true);setError('');try{const id=await catalogueService.upload(file);setInline(old=>old?{...old,[d.id]:{...old[d.id],media:[...old[d.id].media.filter(m=>m.role!=='preview'),{id,role:'preview',name:file.name}]}}:old);}catch(error){setError((error as Error).message);}finally{setBusy(false);}}}/></label>{assets.length>0&&<button disabled={busy} onClick={()=>setInline(old=>old?{...old,[d.id]:{...old[d.id],media:old[d.id].media.filter(m=>m.role!=='preview')}}:old)}>{t('catalogue.removePreview')}</button>}</div>}</div>;}
  if(inline&&k==='status'&&inline[d.id])return <select aria-label={t('catalogue.editCell',{field:label(k),name:d.name})} value={inline[d.id].status} onChange={e=>patchInline(d.id,k,e.target.value)}>{statuses.map(status=><option key={status} value={status}>{t('catalogue.statuses.'+status)}</option>)}</select>;
  if(inline&&boolFields.includes(k as never)&&inline[d.id])return <input type="checkbox" aria-label={t('catalogue.editCell',{field:label(k),name:d.name})} checked={!!inline[d.id][k as keyof CatalogueDesign]} onChange={e=>setInline(old=>old?{...old,[d.id]:{...old[d.id],[k]:e.target.checked}}:old)}/>;
  if(inline&&textFields.includes(k as never)&&inline[d.id])return <input aria-label={t('catalogue.editCell',{field:label(k),name:d.name})} value={display(inline[d.id],k)} onChange={e=>patchInline(d.id,k,e.target.value)}/>;
  if(k==='name')return <button className={styles.name} onClick={()=>setEditor(d)}>{d.name}</button>;
  if(k==='status')return <span className={styles.status}>{t('catalogue.statuses.'+d.status)}</span>;
  const value=display(d,k);if(value==='true'||value==='false')return t(value==='true'?'common.yes':'common.no');
  if(k==='createdAt'||k==='updatedAt'){
   if(!value)return '—';
   const date=new Date(value);
   if(Number.isNaN(date.getTime()))return '—';
   return <time dateTime={date.toISOString()}>{date.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'})}<br/>{date.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})}</time>;
  }
  return value||'—';
 };
 useEffect(()=>{if(notice){toast.success(notice);setNotice('');}},[notice]);
 useEffect(()=>{if(error)toast.error(error);},[error]);
 const clear=()=>{resetScroll();setPage(1);setFilters(emptyFilters());setSearch('');resetSelection();};
 const hasFilters=search||Object.values(filters.values).some(v=>v.length)||Object.values(filters.presence).some(v=>v!=='all');
 return <section className={`${styles.workspace} ${compact?styles.compact:''}`} aria-label={t('catalogue.title')}>
 <div className={`${styles.toolbar} ${styles.headingBar}`}><div className={styles.titleGroup}><h1>{t(trash?'catalogue.trash':'catalogue.title')}</h1><span className={styles.total}>{visible.length}</span>{hasFilters&&<span className={styles.filteredCount} role="status">{t('catalogue.filteredCount',{count:visible.length,total:source.length})}</span>}</div>{inline?<><button className={styles.primary} disabled={busy} onClick={()=>void saveInline()}><Check size={18}/>{t('catalogue.saveChanges')}</button><button disabled={busy} onClick={()=>{if(window.confirm(t('catalogue.discard')))setInline(null);}}>{t('common.cancel')}</button></>:<><button className={styles.primary} onClick={()=>setEditor(null)} disabled={loading||!isAuthenticated}><Plus size={18}/>{t('catalogue.addDesign')}</button><button onClick={()=>setImportOpen(true)} disabled={loading||!isAuthenticated}><Upload size={18}/>{t('catalogue.importTitle')}</button><button onClick={()=>openAction('columns')}><Columns3 size={17}/>{t('common.columns')}</button><details ref={menuRef} className={styles.menu}><summary aria-label={t('common.actions')}><MoreHorizontal size={20}/><span>{t('common.actions')}</span></summary><div className={styles.menuPanel} onClick={e=>{if((e.target as HTMLElement).closest('button'))menuRef.current?.removeAttribute('open');}}><button disabled={!targets.length||trash} onClick={()=>{setInline(Object.fromEntries(targets.map(d=>[d.id,withCurrentStatus(d)])));}}><Pencil size={16}/>{t('catalogue.inlineEdit')}</button><button disabled={!targets.length} onClick={()=>openAction('export')}>{t('catalogue.actions.export')}</button><button disabled={!targets.length} onClick={()=>openAction('download')}>{t('catalogue.actions.download')}</button><button disabled={!targets.length||trash} onClick={()=>setQrOpen(true)}>{t('catalogue.actions.qr')}</button><button disabled={!targets.length||trash} onClick={()=>openAction('delete')}><Trash2 size={16}/>{t('catalogue.actions.delete')}</button>{trash&&<button disabled={busy||!source.length} onClick={()=>void deleteForever(source.map(d=>d.id))}><Trash2 size={16}/>{t('catalogue.emptyTrashAction')}</button>}</div></details></>}
 </div>
 {error&&<div role="alert" className={styles.error}>{error}<button onClick={()=>void load()} disabled={loading}>{t('catalogue.retry')}</button></div>}
 {!guideHidden&&!trash&&!inline&&!loading&&<GettingStarted designCount={source.length} basketCount={basket.ids.length} onAdd={()=>setEditor(null)} onImport={()=>setImportOpen(true)} onClose={()=>setGuide(true)}/>}
 <div className={`${styles.toolbar} ${styles.searchBar}`}><label className={styles.searchField}><Search size={18} aria-hidden="true"/><input type="search" value={search} disabled={!!inline} aria-label={t('catalogue.search')} placeholder={t('catalogue.search')} onChange={e=>changeSearch(e.target.value)}/></label><button disabled={!!inline} onClick={()=>setFilterOpen(true)}><SlidersHorizontal size={17}/>{t('catalogue.filters')}</button><select disabled={!!inline} aria-label={t('catalogue.sort')} value={filters.sort} onChange={e=>applyFilters({...filters,sort:e.target.value})}>{['latest','oldest','updated','az','za','sizeLarge','sizeSmall'].map(v=><option key={v} value={v}>{t('catalogue.sorts.'+v)}</option>)}</select><button disabled={!!inline} aria-pressed={compact} onClick={toggleCompact} title={t(compact?'catalogue.comfortableRows':'catalogue.compactRows')}>{compact?<StretchHorizontal size={17}/>:<Rows3 size={17}/>}{t(compact?'catalogue.comfortableRows':'catalogue.compactRows')}</button>{hasFilters&&<button disabled={!!inline} onClick={clear}>{t('catalogue.clearFilters')}</button>}</div>
 <div className={styles.chips}>{Object.entries(filters.values).flatMap(([key,values])=>values.map(value=><button key={key+value} disabled={!!inline} onClick={()=>applyFilters({...filters,values:{...filters.values,[key]:values.filter(v=>v!==value)}})}>{value}<X size={13}/></button>))}{Object.entries(filters.presence).filter(([,v])=>v!=='all').map(([key,v])=><button key={key} disabled={!!inline} onClick={()=>applyFilters({...filters,presence:{...filters.presence,[key]:'all'}})}>{t(key.startsWith('media:')?'catalogue.roles.'+key.slice(6):'catalogue.fields.'+key)}: {t('common.'+v)}<X size={13}/></button>)}</div>
 {!selected.length&&!inline&&!trash&&!!visible.length&&<p className={styles.hint}>{t('catalogue.howTo')}</p>}
 {!!selected.length&&!inline&&<div className={`${styles.toolbar} ${styles.selectionBar}`}><strong>{t('catalogue.selectedCount',{count:selected.length})}</strong>{trash&&<button className={styles.danger} disabled={busy} onClick={()=>void deleteForever(selected.map(d=>d.id))}><Trash2 size={16}/>{t('catalogue.deleteForever')}</button>}{trash?<button disabled={busy} onClick={async()=>{setBusy(true);try{await save(selected.map(d=>({...d,deletedAt:null})));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{t('catalogue.restore')}</button>:<button onClick={()=>setInline(Object.fromEntries(selected.map(d=>[d.id,structuredClone(d)])))}>{t('catalogue.inlineEdit')}</button>}<button onClick={()=>openAction('export')}>{t('catalogue.actions.export')}</button><button onClick={()=>openAction('download')}>{t('catalogue.actions.download')}</button>{!trash&&<button onClick={()=>openAction('delete')}>{t('catalogue.actions.delete')}</button>}{!trash&&<Link className={styles.createPdf} href={APP_ROUTES.CATALOGUES.BUILDER}><FileText size={16}/>{t('catalogue.createPdf',{count:basket.ids.length})}</Link>}{!trash&&<Link className={styles.showroomLink} href={APP_ROUTES.SHOWROOM}><Presentation size={16}/>{t('catalogue.viewShowroom',{count:basket.ids.length})}</Link>}<button onClick={()=>{const ids=selected.map(d=>d.id);setSelection(s=>s.filter(id=>!ids.includes(id)));}}>{t('common.clear')}</button></div>}
 {loading?<p role="status">{t('common.loading')}</p>:<><div ref={scrollRef} onKeyDown={e=>{if(!inline||busy||e.nativeEvent.isComposing)return;if(e.key==='Enter'&&(e.target as HTMLElement).matches('input:not([type=checkbox],[type=file])')){e.preventDefault();void saveInline();}if(e.key==='Escape'){e.preventDefault();if(window.confirm(t('catalogue.discard')))setInline(null);}}} className={styles.scroll} role="region" aria-label={t('catalogue.table')} tabIndex={0}><table className={styles.table} aria-rowcount={visible.length+1}><thead><tr><th><input type="checkbox" ref={allRef} aria-label={t('catalogue.selectAll')} disabled={!visible.length||!!inline} checked={!!visible.length&&selected.length===visible.length} onChange={e=>{const ids=visible.map(d=>d.id);setSelection(s=>e.target.checked?Array.from(new Set([...s,...ids])):s.filter(id=>!ids.includes(id)));}}/></th>{columns.map(k=><th key={k}>{label(k)}{inline&&mainFields.includes(k as never)&&k!=='name'&&k!=='code'&&<input placeholder={t('catalogue.applyAll')} aria-label={t('catalogue.applyColumn',{field:label(k)})} onChange={e=>{const value=e.target.value;setInline(current=>current?Object.fromEntries(Object.entries(current).map(([id,d])=>[id,{...d,[k]:value}])):current);}}/>}</th>)}<th>{t('common.actions')}</th></tr></thead><tbody>{rendered.map((d,index)=><tr key={d.id} aria-rowindex={start+index+2}><td><input type="checkbox" disabled={!!inline} aria-label={t('catalogue.selectDesign',{name:d.name})} checked={selectionSet.has(d.id)} onChange={e=>setSelection(s=>e.target.checked?[...s,d.id]:s.filter(id=>id!==d.id))}/></td>{columns.map(k=><td key={k}>{cell(d,k)}</td>)}<td><button disabled={!!inline||trash} onClick={()=>setEditor(d)} aria-label={t('catalogue.editCell',{field:t('catalogue.fields.design'),name:d.name})}><Pencil size={17}/></button></td></tr>)}</tbody></table>{!visible.length&&<div className={styles.empty}><h2>{t(trash?'catalogue.emptyTrash':'catalogue.empty')}</h2><p>{t(hasFilters?'catalogue.emptyFilters':'catalogue.emptyHelp')}</p></div>}</div>{!!visible.length&&<div className={styles.paginationBar}><span>{t('catalogue.pagination.showing',{from:start+1,to:end,total:visible.length})}</span><div className={styles.paginationControls}><label>{t('catalogue.pagination.perPage')} <select aria-label={t('catalogue.pagination.perPage')} value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setPage(1);resetScroll();}}>{[10,15,25,50].map(n=><option key={n} value={n}>{n}</option>)}</select></label><button type="button" disabled={currentPage<=1} onClick={()=>{setPage(currentPage-1);resetScroll();}}>{t('common.previous')}</button><span>{t('catalogue.pagination.pageOf',{current:currentPage,total:totalPages})}</span><button type="button" disabled={currentPage>=totalPages} onClick={()=>{setPage(currentPage+1);resetScroll();}}>{t('common.next')}</button></div></div>}</>}
 {editor!==undefined&&<DesignEditor design={editor} options={options} onOptions={setOptions} onClose={()=>setEditor(undefined)} onSave={async d=>{await save([d]);setEditor(undefined);clear();}}/>}
 {filterOpen&&<FilterPanel designs={source} filters={filters} searchText={search} onClose={()=>setFilterOpen(false)} onApply={applyFilters}/>}
 {importOpen&&<BatchImport designs={designs} options={options} onSaved={merge} onComplete={count=>{setNotice(t('catalogue.importComplete',{count}));setPage(1);resetScroll();setImportOpen(false);}} onClose={()=>setImportOpen(false)}/>}
 {qrOpen&&<QrCodes designs={targets} onClose={()=>setQrOpen(false)}/>}
 {action&&<Actions mode={action} designs={targets} columns={columns} onColumns={applyColumns} onSave={save} onClose={()=>setAction(null)}/>}
 {gallery&&<Gallery {...gallery} onClose={()=>setGallery(null)}/>}
 </section>;
}
