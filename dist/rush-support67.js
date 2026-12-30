import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {ACTION_TIMING} from './action-timing.js';
import {lead59} from './receive57.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const eligible=(p,now)=>!p.goalie&&!p.lineChangeId&&!p.stun&&
 !(p.shiftEntryUntil>now||p.benchVaultUntil>now);

// Read once for all three forwards, before anyone has taken a stride.
// Keep a forward in the lane inside the carrier, staggered behind the play.
// The other wing occupies the weak-side defender instead of converging.
export function readTriangle(s,p,now){
 if(!p||s.shootout||p.goalie||p.position==='D'||!eligible(p,now))return null;
 const dir=s.attack[p.team],x=p.x*dir,side=Math.sign(p.z),width=Math.abs(p.z);
 if(x<4.2||x>16.5||width<2.1||width>10.9||p.vx*dir<2.8)return null;
 let wing,trailer,wide=0,inside=Infinity,backs=0,near=Infinity;
 for(const q of s.players){
  if(q===p||!eligible(q,now))continue;
  const dx=dir*(q.x-p.x),z=side*q.z;
  if(q.team!==p.team){
   if(dx< -1.6||dx>11)continue;
   backs++;
   if(dx>-.5&&Math.abs(q.z-p.z)<4.4)near=Math.min(near,Math.hypot(dx,q.z-p.z));
  }else if(q.position!=='D'&&q.vx*dir>1.3&&dx>=-5.3&&dx<3.6){
   if(z<-1.45&&dx> -3.4&&-z>wide){wing=q;wide=-z}
   const cost=Math.abs(z-1.6)+Math.abs(dx+2)*.55;
   if(z> -1.45&&z<width+1&&cost<inside){trailer=q;inside=cost}
  }
 }
 if(!trailer||backs<2||near>8.5)return null;
 // A winger tied up on the far side is rarely level with the puck.
 // An available inside pass is still useful against two defenders.
 if(!wing&&(x<7||width<3.2||near>5.5||Math.abs(trailer.z-p.z)<2.2||
     Math.abs(trailer.z)>width-1||(trailer.x-p.x)*dir>1.3))return null;
 return {carrier:p,wing,trailer,dir,x,side,near,
  trailZ:side*clamp(width-3.5,1.1,3.8),wideZ:-side*clamp(6.6-(x-9)*.35,3.8,6.6)};
}

// Estimate the moving lane over both the wind-up and the flight. Skip a
// pass back over blue. The ordinary pass routine alone launches the puck.
export function openTrailer(s,plan){
 const {carrier:p,trailer:q,dir}=plan;
 const d=Math.hypot(q.x-p.x,q.z-p.z),dx=(q.x-p.x)*dir;
 if(d<2.6||d>8.5||dx>1.3||dx< -5||Math.abs(q.z-p.z)<1.9)return false;
 const delay=ACTION_TIMING.pass.release;
 const origin=stickContactWorld(p),blade=stickContactWorld(q);
 origin.x+=p.vx*delay;origin.z+=p.vz*delay;
 blade.x+=q.vx*delay;blade.z+=q.vz*delay;
 const speed=clamp(15+.35*d,16,24),aim=lead59(origin,blade,q,speed);
 if(aim.x*dir<RINK.blueLineX+.45)return false;
 // Avoid sending the puck toward a second player on the same board.
 if(Math.abs(q.z)>Math.abs(p.z)-.8)return false;
 const vx=aim.x-origin.x,vz=aim.z-origin.z,flight=Math.hypot(vx,vz)/speed;
 for(const a of s.players){
  if(a.team===p.team||a.goalie||a.stun>.2)continue;
  const ax=a.x+a.vx*delay-origin.x,az=a.z+a.vz*delay-origin.z;
  const bx=vx-a.vx*flight,bz=vz-a.vz*flight;
  const t=clamp((ax*bx+az*bz)/(bx*bx+bz*bz||1),0,1);
  if(Math.hypot(ax-bx*t,az-bz*t)<1.21)return false;
 }
 return true;
}

