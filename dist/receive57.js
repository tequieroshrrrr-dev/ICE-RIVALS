import {blade40,enabled} from './ir-motion.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const smooth=t=>t*t*(3-2*t);


// Same working point as the render rig. u is lateral, v is forward.
// Rotation and reach are in metres before the mesh's non-uniform scaling.
function ready(p){
 return p.motion47&&!p.goalie&&!p.faceoffReady&&enabled(p)&&
        (p.action==='skate'||p.action==='idle');
}
export function pocket59(p,release=false){
 const point=blade40(p,release);
 if(release||!ready(p)||(!p.catchYaw57&&!p.catchReach57))return point;
 const [u,v]=point,yaw=p.catchYaw57||0,c=Math.cos(yaw),s=Math.sin(yaw);
 const k=1+(p.catchReach57||0)/Math.max(.1,Math.hypot(u,v));
 return [(c*u+s*v)*k,(c*v-s*u)*k];
}

// Linear prediction in the moving receiver's frame. Refine the closest
// reachable part of the ray, never steering the puck or turning the skates.
function prepare(p,q,dt){
 // Skaters have already advanced one tick, the free puck has not.
 const x=q.x-p.x,z=q.z-p.z,vx=q.vx-p.vx,vz=q.vz-p.vz;
 const c=Math.cos(p.heading),s=Math.sin(p.heading);
 const [u,v]=blade40(p,false),length=Math.hypot(u,v);
 const speed2=vx*vx+vz*vz;
 const t0=clamp(((u*s+v*c-x)*vx+(v*s-u*c-z)*vz)/(speed2||1),0,.22);
 let best=Infinity,yaw=0,reach=0;
 for(let i=-6;i<=6;i++){
  const t=clamp(t0+i*.006,0,.22);
  const lead=Math.min(dt,t);
  const dx=x+vx*t+p.vx*lead,dz=z+vz*t+p.vz*lead;
  const side=dx*s-dz*c,front=dx*c+dz*s;
  if(front<.15)continue;
  const angle=Math.atan2(side*v-front*u,front*v+side*u);
  const turn=clamp(angle,-.86,.86),r=Math.hypot(side,front);
  const extend=clamp(r-length,-.21,.14);
  const miss=Math.hypot(angle-turn,r-length-extend);
  const score=miss+.025*Math.hypot(turn,extend);
  if(score>=best)continue;
  best=score;
  const weight=smooth(clamp((.22-t)/.15,0,1))*smooth(clamp((.36-miss)/.28,0,1));
  yaw=weight*turn;reach=weight*extend;
 }
 return [yaw,reach];
}

export function receive57(state,pass,dt){
 const q=state.puck;
 for(const p of state.players){
  if(!p.motion47||p.goalie)continue;
  const r=p.reception33;
  if(state.phase!=='playing'||!ready(p)){
   p.catchYaw57=p.catchReach57=0;
   continue;
  }
  if(q.owner===p.id&&r?.capture59){
   // Absorb the arrival on the blade itself. The puck and both wrists
   // now settle on one trajectory, including after interceptions.
   r.age+=dt;
   const t=clamp(r.age/.19,0,1),w=1-smooth(t),give=4*t*(1-t)*w;
   p.catchYaw57=clamp(r.yaw*w+r.turn*give,-.86,.86);
   p.catchReach57=clamp(r.reach*w+r.slide*give,-.21,.14);
   if(t>=1)p.reception33=null;
   continue;
  }
  const approaching=!q.owner&&pass&&q.y<.085&&Math.hypot(q.x-p.x,q.z-p.z)<7;
  if(!approaching&&!p.catchYaw57&&!p.catchReach57)continue;
  const [yaw,reach]=approaching?prepare(p,q,dt):[0,0];
  const prev=p.catchYaw57||0,old=p.catchReach57||0;
  p.catchYaw57=clamp(yaw,prev-7*dt,prev+7*dt);
  p.catchReach57=clamp(reach,old-3*dt,old+3*dt);
 }
}

// Test the full substep so even a fast pass cannot skip over the pocket.
// Keep the point of contact on the actual incoming segment.
export function passHit59(p,q,oldX,oldZ,oldY){
 if(!ready(p)||p.carry57>.015||Math.min(oldY,q.y)>.045)return null;
 const c=Math.cos(p.heading),s=Math.sin(p.heading),[u,v]=pocket59(p);
 const ax=p.x+u*s+v*c-oldX,az=p.z+v*s-u*c-oldZ;
 const dx=q.x-oldX,dz=q.z-oldZ,t=clamp((ax*dx+az*dz)/(dx*dx+dz*dz||1),0,1);
 const x=oldX+dx*t,z=oldZ+dz*t,y=oldY+(q.y-oldY)*t;
 const gap=Math.hypot(ax-dx*t,az-dz*t);
 if(gap>.037||y>.045||(x-p.x)*c+(z-p.z)*s<.12)return null;
 const rx=x-p.x,rz=z-p.z,len=Math.max(.1,Math.hypot(rx,rz));
 const vx=q.vx-p.vx,vz=q.vz-p.vz;
 // Close the last few millimetres with the blade, never by teleporting the puck.
 const side=rx*s-rz*c,front=rx*c+rz*s;
 const yaw=(p.catchYaw57||0)+Math.atan2(side*v-front*u,front*v+side*u);
 const reach=(p.catchReach57||0)+len-Math.hypot(u,v);
 if(Math.abs(yaw)>.87||reach<-.22||reach>.15)return null;
 return {x,z,y,t,gap,capture59:true,yaw,reach,
  turn:clamp(.006*(rz*vx-rx*vz)/(len*len),-.095,.095),
  slide:clamp(.006*(rx*vx+rz*vz)/len,-.07,.07)};
}

// Solve a one-time lead using the same ice drag and edge glide as the game.
export function lead59(origin,blade,target,speed){
 let x=blade.x,z=blade.z;
 for(let i=0;i<5;i++){
  const flight=-Math.log1p(-Math.min(.55,.14*Math.hypot(x-origin.x,z-origin.z)/speed))/.14;
  const glide=-Math.expm1(-.18*Math.min(flight,2))/.18;
  x=blade.x+target.vx*glide;z=blade.z+target.vz*glide;
 }
 return {x,z};
}

// Rotate both wrists, shaft and taped blade about the skater, preserving
// the planted edge. Account for each mesh's non-uniform scale in the pocket.
export function catchStick57(a,p){
 const yaw=p.catchYaw57||0,reach=p.catchReach57||0;
 if((!yaw&&!reach)||p.drawGrip56||!p.motion47||p.goalie||
     (p.action!=='skate'&&p.action!=='idle'))return;
 const [u,v]=blade40(p,false),s=a.mesh.scale,c=Math.cos(yaw),k=Math.sin(yaw);
 const scale=1+reach/Math.max(.1,Math.hypot(u,v));
 const dx=(c*u+k*v)*scale/s.x-(c*u/s.x+k*v/s.z);
 const dz=(c*v-k*u)*scale/s.z-(c*v/s.z-k*u/s.x);
 for(const i of [8,9,10,18]){
  const bone=a.bones[i],e=bone.matrix.elements;
  for(let j=0;j<16;j+=4){
   const x=e[j],z=e[j+2];
   e[j]=c*x+k*z;e[j+2]=c*z-k*x;
  }
  e[12]+=dx;e[14]+=dz;
  bone.matrixWorldNeedsUpdate=true;
 }
}
