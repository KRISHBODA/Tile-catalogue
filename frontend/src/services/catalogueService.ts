import { apiClient } from './apiClient';
import type { CatalogueDesign, CatalogueOption } from '@/features/catalogue';
const base='/catalogue';
const blobs=new Map<string,Promise<string>>();
export type CataloguePdfStatus='GENERATING'|'READY'|'FAILED';
export interface CatalogueHistoryRecord {
 id:string;name:string;createdAt:string;generatedAt:string|null;generatedBy:string;assignedTo:string;
 pdfSize:string|null;status:CataloguePdfStatus;config:Record<string,unknown>;
}
export type NewCatalogueHistory={name:string;assignedTo?:string;config:Record<string,unknown>};
const mediaCacheName='tile-catalogue-media-v1';
const maxDownloads=4;
let activeDownloads=0;
const downloadQueue:Array<()=>void>=[];
const prefetched=new Map<'list'|'options',{at:number;request:Promise<unknown>}>();
const prefetchLifetimeMs=15000;
const mediaCache=()=>typeof window!=='undefined'&&'caches' in window&&window.isSecureContext?caches.open(mediaCacheName).catch(()=>null):Promise.resolve(null);
const mediaCacheKey=(id:string)=>new URL('/__media-cache/'+encodeURIComponent(id),window.location.origin).toString();
// Keeps full-size image downloads from crowding out the API calls the page needs.
async function limited<T>(task:()=>Promise<T>):Promise<T> {
 if(activeDownloads>=maxDownloads)await new Promise<void>(resolve=>downloadQueue.push(resolve));
 activeDownloads++;
 try{return await task();}finally{activeDownloads--;downloadQueue.shift()?.();}
}
async function downloadMedia(id:string) {
 const path=base+'/media/'+encodeURIComponent(id);
 const info=await apiClient.get<{size:number;chunkSize:number}>(path+'/info');
 const parts:Blob[]=[];
 for(let index=0;index<Math.ceil(info.size/info.chunkSize);index++)parts.push(await apiClient.request<Blob>(path+'/parts/'+index,{method:'GET',responseType:'blob',timeoutMs:60000}));
 return new Blob(parts,{type:parts[0]?.type||'application/octet-stream'});
}
// Uploaded media never changes under the same id, so a stored copy can be reused on every visit.
async function mediaResponse(id:string) {
 const cache=await mediaCache();
 const stored=await cache?.match(mediaCacheKey(id)).catch(()=>undefined);
 if(stored)return stored.blob();
 const blob=await limited(()=>downloadMedia(id));
 void cache?.put(mediaCacheKey(id),new Response(blob,{headers:{'Content-Type':blob.type}})).catch(()=>undefined);
 return blob;
}
function takePrefetched<T>(key:'list'|'options',load:()=>Promise<T>):Promise<T> {
 const entry=prefetched.get(key);
 return entry&&Date.now()-entry.at<prefetchLifetimeMs?entry.request as Promise<T>:load();
}
function prefetch(key:'list'|'options',load:()=>Promise<unknown>) {
 const request=load();
 prefetched.set(key,{at:Date.now(),request});
 request.catch(()=>{if(prefetched.get(key)?.request===request)prefetched.delete(key);});
}
const loadList=()=>apiClient.get<CatalogueDesign[]>(base);
const loadOptions=()=>apiClient.get<CatalogueOption[]>(base+'/options');
const maxImageUploadBytes = 9.5 * 1024 * 1024;
const backendNativeImage = /\.(png|jpe?g|webp)$/i;
async function loadDrawableImage(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      close: () => bitmap.close(),
    };
  } catch {
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp|avif|svg|ico|tiff?)$/i.test(file.name)) return null;
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      return {
        width: img.naturalWidth || 1200,
        height: img.naturalHeight || 1200,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        close: () => URL.revokeObjectURL(objectUrl),
      };
    } catch {
      URL.revokeObjectURL(objectUrl);
      return null;
    }
  }
}

async function ensureImageUnderLimit(file: File): Promise<File> {
  const isNative = backendNativeImage.test(file.name);
  if (isNative && file.size <= maxImageUploadBytes) return file;
  const drawable = await loadDrawableImage(file);
  if (!drawable) return file;
  try {
    let width = drawable.width;
    let height = drawable.height;
    const maxDim = 3200;
    if (Math.max(width, height) > maxDim) {
      const ratio = maxDim / Math.max(width, height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    for (const scale of [1, 0.8, 0.65, 0.5, 0.35]) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawable.draw(ctx, canvas.width, canvas.height);
      for (const quality of [0.9, 0.8, 0.7]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= maxImageUploadBytes) {
          canvas.width = 0;
          canvas.height = 0;
          const base = file.name.replace(/\.[^.]+$/, '');
          return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
        }
      }
    }
    canvas.width = 0;
    canvas.height = 0;
    return file;
  } finally {
    drawable.close();
  }
}

