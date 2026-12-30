import {drawView} from './faceoff-view.js';

// One timeline for the camera, rink lights and lower thirds. The faceoff
// clock is still stopped. The first forward comes from the actual lineup.
export const showDuration59=15.6;
const beats=[
 ['house',0,2.35],['gate',2.35,4.12],['home',4.12,6.62,'RUS'],
 ['away',6.62,9.12,'CAN'],['sweep',9.12,12.2],['draw',12.2,showDuration59]
];
export function openingShot59(time,leads={}){
 const [id,start,end,team=null]=beats.find(b=>time<b[2])||beats.at(-1);
 return {id,start,end,team,playerId:leads[team]??null};
}
const mix=(a,b,u)=>a+(b-a)*u;
const ease=t=>{t=Math.max(0,Math.min(t,1));return t*t*(3-2*t)};
const rad=Math.PI/180;
function frame(target,offset,fov,width=1){
 return {target,position:target.map((v,i)=>v+offset[i]*width),fov};
}
export function openingCamera59(w,aspect=16/9,mode='broadcast',state){
 const time=w.time,shot=w.shot59||openingShot59(time);
 const t=(time-shot.start)/(shot.end-shot.start),u=ease(t),drift=.48*t+.52*u;
 const wide=Math.max(1,1.56/Math.max(.48,aspect));
 if(shot.id==='house'){
  // Show both gates and the full centre emblem below the arena title.
  return frame([0,.46,-3.4],[-4.6+5.8*drift,15.6-3.1*drift,26.3-3.4*drift],43,wide);
 }
 if(shot.id==='gate'){
  // Along the boards, looking across the open gate and the next unit.
  return frame([-8.55-u,.98,-10.55+2.1*drift],[5.6-drift,1.34-.68*drift,4.64+drift],34,Math.min(wide,1.5));
 }
 if(shot.team&&Number.isFinite(shot.x+shot.z)){
  // Two low dolly shots. Position follows the metre-space root, never
  // a helmet or a foot whose position oscillates with the stride.
  const home=shot.team==='RUS';
  // Follow Canada's outside arc before turning in. Tracking from the
  // centre throughout this move would pass through the preceding unit.
  const turn=33+25*ease(t/.22)-124*ease((t-.192)/.752);
  const yaw=rad*(home?40-55*drift:turn);
  const d=home?4.95-.83*drift:3.95+.40*drift;
  const lateral=home?-.16:.16;
  const focus=[shot.x+lateral*Math.cos(yaw),1.04+.07*u,shot.z-lateral*Math.sin(yaw)];
  const delta=[Math.sin(yaw)*d,(home?.23:.52)-.46*drift,Math.cos(yaw)*d];
  const view=frame(focus,delta,home?31:32,Math.min(home?1.5:1.08,Math.max(1,1.04/aspect)));
  // Keep the skates clear of the lower third without moving the dolly.
  const pan=(home?.53:.89)*ease((aspect-.62)/.92);
  focus[0]-=pan*Math.cos(yaw);focus[2]+=pan*Math.sin(yaw);
  focus[1]-=home?.125:.17;
  return view;
 }
 if(shot.id==='sweep'){
  // The lines turn back towards the centre circle in a symmetric fan.
  return frame([0,.45,2.1-1.3*drift],[4.4-6.5*drift,16.1+4.3*drift,25.9-10.1*drift],45,wide);
 }
 // End directly on the selected faceoff angle. A skip uses the same live
 // draw controller, so no lerp or saved camera can leak into gameplay.
 const target=[0,.77,0],boom=[2.65,7,10.85];
 if(state?.faceoff){
  const ready={...state,phase:'faceoff',faceoff:{...state.faceoff,active:true}};
  const opening=drawView(ready,mode,aspect);
  if(opening){
   target.splice(0,3,opening.x,opening.y,opening.z);
   boom.splice(0,3,opening.dx,opening.dy,opening.dz);
  }else if(mode==='bench'){
   const x=state.playerTeam==='CAN'?8:-8;
   target.splice(0,3,x,1,-14.2);boom.splice(0,3,0,3.5,10.4);
  }
 }
 const progress=ease(t*1.025),d=mix(1.62,1,progress),a=.18*(1-progress);
 const [x,y,z]=boom;
 return frame(target,[(x*Math.cos(a)+z*Math.sin(a))*d,y*mix(1.23,1,progress),(z*Math.cos(a)-x*Math.sin(a))*d],42);
}
