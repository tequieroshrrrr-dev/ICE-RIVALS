const dbName='ice-rival-player-scan-v1';let pending;
export const scanNamespace=suffix=>suffix?.includes('qa')?'-qa':suffix||'';
const keyFor=(id,suffix)=>id+scanNamespace(suffix);
function database(){if(!globalThis.indexedDB)return Promise.reject(Error('IndexedDB недоступна; прежняя голова сохранена'));if(!pending)pending=new Promise((resolve,reject)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'key'});r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();pending=null;};resolve(r.result);};r.onerror=()=>{pending=null;reject(r.error);};r.onblocked=()=>{pending=null;reject(Error('Закройте старую вкладку Studio для обновления хранилища'));};});return pending;}
export async function readScanProject(playerId,suffix=''){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('projects','readonly'),r=tx.objectStore('projects').get(keyFor(playerId,suffix));r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}
export async function saveScanProject(playerId,suffix,draft){
 const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),get=store.get(keyFor(playerId,suffix));let next;
 get.onsuccess=()=>{try{next=nextScanProject(get.result,playerId,suffix,draft);store.put(next);}catch(error){tx.abort();reject(error);}};
 tx.oncomplete=()=>resolve(next);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить проект; предыдущая версия не изменена'));
 });
}
export async function restoreScanRevision(playerId,suffix,revision){const project=await readScanProject(playerId,suffix),previous=project?.history?.find(p=>p.revision===revision);if(!previous)throw Error('Предыдущая версия не найдена');return saveScanProject(playerId,suffix,previous);}
export async function restoreRosterFaceBackup(playerId,suffix=''){
 const project=await readScanProject(playerId,suffix),previous=project?.rosterUpdate?.previous;
 if(!previous)throw Error('Версии до обновления состава нет');
 return saveScanProject(playerId,suffix,{...previous,rosterUpdate:{...project.rosterUpdate,state:'restored'}});
}
export function nextRosterScanProject(old,playerId,suffix,preset,saved,expectedRevision,date=new Date().toISOString()){
 if((old?.revision||0)!==expectedRevision){const error=Error('Проект изменён в другой вкладке; сохранена более новая версия');error.code='SCAN_PROJECT_CHANGED';throw error;}
 if(old?.playerId&&old.playerId!==playerId)throw Error('Другой player.id в проекте');
 if(preset.playerId!==playerId||preset.head?.playerId!==playerId||preset.head.presetRevision!==2||preset.face?.headPresetRevision!==2)throw Error('Неподдерживаемое обновление состава');
 if(old?.rosterUpdate?.revision>=2)return old;
 const seed=old?{...old,face:old.face||saved||null}:{revision:0,date,head:null,face:saved||null,photos:{},referenceMeta:{}};
 const previous={head:seed.head||null,face:seed.face,photos:seed.photos||{},referenceMeta:seed.referenceMeta||{},legacyFace:saved||null};
 return nextScanProject(seed,playerId,suffix,{head:preset.head,face:preset.face,photos:seed.photos,referenceMeta:seed.referenceMeta,rosterUpdate:{revision:2,date,state:'updated',previous}},date);
}
export async function upgradeRosterScanProject(playerId,suffix,preset,saved,expectedRevision,canUpgrade=()=>true){
 const db=await database();return new Promise((resolve,reject)=>{
  const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects'),get=store.get(keyFor(playerId,suffix));let next;
  get.onsuccess=()=>{try{
   if(!canUpgrade()){const error=Error('Несохранённые правки сохранены в редакторе; обновление отложено');error.code='SCAN_PROJECT_CHANGED';throw error;}
   next=nextRosterScanProject(get.result,playerId,suffix,preset,saved,expectedRevision);store.put(next);
  }catch(error){tx.abort();reject(error);}};
  tx.oncomplete=()=>resolve(next);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить прежнюю версию; обновление отменено'));
 });
}
export async function loadCompatibleHead(playerId,suffix,validate){
 return selectCompatibleHead(await readScanProject(playerId,suffix),validate);
}
export function nextScanProject(old,playerId,suffix,draft,date=new Date().toISOString()){
 if(draft.head&&draft.head.playerId!==playerId)throw Error('Другой player.id в геометрии');
 const revision=(old?.revision||0)+1,history=old?[...(old.history||[]),{revision:old.revision,date:old.date,head:old.head,photos:old.photos,referenceMeta:old.referenceMeta||{},face:old.face}].slice(-5):[];
 return {key:keyFor(playerId,suffix),playerId,version:1,revision,date,head:draft.head||null,photos:draft.photos||{},referenceMeta:draft.referenceMeta||{},face:draft.face||null,history,...((draft.rosterUpdate||old?.rosterUpdate)?{rosterUpdate:draft.rosterUpdate||old.rosterUpdate}:{})};
}
export function selectCompatibleHead(project,validate){
 if(!project?.head)return {project,head:null,face:project?.face};let error;
 for(const candidate of [project,...[...(project.history||[])].reverse()]){if(!candidate.head)return {project,head:null,face:candidate.face,error};try{validate(candidate.head);return {project,head:candidate.head,face:candidate.face,error,fallback:candidate!==project};}catch(e){error=e.message;}}
 return {project,head:null,error};
}
