// Secondary movement of the IR40 match rig. Metres, seconds and local
// anatomical left. Only the contact solver can award a save.
import {RINK} from './rink.js';
const clamp=x=>Math.min(1,Math.max(0,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const abs=Math.abs;
export function contact69(p,q,stick){
 const k=p.keeper68;
 if(!k)return;
 const x=q.x-p.x,z=q.z-p.z,c=Math.cos(p.heading),s=Math.sin(p.heading);
 k.hitX=x*s-z*c;k.hitZ=x*c+z*s;k.hitY=q.y;
 k.hit=stick?2:1;
}

export function reaction69(p,s,k,dt,move,incoming,across,height,urgency){
 if(k.edge===undefined)Object.assign(k,{edge:0,shade:0,swivel:0,kick:0,fan:0,fly:0,
  paddle:0,sprawl:0,stack:0,roll:0,brace:0,hinge:0,repeat:0,
  hit:0,hitX:0,hitY:0,hitZ:0,impact:0,blade:0,open:0,dive:0,pushOff:0,back:0,reachOut:0});
 const active=s.phase==='playing'&&s.delayedPenalty?.leavingId!==p.id&&!p.saveCaught&&p.action!=='pass';
 const c=Math.cos(k.angle),sn=Math.sin(k.angle),dir=s.attack[p.team];
 const sliding=(p.vx||0)*sn-(p.vz||0)*c;
 const low=smooth((k.bend-.27)/.51);
 const f=p.goalieLastSeen||p.lookTarget;
 const gap=f?(f.x-p.x)*dir:40;
 const room=RINK.goalLineX+p.x*dir;
 // Only use the last visible bearing during a screen. A defender
 // crossing the sightline should not reveal a hidden shot.
 const find=active&&p.goalieScreened&&gap<17&&gap>1;
 const away=Math.sign(k.shade||-k.yaw||-sliding||1);
 move('shade',find?away*(1-low):0,5,.078);
 move('edge',active?Math.tanh(sliding*.58)*(1-low):0,6,.063);
 const wrap=active&&gap<.36&&(p.goaliePostTransition||abs(k.post)>.15);
 move('swivel',wrap?clamp((.36-gap)/.56)*Math.tanh(k.yaw*3.2):0,6.3,.054);
 // Latch the vector at *real* contact. The puck is often already
 // several metres away on the next tick. Never infer a rebound from
 // a long-running save action or a predictive animation.
 const rx=k.hitX,ry=k.hitY,rz=k.hitZ,w=abs(rx);
 if(k.hit&&active){
  const scramble=k.repeat>0&&k.bend>.55,blade=k.hit===2;
  k.impact=.48;
  k.open=0;k.dive=0;k.pushOff=0;k.back=0;k.reachOut=0;
  k.blade=blade||abs(k.post)>.46&&rz<.28?1:0;
  if(blade)k.reachOut=.82;
  else if(abs(k.post)>.46&&rz<.28)k.reachOut=1;
  else if(scramble&&room>.8&&abs(k.post)<.4){
   if(w>.45&&ry<.23)k.pushOff=Math.sign(rx);
   else if(ry<.11&&rz>.28)k.dive=1;
   else if(abs(k.reach)>.6||abs(k.stack)>.28)k.back=1;
   else k.open=smooth((ry-.115)/.17);
  }else if(ry>=.43&&w>.49)k.reachOut=Math.sign(rx)*smooth((w-.49)/.14);
  else if(w>.53&&ry<.43)k.open=.86;
  k.repeat=.84;
 }
 k.hit=0;
 k.repeat=active?Math.max(0,k.repeat-dt):0;
 k.impact=active?Math.max(0,k.impact-dt):0;
 const tail=smooth(k.impact/.29);
 const backing=smooth((room-.44)/.41);
 const stretch=active&&incoming&&height>.42?smooth((abs(across)-.47)/.3)*Math.sign(across)*urgency:0;
 const blade=k.blade;
 const push=active&&incoming&&height<=.42?smooth((abs(across)-.37)/.33)*Math.sign(across)*urgency:0;
 const foot=abs(k.reach)>abs(push)?k.reach:push;
 const sideways=k.pushOff*tail;
 const tumble=k.back*tail;
 const dive=k.dive*tail;
 const rescue=tail*k.reachOut;
 move('kick',active?foot*low*(1-abs(k.post))*(1-abs(sideways)):0,6.3,.045);
 move('fan',Math.max(k.open*tail,.72*abs(k.kick),.42*abs(sideways)),5.9,.05);
 move('fly',stretch||(!blade?rescue:0),6.1,.058);
 move('paddle',blade?abs(rescue):0,6.2,.047);
 move('sprawl',dive,4.35,.052);
 move('stack',sideways*backing,4.45,.052);
 move('roll',tumble*backing,3.98,.061);
 const recovering=Math.max(abs(k.stack),k.roll,k.sprawl);
 move('brace',recovering,4,.075);
 // Keep the hips down during a recovery. A new catch cancels the
 // impulse but never snaps the spine or extends a physics collider.
 k.hinge=smooth((k.bend-.22)/.57);
}
