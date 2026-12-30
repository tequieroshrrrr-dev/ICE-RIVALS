import {RINK} from './rink.js';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const inCorner=(x,z)=>x>RINK.goalLineX-9 && Math.abs(z)>4;
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);

// Resolve assignments once, from the same positions for both teams. The
// closest defender pressures the boards while teammates cover distinct lanes.
// Work in attack-relative coordinates to keep the plan after a change of ends.
export function cornerAssignments(s,carrier,chasers,elapsed,screen){
  if(!carrier||carrier.goalie||s.shootout)return null;
  const dir=s.attack[carrier.team],x=dir*carrier.x,side=Math.sign(carrier.z);
  if(!inCorner(x,carrier.z))return null;
  const goal=RINK.goalLineX;
  const active=p=>!p.stun&&!(p.shiftEntryUntil>elapsed)&&
    (!p.lineChangeId||s.lineChanges.some(c=>c.id===p.lineChangeId&&c.suspended));
  const opponents=chasers[carrier.team==='RUS'?'CAN':'RUS'].filter(active);
  const attackers=chasers[carrier.team].filter(p=>p!==carrier&&active(p));
  const targets=new Map();
  function assign(pool,u,v,preferD=false){
    if(!pool.length)return;
    const tx=dir*u,tz=side*v;
    const cost=p=>distance(p,tx,tz)+(preferD&&p.position!=='D'?2:0);
    let best=0;
    for(let i=1;i<pool.length;i++)if(cost(pool[i])<cost(pool[best]))best=i;
    const [p]=pool.splice(best,1);
    targets.set(p,{x:tx,z:tz});
  }
  if(opponents.length>=3){
    targets.set(opponents.shift(),{pressure:true});
    assign(opponents,goal-2.9,.8,true);
    assign(opponents,goal-5.3,-2.2,true);
    assign(opponents,goal-8.1,2.9);
    assign(opponents,goal-11.8,-3.8);
    assign(opponents,goal-11,6.5);
  }

  // A centre specifically tasked with screening keeps that job. On the
  // power play the extra attacker offers a closer outlet on the strong side.
  const screenId=screen?.enabled&&screen.team===carrier.team?screen.centerId:null;
  const forwards=attackers.filter(p=>p.position!=='D'&&p.id!==screenId);
  if(attackers.length>=2){
    if(!screenId)assign(forwards,goal-2.6,-2.15);
    assign(forwards,goal-7.6,.95);
    assign(forwards,goal-10.6,6.9);
    assign(forwards,goal-9.2,-6.3);
    const points=attackers.filter(p=>p.position==='D');
    assign(points,RINK.blueLineX+3.1,5.5);
    assign(points,RINK.blueLineX+2.1,-4.9);
  }
  return targets;
}

// Prefer a pass off the wall into the slot over a low-angle attempt. Reject
// closed lanes and moving interceptors before committing to the ordinary pass.
export function slotReceiver(carrier,players,dir){
  const x=carrier.x*dir,goal=RINK.goalLineX;
  if(!inCorner(x,carrier.z)||x>goal+.2)return null;
  const blockers=players.filter(q=>q.team!==carrier.team&&!q.goalie);
  let best=null,score=-Infinity;
  for(const p of players){
    if(p.team!==carrier.team||p===carrier||p.goalie||p.stun||p.lineChangeId)continue;
    const range=goal-dir*p.x,wide=Math.abs(p.z);
    if(range<2||range>10||wide>3.4)continue;
    const d=distance(p,carrier.x,carrier.z);
    if(d<3||d>13)continue;
    const travel=d/clamp(15+d*.35,16,24);
    const targetX=p.x+p.vx*travel*.65,targetZ=p.z+p.vz*travel*.65;
    const dx=targetX-carrier.x,dz=targetZ-carrier.z;
    if(targetX*dir>goal-1.5||Math.abs(targetZ)>4)continue;
    let room=5;
    for(const q of blockers){
      // Closest approach of the defender to the puck over its flight.
      const rx=q.x-carrier.x,rz=q.z-carrier.z;
      const vx=dx-q.vx*travel,vz=dz-q.vz*travel;
      const t=clamp((rx*vx+rz*vz)/(vx*vx+vz*vz||1),0,1);
      room=Math.min(room,Math.hypot(rx-vx*t,rz-vz*t));
    }
    if(room<1.12)continue;
    const value=Math.min(room,3)-.23*wide-.09*Math.abs(range-5)-.035*d;
    if(value>score){score=value;best=p;}
  }
  return best;
}
