import {RINK} from './rink.js';

// Runner coordinates are settled after body and board contacts. Compare
// the rearmost projected blade with the plane at the instant of entry.
export function entryRunner(p,dir,fraction=1,previous){
  const feet=p.edge34?.weight47?.feet;
  const fallback={id:p.id,number:p.number,x:p.x-dir*.35,z:p.z,estimated:true};
  if(feet?.length!==2)return fallback;
  let last;
  for(let k=0;k<2;k++){
    const f=feet[k],a=previous?.[k];
    if(!Number.isFinite(f.X)||!Number.isFinite(f.Z)||Math.hypot(f.X-p.x,f.Z-p.z)>1.5)return fallback;
    const axis=(p.heading||0)+(f.yaw||0);
    const reach=.14*Math.abs(Math.cos(axis));
    let x=f.X-dir*reach,z=f.Z;
    if(a&&Math.hypot(a.X-f.X,a.Z-f.Z)<1){
      x+=(a.X-f.X)*(1-fraction);
      z+=(a.Z-f.Z)*(1-fraction);
    }
    if(!last||x*dir<last.x*dir)last={id:p.id,number:p.number,x,z,estimated:false};
  }
  return last;
}
export function offsideAtEntry(s,team,previousX,previousZ,previousFeet){
  const dir=s.attack[team],line=dir*RINK.blueLineX,puck=s.puck;
  if(previousX*dir>RINK.blueLineX||puck.x*dir<=RINK.blueLineX)return null;
  const t=(line-previousX)/(puck.x-previousX);
  let runner=null;
  for(const p of s.players){
    if(p.team!==team||p.goalie||p.id===puck.owner||p.irVault)continue;
    const edge=entryRunner(p,dir,t,previousFeet?.get(p));
    if((edge.x-line)*dir>0&&(!runner||edge.x*dir>runner.x*dir))runner=edge;
  }
  if(!runner)return null;
  const z=Number.isFinite(previousZ)?previousZ+t*(puck.z-previousZ):puck.z;
  return {team,dir,runner,line,x:line,z,y:puck.y,margin:(runner.x-line)*dir};
}
