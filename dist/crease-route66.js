import {RINK} from './rink.js';

const clamp01=x=>Math.max(0,Math.min(x,1));
const ease=x=>{const t=clamp01(x);return t*t*(3-2*t)};

// Choose a route for the skater's body. A loose puck can stay within stick
// reach on the inside of a turn. Only the normal skate controller supplies
// acceleration, drag and turn rate. The goalie and puck are never moved.
export class CreaseRoutes {
 constructor(){this.plans=new WeakMap()}
 steer(s,p,mx,mz,sprint,now){
  if(Math.abs(p.x)<RINK.goalLineX-6||Math.abs(p.z)>6||s.shootout||p.goalie||
     p.lineChangeId||(!s.cpuMatch&&s.controlledId===p.id))return null;
  const dir=Math.sign(p.x);
  const g=s.players.find(q=>q.goalie&&s.attack[q.team]===-dir);
  if(!g||g.id===s.delayedPenalty?.leavingId||g.id===s.puck.owner||
     dir*g.x<RINK.goalLineX-3||dir*p.x>RINK.goalLineX+.03)return null;
  const dx=p.x-g.x,dz=p.z-g.z,d2=dx*dx+dz*dz;
  if(d2>22||d2<.00001)return null;
  const d=Math.sqrt(d2),nx=dx/d,nz=dz/d;
  const speed=sprint?8.7:6.6;
  const age=now-p.skillLastOwnShotAt;
  const shooter=age>=0&&age<.68;
  const carrying=p.id===s.puck.owner;
  // A line through the mesh can look clear in a velocity forecast.
  // Protect the exit in front of our goalie while the puck is up ice.
  // Give the low defender priority when chasing a loose puck at the post.
  const depth=RINK.goalLineX-dir*p.x,guardDepth=RINK.goalLineX-dir*g.x;
  if(p.team===g.team&&!carrying&&depth>0&&depth<4.2&&guardDepth<2.4&&
     Math.abs(p.z)<3.15&&RINK.goalLineX-dir*s.puck.x>2.6){
   const lane=depth-.36*(.75*p.vx+.25*mx*speed)*dir;
   const across=p.z+.36*(.75*p.vz+.25*mz*speed);
   if(lane<guardDepth+.84&&Math.abs(across)<1.74&&
      (depth<=1.95||mx*dir>.08||p.vx*dir>1)){
    const x=-.81*dir,z=.52*(Math.sign(dz)||Math.sign(p.z)||1);
    return {x,z,faceX:x,faceZ:z};
   }
  }
  if(carrying&&!shooter&&p.team!==g.team&&d>1.8)return null;
  const ux=p.vx-g.vx,uz=p.vz-g.vz;
  const closing=-(ux*nx+uz*nz),along=uz*nx-ux*nz;
  const prior=this.plans.get(p);
  const active=prior?.goalie===g&&prior.until>now;
  const futureX=ux+.19*(mx*speed-p.vx),futureZ=uz+.19*(mz*speed-p.vz);
  const approach=-nx*futureX-nz*futureZ;
  const t=Math.max(0,Math.min(.46,d*approach/(futureX*futureX+futureZ*futureZ+.01)));
  const miss=Math.hypot(dx+futureX*t,dz+futureZ*t);
  // Don't interrupt a clean crossing cut or a second shot on the
  // rebound just because the next waypoint is behind the netminder.
  const coast=clamp01(d*closing/((ux*ux+uz*uz+.01)*.46))*.46;
  const glide=Math.hypot(dx+ux*coast,dz+uz*coast);
  const radius=shooter?1.48:1.19;
  if(!active&&shooter&&glide>1.16&&miss>1.0)return null;
  const risk=ease((radius-miss)/.47);
  if(!active&&(!risk||approach<.1))return null;
  const weight=Math.max(risk,active?ease((prior.until-now)/.13):0);
  // A hard turn has to be chosen before the paths cross. Follow the
  // existing lateral momentum; when head-on, read the rebound side.
  let side=active?prior.side:Math.sign(along);
  if(!active&&Math.abs(along)<.8){
   const lane=(s.puck.z-g.z)*nx-(s.puck.x-g.x)*nz;
   side=Math.sign(lane)||((p.index&1)?1:-1);
  }
  if(risk>.55&&approach>0){
   const route=prior||{};route.goalie=g;route.side=side;route.until=now+.16;
   this.plans.set(p,route);
  }
  const brake=clamp01((1.46-d+.26*closing)/.85);
  const outward=.05+.47*brake,skate=.83-.22*brake;
  const x=nx*outward-nz*side*skate;
  const z=nz*outward+nx*side*skate;
  // Edge travel and the upper body's target can differ. Keep watching
  // a rebound across the turn, especially while loading the second shot.
  const look=shooter?(carrying?0:.32):1;
  const sx=(x-mx)*weight,sz=(z-mz)*weight;
  return {x:mx+sx,z:mz+sz,faceX:mx+sx*look,faceZ:mz+sz*look};
 }
}
