import {Matrix4, Quaternion, Vector3, MathUtils} from './vendor/three.module.js';
import {blade40} from './ir-motion.js';

const {clamp,lerp}=MathUtils;
const bladeMove=new Matrix4(),swing=new Matrix4(),rotation=new Quaternion(),identity=new Quaternion();
const line=new Vector3(),bindTop=new Vector3(),bindHeel=new Vector3();
const goal=new Vector3(),heel=new Vector3(),targetHeel=new Vector3(),move=new Vector3();
const oldAxis=new Vector3(),axis=new Vector3(),u=new Vector3(),l=new Vector3();
const topShoulder=new Vector3(),lowShoulder=new Vector3(),radius=new Vector3(),tangent=new Vector3();
const hands=[8,9,10];

function read(out,p){
 return Array.isArray(p)?out.fromArray(p):out.copy(p);
}
function anchor(actor,side,out){
 const base=actor.spineFit?.acromion;
 if(base)out.copy(base);
 else out.set(actor.profile.hand==='R'?-.017:.017,1.286,.163);
 out.x+=.203*side;out.y+=.008*side;out.z+=.003;
 return out.applyMatrix4(actor.reference[2]).applyMatrix4(actor.bones[2].matrix);
}
// At a fixed distance from the heel each glove traces a sphere. Its
// intersection with the reach sphere is a circle. Keep the nearest point
// on that circle so the elbow can bend without tugging the blade.
function reach(shoulder,length,min,max){
 radius.subVectors(shoulder,targetHeel);
 const range=radius.length();
 if(range<1e-6)return;
 radius.multiplyScalar(1/range);
 const dot=axis.dot(radius);
 const d=Math.sqrt(Math.max(0,range*range+length*length-2*range*length*dot));
 if(d>=min&&d<=max)return;
 const r=clamp(d,min,max);
 const c=clamp((range*range+length*length-r*r)/(2*range*length),-1,1);
 tangent.copy(axis).addScaledVector(radius,-dot);
 if(tangent.lengthSq()<1e-10)tangent.set(0,0,1).addScaledVector(radius,-radius.z);
 tangent.normalize();
 axis.copy(radius).multiplyScalar(c).addScaledVector(tangent,Math.sqrt(1-c*c));
}

