'use client';
import {useEffect,useState,type InputHTMLAttributes} from 'react';
import {Check,FolderUp,Upload} from 'lucide-react';
import {toast} from 'react-toastify';
import {useTranslation} from '@/context';
import {catalogueService} from '@/services/catalogueService';
import type {CatalogueDesign,CatalogueOption} from '../../types';
import {blank,groups,valid} from '../../utils/model';
import {prepareImport,type ImportItem} from '../../utils/import';
import {fitImageForUpload,shrinkForFastUpload} from '../../utils/image';
import {Dialog} from '../Workspace/Dialog';
import styles from '../Workspace/Workspace.module.css';

interface UploadStats {
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
  designsSaved: number;
  designsTotal: number;
  activeName: string;
  activeFileIndex: number;
  activeFileTotal: number;
  retryAttempt: number;
  savingBatch: boolean;
  startedAt: number;
}

const specColumns=['size','collection','surface','body','thickness'] as const;

// Photos prepared and uploaded at the same time, across all designs.
const uploadWorkers=6;

const formatSize = (bytes: number): string =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
const warnBeforeLeaving = (e: BeforeUnloadEvent) => e.preventDefault();

function formatEta(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function BatchImport({designs,options,onSaved,onComplete,onClose}:{designs:CatalogueDesign[];options:CatalogueOption[];onSaved:(d:CatalogueDesign[])=>void;onComplete?:(count:number)=>void;onClose:()=>void}) {
 const {t}=useTranslation();
 const [items,setItems]=useState<ImportItem[]>([]),[typed,setTyped]=useState<Record<typeof groups[number],string>>({size:'',collection:'',surface:'',body:'',tags:'',thickness:''}),[bookmatch,setBookmatch]=useState(false),[ignored,setIgnored]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[progress,setProgress]=useState(''),[duplicate,setDuplicate]=useState('skip');
 const [stats,setStats]=useState<UploadStats|null>(null);
 const [quality,setQuality]=useState<'original'|'fast'>('original'),[background,setBackground]=useState(false);
 const [rowState,setRowState]=useState<Record<string,{status:'queued'|'uploading'|'saved';done?:number;total?:number}>>({});

 useEffect(()=>{if(error)toast.error(error);},[error]);

 // Used only when neither the form nor the folder and file names give a value.
 const standard={...blank(),collection:t('catalogue.importDefaultCollection')};
 const namesOf=(group:string)=>options.filter(o=>o.group===group).map(o=>o.value);
 async function stage(files:File[]) {
  setBusy(true);setError('');setStats(null);setRowState({});
  try{const r=await prepareImport(files,setProgress,{surface:namesOf('surface'),body:namesOf('body'),collection:namesOf('collection')});setItems(r.items);setIgnored(r.ignored);}
  catch(e){setError((e as Error).message==='IMPORT_LIMIT'?t('catalogue.importLimit'):(e as Error).message);}
  finally{setBusy(false);setProgress('');}
 }

 // A design already in the library is the same one only if name, size and finish agree (when the folders gave a size or finish).
 const sizeKey=(value:string)=>value.toLowerCase().replace(/mm|\s/g,'').replace('×','x');
 // A value typed in the form wins, then the folder or file name; empty means neither gave one.
 const given=(item:ImportItem,key:typeof specColumns[number])=>{const value=typed[key].trim();return known(key,(key==='size'?value.replace(/\s*[x×]\s*/i,' × '):value)||item[key]);};
 const sameText=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase();
 // Removed designs stay on the server as trash but no longer count, so a folder can be imported again after its designs were removed.
 const existing=(item:ImportItem)=>{const size=given(item,'size'),surface=given(item,'surface'),collection=given(item,'collection');return designs.find(d=>!d.deletedAt&&sameText(d.name,item.name)&&(!size||sizeKey(d.size)===sizeKey(size))&&(!surface||sameText(d.surface,surface))&&(!collection||sameText(d.collection,collection)));};
 const sizeOf=(item:ImportItem)=>item.files.reduce((n,f)=>n+f.file.size,0);
 // Use the library's own spelling of a finish or collection when the folder name matches one ("MATT" -> "Matt").
 const known=(group:string,value:string)=>value?options.find(o=>o.group===group&&o.value.trim().toLowerCase()===value.toLowerCase())?.value??value:value;

 const specsOf=(item:ImportItem)=>Object.fromEntries(specColumns.map(k=>[k,given(item,k)||standard[k]])) as Record<typeof specColumns[number],string>;
 const filled=items.some(i=>!existing(i)&&specColumns.some(k=>!given(i,k)));

 async function run() {
  setBusy(true);setError('');
  window.addEventListener('beforeunload',warnBeforeLeaving);
  const pending:CatalogueDesign[]=[];
  const saved:CatalogueDesign[]=[];
  const pendingNames:string[]=[];
  try {
   let done=0;
   const targets=items.filter(item=>!(existing(item)&&duplicate==='skip'));
   const incomplete=targets.find(item=>!existing(item)&&!valid({...standard,...specsOf(item),name:item.name}));
   if(incomplete)throw new Error(t('catalogue.importInvalid',{name:incomplete.name}));
   if(!targets.length){setProgress(t('catalogue.allSkipped'));return;}

   const totalFiles=targets.reduce((n,i)=>n+i.files.length,0);
   const startedAt=Date.now();
   const initialRows:Record<string,{status:'queued'|'uploading'|'saved';done?:number;total?:number}>={};
   for(const item of targets)initialRows[item.key]={status:'queued'};
   setRowState(initialRows);
   setStats({filesDone:0,filesTotal:totalFiles,bytesDone:0,bytesTotal:targets.reduce((n,i)=>n+sizeOf(i),0),designsSaved:0,designsTotal:targets.length,activeName:targets[0].name,activeFileIndex:0,activeFileTotal:targets[0].files.length,retryAttempt:0,savingBatch:false,startedAt});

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

   // Photos of all designs share one pool of workers, so no upload slot waits for a single design to finish.
   const jobs=targets.map(item=>{
    const old=existing(item);
    const d=old?structuredClone(old):{...blank(),tags:typed.tags.trim(),bookmatch,name:item.name,code:crypto.randomUUID()};
    // Typed values, then folder and file names, describe new designs.
    if(!old)Object.assign(d,specsOf(item));
    return {item,d,ids:new Array<string>(item.files.length),finished:0};
   });
   const queue=jobs.flatMap(job=>job.item.files.map((entry,idx)=>({job,entry,idx})));
   let next=0,failed=false,flushing=Promise.resolve();
   const worker=async()=>{
    while(!failed&&next<queue.length){
     const {job,entry,idx}=queue[next++];
     const {item}=job;
     const label={current:++done,total:totalFiles,name:item.name};
     setProgress(t('catalogue.importProgress',label));
     setRowState(prev=>({...prev,[item.key]:{status:'uploading',done:Math.min(item.files.length,job.finished+1),total:item.files.length}}));
     setStats(s=>s?{...s,activeName:item.name,activeFileIndex:Math.min(item.files.length,job.finished+1),activeFileTotal:item.files.length}:s);
     const onRetry=(attempt:number)=>{
      setProgress(t('catalogue.importRetrying',{...label,attempt}));
      setStats(s=>s?{...s,retryAttempt:attempt}:s);
     };
     try{
      // Photos over the server's 10 MB limit are shrunk first, so one oversized photo does not stop the whole import.
      const upload=await (quality==='fast'?shrinkForFastUpload(entry.file):fitImageForUpload(entry.file)).catch(()=>entry.file);
      try{job.ids[idx]=await catalogueService.upload(upload,onRetry);}
      catch{job.ids[idx]=await catalogueService.upload(upload,onRetry);}
      job.finished++;
      setStats(s=>s?{...s,filesDone:s.filesDone+1,bytesDone:s.bytesDone+entry.file.size,retryAttempt:0}:s);
      if(job.finished===item.files.length){
       item.files.forEach((f,n)=>job.d.media.push({id:job.ids[n],role:f.role,name:f.file.name}));
       pending.push(job.d);
       pendingNames.push(item.key);
       // Saves run one after another while the other workers keep uploading.
       if(pending.length>=10){flushing=flushing.then(flushBatch);await flushing;}
      }
     }catch(e){failed=true;throw e;}
    }
   };
   const results=await Promise.allSettled(Array.from({length:Math.min(uploadWorkers,queue.length)},worker));
   const problem=results.find((r):r is PromiseRejectedResult=>r.status==='rejected');
   if(problem)throw problem.reason;

   await flushBatch();
   setItems([]);
   setStats(null);
   setRowState({});
   if(onComplete){onComplete(saved.length);}else{setProgress(t('catalogue.importComplete',{count:saved.length}));}
  }catch(e){
   if(pending.length){try{const part=await catalogueService.save(pending.splice(0,pending.length));saved.push(...part);onSaved(part);}catch{}}
   setError((e as Error).message);
  }finally{window.removeEventListener('beforeunload',warnBeforeLeaving);setBackground(false);setBusy(false);}
 }

 const pct=stats&&stats.bytesTotal>0?Math.min(100,Math.round((stats.bytesDone/stats.bytesTotal)*100)):0;
 const etaText=(()=>{
  if(!stats||stats.filesDone<2||!stats.bytesDone)return t('catalogue.importCalculating');
  const elapsedSec=(Date.now()-stats.startedAt)/1000;
  const etaSec=(elapsedSec/stats.bytesDone)*Math.max(0,stats.bytesTotal-stats.bytesDone);
  return t('catalogue.importEta',{eta:formatEta(etaSec)});
 })();

 const renderAction=(i:ImportItem)=>{
  const skip=Boolean(existing(i)&&duplicate==='skip');
  if(skip)return <span className={`${styles.importPill} ${styles.pillSkipped}`}>{t('catalogue.willSkip')}</span>;
  const state=rowState[i.key];
  if(state?.status==='saved')return <span className={`${styles.importPill} ${styles.pillSaved}`}><Check size={13}/>{t('catalogue.statusSaved')}</span>;
  if(state?.status==='uploading')return <span className={`${styles.importPill} ${styles.pillUploading}`}>{t('catalogue.statusUploading',{done:state.done??1,total:state.total??i.files.length})}</span>;
  if(state?.status==='queued')return <span className={`${styles.importPill} ${styles.pillQueued}`}>{t('catalogue.statusQueued')}</span>;
  return <span className={`${styles.importPill} ${styles.pillQueued}`}>{t(existing(i)?'catalogue.willAppend':'catalogue.willCreate')}</span>;
 };

 const progressCard=stats&&<div className={styles.importProgressCard} role="status" aria-live="polite">
  <div className={styles.importProgressTop}>
   <span>{stats.savingBatch?t('catalogue.importSavingBatch'):`${stats.activeName} (${stats.activeFileIndex}/${stats.activeFileTotal})`}</span>
   <span className={styles.importProgressMeta}><span>{pct}%</span><span>·</span><span>{etaText}</span></span>
  </div>
  <div className={styles.importProgressTrack}><div className={styles.importProgressFill} style={{width:`${pct}%`}}/></div>
  <div className={styles.importProgressSub}>
   <span>{t('catalogue.importStats',{filesDone:stats.filesDone,filesTotal:stats.filesTotal,designsSaved:stats.designsSaved,designsTotal:stats.designsTotal})} · {formatSize(stats.bytesDone)} / {formatSize(stats.bytesTotal)}</span>
   {stats.retryAttempt>0&&<span className={styles.importRetryText}>{t('catalogue.importRetrying',{current:stats.filesDone+1,total:stats.filesTotal,name:stats.activeName,attempt:stats.retryAttempt})}</span>}
  </div>
 </div>;
 // Hidden, not closed: the upload keeps running while the product list is used.
 if(background&&stats)return <aside className={styles.importBackground} aria-label={t('catalogue.importTitle')}>{progressCard}<p className={styles.subtle}>{t('catalogue.importKeepOpen')}</p><button type="button" onClick={()=>setBackground(false)}>{t('catalogue.importShow')}</button></aside>;

 return <Dialog title={t('catalogue.importTitle')} onClose={onClose} busy={busy} footer={<><span className={styles.count}>{progress}</span>{busy&&stats&&<button type="button" onClick={()=>setBackground(true)}>{t('catalogue.importBackground')}</button>}<button disabled={busy} onClick={onClose}>{t('common.close')}</button><button className={styles.primary} disabled={busy||!items.length} onClick={()=>void run()}>{t('catalogue.importNow')}</button></>}>
 {error&&<div role="alert" className={styles.error}>{error}</div>}<p>{t('catalogue.folderHelp')}</p><p className={styles.subtle}>{t('catalogue.importLimit')}</p>
 {progressCard}
 <div className={styles.upload} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)void stage(Array.from(e.dataTransfer.files));}}>
  <div className={styles.uploadActions}>
   <label className={`${styles.uploadBtn} ${styles.uploadBtnPrimary}`}><Upload size={16}/>{t('catalogue.chooseFiles')}<input className={styles.hiddenFileInput} type="file" multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label>
   <label className={styles.uploadBtn}><FolderUp size={16}/>{t('catalogue.chooseFolder')}<input className={styles.hiddenFileInput} type="file" {...({webkitdirectory:'',directory:''} as InputHTMLAttributes<HTMLInputElement>)} multiple disabled={busy} onChange={e=>{void stage(Array.from(e.target.files||[]));e.target.value='';}}/></label>
  </div>
 </div>
 <div className={styles.fieldGrid}><label>{t('catalogue.duplicates')}<select value={duplicate} onChange={e=>setDuplicate(e.target.value)}><option value="skip">{t('catalogue.skipExisting')}</option><option value="append">{t('catalogue.appendMedia')}</option></select></label><label>{t('catalogue.importQuality')}<select value={quality} disabled={busy} onChange={e=>setQuality(e.target.value as 'original'|'fast')}><option value="original">{t('catalogue.importQualityOriginal')}</option><option value="fast">{t('catalogue.importQualityFast')}</option></select></label></div>
 <details className={styles.importDefaults}><summary>{t('catalogue.importDefaults')}</summary><p className={styles.subtle}>{t('catalogue.importDefaultsHelp')}</p>
 <div className={styles.fieldGrid}>{groups.map(key=><label key={key}>{t('catalogue.fields.'+key)}<input value={typed[key]} placeholder={t(key==='tags'?'catalogue.importNoTags':'catalogue.importFromFolder')} list={'import-'+key} onChange={e=>{setError('');setTyped({...typed,[key]:e.target.value});}}/><datalist id={'import-'+key}>{options.filter(o=>o.group===key).map(o=><option key={o.id} value={o.value}/>)}</datalist></label>)}<label><input type="checkbox" checked={bookmatch} onChange={e=>setBookmatch(e.target.checked)}/>{t('catalogue.fields.bookmatch')}</label></div>
 </details>
 <p role="status">{t('catalogue.importReview',{count:items.length,ignored})}{!!items.length&&` · ${formatSize(items.reduce((n,i)=>n+sizeOf(i),0))}`}</p>
 {filled&&<p className={styles.subtle}>{t('catalogue.importFilled')}</p>}
 {!!items.length&&<table className={styles.importTable}><thead><tr><th>{t('catalogue.fields.name')}</th>{specColumns.map(k=><th key={k}>{t('catalogue.fields.'+k)}</th>)}<th>{t('catalogue.files')}</th><th>{t('catalogue.result')}</th></tr></thead><tbody>{items.map(i=>{const specs=specsOf(i);return <tr key={i.key}><td><div>{i.name}</div><div className={styles.subtle}>{i.files.slice(0,3).map(f=>f.file.name).join(', ')}{i.files.length>3?` (+${i.files.length-3})`:''}</div></td>{specColumns.map(k=><td key={k} className={given(i,k)?undefined:styles.importFallback}>{specs[k]}{!given(i,k)&&' *'}</td>)}<td>{i.files.length}</td><td>{renderAction(i)}</td></tr>;})}</tbody></table>}
 </Dialog>;
}
