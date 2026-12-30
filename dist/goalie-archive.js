import {samplePose} from './assets/goalie-animation-pack/pose-player.js';
import {GOALIE_LEG_TARGETS as LEG,goalieKneePole} from './goalie-leg-targets.js';
export const GOALIE_ARCHIVE_CLIPS=[{"id": "goalie_01", "name": "01 · ГОТОВНОСТЬ", "duration": 3}, {"id": "goalie_02", "name": "02 · БОКОВЫЕ ШАГИ", "duration": 3}, {"id": "goalie_03", "name": "03 · Т-ОБРАЗНЫЙ ТОЛЧОК", "duration": 3}, {"id": "goalie_04", "name": "04 · ОТКАТ СПИНОЙ", "duration": 3}, {"id": "goalie_05", "name": "05 · БАБОЧКА", "duration": 3}, {"id": "goalie_06", "name": "06 · СДВИГ НА ЩИТКАХ", "duration": 3}, {"id": "goalie_07", "name": "07 · ЛОВУШКА ВВЕРХУ", "duration": 3}, {"id": "goalie_08", "name": "08 · ЛОВЛЯ СНИЗУ", "duration": 3}, {"id": "goalie_09", "name": "09 · СЕЙВ БЛОКЕРОМ", "duration": 3}, {"id": "goalie_10", "name": "10 · ПОДЪЁМ С КОЛЕНА", "duration": 3}];
let data,pending;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// The source's named LEFT joints have negative Y despite its +Y-left note.
// Map by anatomical joint names so catcher and blocker are never exchanged.
export const archiveToRig=([forward,right,up])=>[-right,up,forward];
export function setGoalieArchive(value){
 if(value?.format!=='ice-rival-procedural-pose-v1'||value.clips?.length!==10||value.joint_names?.length!==16)throw Error('Неверный формат вратарских клипов');
 for(const c of value.clips){if(!c.id||!Number.isFinite(c.duration)||c.duration<=0||!Number.isFinite(c.fps)||c.fps<=0||c.frames.length<2)throw Error('Неверный клип');for(const f of c.frames){if(f.joints?.length!==16||[f.root,...f.joints].some(p=>p.length!==3||!p.every(Number.isFinite)))throw Error('Неверные координаты суставов');}}
 data=value;return data;
}
export function loadGoalieArchive(){return pending||=fetch(new URL('./assets/goalie-animation-pack/goalie_poses.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Goalie pack HTTP '+r.status);return r.json();}).then(setGoalieArchive).catch(e=>{pending=null;throw e;});}
export function retargetGoalieArchive(id,time){if(!data)return null;const t=id==='goalie_10'?Math.min(time,1.8):time,raw=samplePose(data,id,t),j=Object.fromEntries(raw.jointNames.map((n,i)=>[n,archiveToRig(raw.joints[i])])),root=archiveToRig(raw.root),reference=data.clips[0].frames[0].joints;
 const ref=Object.fromEntries(data.joint_names.map((n,i)=>[n,archiveToRig(reference[i])])),pelvis=j.pelvis,drop=clamp((.84-pelvis[1])/.33,0,1),feet={};
 for(const [side,s,name,segment]of [['L',1,'left',7],['R',-1,'right',11]]){
   const ankle=j[name+'_ankle'],neutral=ref[name+'_ankle'],blade=raw.segments[segment],delta=archiveToRig(blade.b.map((v,i)=>v-blade.a[i]));
   // In the source sketch a drop moves the ankles 135 mm toward the shooter.
   // The actual calf/pad sockets require a backward flare. Preserve only the
   // sketch's step residual; do not import that incompatible drop anatomy.
   // Recovery has one planted skate before the remaining knee comes up.
   const legDrop=id==='goalie_10'?clamp((s*(ankle[0]-neutral[0]))/.20,0,1):drop;
   const stepX=ankle[0]-neutral[0]-s*.20*legDrop,stepZ=ankle[2]-neutral[2]-.135*legDrop;
   const readyYaw=clamp(Math.atan2(delta[0],delta[2]),-.30,.30),yaw=readyYaw*(1-legDrop)+s*1.10*legDrop;
   feet[side]={position:[s*(LEG.readyHalfWidth+(LEG.dropHalfWidth-LEG.readyHalfWidth)*legDrop)+stepX,.12+Math.max(0,ankle[1]-.066)*(1-legDrop),LEG.readyForward+(LEG.dropForward-LEG.readyForward)*legDrop+stepZ],yaw,pitch:.04*legDrop,roll:s*.25*legDrop,contact:legDrop>.3||ankle[1]<.074,goalieDrop:legDrop,kneePole:goalieKneePole(side,legDrop)};
 }
 // Retargeted source sketches can lift both ankle markers during the drop.
 // Keep the lower runner grounded until the coupled pad/boot solver takes over.
 if(!feet.L.contact&&!feet.R.contact){const support=feet.L.position[1]<=feet.R.position[1]?feet.L:feet.R;support.position[1]=.12;support.contact=true;}
 const hands={};for(const [side,name,base]of [['L','left',[.37,1.07,.34]],['R','right',[-.34,1.01,.35]]])hands[side]=base.map((v,i)=>v+j[name+'_wrist'][i]-ref[name+'_wrist'][i]);
 const torsoLean=clamp(Math.atan2(j.chest[2]-pelvis[2],j.chest[1]-pelvis[1]),.10,.48);
 const stick=raw.segments[17]?.a,stickBottom=stick?archiveToRig(stick.map((v,i)=>v-raw.root[i])):[0,.038,.63];stickBottom[1]=Math.max(.038,stickBottom[1]);
 return {archiveId:id,archiveTime:t,root,sourceJoints:j,drop,activation:drop,hipHeight:LEG.readyHip+(LEG.dropHip-LEG.readyHip)*drop,hipShift:[pelvis[0],0,-.055+pelvis[2]],torsoLean,torsoYaw:0,lean:0,headCounterLean:-torsoLean*.9,headYaw:0,feet,hands,catcherRotation:[-.04,0,-.16],blockerRotation:[-.06,0,.08],padFlare:0,stickBottom,kind:id==='goalie_07'||id==='goalie_08'?'glove':id==='goalie_09'?'blocker':drop>.4?'butterfly':'ready',mode:id};
}
export function sampleGoalieArchiveClip(id,time,base={}){const t=clamp(time,0,3),pose=retargetGoalieArchive(id,t);if(!pose)throw Error('Архив анимаций ещё загружается');const eps=.01,a=retargetGoalieArchive(id,Math.max(0,t-eps)).root,b=retargetGoalieArchive(id,Math.min(3,t+eps)).root,span=Math.min(3,t+eps)-Math.max(0,t-eps);return {...base,goalie:true,x:pose.root[2],z:-pose.root[0],vx:(b[2]-a[2])/span,vz:-(b[0]-a[0])/span,heading:0,archiveGoalieClip:id,archiveGoalieTime:t,action:null,sequencePhase:GOALIE_ARCHIVE_CLIPS.find(c=>c.id===id).name,puck:{x:2,z:0,y:.0127,vx:0,vz:0,vy:0,held:false}};}

