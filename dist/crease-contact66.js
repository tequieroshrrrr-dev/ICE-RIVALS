import {RINK} from './rink.js';

const CONTACT=.91, CLEAR=CONTACT+1e-10; // Don't re-trigger on coordinate rounding.
// Match the skater radius and separation skin in collidePlayerGoal. Use the
// straight side through the post even at the start of the rounded rear rail.
const FRONT=.42+1e-5, SIDE=RINK.goalHalfWidth+RINK.goalPostRadius+FRONT;

/** Resolve only existing overlaps with the keeper guarding his own crease.
 * The goalie controller owns his position and velocity. Open ice, a goalie
 * leaving for the bench and possession protection keep their normal rules. */
export function resolveCreaseContact(s,g,p){
  if(!g.goalie||p.goalie||s.puck.owner===g.id||s.delayedPenalty?.leavingId===g.id)return false;
  const dir=s.attack[g.team],depth=RINK.goalLineX+dir*g.x;
  if(depth<0||depth>2.4||Math.abs(g.z)>1.85)return false;
  const dx=p.x-g.x,dz=p.z-g.z,d=Math.hypot(dx,dz);
  if(d>=CONTACT)return false;

  const rx=p.vx-g.vx,rz=p.vz-g.vz;
  // Coincident centres have no geometric normal. Reconstruct the approach
  // side from relative travel, or separate a resting player towards open ice.
  const speed=d<1e-7?Math.hypot(rx,rz):0;
  let nx=d>=1e-7?dx/d:speed>1e-7?-rx/speed:dir;
  let nz=d>=1e-7?dz/d:speed>1e-7?-rz/speed:0;
  const impact=-(rx*nx+rz*nz);
  if(p.motion33&&p.team!==g.team&&impact>1.2){
    const yaw=p.heading??0,side=nx*Math.sin(yaw)-nz*Math.cos(yaw);
    // A square impact still needs a small visible shoulder recoil.
    p.bump33=Math.min(1,impact/7)*(Math.abs(side)<.12?(side<0?-.12:.12):side);
  }

  // A radial push alone can trap the skater between the goalie and the net.
  // Intersect the separation circle with the face the skater came from,
  // keeping a wraparound on its original side of the post.
  let front=false,wall=0;
  if(depth+dir*nx*CLEAR<FRONT&&Math.abs(g.z+nz*CLEAR)<SIDE){
    // At the rounded rail a valid rear skater can be slightly inside SIDE.
    // Classify by which side of the front plane they were already on.
    if(depth+dir*dx<.42&&Math.abs(p.z)>RINK.goalHalfWidth&&Math.abs(Math.sign(p.z)*SIDE-g.z)<CLEAR){
      wall=Math.sign(p.z);
      nz=(wall*SIDE-g.z)/CLEAR;
      nx=(Math.sign(dx)||dir)*Math.sqrt(Math.max(0,1-nz*nz));
    }else{
      front=true;
      nx=dir*(FRONT-depth)/CLEAR;
      nz=(Math.sign(dz)||Math.sign(rz)||Math.sign(g.z)||dir)*Math.sqrt(Math.max(0,1-nx*nx));
    }
  }
  p.x=g.x+nx*CLEAR;p.z=g.z+nz*CLEAR;

  // Remove only inward travel. Matching a rapidly sliding goalie's full
  // speed would launch a resting skater. Preserve the tangential component.
  const stop=Math.max(0,Math.min(-(p.vx*nx+p.vz*nz),-(rx*nx+rz*nz)));
  p.vx+=nx*stop;p.vz+=nz*stop;
  if(front&&p.vx*dir<0)p.vx=0;
  if(wall&&p.vz*wall<0)p.vz=0;
  return true;
}
