import * as THREE from './vendor/three.module.js';
import {retargetReferenceFrame,referencePoseSample} from './reference-moves.js';

export const PORTABLE_CLIPS=Object.freeze([
  ['ready','Стойка и ведение',3,null],['puck_control','Перекладка шайбы',3,null],
  ['quick_tap','Короткий бросок',1.8,.65],['loaded_wrist','Длинный кистевой',4,1.45],
  ['one_timer','В касание',2.2,.85],['off_blade','С крюка',1.8,.65],
  ['slap_shot','Щелчок',3.5,1.35],['recover','Возврат после броска',2.4,null],
].map(([sourceName,name,duration,releaseTime],index)=>Object.freeze({id:'portable-'+sourceName,sourceName,name,duration,releaseTime,index,fps:20})));
const expectedNames=['LeftHip','LeftKnee','LeftAnkle','RightHip','RightKnee','RightAnkle','LeftShoulder','LeftElbow','LeftWrist','RightShoulder','RightElbow','RightWrist','Pelvis','Chest','Neck','Head'];
const expectedParents=[12,0,1,12,3,4,13,6,7,13,9,10,-1,12,13,14];
const vec=p=>new THREE.Vector3(...p),quat=p=>new THREE.Quaternion(...p);
const finite=(p,n)=>Array.isArray(p)&&p.length===n&&p.every(Number.isFinite);
let data,pending;
export function setPortableSkeleton(value){
  if(value.axes!=='Y up, Z forward, X left'||JSON.stringify(value.jointNames)!==JSON.stringify(expectedNames)||JSON.stringify(value.parents)!==JSON.stringify(expectedParents)||value.clips?.length!==8)throw Error('Неверная иерархия переносимого скелета');
  for(const [i,clip]of value.clips.entries()){
    const metadata=PORTABLE_CLIPS[i];
    if(clip.name!==metadata.sourceName||clip.duration!==metadata.duration||clip.releaseTime!==metadata.releaseTime||clip.frames?.length<2)throw Error('Неверный клип переносимого скелета');
    let previous=-Infinity;
    for(const f of clip.frames){
      if(!Number.isFinite(f.time)||f.time<=previous||f.time<0||f.time>clip.duration+1e-6||f.translations?.length!==16||f.rotations?.length!==16||!f.translations.every(p=>finite(p,3))||!f.rotations.every(p=>finite(p,4)&&Math.abs(Math.hypot(...p)-1)<.001)||!finite(f.stick?.translation,3)||!finite(f.stick?.rotation,4)||f.skates?.length!==2||!f.skates.every(s=>finite(s.translation,3)&&finite(s.rotation,4))||f.puck!==null&&!finite(f.puck,3))throw Error('Повреждён кадр переносимого скелета');
      previous=f.time;
    }
    if(Math.abs(clip.frames[0].time)>1e-6||Math.abs(previous-clip.duration)>1e-6)throw Error('Неполный диапазон клипа');
  }
  data=structuredClone(value);return PORTABLE_CLIPS;
}
export function loadPortableSkeleton(){
  if(data)return Promise.resolve(PORTABLE_CLIPS);
  return pending||=fetch(new URL('./assets/portable-skeleton/local_animation_data.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Portable skeleton HTTP '+r.status);return r.json();}).then(setPortableSkeleton).catch(e=>{pending=null;throw e;});
}
/** Local translation + shortest-arc quaternion interpolation, then hierarchical FK.
 * Never copy these translations into the game character's differently sized bones. */
export function samplePortableFrame(id,time){
  const metadata=PORTABLE_CLIPS.find(c=>c.id===id);if(!metadata||!data)throw Error('Переносимый скелет ещё не загружен');
  const clip=data.clips[metadata.index],t=THREE.MathUtils.clamp(Number.isFinite(time)?time:0,0,clip.duration),frames=clip.frames;
  let low=0,high=frames.length-1;while(low+1<high){const m=(low+high)>>1;if(frames[m].time<=t)low=m;else high=m;}
  const a=frames[low],b=frames[high],u=THREE.MathUtils.clamp((t-a.time)/(b.time-a.time),0,1),positions=[],rotations=[];
  const mixV=(x,y)=>vec(x).lerp(vec(y),u),mixQ=(x,y)=>quat(x).slerp(quat(y),u).normalize();
  function joint(i){
    if(positions[i])return;const parent=data.parents[i],p=mixV(a.translations[i],b.translations[i]),q=mixQ(a.rotations[i],b.rotations[i]);
    if(parent>=0){joint(parent);p.applyQuaternion(rotations[parent]).add(positions[parent]);q.premultiply(rotations[parent]);}
    positions[i]=p;rotations[i]=q;
  }
  for(let i=0;i<16;i++)joint(i);
  const stickP=mixV(a.stick.translation,b.stick.translation),stickQ=mixQ(a.stick.rotation,b.stick.rotation);
  const transform=p=>vec(p).applyQuaternion(stickQ).add(stickP);
  const skates=a.skates.map((s,i)=>({position:mixV(s.translation,b.skates[i].translation),quaternion:mixQ(s.rotation,b.skates[i].rotation)}));
  return{time:t,positions,rotations,stick:{top:stickP,bottom:transform([0,1.19,0]),toe:transform([.25*Math.cos(26*Math.PI/180),1.19+.25*Math.sin(26*Math.PI/180),0])},skates,puck:a.puck&&b.puck?mixV(a.puck,b.puck,u):null};
}
export function retargetPortableClip(id,time,player={}){
  const metadata=PORTABLE_CLIPS.find(c=>c.id===id),f=samplePortableFrame(id,time);
  // File Left occupies negative X. Rig Left occupies positive X. Convert via
  // the common point adapter; all source rotations have already participated in FK.
  const map=v=>[v.z,v.x,v.y],joints=f.positions.map(map),segments=Array.from({length:21},()=>[[0,0,0],[0,0,0]]);
  for(const [a,b,s]of[[12,13,0],[13,14,1],[14,15,2],[0,1,3],[1,2,4],[3,4,7],[4,5,8],[0,3,11],[6,7,12],[7,8,13],[9,10,15],[10,11,16],[6,9,18]])segments[s]=[joints[a],joints[b]];
  for(const [i,s]of[[0,6],[1,10]]){const skate=f.skates[i],point=z=>map(new THREE.Vector3(0,-.058,z).applyQuaternion(skate.quaternion).add(skate.position));segments[s]=[point(-.12),point(.17)];}
  segments[19]=[map(f.stick.top),map(f.stick.bottom)];segments[20]=[map(f.stick.bottom),map(f.stick.toe)];
  const pose=retargetReferenceFrame(metadata,{time:f.time,joints,segments,puck:f.puck?map(f.puck):null},player,'ICE_Rival_Skeleton_8_Animations.zip · procedural local transforms');
  pose.source='portable-local-transform-rig';pose.releaseTime=metadata.releaseTime;pose.interpolation='local-translation/quaternion-slerp/FK';return pose;
}
export function samplePortableClip(id,time,base={}){
  const metadata=PORTABLE_CLIPS.find(c=>c.id===id),pose=retargetPortableClip(id,time,base),sample=referencePoseSample(metadata,pose,base);
  // This only changes the inspection puck. Actual match possession and release
  // remain owned by the game engine. Incoming one-timers stay free until contact.
  sample.puck.held=Boolean(pose.puck)&&(metadata.releaseTime===null||time<metadata.releaseTime)&&(metadata.sourceName!=='one_timer'||time>metadata.releaseTime-.15);
  return sample;
}
export const portableClipSampler=id=>(time,base)=>samplePortableClip(id,time,base);
