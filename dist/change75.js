import {Vector3 as V, Matrix4 as M, Quaternion as Q, MathUtils} from './vendor/three.module.js';
import {RINK} from './rink.js';
import {bladeSamples} from './board74.js';
import {BENCH_LAYOUT} from './goal-celebration-layout.js';

const {smoothstep:s,lerp}=MathUtils,rail=-RINK.halfWidth;
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const bend=(m,a,b,c,d)=>{
 const u=b.clone().sub(a).normalize(),v=d.clone().sub(c).normalize();
 const rot=new M().makeRotationFromQuaternion(new Q().setFromUnitVectors(u,v));
 m.premultiply(rot.setPosition(c.clone().sub(a.clone().applyMatrix4(rot))));
};

// The match swaps ownership of the slot once. Keep the outgoing player
// visible for the crossing only, without adding him to the simulation.
export function shiftDrawList75(players,state,renderer){
 if(!renderer.fast120||!state?.lineChanges?.length||state.phase!=='playing')return players;
 let view;
 for(const change of state.lineChanges){
  if(change.phase!=='vault'||!change.entryPosition)continue;
  const inc=players.find(p=>p.id===change.playerInId);
  const out=state.bench?.find(p=>p.id===change.playerOutId);
  if(!inc||!out||![inc,out].every(p=>renderer.irActors?.get(p.ir40)?.wrists&&renderer.skaterMeshes?.get(p.id)?.human))continue;
  const t=MathUtils.clamp(change.progress,0,1);
  const gate=BENCH_LAYOUT[change.team].x,land=change.entryPosition;
  const side=land.x>=gate?1:-1;
  function actor(p,leaving){
   // Start the outgoing transfer first to avoid synchronized landings.
   const u=leaving?Math.min(1,t/.895):Math.min(1,(1-t)/.895);
   const progress=s(u,.07,.94);
   const slot=gate+(leaving?-side:side)*.69;
   const x=lerp(land.x,slot,leaving?s(u,0,.43):s(u,0,.52));
   const toEdge=leaving?s(u,.225,.835):progress;
   const z=lerp(land.z,rail-.72,toEdge);
   const heading=leaving?p.heading+wrap(-Math.PI/2-p.heading)*s(u,.39,.96):Math.PI/2;
   // Solve the staging pose at the original point once per tick. The
   // over-rail arc is presentation-only and must not trigger a second
   // wall avoidance solve while crossing the top of the boards.
   return {...p,irVault:false,action:'idle',shift75:{x,z,heading,u,leaving}};
  }
  view??=players.slice();
  view[players.indexOf(inc)]=actor(inc,false);
  view.push(actor(out,true));
 }
 return view||players;
}

// Use the current anatomical lengths. Both rotations are rigid and the
// knee and ankle sockets are shared by the adjoining parts of the kit.
function leg(a,sign,u,weight){
 const i=sign===(a.profile.hand==='R'?1:-1)?0:1;
 const {bones}=a,hip=bones[1].matrix,thigh=bones[11+i].matrix,shin=bones[13+i].matrix,boot=bones[15+i].matrix;
 const h=new V(sign*.136,.945,-.021).applyMatrix4(hip);
 const k=new V(sign*.182,.577,.104).applyMatrix4(thigh);
 const f=new V(sign*.231,.135,.047).applyMatrix4(boot);
 const upper=k.clone().sub(h),lower=f.clone().sub(k);
 const lead=Math.sin((u-.5)*Math.PI*1.45)*sign;
 const blend=(d,goal)=>{
  const length=d.length();
  const q=new Q().setFromUnitVectors(d.clone().normalize(),goal.normalize());
  return d.applyQuaternion(new Q().slerp(q,weight)).setLength(length);
 };
 const knee=h.clone().add(blend(upper,new V(sign*.32,.51+lead*.16,1)));
 const ankle=knee.clone().add(blend(lower,new V(sign*.17,-.82,-.84+lead*.21)));
 bend(thigh,h,k,h,knee);bend(shin,k,f,knee,ankle);
 boot.elements[12]+=ankle.x-f.x;boot.elements[13]+=ankle.y-f.y;boot.elements[14]+=ankle.z-f.z;
}

