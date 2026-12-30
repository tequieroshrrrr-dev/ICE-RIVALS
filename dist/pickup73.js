import {blade40} from './ir-motion.js';
import {RINK} from './rink.js';

// Presentation only. Do not edit either simulated object: physical contacts,
// pass catches and replay samples must keep their original coordinates.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function pickupView73(actor,p,q){
 let prior=actor.pickup73;
 const age=prior?p.clock33-prior.at:0;
 if(prior&&(prior.id!==p.id||age<0||age>.085))actor.pickup73=prior=null;
 const loose=q&&!q.owner;
 const r=p.reception33;
 const owned=r&&!r.capture59&&q?.owner===p.id;
 // Reach early for a low rebound from a side board.
 // Actual pass catches and shooting clips retain their authored grip.
 if(!prior){
  if(!loose||q.y>.035)return p;
  if(Math.abs(q.z)<RINK.halfWidth-1.5||q.vz*q.z>=0)return p;
 }
 if(!q||!p.motion47||p.goalie||p.drawGrip56||p.faceoffReady||p.carry57>.015||
    p.action!=='skate'&&p.action!=='idle'||!Number.isFinite(p.clock33)||
    r?.capture59||p.catchYaw57||p.catchReach57){
  actor.pickup73=null;return p;
 }
 const dx=q.x-p.x,dz=q.z-p.z,dist2=dx*dx+dz*dz;
 let yaw=0,reach=0;
 if((owned||loose)&&q.y<=.035&&dist2<4&&dist2>.16){
  const c=Math.cos(p.heading),s=Math.sin(p.heading);
  const side=dx*s-dz*c,front=dx*c+dz*s;
  const speed=Math.hypot(q.vx,q.vz);
  const inbound=q.vx*dx+q.vz*dz<-.65*speed*Math.sqrt(dist2);
  if(front>.18&&(owned||inbound&&speed<8&&p.vx*dx+p.vz*dz>1.5)){
   const [u,v]=blade40(p,false);
   const angle=Math.atan2(side*v-front*u,front*v+side*u);
   const length=Math.sqrt(dist2)-Math.hypot(u,v);
   // A skater reaching for a slow free puck opens the pocket just before
   // arrival. Never stretch across the body or follow a distant miss.
   if(Math.abs(angle)<(owned ? .36 : .21)&&length>(owned ? -.23 : .05)&&length<(owned ? .32 : .59)){
    yaw=clamp(angle,-.34,.34);
    reach=clamp(length,-.17,.14);
   }
  }
 }
 if(!prior&&!yaw&&!reach)return p;
 // Limit the extra motion of the blade per second, including the return.
 // Use the skating clock so identical renders, pauses and slow replays
 // never accumulate further reach.
 const dt=prior?age:1/90;
 const a=prior?.yaw||0,b=prior?.reach||0;
 yaw=a+clamp(yaw-a,-7*dt,7*dt);
 reach=b+clamp(reach-b,(owned?-8:-4)*dt,4*dt);
 if(!yaw&&!reach){actor.pickup73=null;return p;}
 actor.pickup73={id:p.id,at:p.clock33,yaw,reach};
 return {...p,catchYaw57:yaw,catchReach57:reach};
}

