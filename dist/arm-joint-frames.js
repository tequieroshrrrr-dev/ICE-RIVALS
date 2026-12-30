import * as T from './vendor/three.module.js';
export function armHingeFrame(upper,lower,hand){
 const a=upper.getWorldPosition(new T.Vector3()),b=lower.getWorldPosition(new T.Vector3()),c=hand.getWorldPosition(new T.Vector3());
 const normal=b.clone().sub(a).cross(c.clone().sub(b)).normalize();
 return {upper:normal.clone().applyQuaternion(upper.getWorldQuaternion(new T.Quaternion()).invert()),lower:normal.clone().applyQuaternion(lower.getWorldQuaternion(new T.Quaternion()).invert())};
}
// Aiming a bone at a point leaves its twist undefined. Align the anatomical
// elbow hinge to the solved plane without changing either segment endpoint.
export function alignArmHinge(bone,child,localHinge,normal,{previous,delta,flex=Math.PI}={}){
 const axis=child.getWorldPosition(new T.Vector3()).sub(bone.getWorldPosition(new T.Vector3())).normalize(),world=bone.getWorldQuaternion(new T.Quaternion());
 const from=localHinge.clone().applyQuaternion(world);from.addScaledVector(axis,-from.dot(axis)).normalize();
 const to=normal.clone().addScaledVector(axis,-normal.dot(axis)).normalize();if(from.lengthSq()<.5||to.lengthSq()<.5)return;
 if(previous&&Number.isFinite(delta)&&delta>=0&&flex<40*Math.PI/180){
  const carried=previous.normal.clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(previous.axis,axis));carried.addScaledVector(axis,-carried.dot(axis)).normalize();
  if(carried.lengthSq()>.5){
   const twist=Math.atan2(axis.dot(carried.clone().cross(to)),T.MathUtils.clamp(carried.dot(to),-1,1)),u=T.MathUtils.clamp((flex*180/Math.PI-25)/15,0,1),weight=u*u*(3-2*u),limit=delta*4*Math.PI+weight*Math.PI;
   to.copy(carried).applyAxisAngle(axis,T.MathUtils.clamp(twist,-limit,limit));
  }
 }
 const angle=Math.atan2(axis.dot(from.clone().cross(to)),T.MathUtils.clamp(from.dot(to),-1,1));
 world.premultiply(new T.Quaternion().setFromAxisAngle(axis,angle));
 bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));bone.updateWorldMatrix(false,true);
 return {normal:to,axis};
}
export function limitCatcherWrist(part,entry,elbow,wrist,middleBase,maxAngle=65*Math.PI/180){
 if(!entry||!middleBase)return false;
 const axis=wrist.clone().sub(elbow).normalize(),world=part.getWorldQuaternion(new T.Quaternion());
 const forward=middleBase.position.clone().normalize().applyQuaternion(entry.calibration.restToGloveQ).applyQuaternion(world).normalize();
 const angle=forward.angleTo(axis);if(angle<=maxAngle)return false;
 const tangent=forward.clone().addScaledVector(axis,-forward.dot(axis));if(tangent.lengthSq()<1e-10)tangent.set(1,0,0).addScaledVector(axis,-axis.x);tangent.normalize();
 const target=axis.clone().multiplyScalar(Math.cos(maxAngle)).addScaledVector(tangent,Math.sin(maxAngle));
 world.premultiply(new T.Quaternion().setFromUnitVectors(forward,target));part.quaternion.copy(part.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));return true;
}
