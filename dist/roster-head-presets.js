import {ROSTER_FACE_PROFILES} from './roster-face-profiles.js';
// Static per-player assets. No IndexedDB/localStorage writes on player load.
// All 50 current v2 presets ship. Historical v1 files remain in the source
// archive; network failures retain the existing parametric fallback and retry.
const directories=['./assets/face-identity/roster-heads-v2/'];
const cache=new Map();
export function validateRosterPreset(bundle,playerId){
 if(bundle?.version!==1||bundle.playerId!==playerId||bundle.head?.playerId!==playerId||![1,2].includes(bundle.head?.presetRevision)||bundle.face?.headPresetRevision!==bundle.head.presetRevision)throw Error('Другой игрок или неподдерживаемая версия головы');
 const report=bundle.head.reconstruction;
 if(!['single-view-shape-fit','sparse-multiview-parametric-fit','synthetic-assisted-parametric-fit'].includes(report?.method)||report.measuredScan!==false||report.likenessApproved!==false)throw Error('Нет подтверждённого происхождения геометрии');
 const generated=report.views?.filter(v=>v.sourceKind==='generated').length||0;
 if(report.method==='synthetic-assisted-parametric-fit'&&(!generated||report.generatedViews!==generated||report.views.find(v=>v.view==='front')?.sourceKind!=='photograph')||report.method!=='synthetic-assisted-parametric-fit'&&generated)throw Error('Неверная маркировка AI-ракурсов');
 if(bundle.face.identityFit!==0||bundle.face.ovechkinSculpt!==0||bundle.face.localSculptJSON!=='[]')throw Error('Старые деформации поверх готовой головы');
 return bundle;
}
export async function loadRosterHeadPreset(playerId){
 if(!Object.hasOwn(ROSTER_FACE_PROFILES,playerId))throw Error('Неизвестный player.id');
 if(!cache.has(playerId))cache.set(playerId,(async()=>{
  let error;
  for(const directory of directories)try{
   const r=await fetch(new URL(directory+encodeURIComponent(playerId)+'.json',import.meta.url));
   if(!r.ok)throw Error('Не загрузилась индивидуальная геометрия');
   const bundle=validateRosterPreset(await r.json(),playerId);
   if(bundle.head.presetRevision<2)cache.delete(playerId);
   return bundle;
  }catch(e){error=e;}
  throw error;
 })().catch(error=>{cache.delete(playerId);throw error;}));
 return cache.get(playerId);
}
export function mayUseRosterPreset({saved,project,head,face,changed=false}){
 return !saved&&!project&&!head&&!face&&!changed;
}
