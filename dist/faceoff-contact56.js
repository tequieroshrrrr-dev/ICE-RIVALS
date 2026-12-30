import {ACTION_TIMING} from './action-timing.js';
import {sampleActionGesture} from './hockey-motion.js';
import {profiles} from './assets/ir40/profiles.js';
import {blade40} from './ir-motion.js';

const draw=ACTION_TIMING.faceoff;
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
export const recovery56=draw.duration-draw.release;
export const exit56=recovery56+.065;
// A lost draw leaves the stick between the two skaters for a moment.
// The extra time only blends the return to the skating clip. It cannot
// extend the window in which a poke qualifies for a draw contact.
export const guardExit56=exit56+.105;
const ease=(x,lo,hi)=>{
 const k=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
 return k*k*(3-2*k);
};

// Time and the authored blade track are shared by the renderer and the
// simulation. Clock samples may be replayed backwards or across a camera cut.
export function drawClock56(p,state){
 if(!p.motion33||p.goalie||p.drawRole!=='C'||p.stun||p.irVault||p.vault||
    p.dekeRecovery||p.celebration||state?.warmup||state?.shootout)return null;
 const f=state?.faceoff;
 if(!f)return null;
 const ready=state.phase==='faceoff'&&f.active&&p.faceoffReady;
 const released=state.phase==='playing'&&f.released&&Number.isFinite(f.clockAtContact);
 if(!ready&&!released)return null;
 const since=ready?f.elapsed-f.contactTime:f.clockAtContact-state.timeLeft;
 if(!Number.isFinite(since)||released&&(typeof p.drawWon!=='boolean'||since<0))return null;
 const hand=profiles[p.ir40]?.hand;
 if(!hand||p.stick?.shootsCatches&&p.stick.shootsCatches!==hand)return null;
 const sign=hand==='R'?1:-1;
 if(released&&p.action==='poke'){
  const duration=p.actionDuration||ACTION_TIMING.poke.duration;
  const contact=p.actionContact||ACTION_TIMING.poke.release;
  const age=Math.max(0,duration-p.actionTimer);
  // Limit this to a check initiated during the rake or its recovery.
  if(!(since-age>=-.025&&since-age<exit56))return null;
  const reach=sampleActionGesture('poke',age,{contact,duration});
  // A defending centre frequently reaches across their body. Lock the
  // local impact point on the release tick so the blade cannot follow a
  // displaced puck. Return directly to the skating pocket in one sweep.
  const puck=state.puck;
  if(p.drawImpact56&&p.actionReleased){
   reach.bottom[0]=p.drawImpact56.x;
   reach.bottom[2]=p.drawImpact56.z;
  }else if(puck){
   const c=Math.cos(p.heading),s=Math.sin(p.heading),dx=puck.x-p.x,dz=puck.z-p.z;
   // Bodies can collide and reverse velocity during the reach. Follow
   // position, not extrapolated velocity. Sweep around the knees, allowing
   // a short side reach but keeping the stick out in front on a miss.
   const x=sign*limit(dx*s-dz*c,-.88,.88);
   const z=limit(dx*c+dz*s,Math.sqrt(Math.max(.09,.52-x*x)),1.24);
   const scale=Math.min(1,1.28/Math.hypot(x,z));
   const aim=1-ease(Math.hypot(dx,dz),1.48,2.3);
   reach.bottom[0]+=(x*scale-reach.bottom[0])*aim;
   reach.bottom[2]+=(z*scale-reach.bottom[2])*aim;
  }
  // The stick is moving already. A complete stop at the start of a
  // late poke forces a very fast lateral swing halfway through the reach.
  const start=.58*ease(age,0,contact)+.42*limit(age/contact,0,1);
  return {sign,since,released,poke:{reach,start,finish:1-ease(age,contact+.01,duration)}};
 }
 if(since>=(released&&!p.drawWon?guardExit56:exit56)||!['faceoff','idle','skate','glide'].includes(p.action))return null;
 return {sign,since,released,poke:null};
}

// The fixed fallback forehand pocket is not the startup of a skating
// stride. Use the actual pocket while the won puck is already settling
// towards it. This does not move the drop or advance possession.
export function drawPocket56(p,state){
 const clock=drawClock56(p,state);
 if(!clock?.released)return null;
 const {sign,poke}=clock;
 if(poke&&poke.start<1)return null;
 if(!poke&&p.action!=='faceoff')return null;
 let [x,z]=blade40(p,false);
 if(poke){
  const b=poke.reach.bottom;
  x+=(sign*b[0]-x)*poke.finish;
  z+=(b[2]-z)*poke.finish;
 }
 const s=Math.sin(p.heading),c=Math.cos(p.heading);
 return {x:p.x+x*s+z*c,z:p.z-x*c+z*s};
}
