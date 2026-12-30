import {RINK} from './rink.js';
// Targets are in metres in the goal plane. Index order matches the HUD.
export const TARGETS=Object.freeze([
  {id:0,z:-.59,y:.91,radius:.12,label:'Верх слева'},
  {id:1,z:.59,y:.91,radius:.12,label:'Верх справа'},
  {id:2,z:-.59,y:.28,radius:.12,label:'Низ слева'},
  {id:3,z:.59,y:.28,radius:.12,label:'Низ справа'},
  {id:4,z:-.59,y:.60,radius:.12,label:'Середина слева'},
  {id:5,z:.59,y:.60,radius:.12,label:'Середина справа'},
]);
export function targetAt(z,y,hit=[]){
 return TARGETS.find(t=>!hit.includes(t.id)&&Math.hypot(z-t.z,y-t.y)<=t.radius)||null;
}
export function recordPuckPoint(practice,puck){
 if(!practice?.targetPractice||!practice.currentShot||puck.owner)return;
 const points=practice.trajectory||(practice.trajectory=[]),last=points.at(-1);
 if(!last||Math.hypot(puck.x-last.x,puck.y-last.y,puck.z-last.z)>.06){
  points.push({x:puck.x,y:puck.y,z:puck.z});if(points.length>160)points.shift();
 }
}
// D-pad / on-screen arrows move aim in fixed increments, without target snapping.
export function stepTargetAim(practice,input,dir){
 const limit=RINK.goalHalfWidth-RINK.puckRadius-.04;
 const x=((input.targetRightPressed?1:0)-(input.targetLeftPressed?1:0))*dir*.12;
 const y=((input.targetUpPressed?1:0)-(input.targetDownPressed?1:0))*.12;
 practice.aimZ=Math.max(-limit,Math.min(limit,(practice.aimZ||0)+x));
 practice.aimY=Math.max(RINK.puckHalfHeight,Math.min(RINK.goalHeight-RINK.puckHalfHeight,(practice.aimY??.60)+y));
}
