import * as T from './vendor/three.module.js';
import {CUBE_GRASP_FRAME} from './cube-grip-solver.js';

// Authored reach / grasp / carry / support / release. The object-grip solver
// articulates the original fifteen finger bones against the cube's surfaces.
// Cubes remain supported until the hand has closed and settled; release starts
// only after placement. This is kinematic animation, not a learned policy.
export const BLOCK_TOWER_CLIP=Object.freeze({
 id:'blocks-tower',name:'Руки · собрать башню из трёх кубиков',duration:21,loop:false,
 description:'Подвести всю руку, раскрыть кисть, обхватить кубик пальцами, поднять, поставить и разжать пальцы.',
 provenance:'Authored skeletal manipulation with a calibrated native finger surface grasp',
});
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))if(child&&typeof child==='object'&&!Object.isFrozen(child))freeze(child);}return value;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=value=>{const x=clamp(value,0,1);return x*x*x*(x*(x*6-15)+10);};
const lerp=(a,b,u)=>a.map((value,i)=>value+(b[i]-value)*ease(u));
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const EDGE=.07,TABLE_Y=1.00,START=.60,CYCLE=6.75,LIFT_Y=1.26;
const TIMES=freeze({approachEnd:1.25,closeStart:1.65,graspSettled:2.35,liftStart:2.55,transferStart:3.25,lowerStart:3.95,placeSupported:4.60,openStart:4.85,releaseAt:5.40,retractStart:5.40,cycleEnd:CYCLE});
const PICKUPS=[[-.25,TABLE_Y+EDGE/2,.34],[-.37,TABLE_Y+EDGE/2,.34],[-.49,TABLE_Y+EDGE/2,.34]],TOWER=[-.58,TABLE_Y+EDGE/2,.16];
const HOME_R=[-.32,1.02,-.12],HOME_L=[.50,.97,.02];
// The palm faces down with fingers forward. Native MCP/PIP/DIP flexion wraps
// the front face while the opposed thumb closes on the rear face of the cube.
const GRIP_Q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,-1,0),new T.Vector3(1,0,0),new T.Vector3(0,0,1)));
const REST_Q=GRIP_Q.clone().premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2));
const LEFT_Q=REST_Q.clone().premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.16));
const FRAME_Q=new T.Quaternion().fromArray(CUBE_GRASP_FRAME.quaternion);
const relaxed={thumb:.12,index:.08,middle:.10,ring:.12,pinky:.14};
const targetFor=i=>[TOWER[0],TOWER[1]+i*EDGE,TOWER[2]];
const palmFor=(cubePosition,gloveQ)=>new T.Vector3(...cubePosition).sub(new T.Vector3(...CUBE_GRASP_FRAME.center).applyQuaternion(gloveQ)).toArray();
const quaternionAt=elapsed=>{
 const q=GRIP_Q.clone();
 if(elapsed<TIMES.approachEnd)return REST_Q.clone().slerp(q,ease((elapsed-.25)/1.00));
 // A small coordinated forearm turn while carrying, returning square before
 // contact with the support. The cube and grasp frame rotate together.
 if(elapsed>=2.95&&elapsed<4.20){
  const u=(elapsed-2.95)/1.25,arc=Math.sin(Math.PI*u)**2;
  q.premultiply(new T.Quaternion().setFromEuler(new T.Euler(.07*arc,.14*arc,-.08*arc,'YXZ')));
 }
 if(elapsed>=5.80)return q.slerp(REST_Q,ease((elapsed-5.80)/.70));
 return q;
};
export const BLOCK_TOWER_LAYOUT=freeze({cubeEdge:EDGE,table:{position:[-.15,TABLE_Y-.0175,.45],size:[1,.035,.68],topY:TABLE_Y},pickups:PICKUPS.map(p=>[...p]),tower:[...TOWER],
 graspFrame:{center:[...CUBE_GRASP_FRAME.center],quaternion:[...CUBE_GRASP_FRAME.quaternion]},
 rightPalmQuaternion:GRIP_Q.toArray(),palmOffset:palmFor([0,0,0],GRIP_Q),cycleStart:START,cycleDuration:CYCLE,heldFrom:TIMES.liftStart,releaseAt:TIMES.releaseAt,phaseTimes:TIMES});

