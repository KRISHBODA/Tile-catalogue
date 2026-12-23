'use client';
import {useEffect,useState,type InputHTMLAttributes} from 'react';
import {toast} from 'react-toastify';
import {useTranslation} from '@/context';
import {catalogueService} from '@/services/catalogueService';
import type {CatalogueDesign,CatalogueOption} from '../../types';
import {blank,groups,valid} from '../../utils/model';
import {prepareImport,type ImportItem} from '../../utils/import';
import {Dialog} from '../Workspace/Dialog';
import styles from '../Workspace/Workspace.module.css';
export function BatchImport({designs,options,onSaved,onComplete,onClose}:{designs:CatalogueDesign[];options:CatalogueOption[];onSaved:(d:CatalogueDesign[])=>void;onComplete?:(count:number)=>void;onClose:()=>void}) {
 const {t}=useTranslation();const [items,setItems]=useState<ImportItem[]>([]),[defaults,setDefaults]=useState(blank),[ignored,setIgnored]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(''),[duplicate,setDuplicate]=useState('skip');
 useEffect(()=>{if(error)toast.error(error);},[error]);
 async function stage(files:File[]) {setBusy(true);setError('');try{const r=await prepareImport(files,setProgress);setItems(r.items);setIgnored(r.ignored);}catch(e){setError((e as Error).message==='IMPORT_LIMIT'?t('catalogue.importLimit'):(e as Error).message);}finally{setBusy(false);setProgress('');}}
 const existing=(name:string)=>designs.find(d=>d.name.toLowerCase()===name.toLowerCase());
 async function run() {setBusy(true);setError('');const pending:CatalogueDesign[]=[];const saved:CatalogueDesign[]=[];try {
  if(!valid({...defaults,name:'import',code:'import'}))throw new Error(t('catalogue.invalid'));
  let done=0;
  const targets=items.filter(item=>!existing(item.name)?.deletedAt&&!(existing(item.name)&&duplicate==='skip'));
  const totalFiles=targets.reduce((n,i)=>n+i.files.length,0);
  for(const item of targets){const old=existing(item.name);const d=old?structuredClone(old):{...structuredClone(defaults),name:item.name,code:crypto.randomUUID()};
   if(old&&old.deletedAt)continue;
   for(const entry of item.files){const label={current:++done,total:totalFiles,name:item.name};setProgress(t('catalogue.importProgress',label));const onRetry=(attempt:number)=>setProgress(t('catalogue.importRetrying',{...label,attempt}));let id:string;try{id=await catalogueService.upload(entry.file,onRetry);}catch{id=await catalogueService.upload(entry.file,onRetry);}setProgress(t('catalogue.importProgress',label));d.media.push({id,role:entry.role,name:entry.file.name});}
   pending.push(d);
   if(pending.length>=10){const part=await catalogueService.save(pending.splice(0,pending.length));saved.push(...part);onSaved(part);}
  }
  if(pending.length){const part=await catalogueService.save(pending.splice(0,pending.length));saved.push(...part);onSaved(part);}
  if(!saved.length){setProgress(t('catalogue.allSkipped'));return;}
  setItems([]);
  if(onComplete){onComplete(saved.length);}else{setProgress(t('catalogue.importComplete',{count:saved.length}));}
 }catch(e){
  if(pending.length){try{const part=await catalogueService.save(pending.splice(0,pending.length));saved.push(...part);onSaved(part);}catch{}}
  setError((e as Error).message);
 }finally{setBusy(false);}}
 return <Dialog title={t('catalogue.importTitle')} onClose={onClose} busy={busy} footer={<><span className={styles.count}>{progress}</span><button disabled={busy} onClick={onClose}>{t('common.close')}</button><button className={styles.primary} disabled={busy||!items.length} onClick={()=>void run()}>{t('catalogue.importNow')}</button></>}>
 {error&&<div role="alert" className={styles.error}>{error}</div>}<p>{t('catalogue.folderHelp')}</p><p className={styles.subtle}>{t('catalogue.importLimit')}</p>
 <div className={styles.fieldGrid}>{groups.map(key=><label key={key}>{t('catalogue.fields.'+key)}<input value={defaults[key]} list={'import-'+key} onChange={e=>{setError('');setDefaults({...defaults,[key]:e.target.value});}}/><datalist id={'import-'+key}>{options.filter(o=>o.group===key).map(o=><option key={o.id} value={o.value}/>)}</datalist></label>)}<label>{t('catalogue.duplicates')}<select value={duplicate} onChange={e=>setDuplicate(e.target.value)}><option value="skip">{t('catalogue.skipExisting')}</option><option value="append">{t('catalogue.appendMedia')}</option></select></label><label><input type="checkbox" checked={defaults.bookmatch} onChange={e=>setDefaults({...defaults,bookmatch:e.target.checked})}/>{t('catalogue.fields.bookmatch')}</label></div>
 <div className={styles.upload} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)void stage(Array.from(e.dataTransfer.files));}}><label>{t('catalogue.chooseFiles')}<input type="file" multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label><label>{t('catalogue.chooseFolder')}<input type="file" {...({webkitdirectory:'',directory:''} as InputHTMLAttributes<HTMLInputElement>)} multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label></div>
 <p role="status">{t('catalogue.importReview',{count:items.length,ignored})}</p>
 {!!items.length&&<table className={styles.importTable}><thead><tr><th>{t('catalogue.fields.name')}</th><th>{t('catalogue.files')}</th><th>{t('catalogue.result')}</th></tr></thead><tbody>{items.map(i=><tr key={i.name}><td><div>{i.name}</div><div className={styles.subtle}>{i.files.slice(0,3).map(f=>f.file.name).join(', ')}{i.files.length>3?` (+${i.files.length-3})`:''}</div></td><td>{i.files.length}</td><td>{t(existing(i.name)?duplicate==='skip'||existing(i.name)?.deletedAt?'catalogue.willSkip':'catalogue.willAppend':'catalogue.willCreate')}</td></tr>)}</tbody></table>}
 </Dialog>;
}
