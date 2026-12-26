'use client';
import {fitImageForUpload} from '../../utils/image';
import {useEffect,useState} from 'react';
import {toast} from 'react-toastify';
import {Plus,Pencil,Trash2,Check,Upload} from 'lucide-react';
import {useTranslation} from '@/context';
import {catalogueService} from '@/services/catalogueService';
import type {CatalogueDesign,CatalogueOption,MediaRole} from '../../types';
import {blank,groups,textFields,boolFields,statuses,valid,withCurrentStatus,shownMediaRoles} from '../../utils/model';
import {Dialog} from '../Workspace/Dialog';
import {Asset,Gallery} from '../Gallery/Gallery';
import styles from '../Workspace/Workspace.module.css';
export function DesignEditor({design,options,onOptions,onSave,onClose}:{design:CatalogueDesign|null;options:CatalogueOption[];onOptions:(options:CatalogueOption[])=>void;onSave:(design:CatalogueDesign)=>Promise<void>;onClose:()=>void}) {
 const {t}=useTranslation();const [draft,setDraft]=useState(()=>withCurrentStatus(design||blank()));
 const [tab,setTab]=useState('select'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(''),[dirty,setDirty]=useState(false);
 const [search,setSearch]=useState<Record<string,string>>({});const [optionEdit,setOptionEdit]=useState<{group:string;option?:CatalogueOption;value:string}|null>(null);
 const [uploads,setUploads]=useState(0);const [role,setRole]=useState<MediaRole>('tile-face');const [gallery,setGallery]=useState<MediaRole|null>(null);
 useEffect(()=>{if(error)toast.error(error.split('\n')[0]);},[error]);
 const patch=(key:string,value:unknown)=>{setError('');setDraft(d=>({...d,[key]:value}));setDirty(true);};
 const close=()=>{if(!dirty||window.confirm(t('catalogue.discard')))onClose();};
 const save=async()=>{setError('');if(!valid(draft)){setError(t('catalogue.invalid'));return;}setBusy(true);try{await onSave({...draft,code:draft.code||crypto.randomUUID()});}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 const upload=async(files:File[],kind:MediaRole)=>{if(!files.length)return;setUploads(n=>n+1);setError('');const failed:string[]=[];try{
  for(const [index,original] of files.entries()){
   try{
    setStatus(t('catalogue.uploadingFile',{current:index+1,total:files.length,name:original.name}));
    const file=await fitImageForUpload(original);
    const id=await catalogueService.upload(file);setDraft(d=>({...d,media:[...d.media,{id,role:kind,name:file.name}]}));setDirty(true);
   }catch(e){failed.push(t('catalogue.uploadFailed',{name:original.name,reason:(e as Error).message}));}
  }
 }catch(e){failed.push((e as Error).message);}finally{if(failed.length)setError(old=>[old,...failed].filter(Boolean).join('\n'));setUploads(n=>{if(n===1)setStatus('');return n-1;});}};
 const field=(key:typeof textFields[number])=><label key={key}>{t('catalogue.fields.'+key)}{['name','code','size','collection','surface','thickness'].includes(key)?' *':''}<input data-autofocus={key==='name'||undefined} value={draft[key]} maxLength={500} onChange={e=>patch(key,e.target.value)} list={groups.includes(key as never)?'options-'+key:undefined}/></label>;
 async function saveOption(remove=false,option?:CatalogueOption) {
  setError('');setBusy(true);try {const result=await catalogueService.option(remove?option!:{...optionEdit?.option,group:optionEdit!.group,value:optionEdit!.value},remove);onOptions(result);if(!remove){const updated=result.find(o=>optionEdit!.option?o.id===optionEdit!.option.id:!options.some(old=>old.id===o.id));patch(optionEdit!.group,updated?.value||optionEdit!.value);setOptionEdit(null);}}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <Dialog title={t(design?'catalogue.editDesign':'catalogue.addDesign')} onClose={close} busy={busy||uploads>0} footer={<><span className={error?`${styles.count} ${styles.footerError}`:styles.count} role={error?'alert':undefined}>{error?error.split('\n')[0]:status||t(busy||uploads>0?'catalogue.working':'catalogue.required')}</span><button disabled={busy||uploads>0} onClick={close}>{t('common.cancel')}</button><button className={styles.primary} disabled={busy||uploads>0} onClick={save}>{t('catalogue.saveDesign')}</button></>}>
 {error&&<div role="alert" className={styles.error} style={{whiteSpace:'pre-line'}}>{error}</div>}
 <div role="tablist" className={styles.tabs}>{['select','details','media','extra'].map(k=><button key={k} role="tab" aria-selected={tab===k} onClick={()=>setTab(k)}>{t('catalogue.tabs.'+k)}</button>)}</div>
 {groups.map(group=><datalist id={'options-'+group} key={group}>{options.filter(o=>o.group===group).map(o=><option key={o.id} value={o.value}/>)}</datalist>)}
 {tab==='select'&&<>
 <p className={styles.subtle}>{t('catalogue.selectHelp')}</p><div className={styles.selectionLayout}><div className={styles.lists}>{groups.map(group=>{
 const chosen=options.find(o=>o.group===group&&draft[group].split(',').map(v=>v.trim().toLowerCase()).includes(o.value.toLowerCase()));
 return <section className={styles.list} key={group}><h3>{t('catalogue.fields.'+group)}{['size','collection','surface','thickness'].includes(group)?' *':''}</h3><input type="search" aria-label={t('catalogue.searchOption',{group:t('catalogue.fields.'+group)})} placeholder={t('common.search')} value={search[group]||''} onChange={e=>setSearch({...search,[group]:e.target.value})}/><div className={styles.listValues}>{options.filter(o=>o.group===group&&o.value.toLowerCase().includes((search[group]||'').toLowerCase())).map(o=>{
 const selected=draft[group].split(',').map(v=>v.trim()).includes(o.value);
 return <button key={o.id} aria-pressed={selected} onClick={()=>patch(group,group==='tags'?(selected?draft.tags.split(',').map(s=>s.trim()).filter(s=>s!==o.value):[...draft.tags.split(',').map(s=>s.trim()).filter(Boolean),o.value]).join(', '):selected?'':o.value)}>{o.value}{selected&&<Check size={15}/>}</button>;})}</div><div className={styles.listActions}><button disabled={busy} aria-label={t('catalogue.addOption',{group:t('catalogue.fields.'+group)})} onClick={()=>setOptionEdit({group,value:''})}><Plus size={16}/></button><button disabled={busy||!chosen} aria-label={t('catalogue.editOption',{group:t('catalogue.fields.'+group)})} onClick={()=>setOptionEdit({group,option:chosen,value:chosen?.value||''})}><Pencil size={16}/></button><button disabled={busy||!chosen} aria-label={t('catalogue.deleteOption',{group:t('catalogue.fields.'+group)})} onClick={()=>{if(chosen&&window.confirm(t('catalogue.removeOption',{value:chosen.value})))void saveOption(true,chosen);}}><Trash2 size={16}/></button></div>{optionEdit?.group===group&&<section className={styles.optionForm} data-enter-off><h3>{t('catalogue.optionTitle',{group:t('catalogue.fields.'+optionEdit.group)})}</h3><input autoFocus aria-label={t('catalogue.optionValue')} onKeyDown={e=>{if(e.key==='Enter'&&optionEdit.value.trim()&&!busy){e.preventDefault();void saveOption();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOptionEdit(null);}}} value={optionEdit.value} maxLength={80} onChange={e=>setOptionEdit({...optionEdit,value:e.target.value})}/><div className={styles.optionFormActions}><button className={styles.primary} disabled={busy||!optionEdit.value.trim()} onClick={()=>void saveOption()}>{t('common.save')}</button><button disabled={busy} onClick={()=>setOptionEdit(null)}>{t('common.cancel')}</button></div><p className={styles.subtle}>{t('catalogue.optionHelp')}</p></section>}</section>;
 })}</div><aside className={styles.identity}>{field('name')}{field('alternateName')}{(['tile-face','preview'] as const).map(kind=><label className={styles.upload} key={kind}><Upload size={20}/>{t('catalogue.uploadRole',{role:t('catalogue.roles.'+kind)})}<input className={styles.hiddenFileInput} aria-label={t('catalogue.uploadRole',{role:t('catalogue.roles.'+kind)})} type="file" accept="image/*" multiple disabled={busy} onChange={e=>{void upload(Array.from(e.target.files||[]),kind);e.target.value='';}}/><span>{draft.media.filter(m=>m.role===kind).length}</span></label>)}</aside></div>
 </>}
 {tab==='details'&&<div className={styles.fieldGrid}>{textFields.filter(k=>!['code','extraName','alternateName','availableSize','availableCollection','availableSurface','availableBody','availableThickness','hsnCode','url360'].includes(k)).map(field)}<label>{t('catalogue.fields.status')}<select value={draft.status} onChange={e=>patch('status',e.target.value)}>{statuses.map(s=><option key={s} value={s}>{t('catalogue.statuses.'+s)}</option>)}</select></label></div>}
 {tab==='extra'&&<div className={styles.fieldGrid}>{textFields.filter(k=>['availableSize','availableCollection','availableSurface','availableBody','availableThickness','hsnCode','url360'].includes(k)).map(field)}<div className={styles.checkGrid}>{boolFields.map(k=><label key={k}><input type="checkbox" checked={draft[k]} onChange={e=>patch(k,e.target.checked)}/>{t('catalogue.fields.'+k)}</label>)}</div>{design&&<><label>{t('catalogue.fields.createdAt')}<output>{new Date(design.createdAt).toLocaleString()}</output></label><label>{t('catalogue.fields.uploadedBy')}<output>{design.uploadedBy}</output></label></>}</div>}
 {tab==='media'&&<><label className={styles.mediaRoleField}>{t('catalogue.mediaRole')}<select value={role} onChange={e=>setRole(e.target.value as MediaRole)}>{shownMediaRoles.map(r=><option key={r} value={r}>{t('catalogue.roles.'+r)}</option>)}</select></label><label className={styles.upload} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)void upload(Array.from(e.dataTransfer.files),role);}}>{t('catalogue.dropMedia')}<input className={styles.hiddenFileInput} type="file" accept={role.includes('video')?'video/mp4,video/webm':'image/*'} multiple disabled={busy} onChange={e=>{void upload(Array.from(e.target.files||[]),role);e.target.value='';}}/><span className={styles.subtle}>{t('catalogue.uploadLimit')}</span></label></>}
 {['select','media'].includes(tab)&&<div className={styles.mediaGrid}>{draft.media.filter(m=>tab==='select'?['tile-face','preview'].includes(m.role):m.role===role).map(m=><div key={m.id} className={styles.mediaItem}><button type="button" className={styles.thumb} onClick={()=>setGallery(m.role)}><Asset asset={m}/></button><p>{m.name}</p><button type="button" disabled={busy} onClick={()=>patch('media',draft.media.filter(a=>a.id!==m.id))}>{t('common.delete')}</button></div>)}</div>}
 {gallery&&<Gallery assets={draft.media.filter(m=>m.role===gallery)} title={draft.name||t('catalogue.tabs.media')} onClose={()=>setGallery(null)}/>}
 </Dialog>;
}
