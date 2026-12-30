import {RINK} from './rink.js';

// A clear route to a shooting slot, not a goal probability. Teammates behind
// the carrier do not make a one-on-one chance into a passing combination.
export function hasClearBreakaway(carrier,players,attack,goalLineX){
 if(!carrier||carrier.goalie||!Array.isArray(players)||!Number.isFinite(goalLineX)||!Number.isFinite(carrier.x)||!Number.isFinite(carrier.z))return false;
 const dir=attack?.[carrier.team];if(dir!==1&&dir!==-1)return false;
 const progress=carrier.x*dir,depth=goalLineX-progress;
 if(progress<-RINK.blueLineX||depth<.8||Math.abs(carrier.z)>RINK.halfWidth-.5)return false;
 const finish=Math.max(progress+.5,goalLineX-4.5),finishZ=Math.max(-1.2,Math.min(1.2,carrier.z*.2));
 const length=Math.hypot(finish-progress,finishZ-carrier.z),speed=Math.max(4.5,Math.min(8.7,(carrier.vx||0)*dir));
 for(const defender of players){
  if(defender.team===carrier.team||defender.goalie||(defender.stun||0)>=.2)continue;
  const dx=defender.x*dir-progress,dz=defender.z-carrier.z;
  // A nearby pursuer still contests a 2-on-1, even just behind the puck.
  if(Math.hypot(dx,dz)<2.4)return false;
  if(dx<-.4){
   const rx=((defender.vx||0)-(carrier.vx||0))*dir,rz=(defender.vz||0)-(carrier.vz||0),v2=rx*rx+rz*rz;
   const t=v2>1e-6?Math.max(0,Math.min(.35,-(dx*rx+dz*rz)/v2)):0;
   if(Math.hypot(dx+rx*t,dz+rz*t)<1.8)return false;
   continue;
  }
  // Conservatively include a defender who can close the route ahead, rather
  // than checking only whether someone stands on the current shooting ray.
  for(const t of [.25,.5,.75,1]){
   const x=progress+(finish-progress)*t,z=carrier.z+(finishZ-carrier.z)*t;
   if(Math.hypot(defender.x*dir-x,defender.z-z)<=1.2+length*t/speed*5.4)return false;
  }
 }
 return true;
}
