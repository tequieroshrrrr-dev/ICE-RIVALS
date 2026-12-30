// Choose a release lane for a second forehand attempt near a pad.
// Backhands have a different follow-through and keep the original gesture.
// These functions never edit positions, heading, shot target or shot speed.
const limit=(u,lo,hi)=>Math.max(lo,Math.min(hi,u));
export function planReboundPocket(s,p,blade40,goalLineX=26){
 const load=p.load33;
 if(s.shootout||p.goalie||p.action!=='shoot'||p.shotVariant==='backhand'||
    !p.motion47||p.actionReleased||!load?.owned57||s.puck.owner!==p.id||
    !Number.isFinite(p.actionAimHeading)||!(p.actionContact>0))return false;
 const goalie=s.players.find(q=>q.goalie&&q.team!==p.team);
 if(!goalie||goalie.id===s.delayedPenalty?.leavingId||Math.hypot(p.x-goalie.x,p.z-goalie.z)>2.35)return false;
 const t=p.actionContact,[side,front]=load.end;
 const diff=p.actionAimHeading-p.heading;
 const facing=p.heading+limit(Math.atan2(Math.sin(diff),Math.cos(diff)),-6.5*t,6.5*t);
 const px=p.x-goalie.x+.82*t*(p.vx-goalie.vx),pz=p.z-goalie.z+.82*t*(p.vz-goalie.vz);
 const ax=s.puck.x-goalie.x,az=s.puck.z-goalie.z;
 const dir=s.attack[p.team],gx=goalie.x+.82*t*goalie.vx,gz=goalie.z+.82*t*goalie.vz;
 let best=-Infinity,delta=0;
 // Rotate in physical metres. The same turn feeds the blade, gloves and puck.
 for(let k=-8;k<=8;k++){
  const y=k*.79/8,h=facing-y;
  if(k&&Math.abs(load.turn+y)>1.07)continue;
  const x=px+side*Math.sin(h)+front*Math.cos(h),z=pz+front*Math.sin(h)-side*Math.cos(h);
  if(k&&(dir*(gx+x)>goalLineX-.15||Math.abs(gz+z)>2.25))continue;
  let gap=Math.min(1.28,Math.hypot(ax+x,az+z)*.5);
  for(const u of [1,.72,.48,.26])gap=Math.min(gap,Math.hypot(px+u*(x-px),pz+u*(z-pz)));
  const score=gap-.17*Math.abs(y);
  if(score>best){best=score;delta=y}
 }
 if(!delta)return false;
 load.turnStart67=load.turn;
 load.turnStep67=delta;
 load.turn+=delta;
 load.end=blade40(p,true);
 load.turn=load.turnStart67;
 return true;
}
export function advanceReboundPocket(p){
 const l=p.load33;
 if(!l?.turnStep67||p.action!=='shoot'||p.actionReleased)return;
 const t=limit((p.actionDuration-p.actionTimer)/p.actionContact,0,1);
 l.turn=l.turnStart67+l.turnStep67*t*t*(3-2*t);
}
