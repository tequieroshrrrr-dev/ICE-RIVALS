// Same-origin WASM reconstruction runs inside the browser, including the public site.
import {cleanReferenceMetadata} from './scan-reference-metadata.js';
let processor,sequence=0;const pending=new Map();
function stopProcessor(message){
 processor?.terminate();processor=null;
 for(const entry of pending.values()){entry.cleanup();entry.reject(Error(message));}pending.clear();
}
function workerRequest(type,payload,signal){
 if(signal?.aborted)return Promise.reject(new DOMException('Расчёт отменён','AbortError'));
 if(!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.WebAssembly||!globalThis.crypto?.subtle)return Promise.reject(Error('Для расчёта нужен современный браузер с WebAssembly, OffscreenCanvas и HTTPS'));
 if(!processor){
  processor=new Worker(new URL('./player-scan-worker.js',import.meta.url));
  processor.onmessage=({data})=>{const entry=pending.get(data.id);if(!entry)return;pending.delete(data.id);entry.cleanup();data.error?entry.reject(Error(data.error)):entry.resolve(data.result);};
  processor.onerror=event=>{event.preventDefault();stopProcessor('Ошибка браузерного обработчика: '+(event.message||'не удалось запустить WebAssembly'));};
 }
 return new Promise((resolve,reject)=>{
  const id=++sequence,abort=()=>stopProcessor('Расчёт отменён'),timeout=setTimeout(()=>stopProcessor('Превышено время расчёта. Закройте тяжёлые вкладки и повторите.'),120000);
  const cleanup=()=>{clearTimeout(timeout);signal?.removeEventListener('abort',abort);};
  pending.set(id,{resolve,reject,cleanup});signal?.addEventListener('abort',abort,{once:true});processor.postMessage({id,type,payload});
 });
}
export function validateScanPhotos(photos){
 const entries=Object.entries(photos||{}).filter(([,blob])=>blob instanceof Blob);
 if(!photos?.front||entries.length<3)throw Error('Загрузите анфас и минимум два разных боковых ракурса или ¾');
 if(entries.length>5||entries.some(([key,blob])=>!['front','left','right','quarterLeft','quarterRight'].includes(key)||blob.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(blob.type)))throw Error('Нужны PNG/JPEG/WebP до 10 МБ, максимум пять ракурсов');
 return entries;
}
export async function scanProcessorHealth(){
 try{return await workerRequest('health');}
 catch(error){return {available:false,error:error.message};}
}
export async function loadScanReferences(playerId){
 const directory=new URL('./assets/face-identity/roster-reference-views-v1/'+encodeURIComponent(playerId)+'/',import.meta.url);
 const staticResponse=await fetch(new URL('selection.json',directory)).catch(()=>null);
 if(staticResponse?.ok){
  const result=await staticResponse.json();if(result.playerId!==playerId||!Array.isArray(result.photos))throw Error('Некорректный набор ракурсов');
  const photos={},referenceMeta={};
  for(const entry of result.photos){
   if(!/^[a-z0-9_.-]+$/i.test(entry.file))throw Error('Некорректный путь фотографии');
   const r=await fetch(new URL(entry.file,directory));if(!r.ok)throw Error('Референс не загружен');photos[entry.view]=await r.blob();referenceMeta[entry.view]=cleanReferenceMetadata(entry);
  }
  validateScanPhotos(photos);return {photos,referenceMeta,warnings:result.warnings||[]};
 }
 throw Error('Набор фотографий для этого игрока ещё не подготовлен. Загрузите анфас и два разных боковых ракурса.');
}
export async function requestScanFit(playerId,photos,signal,referenceMeta={}){
 const entries=validateScanPhotos(photos),payload={playerId,photos:entries.map(([view,blob])=>({view,blob,...cleanReferenceMetadata(referenceMeta[view])}))};
 const result=await workerRequest('reconstruct',payload,signal);if(result.ok===false)throw Error(result.error||'Ошибка подгонки головы');
 if(result.playerId!==playerId||!result.parameters||!['sparse-multiview-parametric-fit','synthetic-assisted-parametric-fit'].includes(result.report?.method))throw Error('Некорректный результат или другой player.id');
 return result;
}
