import {applyBlenderHead55} from './blender-head55.js';
import {fitProfile75} from './profile-fit75.js';
import {fitCranium56} from './cranial-fit56.js';
import {choosePortraitBase55} from './roster-baseline55.js';
import {fitRosterGeometry55} from './roster-geometry55.js';
import {finishRosterFace55} from './match-face50.js';
import {finishing,finishSurface,rosterLight} from './roster-finish.js';
import {extraFaces} from './extra-faces.js';
import {getDefaultFaceParameters,getFaceProjectionOptions,applyFaceSurfaceSettings} from './face-profile-settings.js';
import {setPlayerIrisColor} from './eye-material-fix.js';
import {configureOvechkinEyes} from './ovechkin-material.js';
import {recomputeFaceNormals} from './face-surface-normals.js';
import {fitEyeVertex} from './face-eye-fit.js';
import {createFacialHair} from './facial-hair.js';
import {cleanFaceShape,sculptFaceVertex} from './face-anatomy.js';
import * as THREE from './vendor/three.module.js';
import {ROSTER_FACE_PROFILES} from './roster-face-profiles.js';
import {applyFaceProjection,getFaceProjectionState} from './face-material.js';
import {createGroomedHair} from './groomed-hair.js';
import {loadRosterHeadPreset} from './roster-head-presets.js';
import {collectHeadRecords,validateHead,applyHead,headTopology} from './player-head-geometry.js';
// The live body appends ten shoulder and twist bones to the authoring
// skeleton. Only the known skin binding differs. No vertex, UV, bone,
// or weight is copied into the runtime mesh. Other bindings remain strict.
export function matchHeadPreset55(bundle,records){
 if(!bundle?.head||bundle.head.presetRevision!==2)return bundle;
 const source=bundle.head.topology.find(o=>o.slot==='Skin:0');
 const live=headTopology(records).find(o=>o.slot==='Skin:0');
 const extra=['l','r'].flatMap(s=>['scapula','upperarm_twist_01','upperarm_twist_02','lowerarm_twist_01','lowerarm_twist_02'].map(n=>n+'_'+s));
 if(source?.joints!=='5680f7c8'||source.weights!=='ea6123e9'||
    live?.joints!=='fd38189d'||live.weights!=='463885e8'||
    live.bones!==[source.bones,...extra].join('|')||
    ['count','rest','indices','uv','bind'].some(k=>live[k]!==source[k]))return bundle;
 return {...bundle,head:{...bundle.head,topology:bundle.head.topology.map(t=>t===source?live:t)}};
}
const fittedShapes=new WeakMap();
export function fitRosterVertex(x,y,z,p,materialName='Skin'){
 let clean=fittedShapes.get(p);if(!clean){clean={...p,...cleanFaceShape(p)};fittedShapes.set(p,clean);}
 // A narrowed eyelid must not squash the eyeball underneath. All identities
 // use the same rigid socket placement as the existing face editor.
 return /^(Eye|Iris|Cornea)$/.test(materialName)?fitEyeVertex(x,y,z,clean,materialName==='Iris'):sculptFaceVertex(x,y,z,clean);
}
export async function applyRosterFace(rig,player,{portraitQuality=false,faceState}={}){
 const profile=ROSTER_FACE_PROFILES[player.id]||extraFaces[player.id];if(!profile||!rig.human?.root||rig.human.rosterFace)return;
 let preset,headRecords;
 try{preset=faceState?(faceState.head?{head:faceState.head,face:faceState.face}:null):await loadRosterHeadPreset(player.id);if(preset){headRecords=collectHeadRecords(rig.human.root);if(player.ir40&&!faceState)preset=matchHeadPreset55(preset,headRecords);validateHead(preset.head,headRecords,player.id);}}
 catch{preset=null;}
 const surface=(!faceState?.project&&(faceState?.builtIn||!faceState?.face))?finishing[player.id]:null;
 const params=getDefaultFaceParameters(player,preset?.face||faceState?.face),ready=[];let body,authoredNormals;
 rig.human.root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||(!/^(Body|Eyes|Eyebrows|Eyelashes|Teeth|Tongue)/.test(mesh.name)&&mesh.material?.name!=='Skin'))return;
  if(!body&&mesh.material?.name==='Skin')authoredNormals=mesh.geometry.attributes.normal;
  mesh.geometry=mesh.geometry.clone();const original=mesh.geometry.attributes.position.clone(),position=mesh.geometry.attributes.position;
  mesh.geometry.setAttribute('faceReferencePosition',original);
  for(let i=0;i<position.count;i++)position.setXYZ(i,...fitRosterVertex(original.getX(i),original.getY(i),original.getZ(i),params,mesh.material?.name));
  position.needsUpdate=true;recomputeFaceNormals(mesh,player.id);mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
  if(surface&&['Eye','Iris'].includes(mesh.material?.name)){
   mesh.material=mesh.material.clone();mesh.material.roughness=.28;
   mesh.material.emissive?.setHex(0x191612);
  }
  if(mesh.material?.name!=='Skin')return;
  body||=mesh;
  mesh.material=mesh.material.clone();const material=mesh.material;
  ready.push(applyFaceSurfaceSettings(material,params,player)?.ready);
  const projection=getFaceProjectionOptions(player,params);
  if(surface&&rosterLight.has(player.id)&&profile.landmarks&&player.portrait&&params.skinMaterial!=='ovechkin-pbr-v1'){
   Object.assign(projection,{portraitUrl:player.portrait,landmarks:profile.landmarks,textureRegion:null,rollDegrees:0,eyeMask:.88,mouthMask:1,beardMask:.26,strength:.90,deLight:.36});
  }
  if(player.ir40&&!faceState&&player.portrait)Object.assign(projection,
   {portraitUrl:player.portrait,landmarks:profile.landmarks,textureRegion:null,rollDegrees:0});
  applyFaceProjection(material,projection);
  const before=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{before?.call(material,shader,renderer);shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 faceReferencePosition;').replace('vNhlFacePosition = position;','vNhlFacePosition = faceReferencePosition;');if(surface)finishSurface(shader,surface,THREE);};
  material.customProgramCacheKey=()=>surface?'match-surface-37':'roster-face-measured-v1';material.needsUpdate=true;
  ready.push(getFaceProjectionState(material)?.ready);
 });
 if(preset)rig.human.scanHead={status:faceState?.project?'prepared':'built-in',...applyHead(preset.head,headRecords,player.id)};
 else rig.human.scanHead={status:'legacy',playerId:player.id};
 rig.human.rosterFace={playerId:player.id,method:preset?.head.reconstruction?.method||(params.photoFitRevision?'single-view-shape-fit':profile.method),reviewed:false,scan:false,identityRevision:params.identityRevision||0,photoFitRevision:params.photoFitRevision||0,presetRevision:preset?.head.presetRevision||0,projectRevision:faceState?.project?.revision||0,migrationError:faceState?.migrationError||null};
 if(player.ir40&&!faceState&&preset?.head.presetRevision===2)
  rig.human.rosterFace.base55=choosePortraitBase55(rig.human.root,player);
 if(player.ir40&&!faceState)rig.human.rosterFace.fit55=fitRosterGeometry55(rig.human.root,player);
 if(player.ir40&&!faceState)rig.human.rosterFace.cranium56=fitCranium56(rig.human.root,player);
 if(player.ir40&&!faceState)rig.human.rosterFace.blender55=applyBlenderHead55(rig.human.root,player);
 if(rig.human.rosterFace.blender55?.applied)rig.human.rosterFace.profile75=fitProfile75(body,player,authoredNormals);
 if(params.eyeColor!=='#ffffff')setPlayerIrisColor(rig.human.root,THREE,params.eyeColor);
 rig.human.rosterFace.likenessRevision=preset?.head.likenessRevision||0;
 rig.human.rosterFace.neutralExpressionRevision=preset?.head.neutralExpressionRevision||0;
 configureOvechkinEyes(rig.human.root,player,params);
 rig.human.groomParameters={...params};
 if(body&&params.hair!=='none'){
  const hair=createGroomedHair(body,{...params,helmeted:!portraitQuality,hairStrands:portraitQuality?900:0,hairSteps:7});hair.name='roster-hair';rig.human.root.add(hair);
 }
 if(body&&params.beard&&params.beard!=='none')rig.human.root.add(createFacialHair(body,{...params,groomLOD:portraitQuality?0:2}));
 await Promise.all(ready);
 if(player.ir40&&!faceState)
  rig.human.rosterFace.sharedSurface75=!!(await finishRosterFace55(rig.human.root,player));
}
