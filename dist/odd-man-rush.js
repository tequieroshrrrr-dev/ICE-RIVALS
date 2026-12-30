// Tactical heuristic, not an xG or a probability of a real-world goal.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function clearance(a,b,p){
 const dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz;
 if(length2<1e-6)return 0;
 const t=((p.x-a.x)*dx+(p.z-a.z)*dz)/length2;
 if(t<.04||t>.96)return Infinity;
 return Math.hypot(p.x-(a.x+t*dx),p.z-(a.z+t*dz));
}
export function openShotSide(shooter,goalie,goalX){
 if(!goalie)return 0;
 const dx=goalX-shooter.x;if(Math.abs(dx)<1e-6)return 0;
 const t=Math.max(0,Math.min(1,(goalie.x-shooter.x)/dx));
 const projected=side=>shooter.z+(side*.70-shooter.z)*t;
 const left=Math.abs(projected(-1)-goalie.z),right=Math.abs(projected(1)-goalie.z);
 return Math.abs(left-right)<.06?0:right>left?1:-1;
}
export function hasOddManRush(carrier,players,attack,goalLineX){
 if(!carrier||carrier.goalie)return false;
 const dir=attack[carrier.team],goalX=dir*goalLineX,depth=p=>(goalX-p.x)*dir;
 const cd=depth(carrier);if(cd<3||cd>17)return false;
 const active=p=>!p.goalie&&(p.stun||0)<.2&&!p.lineChangeId;
 const a=players.filter(p=>active(p)&&p.team===carrier.team&&depth(p)>1&&depth(p)<19&&dist(p,carrier)<14).length;
 const d=players.filter(p=>active(p)&&p.team!==carrier.team&&depth(p)>-1&&depth(p)<19&&dist(p,carrier)<11).length;
 return a>=2&&d<=2&&a>d;
}
export function findOddManPass({carrier,players,attack,goalLineX}){
 if(!carrier||carrier.goalie)return null;
 const dir=attack[carrier.team],goalX=dir*goalLineX,depth=p=>(goalX-p.x)*dir;
 const cd=depth(carrier);if(cd<3||cd>17)return null;
 const active=p=>!p.goalie&&(p.stun||0)<.2&&!p.lineChangeId;
 const attackers=players.filter(p=>active(p)&&p.team===carrier.team&&depth(p)>1&&depth(p)<19&&dist(p,carrier)<14);
 const defenders=players.filter(p=>active(p)&&p.team!==carrier.team&&depth(p)>-1&&depth(p)<19&&dist(p,carrier)<11);
 if(attackers.length<2||defenders.length>2||attackers.length<=defenders.length)return null;
 const goalie=players.find(p=>p.goalie&&p.team!==carrier.team);
 if(!goalie)return null;
 const goalieDepth=Math.abs(goalX-goalie.x);
 const shooterLine=carrier.z*goalieDepth/Math.max(1,cd);
 const candidates=attackers.filter(p=>p.id!==carrier.id).map(target=>{
   const d=dist(target,carrier),td=depth(target);
   if(d<2.5||d>13||td<2||td>15||Math.abs(target.z-carrier.z)<2.5)return null;
   const travel=d/Math.max(16,Math.min(24,15+d*.35));
   const projected={x:target.x+(target.vx||0)*travel*.65,z:target.z+(target.vz||0)*travel*.65};
   if(defenders.some(p=>clearance(carrier,projected,p)<1.1))return null;
   const targetLine=projected.z*goalieDepth/Math.max(1,(goalX-projected.x)*dir);
   const change=Math.abs(targetLine-shooterLine),openGain=Math.abs(goalie.z-targetLine)-Math.abs(goalie.z-shooterLine);
   if(change<.25||openGain<.08)return null;
   return {targetId:target.id,score:change+openGain-Math.abs(td-cd)*.025};
 }).filter(Boolean).sort((a,b)=>b.score-a.score);
 return candidates[0]||null;
}

// Find a useful open lane in a settled attack, without treating every pass as safe.
export function findPositionalPass({carrier,players,attack,goalLineX}){
 if(!carrier||carrier.goalie)return null;
 const dir=attack[carrier.team];if(!dir)return null;
 const goalX=dir*goalLineX,depth=p=>(goalX-p.x)*dir,cd=depth(carrier);
 if(cd<8||cd>20)return null;
 const active=p=>!p.goalie&&(p.stun||0)<.2&&!p.lineChangeId;
 const attackers=players.filter(p=>active(p)&&p.team===carrier.team&&depth(p)>1&&depth(p)<22);
 const defenders=players.filter(p=>active(p)&&p.team!==carrier.team&&depth(p)>-1&&depth(p)<22);
 if(attackers.length<4||defenders.length<3)return null;
 const nearest=p=>defenders.reduce((n,d)=>Math.min(n,dist(p,d)),15);
 const carrierSpace=nearest(carrier);
 const candidates=attackers.filter(p=>p.id!==carrier.id).map(target=>{
  const d=dist(target,carrier),td=depth(target),space=nearest(target);
  if(d<3||d>13||td<3||td>19||space<1.8)return null;
  const travel=d/Math.max(16,Math.min(24,15+d*.35));
  const projected={x:target.x+(target.vx||0)*travel*.65,z:target.z+(target.vz||0)*travel*.65};
  if(defenders.some(q=>clearance(carrier,projected,q)<.9))return null;
  const progress=cd-td,lateral=Math.abs(target.z-carrier.z);
  if(progress<1&&!(lateral>3&&space>carrierSpace+.5))return null;
  return {targetId:target.id,score:Math.min(progress,6)*.5+Math.min(space,6)*.35+Math.min(lateral,7)*.12};
 }).filter(Boolean).sort((a,b)=>b.score-a.score);
 return candidates[0]||null;
}
