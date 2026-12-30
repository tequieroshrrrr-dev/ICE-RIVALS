import {stickContactWorld} from './stick-contact.js';
import {playerSkill} from './skater-tactics.js';
import {RINK} from './rink.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const speed=p=>Math.hypot(p.vx,p.vz);

// Pick at most one intentional attempt per released shot, not once per frame.
// An attempt still cannot redirect a puck that misses the physical blade.
export function selectTipAttempt(shooter,puck,players,goalX,random){
 const v2=puck.vx*puck.vx+puck.vz*puck.vz;if(v2<144)return null;
 for(const p of players){
  if(p.id===shooter.id||p.team!==shooter.team||p.position!=='C'||p.goalie||p.stun>0||p.lineChangeId||p.action!=='idle')continue;
  const depth=(goalX-p.x)*Math.sign(goalX);if(depth<.7||depth>6||Math.abs(p.z)>4)continue;
  const b=stickContactWorld(p),dx=b.x-puck.x,dz=b.z-puck.z,t=(dx*puck.vx+dz*puck.vz)/v2;
  if(t<.12||t>.75||Math.hypot(dx-puck.vx*t,dz-puck.vz*t)>.13)continue;
  const height=puck.y+puck.vy*t-4.905*t*t;if(height>RINK.puckHalfHeight+.10)continue;
  if(random()<.025+.05*playerSkill(p,'agility'))return p.id;
 }
 return null;
}

function sweptCircle(from,to,cx,cz,r){
 const dx=to.x-from.x,dz=to.z-from.z,x=from.x-cx,z=from.z-cz,a=dx*dx+dz*dz,b=x*dx+z*dz,c=x*x+z*z-r*r;
 if(a<1e-12||b>=0)return null;
 const d=b*b-a*c;if(d<0)return null;
 const t=c<=0?0:(-b-Math.sqrt(d))/a;if(t<0||t>1)return null;
 let nx=from.x+dx*t-cx,nz=from.z+dz*t-cz,n=Math.hypot(nx,nz);
 if(n<1e-9){nx=-dx;nz=-dz;n=Math.hypot(nx,nz);}
 return {t,nx:nx/n,nz:nz/n};
}

// The existing skater collision code handles opposition blocks. This fills its
// gap for teammates: a modest body cylinder and a low blade contact point.
export function findAttackingDeflection({from,to,puck,players,team,shooterId,ignoreId}){
 if(!team||speed(puck)<10)return null;
 let first=null;
 for(const p of players){
  if(p.team!==team||p.goalie||p.id===shooterId||p.id===ignoreId||p.lineChangeId)continue;
  const blade=stickContactWorld(p),tip=(!p.action||p.action==='idle')?sweptCircle(from,to,blade.x,blade.z,RINK.puckRadius+.035):null;
  if(tip){const y=from.y+(to.y-from.y)*tip.t;if(y<=blade.y+.065+RINK.puckHalfHeight&&y>=RINK.puckHalfHeight-.001){const hit={...tip,kind:'stick',player:p};if(!first||hit.t<first.t)first=hit;}}
  const body=sweptCircle(from,to,p.x,p.z,.26+RINK.puckRadius);
  if(body){const y=from.y+(to.y-from.y)*body.t,height=clamp((p.heightCM||188)/100*.9,.8,1.9);if(y<=height){const hit={...body,kind:'body',player:p};if(!first||hit.t<first.t)first=hit;}}
 }
 return first;
}

// Bounded response in the player's frame; no predetermined goal or puck pull.
export function applyAttackingDeflection(puck,hit,intentional){
 const p=hit.player,vx=puck.vx-(p.vx||0),vz=puck.vz-(p.vz||0),before=Math.hypot(vx,vz),dot=vx*hit.nx+vz*hit.nz;
 if(dot>=0)return false;
 const restitution=hit.kind==='stick'?.20:.30;
 let x=(vx-(1+restitution)*dot*hit.nx)*.86,z=(vz-(1+restitution)*dot*hit.nz)*.86;
 if(intentional&&hit.kind==='stick'){
  const strength=.08+.10*playerSkill(p,'agility'),side=Math.sign((p.x-puck.x)*vz-(p.z-puck.z)*vx)||1;
  x+=-vz*strength*side;z+=vx*strength*side;
 }
 const after=Math.hypot(x,z);if(after>before&&after>0){x*=before/after;z*=before/after;}
 puck.vx=x+(p.vx||0);puck.vz=z+(p.vz||0);puck.vy*=hit.kind==='stick'?.85:.7;
 return true;
}
