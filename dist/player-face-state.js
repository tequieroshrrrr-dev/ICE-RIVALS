import {readScanProject,upgradeRosterScanProject,selectCompatibleHead,scanNamespace} from './player-scan-store.js';
import {loadRosterHeadPreset} from './roster-head-presets.js';
import {mayRefreshStoredOvechkinHead,refreshedOvechkinFace} from './ovechkin-likeness-refresh.js';

// Shared by the existing editor and the match. Updating a legacy save is an
// IndexedDB transaction: the old geometry and parameters remain recoverable.
export async function loadPlayerFaceState({playerId,suffix='',saved,validate,canUpgrade=()=>true},services={}){
 const read=services.read||readScanProject,upgrade=services.upgrade||upgradeRosterScanProject,loadPreset=services.loadPreset||loadRosterHeadPreset;
 let project=null,storageError;
 try{project=await read(playerId,suffix);}catch(error){storageError=error.message;}
 const selected=selectCompatibleHead(project,validate),current={...selected,face:selected.face||saved||null};
 // Explicit saves/restores keep winning. Only the exact untouched automatic
 // Ovechkin rollout can receive a newer built-in in memory; storage is unchanged.
 if((project?.rosterUpdate?.revision||0)>=2||(current.head?.presetRevision||0)>=2){
  if(playerId!=='rus-ovechkin'||!canUpgrade()||!await mayRefreshStoredOvechkinHead(current,{playerId,suffix}))return current;
  try{
   const preset=await loadPreset(playerId);validate(preset.head);
   if(preset.head?.playerId!==playerId||preset.head.presetRevision!==2||preset.head.likenessRevision!==1
    ||preset.head.neutralExpressionRevision!==2||preset.head.refinement?.method!=='artist-likeness-refinement')return current;
   if(!canUpgrade())return {...current,skipApply:true};
   // A user may save/restore in another tab while the asset is downloading.
   const latestProject=await read(playerId,suffix),selection=selectCompatibleHead(latestProject,validate);
   const latest={...selection,face:selection.face||saved||null};
   if(latestProject?.revision!==project.revision||latestProject?.date!==project.date
    ||JSON.stringify(latest.face)!==JSON.stringify(current.face)
    ||!await mayRefreshStoredOvechkinHead(latest,{playerId,suffix}))return latest;
   if(!canUpgrade())return {...latest,skipApply:true};
   return {...latest,head:preset.head,face:refreshedOvechkinFace(latest.face),likenessRefreshed:true};
  }catch(error){return {...current,likenessRefreshError:error.message};}
 }
 let preset;
 try{preset=await loadPreset(playerId);validate(preset.head);}catch(error){return {...current,error:current.error||error.message};}
 if(!canUpgrade())return {...current,skipApply:true};
 const hasPrevious=!!(saved||project?.head||project?.face);
 if(!hasPrevious)return {...current,head:preset.head,face:preset.face,builtIn:true,storageError};
 // Never destroy an old save when its archive cannot be committed. QA drafts
 // remain independent of production rollout migrations.
 if(storageError||scanNamespace(suffix)==='-qa'||preset.head.presetRevision<2)return {...current,migrationError:storageError};
 try{
  project=await upgrade(playerId,suffix,preset,saved,project?.revision||0,canUpgrade);
  return {...selectCompatibleHead(project,validate),upgraded:true};
 }catch(error){
  if(error.code==='SCAN_PROJECT_CHANGED'){
   try{return {...selectCompatibleHead(await read(playerId,suffix),validate),migrationError:error.message};}catch{}
  }
  return {...current,migrationError:error.message};
 }
}