export function overRail75(actor,phase){
 if(!phase)return;
 const {u,leaving}=phase,b=actor.bones;
 actor.mesh.position.x=phase.x;actor.mesh.position.z=phase.z;
 const approach=actor.mesh.quaternion.clone();actor.mesh.rotation.y=Math.PI/2-phase.heading;
 const up=s(u,0,.349)*(1-s(u,.59,.986));
 // The two edges clear the cap in sequence. Stretching the shin or
 // rotating the whole body onto its side would distort the trousers.
 for(const side of [-1,1]){
  const f=u+.046*side*(leaving?1:-1);
  leg(actor,side,u,s(f,.04,.317)*(1-s(f,.64,.945)));
 }
 actor.mesh.position.y+=up*(.665+.085*Math.sin(Math.PI*u));
 // Bring the stick across the chest before the hands cross the cap.
 // Gloves, sleeve guides and elbows are fitted to this matrix afterwards.
 const w=s(u,0,leaving?.25:.31);
 if(w>0){
  const m=b[10].matrix,hand=actor.profile.hand==='R'?1:-1;
  const grip=new V(hand*.198981,1.033184,.413663).applyMatrix4(m);
  const dir=new V(-hand*.68968693,-.71767463,.09630714).transformDirection(m);

  const aim=new V(-hand,.075+.12*s(u,.44,.87),.36).normalize();
  if(leaving){
   // Lift along the tangent first. Turning the hands around before the
   // toe is above the rail reverses the bottom wrist on a left shot.
   const tangent=new V(dir.clone().applyQuaternion(approach).x>0?1:-1,.235,.30).applyQuaternion(approach.invert()).normalize();
   aim.copy(tangent);
  }
  const turn=new Q().slerp(new Q().setFromUnitVectors(dir,aim),w);
  const rot=new M().makeRotationFromQuaternion(turn);
  const at=grip.clone().lerp(new V(hand*.214,1.035,.505),leaving?w*.53:w);
  rot.setPosition(at.sub(grip.applyMatrix4(rot)));
  // The glove anchors, shaft and blade are four separate bones.
  // Rotate all around the upper grip, preserving the heel-to-shaft seam.
  for(const i of [8,9,10,18])b[i].matrix.premultiply(rot);
 }
 if(u<.39){
  let edge=Infinity;
  for(const j of [15,16]){
   const pts=actor.floor33?.[j];if(!pts)continue;
   const m=new M().compose(actor.mesh.position,actor.mesh.quaternion,actor.mesh.scale).multiply(b[j].matrix);
   const e=m.elements;
   for(let i=0;i<pts.length;i+=3){

    edge=Math.min(edge,e[2]*pts[i]+e[6]*pts[i+1]+e[10]*pts[i+2]+e[14]);
   }
  }
  actor.mesh.position.z+=Math.min(.085,Math.max(0,rail+.111-edge))*(1-s(u,.27,.39));
  // During the turn a low toe may lead the hands into the wall. Swing
  // the entire stick around the knob until the toe clears the ice side.
  if(leaving&&actor.floor33?.[18]){
   const {position,quaternion,scale}=actor.mesh,pts=bladeSamples(actor);
   const sign=actor.profile.hand==='R'?1:-1;
   const pivot=new V(sign*.198981,1.033184,.413663).applyMatrix4(b[10].matrix);
   const tr=new M().compose(position,quaternion,scale),g=pivot.clone().applyMatrix4(tr);
   const e=tr.multiply(b[18].matrix).elements;
   let yaw=0;
   for(let i=0;i<pts.length;i+=3){
    const x=pts[i],y=pts[i+1],z=pts[i+2];

    const wz=e[2]*x+e[6]*y+e[10]*z+e[14];
    if(wz>=rail+.126)continue;
    const dx=e[0]*x+e[4]*y+e[8]*z+e[12]-g.x,dz=wz-g.z;
    const limit=Math.acos(MathUtils.clamp((rail+.126-g.z)/Math.hypot(dx,dz),-1,1));
    const ang=Math.atan2(dx,dz);
    // Smallest correction toward the ice for the heel or toe.

    const delta=ang>0?ang-limit:ang+limit;

    if(Math.abs(delta)>Math.abs(yaw))yaw=delta;
   }
   if(yaw){
    const turn=new M().makeRotationY(-yaw*(1-s(u,.19,.355)));
    turn.setPosition(pivot.clone().sub(pivot.applyMatrix4(turn)));
    for(const i of [8,9,10,18])b[i].matrix.premultiply(turn);
   }
  }
 }
 for(const i of [8,9,10,11,12,13,14,15,16,18])b[i].matrixWorldNeedsUpdate=true;
}

