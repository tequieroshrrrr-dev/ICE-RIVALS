// Three real members of the scoring shift converge, stop and embrace.
// Coordinates are in world metres. Compute the route only on the goal tick.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=v=>{const t=clamp(v);return t*t*(3-2*t);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const STAGE=.96,TOGETHER=.38,CLOSE=.48,HOLD=.86,PART=.5;

function slot(p,angle,x,z){
  const dx=Math.cos(angle),dz=Math.sin(angle);
  const tx=x+dx*STAGE,tz=z+dz*STAGE;
  return {id:p.id,x:p.x,z:p.z,tx,tz,dx,dz,heading:angle+Math.PI};
}

// Score routes by their distance to the frozen opposition and by the
// separation of the three paths. No new random draws at a stoppage.
function cost(slots,obstacles,best){
  let score=0;
  for(const a of slots){
    const x=a.tx-a.x,z=a.tz-a.z;
    score+=x*x+z*z;
    if(score>=best)return score;
    for(const b of obstacles){
      const t=clamp(((b.x-a.x)*x+(b.z-a.z)*z)/(x*x+z*z||1));
      const d=Math.hypot(a.x-b.x+x*t,a.z-b.z+z*t);
      if(d<1.06)score+=1100*(1.06-d)**2;
    }
  }
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
    const a=slots[i],b=slots[j],x=a.x-b.x,z=a.z-b.z;
    const vx=a.tx-b.tx-x,vz=a.tz-b.tz-z;
    const t=clamp(-(vx*x+vz*z)/(vx*vx+vz*vz||1));
    const d=Math.hypot(x+vx*t,z+vz*t);
    if(d<1.14)score+=1200*(1.14-d)**2;
  }
  return score;
}

export function planHug74(s,unit,entryX){
  if(unit.length<3)return null;
  const [a,...others]=unit;
  const obstacles=s.players.filter(p=>p.team!==a.team||p.goalie);
  others.sort((p,q)=>distance(a,p)-distance(a,q));
  let route=null,best=Infinity;
  for(let i=0;i<others.length-1;i++)for(let j=i+1;j<others.length;j++){
    const b=others[i],c=others[j];
    const x0=.68*a.x+.16*(b.x+c.x),z0=.68*a.z+.16*(b.z+c.z);
    // A compact triangle in clear ice keeps the huddle away from the
    // boards, posts and opponents, including after a rebound from the slot.
    for(const [ox,oz] of [[0,0],[0,-1.25],[0,1.25],[1.3,0],[-1.3,0]]){
      const x=clamp(x0+ox,-22.5,22.5),z=clamp(z0+oz,-10,10);
      if(obstacles.some(p=>Math.hypot(p.x-x,p.z-z)<1.75))continue;
      for(let t=0;t<12;t++)for(const sign of [1,-1]){
        const angle=t*Math.PI/6,diff=sign*Math.PI*2/3;
        const slots=[slot(a,angle,x,z),slot(b,angle+diff,x,z),slot(c,angle-diff,x,z)];
        const score=cost(slots,obstacles,best);
        if(score>=best)continue;
        const duration=Math.max(1.62,...slots.map(q=>Math.hypot(q.tx-q.x,q.tz-q.z)*1.5/7.8));
        if(duration>3.4)continue;
        best=score;route={x,z,slots,duration,finish:duration+CLOSE+HOLD+PART};
      }
    }
  }
  if(route){
    // Release the nearest player first, so the three paths do not cross
    // when the group opens towards the bench.
    const order=route.slots.slice().sort((a,b)=>
      Math.hypot(a.tx-entryX,a.tz+11)-Math.hypot(b.tx-entryX,b.tz+11));
    order.forEach((q,i)=>{q.delay=i*.36;});
    // In a three-person triangle the scorer has a teammate on each side.
    // The other two turn towards the scorer instead of staring past him.
    const scorer=route.slots[0];
    for(const q of route.slots){
      const toScorer=Math.atan2(scorer.tz-q.tz,scorer.tx-q.tx);
      q.lookSide=q===scorer ? 0 : Math.sign(wrap(toScorer-q.heading));
    }
  }
  return route;
}

export function moveHug74(c,part,p,dt){
  const h=c.hug;
  if(!h||c.elapsed>=h.finish+.72+dt)return null;
  const q=h.slots.find(r=>r.id===p.id);
  if(!q||c.elapsed>=h.finish+q.delay+dt)return null;
  const t=c.elapsed-h.duration;
  const u=ease(c.elapsed/h.duration);
  const squeeze=ease(t/CLOSE)*(1-ease((t-CLOSE-HOLD)/PART));
  // Residual glide through the squeeze, shared by the three pairs of
  // skates. Their contact frame stays rigid instead of sliding on sleeves.
  const roll=.09*Math.sin(Math.PI*clamp((t-CLOSE)/HOLD))**2;
  const s=Math.sin(roll),co=Math.cos(roll),r=STAGE-TOGETHER;
  const x=q.x+(q.tx-q.x)*u-q.dx*r*squeeze+TOGETHER*((co-1)*q.dx-s*q.dz)+.36*roll;
  const z=q.z+(q.tz-q.z)*u-q.dz*r*squeeze+TOGETHER*((co-1)*q.dz+s*q.dx);
  const vx=(x-p.x)/dt,vz=(z-p.z)/dt;
  p.x=x;p.z=z;p.vx=vx;p.vz=vz;
  const speed=Math.hypot(vx,vz);
  const turn=ease((t+.88)/.66);
  const bearing=speed>.2?Math.atan2(vz,vx):p.heading;
  const target=bearing+turn*wrap(q.heading+roll-bearing);
  p.heading+=clamp(wrap(target-p.heading),-4.0*dt,4.0*dt);
  p.action=speed>.24?'skate':'idle';p.skateDrive=clamp(speed/7)*.65;p.skateBrake=.19*ease((t+.42)/.36)*(1-ease(t/.17));
  // The free hand rises while there is space, then settles on the adjacent
  // shoulder. Reverse the sequence on separation before rejoining the line.
  const open=ease((t+.36)/.44)*(1-ease((t-CLOSE-HOLD-.12)/.37));
  part.avoid=null;
  const hold=clamp((t-CLOSE)/HOLD);
  const nod=Math.sin(Math.PI*clamp((hold-.15-q.delay*.26)/.4))**2;
  const look=q.lookSide||1-2*ease((hold-.23)/.44);
  const pat=Math.sin(Math.PI*clamp((hold-.27-q.delay*.28)/.29))**2;
  return {open,squeeze,release:ease((t-CLOSE-HOLD)/PART),hold,nod,look,pat};
}