// Called once after animate40 and the draw stance, before the wrist and
// sleeve solvers. Inputs are metres in player-local, pre-heading coordinates.
// Only visual bones 8,9,10,18 move. Never write back into a replay or player.
export function settleFaceoff56(actor,p){
 const g=p.drawGrip56,w=clamp(g?.weight||0,0,1);
 const follow=clamp(g?.bladeWeight??w,0,1);
 if(!(w||follow)||!g?.blade||!g.L||!g.R||p.goalie)return;
 actor.drawGrip56=w;
 const {bones,mesh,profile}=actor,S=mesh.scale,sign=profile.hand==='R'?1:-1;
 const shaft=bones[10].matrix,blade=bones[18].matrix;
 bindTop.set(sign*.198981,1.033184,.413663);
 line.set(sign*.68968693,.71767463,-.09630714).normalize();
 bindHeel.copy(bindTop).addScaledVector(line,-1.42);
 heel.copy(bindHeel).applyMatrix4(shaft);
 oldAxis.copy(bindTop).applyMatrix4(shaft).sub(heel);
 const length=oldAxis.length();
 if(length<.5)return;
 oldAxis.multiplyScalar(1/length);
 // blade40 locates the centre of a puck tangent to the skinned edge,
 // not the heel. A small inward turn keeps opposing toes behind the dot.
 // Conjugate the yaw by the mesh scale to keep the world footprint rigid.
 const [x,z]=blade40(p,false);read(goal,g.blade);
 let extend=0,turn=-sign*.23,load=0;
 if(p.action==='poke'){
  // Keep the heel on the skater's side of the puck even on a backhand
  // check. Measure both angles in mirrored coordinates: the intended
  // turn stays continuous when the blade sweeps across the centre line.
  const age=(p.actionDuration||.32)-(p.actionTimer??0);
  load=MathUtils.smoothstep(age,0,p.actionContact||.09);
  const current=Math.atan2(sign*(heel.x*S.x-x),heel.z*S.z-z);
  const toward=Math.PI+Math.atan2(sign*goal.x,Math.max(.12,goal.z-.075));
  turn=lerp(turn,sign*(toward-current),load);
  extend=load*MathUtils.smoothstep(Math.hypot(goal.x,goal.z),.93,1.33);
 }
 const yaw=turn*w,c=Math.cos(yaw),s=Math.sin(yaw);
 const dx=(lerp(x,goal.x,follow)-c*x-s*z)/S.x,dz=(lerp(z,goal.z,follow)+s*x-c*z)/S.z;
 const lift=follow*Math.max(0,goal.y-.038)/S.y;
 bladeMove.set(c,0,s*S.z/S.x,dx,0,1,0,lift,-s*S.x/S.z,0,c,dz,0,0,0,1);
 targetHeel.copy(heel).applyMatrix4(bladeMove);
 // Both grips share one axis. Project the desired pair onto the rigid
 // shaft, allowing the hands to choke down together during the draw.
 read(u,sign>0?g.L:g.R);read(l,sign>0?g.R:g.L);
 u.y-=mesh.position.y;l.y-=mesh.position.y;
 u.divide(S);l.divide(S);
 u.sub(targetHeel);l.sub(targetHeel);
 axis.addVectors(u,l).normalize();
 if(axis.lengthSq()<.5)return;
 let minTop=1.065,minLow=0;
 if(actor.reference?.[2]){
  anchor(actor,sign,topShoulder);anchor(actor,-sign,lowShoulder);
  // A long poke can put the lower grip outside the shoulder sphere
  // even with the shaft pointed straight at the arm. Slide both palms
  // towards the knob before solving the nearest reachable direction.
  minLow=lowShoulder.distanceTo(targetHeel)-.656+.161*load*w;
  minTop=Math.max(minTop,minLow+.355,topShoulder.distanceTo(targetHeel)-.651);
 }
 const top=Math.min(length-.005,Math.max(minTop,u.dot(axis)));
 const low=lerp(clamp(Math.max(minLow,l.dot(axis)),top-.455,top-.355),top-.356,extend);
 const previous=move.copy(bindTop).applyMatrix4(bones[8].matrix).sub(heel).dot(oldAxis);
 const bottom=move.copy(bindTop).addScaledVector(line,-.4467).applyMatrix4(bones[9].matrix).sub(heel).dot(oldAxis);
 let high=lerp(previous,top,w);
 let down=clamp(lerp(bottom,low,w),high-.455,high-.355);
 rotation.setFromUnitVectors(oldAxis,axis);
 if(w<1)rotation.slerp(identity,1-w);
 axis.copy(oldAxis).applyQuaternion(rotation);
 if(actor.reference?.[2]){
  // After losing the draw, prepare the upper hand in front of the
  // chest. Use the skating clip as the other endpoint, so a seek or a
  // lower render rate never needs a stored previous-frame position.
  const guard=(p.drawWon===false&&!p.faceoffReady)?MathUtils.smoothstep(1-(g.stanceWeight??w),0,.46):0;
  if(guard>0){
   const side=MathUtils.smoothstep(sign*goal.x,-1.1,.97)*Math.sqrt(load);
   // Save reach for the lower hand until the shaft crosses the chest.
   const front=.5*(topShoulder.z+lowShoulder.z)+.356+.08*side;
   const target=u.set(topShoulder.x+sign*(.086-.24*side),topShoulder.y-.046,front);
   const raised=Math.sqrt(Math.max(w,follow));
   target.lerp(l.copy(bindTop).applyMatrix4(bones[8].matrix),1-raised);
   move.copy(targetHeel).addScaledVector(axis,high).lerp(target,guard).sub(targetHeel);
   axis.copy(move).normalize();
   const gap=lerp(high-down,.368,guard*raised);
   // Move the lower palm along this line before correcting its angle.
   // This avoids snapping sideways when the arm is almost straight.
   radius.subVectors(lowShoulder,targetHeel);
   const along=radius.dot(axis);
   const reserve=along-Math.sqrt(Math.max(.01,.648**2-radius.lengthSq()+along*along));
   high=Math.min(length-.005,Math.max(move.length(),minLow+gap,reserve+gap,length-.014-.345*raised));
   down=high-gap;
  }
  // Leave room for the cuff between the glove and the shoulder pad.
  const front=topShoulder.z+.235;
  const z=clamp((front-targetHeel.z)/high,-.98,.98);
  if(axis.z<z){
   const dz=lerp(axis.z,z,w),r=Math.sqrt((1-dz*dz)/Math.max(1e-10,1-axis.z*axis.z));
   axis.set(axis.x*r,axis.y*r,dz).normalize();
  }
  // Apply the reach bounds after blending. At pickup the blade may
  // already follow possession while the arms return to the skating grip.
  for(let j=0;j<3;j++){
   reach(topShoulder,high,.218+.04*w,.675-.022*w);
   reach(lowShoulder,down,.22+.06*w,.675-.017*w);
  }
 }
 rotation.setFromUnitVectors(oldAxis,axis);
 swing.makeRotationFromQuaternion(rotation);
 swing.setPosition(move.copy(heel).applyQuaternion(rotation).negate().add(targetHeel));
 axis.copy(oldAxis).applyQuaternion(rotation);
 blade.premultiply(bladeMove);
 bones[18].matrixWorldNeedsUpdate=true;
 for(const n of hands){
  const m=bones[n].matrix.premultiply(swing);
  if(n!==10){
   move.copy(bindTop).addScaledVector(line,n===8?0:-.4467).applyMatrix4(m).sub(targetHeel);
   const slide=(n===8?high:down)-move.dot(axis);
   const e=m.elements;e[12]+=slide*axis.x;e[13]+=slide*axis.y;e[14]+=slide*axis.z;
  }
  bones[n].matrixWorldNeedsUpdate=true;
 }
}
