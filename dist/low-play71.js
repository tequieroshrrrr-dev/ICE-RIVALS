import {impulse72} from './impact72.js';
// Keep a single source of poses for collisions and replay. A puck can
// change the *next* reaction, not the pose that just intercepted it.
import {stepKeeper68} from './keeper68.js';
import {ready71,sweepRig71} from './low-rig71.js';
import {RINK} from './rink.js';
const plans=new WeakMap();
export function startLow71(p,s,dt){
 if(!p.motion33||!ready71(p.ir40))return;
 let plan=plans.get(p);
 if(!plan){plan={};plans.set(p,plan)}
 plan.hit=false;plan.previous=null;plan.next=null;plan.dt=dt;
 if(!p.keeper68||s.phase!=='playing'||Math.abs(s.puck.x-p.x)>1.65+60*dt||
    Math.abs(s.puck.z-p.z)>1.65+60*dt)return;
 // At this point no draw, gaze, slide or pose state has been advanced.
 plan.previous={...p,keeper68:{...p.keeper68}};
}
export function lowCandidate71(p,s,from,to,elapsed,step,ignore=0){
 const plan=plans.get(p);
 if(!plan?.previous||plan.hit&&!ignore||!p.keeper68||!Number.isFinite(p.keeper68.hinge)||
    p.stun>0||p.saveCaught||s.phase!=='playing'||Math.abs(p.x+s.attack[p.team]*RINK.goalLineX)>3.1)return;
 if(Math.min(from.y,to.y)>2.35)return;
 if(Math.hypot(to.x-p.x,to.z-p.z)>1.65+Math.hypot(to.x-from.x,to.z-from.z))return;
 if(!plan.next){
  const next=plan.next={...p,keeper68:{...p.keeper68}};
  // Sample before the result of the play is known. A screened puck cannot
  // drive anticipation. Do not feed any information about a future save.
  stepKeeper68(next,{...s,puck:{...to,...from,owner:null}},plan.dt);
 }
 const t0=Math.max(0,elapsed/plan.dt),t1=Math.min(1,(elapsed+step)/plan.dt);
 const e=sweepRig71(plan.previous,plan.next,from,to,t0,t1,plan.sample??={},ignore);
 if(!e)return;
 const cosine=Math.cos(p.heading),sine=Math.sin(p.heading);
 const dx=e.x-p.x,dz=e.z-p.z,lateral=dx*sine-dz*cosine;
 const kind=e.bone===8?'stick':e.bone===3?'mask':e.bone===2?'chest':
    e.bone>=4&&e.bone<=7?'sleeve':e.bone===9||e.bone===18?'body-hands':
    Math.abs(lateral)>.65?'low-lateral-pad':'low-body-pads';
 e.forward=dx*cosine+dz*sine;e.lateral=lateral;
 // A shot through the open pocket can be held. A hit on the back of the
 // catcher, on a sleeve, or on the blocker cannot turn into a glove save.
 const gloveReach=e.bone===9&&e.y>=.43&&e.pocket72;
 const contact={cosine,sine,forward:e.forward,lateral,kind,gloveReach};
 return {player:p,contact,entry:e,secondary:!!ignore};
}
export function commitLow71(p,entry,puck){
 const plan=plans.get(p);
 plan.hit=true;
 const k=p.keeper68=plan.next.keeper68;
 if(puck)impulse72(p,puck,entry.bone);
 k.ricochetMask72=1<<entry.bone;
 k.toi71=entry.toi;k.part71=entry.bone;
 k.contact70=entry.bone===9||entry.bone===18?1:0;
}
export function endLow71(p,s,dt){
 const plan=plans.get(p);
 if(plan?.hit)return;
 // Complete the exact interval tested for a near miss, even if a post has
 // since changed the velocity. React to that new velocity on the next tick.
 if(plan?.next&&s.phase==='playing'&&!p.saveCaught){
  p.keeper68=plan.next.keeper68;return;
 }
 stepKeeper68(p,s,dt);
}
// The goalkeeper cannot score a second save for the same rebound. A
// *different* surface can still deflect it within the shooter's lockout.
export function deflect72(p,q,hit,step){
 const plan=plans.get(p),k=p.keeper68=plan.next.keeper68;
 plan.hit=true;
 const {entry:e}=hit,m=e.normal;
 k.ricochetMask72|=1<<e.bone;
 const incident=m.relative/step;
 if(!(incident<-.01))return;
 const speed=Math.hypot(q.vx,q.vy,q.vz),restitution=e.bone===18?.42:.22;
 impulse72(p,q,e.bone);
 const impulse=Math.min(-incident*(1+restitution),speed*1.6);
 q.vx+=m.x*impulse;q.vy+=m.y*impulse;q.vz+=m.z*impulse;
 const damp=Math.min(.91,(speed+1)/Math.max(.01,Math.hypot(q.vx,q.vy,q.vz)));
 q.vx*=damp;q.vy*=damp;q.vz*=damp;
 const rest=(1-e.u)*step;
 clearPocket(plan,q,e,rest);
 q.x=e.x+q.vx*rest;q.z=e.z+q.vz*rest;q.y=Math.max(RINK.puckHalfHeight,e.y+q.vy*rest);
 k.secondary72=e.bone;k.secondaryTime72=e.toi;
 k.secondaryX72=e.x;k.secondaryY72=e.y;k.secondaryZ72=e.z;
}
export function remainder72(p,s,e,step){
 const q=s.puck,d=(1-e.u)*step,plan=plans.get(p);
 if(d<=1e-8||q.y<.41||!plan)return;
 const hit=lowCandidate71(p,s,e,q,e.toi*plan.dt,d,p.keeper68.ricochetMask72);
 if(hit)deflect72(p,q,hit,d);
}
function clearPocket(plan,q,e,rest){
 if(!e.normal||e.bone!==9)return;
 const m=e.normal;
 // A scalloped catching surface can wrap around a grazing puck. Resolve
 // the whole patch in the same interval. Keep the impact point fixed and
 // progressively reduce grazing incidence without adding kinetic energy.
 const v=Math.hypot(q.vx,q.vy,q.vz),path=v*rest;
 if(path>.001){
  const from={...e},to={},fraction=.0006/path;
  const t1=e.toi+rest/plan.dt,t0=e.toi+fraction*(t1-e.toi);
  for(const amount of [0,.35,.7,1.05,1.4]){
   const x=q.vx+m.x*v*amount,y=q.vy+m.y*v*amount,z=q.vz+m.z*v*amount;
   const scale=v/Math.max(v,Math.hypot(x,y,z));
   to.x=e.x+rest*scale*x;to.y=e.y+rest*scale*y;to.z=e.z+rest*scale*z;
   from.x=e.x+fraction*(to.x-e.x);from.y=e.y+fraction*(to.y-e.y);from.z=e.z+fraction*(to.z-e.z);
   if(sweepRig71(plan.previous,plan.next,from,to,t0,t1,plan.sample,~(1<<e.bone)))continue;
   q.vx=x*scale;q.vy=y*scale;q.vz=z*scale;break;
  }
 }
}
export function release72(p,q,entry){
 const plan=plans.get(p);
 clearPocket(plan,q,entry,(1-entry.toi)*plan.dt);
}