// Optional animation detail layer. The engine still owns world movement,
// saves and possession. This never moves the physical goalkeeper/root.
export function blendLiveGoalieArchive(base,player,dt,state){
 if(!data)return base;
 const speed=Math.hypot(player.vx||0,player.vz||0),forward=(player.vx||0)*Math.cos(player.heading||0)+(player.vz||0)*Math.sin(player.heading||0),active=player.action==='save';
 let id='goalie_01',time=state.phase*3;
 if(active){id=base.kind==='glove'?(player.saveHeight<.7?'goalie_08':'goalie_07'):base.kind==='blocker'?'goalie_09':base.drop>.5&&speed>.25?'goalie_06':'goalie_05';const duration=Math.max(.1,player.actionDuration||.65);time=clamp(1-(player.actionTimer||0)/duration,0,1)*3;}
 else if(base.drop>.08){id='goalie_10';time=1.8*(1-base.drop);}
 else if(speed>.2)id=forward<-.2?'goalie_04':speed>1.3?'goalie_03':'goalie_02';
 const clip=retargetGoalieArchive(id,time),neutral=retargetGoalieArchive('goalie_01',0),rate=1-Math.exp(-12*dt);
 state.archiveOffsets||={L:[0,0,0],R:[0,0,0],footL:[0,0,0],footR:[0,0,0],torso:0};const offsets=state.archiveOffsets;
 for(const side of ['L','R'])for(let i=0;i<3;i++){const handDelta=(clip.hands[side][i]-neutral.hands[side][i])*.30;offsets[side][i]+=(handDelta-offsets[side][i])*rate;base.hands[side][i]+=offsets[side][i];const sign=side==='L'?1:-1,canonicalDrop=i===0?sign*(LEG.dropHalfWidth-LEG.readyHalfWidth):i===2?LEG.dropForward-LEG.readyForward:0;const footDelta=i===1?0:(clip.feet[side].position[i]-neutral.feet[side].position[i]-canonicalDrop*clip.feet[side].goalieDrop)*.35;offsets['foot'+side][i]+=(footDelta-offsets['foot'+side][i])*rate;base.feet[side].position[i]+=offsets['foot'+side][i];}
 const desired=(clip.torsoLean-neutral.torsoLean)*.25;offsets.torso+=(desired-offsets.torso)*rate;base.torsoLean+=offsets.torso;base.headCounterLean-=offsets.torso*.9;
 base.archiveId=id;base.archiveTime=time;base.archiveBlend=.30;return base;
}
