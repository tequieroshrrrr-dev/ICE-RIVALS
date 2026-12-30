import * as THREE from './vendor/three.module.js';
import {buildSewnPatch} from './sewn-jersey-patches.js';
import {findBaseGarments} from './garment-selection.js';

const jerseyMaps=new WeakMap();
export function rememberJerseyMaps(material,maps){if(material&&maps)jerseyMaps.set(material,maps);return maps;}
export function getJerseyMaps(material){return jerseyMaps.get(material)||null;}
// Keep the raised number at precisely the same UV as the Canada fabric shader.
export function sleeveNumberUV(u,v,team,kit){return team==='CAN'&&kit!=='retro'?[(u-.5)*1.06+.5,v-.69767442]:[u,v];}
// The patches follow the same skin weights, printed UV charts and player maps as
// the jersey. The underlying jersey and its existing materials remain intact.
export function buildMatchSewnPatches(source,maps,{team,kit,subdivisions=2}={}){
 const a=source?.geometry?.attributes;
 if(!source?.isSkinnedMesh||!source.skeleton||!a?.russiaRegions||!a.russiaTorsoUV||!a.russiaArmUV||!a.russiaPanels||!a.hockeyPatternPosition||!a.skinIndex||!a.skinWeight||!a.normal||!maps)return null;
 const specifications=[
  ['crest',maps.front,(v,i)=>v.russiaRegions.getX(i)>.55,(v,i)=>{let u=v.russiaTorsoUV.getX(i),w=v.russiaTorsoUV.getY(i);if(team==='CAN'&&kit!=='retro'){u=(u-.5)*1.074+.5;w=(w-.5)*1.074+.5;}return [u,w];}],
  ['back',maps.back,(v,i)=>v.russiaRegions.getY(i)>.55,(v,i)=>[v.russiaTorsoUV.getZ(i),v.russiaTorsoUV.getW(i)]],
  ['sleeve-number',maps.sleeve,(v,i)=>v.russiaRegions.getZ(i)>.55&&v.russiaPanels.getW(i)>.4,(v,i)=>sleeveNumberUV(v.russiaArmUV.getX(i),v.russiaArmUV.getY(i),team,kit)],
  ['sleeve-crest',maps.crest,(v,i)=>v.russiaRegions.getZ(i)>.55&&v.russiaPanels.getW(i)>.4,(v,i)=>[v.russiaArmUV.getZ(i),v.russiaArmUV.getW(i)]],
  ['captain',maps.captain,(v,i)=>v.russiaRegions.getX(i)>.55,(v,i)=>[(v.hockeyPatternPosition.getX(i)-.088)/.057,(v.hockeyPatternPosition.getY(i)-1.240)/.070]],
  ['neck',maps.neck,(v,i)=>v.russiaRegions.getY(i)>.55,(v,i)=>[(.073-v.hockeyPatternPosition.getX(i))/.146,(v.hockeyPatternPosition.getY(i)-1.342)/.033]],
 ];
 const group=new THREE.Group();group.name='match-sewn-decals';group.userData.sewnPatch=true;
 group.position.copy(source.position);group.quaternion.copy(source.quaternion);group.scale.copy(source.scale);
 for(const [name,texture,region,uvAt]of specifications){if(!texture?.image)continue;const patch=buildSewnPatch(source,{name:'embroidered-'+name,texture,region,uvAt,thickness:.0015,stitches:true,subdivisions});if(patch.children.length)group.add(patch);}
 return group;
}
export function disposeMatchSewnPatches(group){group?.removeFromParent();group?.traverse(o=>{if(!o.isMesh)return;o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose();});}
// Build at most one nearby player per frame, and hide the raised layer at a
// distance where the jersey's existing flat decals provide the LOD fallback.
export function syncMatchSewnPatches(rig,player,{near,budget=0,subdivisions=2}={}){
 const h=rig?.human;if(!h?.root)return false;
 const jersey=h.matchJerseySource||(h.matchJerseySource=findBaseGarments(h.root).jersey),maps=jersey&&getJerseyMaps(jersey.material),version=maps&&Object.values(maps).map(t=>t?.version||0).join(':');
 if(h.matchSewn&&(h.matchSewn.maps!==maps||h.matchSewn.version!==version)){disposeMatchSewnPatches(h.matchSewn.group);h.matchSewn=null;}
 let attempted=false;
 if(near&&maps&&!h.matchSewn&&budget>0){attempted=true;try{
   const group=buildMatchSewnPatches(jersey,maps,{team:player.team,kit:jersey.material.userData.matchKitPlayer?.kit,subdivisions});
   if(group)jersey.parent.add(group);h.matchSewn={group,maps,version};
  }catch(error){console.warn('Не удалось подготовить вышивку формы:',error);h.matchSewn={group:null,maps,version};}
 }
 if(h.matchSewn?.group)h.matchSewn.group.visible=!!near;
 return attempted;
}
