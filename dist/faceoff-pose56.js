import {Vector3,MathUtils} from './vendor/three.module.js';
import {drawClock56,recovery56 as recover,exit56 as exit,guardExit56} from './faceoff-contact56.js';
import {ACTION_TIMING} from './action-timing.js';
import {sampleActionGesture} from './hockey-motion.js';

const {smoothstep,clamp}=MathUtils;
const draw=ACTION_TIMING.faceoff;
// Render-only. The contact queries used for AI, puck ownership and replays
// must never depend on which meshes are loaded or the camera frame rate.
export function drawGrip56(p,state){
 const clock=drawClock56(p,state);
 if(!clock)return null;
 const {since,released,poke,sign}=clock;
 const a=sampleActionGesture('faceoff',Math.max(0,draw.release+since),{drawWon:p.drawWon});
 const blade=new Vector3(...a.bottom),top=new Vector3(...a.top);
 const stanceWeight=1-smoothstep(since,.02,exit);
 let weight=stanceWeight;
 let bladeWeight=1-smoothstep(since,recover*.58,exit);
 const choke=1-smoothstep(since,0,recover);
 let separation=a.grip-.04;
 // After a lost draw keep the blade in the lane, ready to contest
 // the puck. It can sweep either way from here without a full windup.
 if(released&&!p.drawWon){
  const guard=smoothstep(since,.01,.15);
  weight=1-smoothstep(since,.055,guardExit56);
  bladeWeight=1-smoothstep(since,.235,guardExit56);
  blade.x*=1-.92*guard;
  blade.y=MathUtils.lerp(blade.y,.038,guard);
 }
 // A losing centre may already be reaching for a poke check midway
 // through the rake. Join the timed gesture without changing skeletons.
 if(poke){
  const {reach,start,finish}=poke;
  const follow=MathUtils.lerp(bladeWeight,finish,start);
  blade.lerp(new Vector3(...reach.bottom),follow>0?start*finish/follow:1);
  top.lerp(new Vector3(...reach.top),start);
  weight=MathUtils.lerp(weight,finish,start);
  bladeWeight=follow;
  separation=MathUtils.lerp(separation,.244,start);
 }
 top.x*=sign;blade.x*=sign;
 const dir=top.sub(blade).normalize();
 const upper=blade.clone().addScaledVector(dir,1.55*(.96-.125*choke));
 const lower=upper.clone().addScaledVector(dir,-1.55*clamp(separation,.235,.29));
 // If the winner gathers it during the sweep, follow the actual pocket.
 // World to local is the inverse of the player's on-ice heading.
 const puck=state.puck;
 const loss=p.drawLoss56;
 const raking=p.drawWon&&!puck?.owner&&since<=.09;
 if(loss&&p.drawWon&&released&&!poke&&puck?.owner!==p.id){
  const fade=(1-smoothstep(loss.clock-state.timeLeft,0,.075))*(1-smoothstep(since,recover-.025,exit));
  // A body check interrupts an owned draw. Match its full target at
  // separation and fade the destination only once the hands pull back.
  blade.lerp(new Vector3(loss.x,.038,loss.z),loss.check75?1-smoothstep(loss.clock-state.timeLeft,0,.075):fade);
  bladeWeight=MathUtils.lerp(bladeWeight,1,fade);
 }else if((puck?.owner===p.id||raking)&&puck?.y<.12&&released){
  const dx=puck.x-p.x,dz=puck.z-p.z,c=Math.cos(p.heading),s=Math.sin(p.heading);
  const target=new Vector3(dx*s-dz*c,.038,dx*c+dz*s);
  if(target.lengthSq()<2.45){
   const join=poke?smoothstep(p.reception33?.age??.05,0,.05):1;
   blade.lerp(target,join);
   bladeWeight=MathUtils.lerp(bladeWeight,1,poke?join:join*(1-smoothstep(since,recover-.025,exit)));
  }
 }
 return {weight,stanceWeight,bladeWeight,blade,L:sign>0?upper:lower,R:sign>0?lower:upper,
   sweep:smoothstep(a.elapsed,draw.release*.18,draw.release)};
}

