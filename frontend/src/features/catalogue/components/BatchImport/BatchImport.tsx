'use client';
import {useEffect,useState,type InputHTMLAttributes} from 'react';
import {Check,FolderUp,Upload} from 'lucide-react';
import {toast} from 'react-toastify';
import {useTranslation} from '@/context';
import {catalogueService} from '@/services/catalogueService';
import type {CatalogueDesign,CatalogueOption} from '../../types';
import {blank,groups,valid} from '../../utils/model';
import {prepareImport,type ImportItem} from '../../utils/import';
import {fitImageForUpload} from '../../utils/image';
import {Dialog} from '../Workspace/Dialog';
import styles from '../Workspace/Workspace.module.css';

interface UploadStats {
  filesDone: number;
  filesTotal: number;
  designsSaved: number;
  designsTotal: number;
  activeName: string;
  activeFileIndex: number;
  activeFileTotal: number;
  retryAttempt: number;
  savingBatch: boolean;
  startedAt: number;
}

// Photos uploaded at the same time within one design.
const uploadWorkers=4;

function formatEta(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function BatchImport({designs,options,onSaved,onComplete,onClose}:{designs:CatalogueDesign[];options:CatalogueOption[];onSaved:(d:CatalogueDesign[])=>void;onComplete?:(count:number)=>void;onClose:()=>void}) {
 const {t}=useTranslation();
 const [items,setItems]=useState<ImportItem[]>([]),[defaults,setDefaults]=useState(blank),[ignored,setIgnored]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(''),[duplicate,setDuplicate]=useState('skip');
 const [stats,setStats]=useState<UploadStats|null>(null);
 const [rowState,setRowState]=useState<Record<string,{status:'queued'|'uploading'|'saved';done?:number;total?:number}>>({});

 useEffect(()=>{if(error)toast.error(error);},[error]);

 async function stage(files:File[]) {
  setBusy(true);setError('');setStats(null);setRowState({});
  try{const r=await prepareImport(files,setProgress);setItems(r.items);setIgnored(r.ignored);}
  catch(e){setError((e as Error).message==='IMPORT_LIMIT'?t('catalogue.importLimit'):(e as Error).message);}
  finally{setBusy(false);setProgress('');}
 }

 // A design already in the library is the same one only if name, size and finish agree (when the folders gave a size or finish).
 const sizeKey=(value:string)=>value.toLowerCase().replace(/mm|\s/g,'').replace('×','x');
 const existing=(item:ImportItem)=>designs.find(d=>d.name.trim().toLowerCase()===item.name.toLowerCase()&&(!item.size||sizeKey(d.size)===sizeKey(item.size))&&(!item.surface||d.surface.trim().toLowerCase()===item.surface.toLowerCase()));
 // Use the library's own spelling of a finish or collection when the folder name matches one ("MATT" -> "Matt").
 const known=(group:string,value:string)=>value?options.find(o=>o.group===group&&o.value.trim().toLowerCase()===value.toLowerCase())?.value??value:value;

 async function run() {
  setBusy(true);setError('');
  const pending:CatalogueDesign[]=[];
  const saved:CatalogueDesign[]=[];
  const pendingNames:string[]=[];
  try {
   if(!valid({...defaults,name:'import',code:'import'}))throw new Error(t('catalogue.invalid'));
   let done=0;
   const targets=items.filter(item=>!existing(item)?.deletedAt&&!(existing(item)&&duplicate==='skip'));
   if(!targets.length){setProgress(t('catalogue.allSkipped'));return;}

   const totalFiles=targets.reduce((n,i)=>n+i.files.length,0);
   const startedAt=Date.now();
   const initialRows:Record<string,{status:'queued'|'uploading'|'saved';done?:number;total?:number}>={};
   for(const item of targets)initialRows[item.key]={status:'queued'};
   setRowState(initialRows);
   setStats({filesDone:0,filesTotal:totalFiles,designsSaved:0,designsTotal:targets.length,activeName:targets[0].name,activeFileIndex:0,activeFileTotal:targets[0].files.length,retryAttempt:0,savingBatch:false,startedAt});

   const flushBatch=async()=>{
    if(!pending.length)return;
    setStats(s=>s?{...s,savingBatch:true}:s);
    const batchNames=pendingNames.splice(0,pendingNames.length);
    const part=await catalogueService.save(pending.splice(0,pending.length));
    saved.push(...part);
    onSaved(part);
    setRowState(prev=>{
     const next={...prev};
     for(const n of batchNames)next[n]={status:'saved'};
     return next;
    });
    setStats(s=>s?{...s,designsSaved:saved.length,savingBatch:false}:s);
   };

   for(const item of targets){
    const old=existing(item);
    const d=old?structuredClone(old):{...structuredClone(defaults),name:item.name,code:crypto.randomUUID()};
    if(old&&old.deletedAt)continue;
    // Specs read from the folders win over the defaults for new designs.
    if(!old){
     if(item.size)d.size=item.size;
     if(item.thickness)d.thickness=item.thickness;
     if(item.surface)d.surface=known('surface',item.surface);
     if(item.collection)d.collection=known('collection',item.collection);
    }
    const rowKey=item.key;

    // Each upload step waits about a second on the server, so a few photos go up at the same time. Order is kept.
    const ids:string[]=new Array(item.files.length);
    let next=0,finished=0,failed=false;
    const worker=async()=>{
     while(!failed&&next<item.files.length){
      const idx=next++;
      const entry=item.files[idx];
      const label={current:++done,total:totalFiles,name:item.name};
      setProgress(t('catalogue.importProgress',label));
      setRowState(prev=>({...prev,[rowKey]:{status:'uploading',done:finished+1,total:item.files.length}}));
      setStats(s=>s?{...s,activeName:item.name,activeFileIndex:Math.min(item.files.length,finished+1),activeFileTotal:item.files.length}:s);
      const onRetry=(attempt:number)=>{
       setProgress(t('catalogue.importRetrying',{...label,attempt}));
       setStats(s=>s?{...s,retryAttempt:attempt}:s);
      };
      try{
       // Photos over the server's 10 MB limit are shrunk first, so one oversized photo does not stop the whole import.
       const upload=await fitImageForUpload(entry.file).catch(()=>entry.file);
       try{ids[idx]=await catalogueService.upload(upload,onRetry);}
       catch{ids[idx]=await catalogueService.upload(upload,onRetry);}
      }catch(e){failed=true;throw e;}
      finished++;
      setStats(s=>s?{...s,filesDone:s.filesDone+1,retryAttempt:0}:s);
     }
    };
    await Promise.all(Array.from({length:Math.min(uploadWorkers,item.files.length)},worker));
    item.files.forEach((entry,idx)=>d.media.push({id:ids[idx],role:entry.role,name:entry.file.name}));
    pending.push(d);
    pendingNames.push(rowKey);
    if(pending.length>=10)await flushBatch();
   }

   await flushBatch();
   setItems([]);
   setStats(null);
   setRowState({});
   if(onComplete){onComplete(saved.length);}else{setProgress(t('catalogue.importComplete',{count:saved.length}));}
  }catch(e){
   if(pending.length){try{const part=await catalogueService.save(pending.splice(0,pending.length));saved.push(...part);onSaved(part);}catch{}}
   setError((e as Error).message);
  }finally{setBusy(false);}
 }

 const pct=stats&&stats.filesTotal>0?Math.min(100,Math.round((stats.filesDone/stats.filesTotal)*100)):0;
 const etaText=(()=>{
  if(!stats||stats.filesDone<2)return t('catalogue.importCalculating');
  const elapsedSec=(Date.now()-stats.startedAt)/1000;
  const remainingFiles=Math.max(0,stats.filesTotal-stats.filesDone);
  const etaSec=(elapsedSec/stats.filesDone)*remainingFiles;
  return t('catalogue.importEta',{eta:formatEta(etaSec)});
 })();

 const renderAction=(i:ImportItem)=>{
  const skip=Boolean(existing(i)&&(duplicate==='skip'||existing(i)?.deletedAt));
  if(skip)return <span className={`${styles.importPill} ${styles.pillSkipped}`}>{t('catalogue.willSkip')}</span>;
  const state=rowState[i.key];
  if(state?.status==='saved')return <span className={`${styles.importPill} ${styles.pillSaved}`}><Check size={13}/>{t('catalogue.statusSaved')}</span>;
  if(state?.status==='uploading')return <span className={`${styles.importPill} ${styles.pillUploading}`}>{t('catalogue.statusUploading',{done:state.done??1,total:state.total??i.files.length})}</span>;
  if(state?.status==='queued')return <span className={`${styles.importPill} ${styles.pillQueued}`}>{t('catalogue.statusQueued')}</span>;
  return <span className={`${styles.importPill} ${styles.pillQueued}`}>{t(existing(i)?'catalogue.willAppend':'catalogue.willCreate')}</span>;
 };

 return <Dialog title={t('catalogue.importTitle')} onClose={onClose} busy={busy} footer={<><span className={styles.count}>{progress}</span><button disabled={busy} onClick={onClose}>{t('common.close')}</button><button className={styles.primary} disabled={busy||!items.length} onClick={()=>void run()}>{t('catalogue.importNow')}</button></>}>
 {error&&<div role="alert" className={styles.error}>{error}</div>}<p>{t('catalogue.folderHelp')}</p><p className={styles.subtle}>{t('catalogue.importLimit')}</p>
 <div className={styles.fieldGrid}>{groups.map(key=><label key={key}>{t('catalogue.fields.'+key)}<input value={defaults[key]} list={'import-'+key} onChange={e=>{setError('');setDefaults({...defaults,[key]:e.target.value});}}/><datalist id={'import-'+key}>{options.filter(o=>o.group===key).map(o=><option key={o.id} value={o.value}/>)}</datalist></label>)}<label>{t('catalogue.duplicates')}<select value={duplicate} onChange={e=>setDuplicate(e.target.value)}><option value="skip">{t('catalogue.skipExisting')}</option><option value="append">{t('catalogue.appendMedia')}</option></select></label><label><input type="checkbox" checked={defaults.bookmatch} onChange={e=>setDefaults({...defaults,bookmatch:e.target.checked})}/>{t('catalogue.fields.bookmatch')}</label></div>
 {stats&&<div className={styles.importProgressCard} role="status" aria-live="polite">
  <div className={styles.importProgressTop}>
   <span>{stats.savingBatch?t('catalogue.importSavingBatch'):`${stats.activeName} (${stats.activeFileIndex}/${stats.activeFileTotal})`}</span>
   <span className={styles.importProgressMeta}><span>{pct}%</span><span>·</span><span>{etaText}</span></span>
  </div>
  <div className={styles.importProgressTrack}><div className={styles.importProgressFill} style={{width:`${pct}%`}}/></div>
  <div className={styles.importProgressSub}>
   <span>{t('catalogue.importStats',{filesDone:stats.filesDone,filesTotal:stats.filesTotal,designsSaved:stats.designsSaved,designsTotal:stats.designsTotal})}</span>
   {stats.retryAttempt>0&&<span className={styles.importRetryText}>{t('catalogue.importRetrying',{current:stats.filesDone+1,total:stats.filesTotal,name:stats.activeName,attempt:stats.retryAttempt})}</span>}
  </div>
 </div>}
 <div className={styles.upload} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)void stage(Array.from(e.dataTransfer.files));}}>
  <div className={styles.uploadActions}>
   <label className={`${styles.uploadBtn} ${styles.uploadBtnPrimary}`}><Upload size={16}/>{t('catalogue.chooseFiles')}<input className={styles.hiddenFileInput} type="file" multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label>
   <label className={styles.uploadBtn}><FolderUp size={16}/>{t('catalogue.chooseFolder')}<input className={styles.hiddenFileInput} type="file" {...({webkitdirectory:'',directory:''} as InputHTMLAttributes<HTMLInputElement>)} multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label>
  </div>
 </div>
 <p role="status">{t('catalogue.importReview',{count:items.length,ignored})}</p>
 {!!items.length&&<table className={styles.importTable}><thead><tr><th>{t('catalogue.fields.name')}</th><th>{t('catalogue.fields.size')}</th><th>{t('catalogue.fields.surface')}</th><th>{t('catalogue.files')}</th><th>{t('catalogue.result')}</th></tr></thead><tbody>{items.map(i=><tr key={i.key}><td><div>{i.name}</div><div className={styles.subtle}>{i.files.slice(0,3).map(f=>f.file.name).join(', ')}{i.files.length>3?` (+${i.files.length-3})`:''}</div></td><td>{i.size?`${i.size}${i.thickness?` · ${i.thickness} mm`:''}`:'—'}</td><td>{i.surface?`${known('surface',i.surface)}${i.collection?` · ${i.collection}`:''}`:'—'}</td><td>{i.files.length}</td><td>{renderAction(i)}</td></tr>)}</tbody></table>}
 </Dialog>;
}
