import {RINK} from './rink.js';

// Read a moving attack in coordinates relative to the team. A stationary
// screen, a skater changing lines or a trailing point man is not a rush lane.
export function readRush(s,carrier,now){
 if(!carrier||carrier.goalie||s.shootout)return null;
 const dir=s.attack[carrier.team],x=carrier.x*dir;
 if(x<4.4||x>21||carrier.vx*dir<3.1)return null;
 let wing=null,best=Infinity,count=0,pressure=null,nearest=Infinity;
 for(const q of s.players){
  if(q===carrier||q.goalie||q.stun>.15||q.benchVaultUntil>now)continue;
  const dx=(q.x-carrier.x)*dir,dz=q.z-carrier.z;
  if(q.team===carrier.team){
   if(q.lineChangeId||q.shiftEntryUntil>now||q.vx*dir<2.8||
      dx< -2.9||dx>2.7||Math.abs(dz)<1.6||Math.abs(dz)>10)continue;
   const cost=Math.abs(dx)+.3*Math.abs(Math.abs(dz)-6)+(q.z*carrier.z>0?2:0);
   if(cost<best){best=cost;wing=q}
  }else if(dx> -2.25){
   if(++count>3)return null;
   const d=Math.hypot(dx,dz);
   if(dx>.2&&d<nearest&&Math.abs(dz)<3.9){pressure=q;nearest=d}
  }
 }
 if(!wing)return null;
 const side=Math.sign(wing.z-carrier.z);
 const lane=side*(x<13?4.7:Math.max(2.7,4.7-(x-13)*.23));
 const cut=pressure&&nearest<8.5&&x<16.5;
 const outside=cut?(Math.abs(carrier.z-pressure.z)>.45?Math.sign(carrier.z-pressure.z):-side):0;
 return {wing,x,dir,lane,count,pressure,nearest,outside};
}

// Both the tax on a cross-ice pass (time in flight) and the close defender's
// momentum matter. The regular pass code still aims and releases the puck.
export function rushFeed(s,p,rush){
 if(!rush||rush.x<9.5||rush.x>20.3||rush.count>1||p.possessionTime<.2)return false;
 const {wing,dir,pressure,nearest}=rush;
 const dx=wing.x-p.x,dz=wing.z-p.z,span=Math.hypot(dx,dz);
 if(wing.x*dir<9.4||dx*dir< -2.25||Math.abs(dz)<3.6||span>10.7)return false;
 if(rush.count===1&&(!pressure||nearest>5.2||nearest<2.25))return false;
 if(!rush.count){
  const keeper=s.players.find(q=>q.goalie&&q.team!==p.team);
  if(!keeper||rush.x<15.2||Math.abs(wing.z-keeper.z)<2.4)return false;
 }
 const flight=span/18;
 const tx=dx+wing.vx*flight,tz=dz+wing.vz*flight;
 for(const q of s.players){
  if(q.team===p.team||q.goalie||q.stun>.15)continue;
  const ax=q.x+q.vx*.1-p.x,az=q.z+q.vz*.1-p.z;
  const bx=tx-q.vx*flight,bz=tz-q.vz*flight;
  const t=Math.max(0,Math.min(1,(ax*bx+az*bz)/(bx*bx+bz*bz||1)));
  if(Math.hypot(ax-t*bx,az-t*bz)<1.48)return false;
 }
 return true;
}
