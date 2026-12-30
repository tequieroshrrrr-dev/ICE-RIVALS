import * as T from './vendor/three.module.js';
import {gripSeat74} from './grip-seat74.js';

const V=()=>new T.Vector3(),clamp=T.MathUtils.clamp;
const origin=V(),line=V(),top=V(),end=V(),near=V(),far=V(),axis=V(),toward=V(),shift=V(),v=V();
const torso=new T.Matrix4(),pivot=new T.Matrix4(),rotation=new T.Quaternion();
// World metres along the shaft, measured down from the fixed upper palm.
export const GRIP_SPAN=.51;

// Distance down the shaft that can be reached without stretching an arm.
function reachable(hand,shoulder,distance,radius){
 const delta=v.subVectors(shoulder,hand),projection=delta.dot(line);
 const travel=projection-Math.sqrt(Math.max(0,radius*radius-delta.lengthSq()+projection*projection));
 return distance-Math.max(0,Math.min(travel,projection,distance-.355));
}

// Work from the recorded grip, after the heel, neck and shoulder correction.
// The upper hand and blade retain their captured transforms. A small rotation
// about the upper shoulder lets the shooting shoulder follow the reach.
export function widenGrip57(actor,p){
 const {bones,reference,spineFit,profile}=actor;
 actor.span57=0;
 if(!reference||!spineFit||profile.stick_profile.goal)return;
 const sign=profile.hand==='R'?1:-1;
 const m=bones[10].matrix;
 origin.set(sign*.198981,1.033184,.413663);
 line.set(sign*.68968693,.71767463,-.09630714).normalize();
 top.copy(origin).applyMatrix4(bones[8].matrix);
 end.copy(origin).addScaledVector(line,-.4467).applyMatrix4(bones[9].matrix);
 origin.applyMatrix4(m);line.transformDirection(m);
 const grip=gripSeat74(actor,top.sub(origin).dot(line));
 top.copy(origin).addScaledVector(line,grip);
 torso.multiplyMatrices(bones[2].matrix,reference[2]);
 near.set(sign*.203,sign*.008,.003).add(spineFit.acromion).applyMatrix4(torso);
 far.set(-sign*.203,-sign*.008,.003).add(spineFit.acromion).applyMatrix4(torso);
 const recorded=clamp(v.subVectors(top,end).dot(line),.355,.455);
 end.copy(top).addScaledVector(line,-recorded);
 const base=reachable(end,far,recorded,.675);
 // Keep the short grip through the low sweep. Open it as the skater
 // recovers. At full extension a shaft parallel to the forearm leaves
 // no room to move down it without turning the palm over.
 const draw=p.drawGrip56;
 const recovering=draw?Math.max(draw.stanceWeight||0,draw.bladeWeight||0,actor.drawGrip56||0):0;
 const straight=v.subVectors(far,top).addScaledVector(line,base).normalize().dot(line);
 // The IR40 skaters have independent width, height and depth scales.
 // Convert the world-space span along this specific shaft direction.
 const metresPerUnit=v.copy(line).multiply(actor.mesh.scale).length();
 const target=GRIP_SPAN/metresPerUnit;
 const extra=(target-base)*(1-recovering)**3*(1-T.MathUtils.smoothstep(straight,.86,.98));
 actor.basicSpan57=base;
 if(extra<=0)return;
 const desired=base+extra;
 end.copy(top).addScaledVector(line,-desired);
 toward.subVectors(end,far);
 const distance=toward.length(),excess=distance-.657;
 if(excess>0){
  toward.normalize();
  v.subVectors(far,near);
  axis.crossVectors(v,toward);
  const lever=axis.length();
  const angle=Math.min(.235,excess*lever/(lever*lever+.0016));
  rotation.setFromAxisAngle(axis.normalize(),angle);
  far.copy(v.applyQuaternion(rotation)).add(near);
  shift.subVectors(end,far);
  const need=shift.length()-.664;
  shift.setLength(Math.max(0,Math.min(.058,need)));
  const topRoom=.675-near.distanceTo(top);
  shift.clampLength(0,Math.max(0,topRoom));
  v.copy(spineFit.inChest).applyMatrix4(bones[2].matrix);
  const along=clamp(v.sub(top).dot(line),-1.42,.066);
  v.addScaledVector(line,-along);
  // Reduce the tilt when the shaft is already near the collar.
  const blend=T.MathUtils.smoothstep(v.length(),.22,.35);
  rotation.setFromAxisAngle(axis,angle*blend);
  shift.multiplyScalar(blend);
  far.sub(near).applyAxisAngle(axis,-angle).applyQuaternion(rotation).add(near).add(shift);
  v.copy(near).applyQuaternion(rotation).negate().add(near).add(shift);
  pivot.makeRotationFromQuaternion(rotation).setPosition(v);
  bones[2].matrix.premultiply(pivot);bones[2].matrixWorldNeedsUpdate=true;
 }
 // During a full reach the available range can be smaller than the request.
 // Let the lower hand slide back in that case, never past its original spot.
 actor.span57=Math.max(base,reachable(end,far,desired,.675));
}