function cubeDuring(index,elapsed){
 const pickup=PICKUPS[index],target=targetFor(index),lift=[pickup[0],LIFT_Y,pickup[2]],over=[target[0],LIFT_Y,target[2]];
 let position;
 if(elapsed<TIMES.liftStart)position=[...pickup];
 else if(elapsed<TIMES.transferStart)position=lerp(pickup,lift,(elapsed-TIMES.liftStart)/(TIMES.transferStart-TIMES.liftStart));
 else if(elapsed<TIMES.lowerStart)position=lerp(lift,over,(elapsed-TIMES.transferStart)/(TIMES.lowerStart-TIMES.transferStart));
 else if(elapsed<TIMES.placeSupported)position=lerp(over,target,(elapsed-TIMES.lowerStart)/(TIMES.placeSupported-TIMES.lowerStart));
 else position=[...target];
 const heldBy=elapsed>=TIMES.graspSettled&&elapsed<TIMES.releaseAt?'R':null;
 const q=elapsed>=TIMES.liftStart&&elapsed<TIMES.placeSupported?quaternionAt(elapsed):GRIP_Q;
 return {position,quaternion:q.clone().multiply(FRAME_Q).toArray(),heldBy,supported:elapsed<=TIMES.liftStart||elapsed>=TIMES.placeSupported,placed:elapsed>=TIMES.placeSupported};
}
function handDuring(index,elapsed){
 const q=quaternionAt(elapsed),pickup=palmFor(PICKUPS[index],GRIP_Q),target=palmFor(targetFor(index),GRIP_Q);
 if(elapsed<.25)return{palm:lerp(HOME_R,add(HOME_R,[0,.15,0]),elapsed/.25),q,closure:0,phase:'Поднять раскрытую кисть над столом'};
 if(elapsed<TIMES.approachEnd){const u=(elapsed-.25)/1.00,palm=lerp(add(HOME_R,[0,.15,0]),add(pickup,[0,.09,0]),u);palm[1]+=.07*Math.sin(Math.PI*u)**2;return{palm,q,closure:0,phase:'Подвести всю руку · раскрытая кисть'};}
 if(elapsed<TIMES.closeStart)return{palm:lerp(add(pickup,[0,.09,0]),pickup,(elapsed-TIMES.approachEnd)/(TIMES.closeStart-TIMES.approachEnd)),q,closure:0,phase:'Опустить раскрытые пальцы вокруг кубика'};
 if(elapsed<TIMES.graspSettled)return{palm:pickup,q,closure:ease((elapsed-TIMES.closeStart)/(TIMES.graspSettled-TIMES.closeStart)),phase:'Обхватить кубик большим и остальными пальцами'};
 if(elapsed<TIMES.openStart){const cube=cubeDuring(index,elapsed);return{palm:palmFor(cube.position,q),q,closure:1,phase:elapsed<TIMES.liftStart?'Удержать захват до подъёма':elapsed<TIMES.transferStart?'Поднять кубик всей рукой':elapsed<TIMES.lowerStart?'Перенести кубик':elapsed<TIMES.placeSupported?'Опустить на опору':'Кубик на опоре · пальцы ещё держат'};}
 if(elapsed<TIMES.releaseAt)return{palm:target,q,closure:1-ease((elapsed-TIMES.openStart)/(TIMES.releaseAt-TIMES.openStart)),phase:'Разжать пальцы после установки кубика'};
 const above=add(target,[0,.08,0]),clear=add(target,[0,.08,-.13]),behind=add(HOME_R,[0,.15,0]);
 if(elapsed<5.60)return{palm:lerp(target,above,(elapsed-TIMES.retractStart)/.20),q,closure:0,phase:'Поднять раскрытые пальцы над кубиком'};
 if(elapsed<5.80)return{palm:lerp(above,clear,(elapsed-5.60)/.20),q,closure:0,phase:'Увести кисть к себе'};
 if(elapsed<6.50)return{palm:lerp(clear,behind,(elapsed-5.80)/.70),q,closure:0,phase:'Увести руку за край стола и повернуть кисть'};
 return{palm:lerp(behind,HOME_R,(elapsed-6.50)/.25),q,closure:0,phase:'Опустить кисть и вернуть руку'};
}

export function sampleBlockTowerStudy(time=0,basePlayer={}){
 const t=clamp(Number.isFinite(time)?time:0,0,BLOCK_TOWER_CLIP.duration),index=clamp(Math.floor((t-START)/CYCLE),0,2),elapsed=t-(START+index*CYCLE);
 let hand={palm:[...HOME_R],q:REST_Q.clone(),closure:0,phase:'Подготовиться · раскрытая кисть'};
 if(t>=START&&t<START+CYCLE*3)hand=handDuring(index,clamp(elapsed,0,CYCLE));
 else if(t>=START+CYCLE*3)hand.phase='Башня собрана · пальцы раскрыты';
 const cubes=PICKUPS.map((_,i)=>({id:'tower-block-'+(i+1),edge:EDGE,...cubeDuring(i,t-(START+i*CYCLE)),color:[0xe9ac58,0x6caac8,0xd66b62][i]}));
 const objectGrasp={cube:{center:[...CUBE_GRASP_FRAME.center],quaternion:[...CUBE_GRASP_FRAME.quaternion],edge:EDGE},closure:hand.closure,bare:true};
 const active=t>=START&&t<START+CYCLE*3,reach=active?Math.sin(Math.PI*clamp(elapsed/CYCLE,0,1))**2:0;
 return{...basePlayer,goalie:false,x:basePlayer.x||0,z:basePlayer.z||0,vx:0,vz:0,ax:0,az:0,heading:Number.isFinite(basePlayer.heading)?basePlayer.heading:0,action:'idle',actionTimer:0,actionDuration:0,shotCharge:0,shotPhase:null,stickShift:0,skateDrive:0,skateBrake:0,
 sequencePhase:hand.phase,clipTime:t,
 nativeHandStudy:{id:BLOCK_TOWER_CLIP.id,time:t,phase:hand.phase,hideStick:true,bareHands:true,activeCube:index,closure:hand.closure,
  bodyPose:{hipHeight:.84,hipShift:[-.008*reach,0,.012*reach],pelvisYaw:-.025*reach,torsoLean:.16+.025*reach,torsoYaw:-.035*reach,headCounterLean:.10,headYaw:-.10*reach},
  hands:{R:{palmTarget:hand.palm,palmQuaternion:hand.q.toArray(),curl:{...relaxed},objectGrasp},L:{palmTarget:[...HOME_L],palmQuaternion:LEFT_Q.toArray(),curl:{thumb:.15,index:.20,middle:.23,ring:.25,pinky:.28}}},
  props:{table:{position:[...BLOCK_TOWER_LAYOUT.table.position],size:[...BLOCK_TOWER_LAYOUT.table.size],topY:TABLE_Y},cubes},provenance:BLOCK_TOWER_CLIP.provenance},
 puck:{x:basePlayer.x||0,y:.026,z:basePlayer.z||0,held:false,visible:false}};
}