// Upload requests share these slots across all files. Waiting for a slot happens before a request's timeout starts,
// so a slow connection does not time out requests that are only queued.
const maxUploadRequests=6;
let activeUploads=0;
const uploadQueue:Array<()=>void>=[];
async function uploadSlot<T>(task:()=>Promise<T>):Promise<T> {
 if(activeUploads>=maxUploadRequests)await new Promise<void>(resolve=>uploadQueue.push(resolve));
 else activeUploads++;
 // A finished request hands its slot straight to the next one waiting.
 try{return await task();}finally{const next=uploadQueue.shift();if(next)next();else activeUploads--;}
}
const uploadAttempts=6;
const sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
// Resolves at once when online; otherwise waits for the browser to report the connection is back.
const whenOnline=()=>typeof navigator==='undefined'||navigator.onLine?Promise.resolve():new Promise<void>(resolve=>window.addEventListener('online',()=>resolve(),{once:true}));
// Dropped connections (no status), timeouts, rate limits and server errors are worth another try; other 4xx are not.
const retryable=(error:unknown)=>{const status=(error as {statusCode?:number}).statusCode;return status===undefined||status===408||status===429||status===503||status>=500;};
// Retries one request with growing pauses so a network switch (ERR_NETWORK_CHANGED) does not fail or stall an import.
async function withRetry<T>(task:()=>Promise<T>,onRetry?:(attempt:number)=>void):Promise<T> {
 for(let attempt=1;;attempt++){
  try{return await task();}
  catch(error){
   if(attempt>=uploadAttempts||!retryable(error))throw error;
   onRetry?.(attempt);
   await whenOnline();
   await sleep(Math.min(1000*2**(attempt-1),15000));
  }
 }
}

export const catalogueService={
 list:()=>takePrefetched('list',loadList),
 // Starts the first page's data while the sign-in check is still running.
 warm() { prefetch('list',loadList);prefetch('options',loadOptions); },
 save:(designs:Partial<CatalogueDesign>[])=>{prefetched.clear();return apiClient.request<CatalogueDesign[]>(base,{method:'POST',timeoutMs:180000,body:JSON.stringify({designs})});},
 deleteForever:(ids:string[])=>{prefetched.clear();return apiClient.post<{deleted:number}>(base+'/delete-forever',{ids});},
 history:()=>apiClient.get<CatalogueHistoryRecord[]>(base+'/history'),
 createHistory:(entry:NewCatalogueHistory)=>apiClient.post<CatalogueHistoryRecord>(base+'/history',entry),
 updateHistoryStatus:(id:string,status:Exclude<CataloguePdfStatus,'GENERATING'>)=>apiClient.put<CatalogueHistoryRecord>(base+'/history/'+encodeURIComponent(id)+'/status',{status}),
 deleteHistory:(id:string)=>apiClient.delete<{deleted:boolean}>(base+'/history/'+encodeURIComponent(id)),
 options:()=>takePrefetched('options',loadOptions),
 option:(option:Partial<CatalogueOption>,remove=false)=>{prefetched.clear();return apiClient.post<CatalogueOption[]>(base+'/options',{option,remove});},
 // onRetry is told about each retry so the screen can show the upload is waiting on the connection, not frozen.
 async upload(rawFile:File,onRetry?:(attempt:number)=>void) {
   const file=await ensureImageUnderLimit(rawFile);
   const chunkSize=3*1024*1024;
   const send=(path:string,body:BodyInit,timeoutMs:number,type?:string)=>withRetry(()=>uploadSlot(()=>apiClient.request<{id:string}>(base+path,{method:'POST',timeoutMs,headers:type?{'Content-Type':type}:undefined,body})),onRetry);
   let id:string;
   // A file that fits in one piece goes in a single request: the server then stores it once, with nothing to reassemble.
   if(file.size<=chunkSize)id=(await send('/media',file,180000,'application/octet-stream')).id;
   else{
     const upload=crypto.randomUUID(),count=Math.ceil(file.size/chunkSize);
     // Larger files are cut into pieces, which are sent together rather than one after another.
     let next=0;
     const worker=async()=>{while(next<count){const index=next++;await send('/media/uploads/'+upload+'/'+index,file.slice(index*chunkSize,(index+1)*chunkSize),180000,'application/octet-stream');}};
     await Promise.all(Array.from({length:Math.min(3,count)},worker));
     id=(await send('/media/uploads/'+upload+'/finish',JSON.stringify({count,size:file.size}),120000)).id;
   }
   // The browser already holds this file, so show it from memory instead of downloading it back.
   blobs.set(id,Promise.resolve(URL.createObjectURL(file)));
   return id;
 },
 blob:mediaResponse,
 // Which of these media ids have no file on the server any more (a 404 on its info endpoint).
 async missingMedia(ids:string[]) {
   const missing:string[]=[];
   for(const id of ids){try{await apiClient.get(base+'/media/'+encodeURIComponent(id)+'/info');}catch(e){if((e as {statusCode?:number}).statusCode===404)missing.push(id);else throw e;}}
   return missing;
 },
 async clearCache() { prefetched.clear();catalogueService.clearMedia();if(typeof window!=='undefined'&&'caches' in window)await caches.delete(mediaCacheName).catch(()=>false); },
 url(id:string) { if(!blobs.has(id)) blobs.set(id,mediaResponse(id).then(blob=>URL.createObjectURL(blob)).catch(e=>{blobs.delete(id);throw e;}));return blobs.get(id)!; },
 clearMedia() { blobs.forEach(p=>void p.then(URL.revokeObjectURL).catch(()=>{}));blobs.clear(); },
};
