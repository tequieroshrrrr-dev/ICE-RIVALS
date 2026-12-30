import * as THREE from './vendor/three.module.js';
const V=p=>new THREE.Vector3(...p),clamp=THREE.MathUtils.clamp;

// Reference points describe a different mannequin. Register its shoulder frame,
// retain the player's real stick, and adapt the hand spacing to his arm lengths.
// Bone positions/scales are never changed to make an authored wrist reachable.
export function fitReferenceStick(reference,{shoulders,elbows,wrists,pelvis,length=1.55}){
  const center=shoulders.L.clone().add(shoulders.R).multiplyScalar(.5),sourceCenter=V(reference.arms.L.shoulder).add(V(reference.arms.R.shoulder)).multiplyScalar(.5);
  const top=V(reference.stick.top).add(center.clone().sub(sourceCenter)),sourceBottom=V(reference.stick.bottom),axis=V(reference.stick.top).sub(sourceBottom).normalize();
  if(axis.y>0){
    const vertical=clamp((top.y-Math.max(.038,sourceBottom.y))/length,-.985,.985),horizontal=Math.sqrt(1-vertical*vertical),xz=Math.hypot(axis.x,axis.z)||1;
    axis.set(axis.x/xz*horizontal,vertical,axis.z/xz*horizontal);
  }
  // A raised stick goes around the shooting-side shoulder. The short source
  // mannequin can place its lower hand behind the opposite side of this chest.
  // Steer that wind-up laterally before IK, with a continuous height/backswing
  // blend; retain shaft length, vertical angle and the two shared grip points.
  const sourceTop=V(reference.stick.top),backBlend=clamp((sourceTop.z-sourceBottom.z-.10)/.40,0,1)*clamp((sourceBottom.y-.12)/.30,0,1);
  if(backBlend>0){
    const previousHorizontal=Math.hypot(axis.x,axis.z);
    axis.y+=(Math.min(axis.y,-.60)-axis.y)*backBlend;
    const horizontal=Math.sqrt(Math.max(0,1-axis.y*axis.y));axis.x*=horizontal/previousHorizontal;axis.z*=horizontal/previousHorizontal;
    const outward=Math.sign(sourceBottom.x-sourceTop.x)||Math.sign(sourceTop.x)||1;
    const lateral=Math.abs(axis.x)+(Math.max(Math.abs(axis.x),horizontal*.80)-Math.abs(axis.x))*backBlend;
    axis.x=-outward*lateral;axis.z=Math.sign(axis.z)*Math.sqrt(Math.max(0,horizontal*horizontal-lateral*lateral));
  }
  const bottom=top.clone().addScaledVector(axis,-length),sourceSpan=(reference.stick.lowerGripFraction-reference.stick.topGripFraction)*reference.stick.length;
  let armScale=0;
  for(const side of ['L','R'])armScale+=(shoulders[side].distanceTo(elbows[side])+elbows[side].distanceTo(wrists[side]))/(reference.arms[side].upperLength+reference.arms[side].lowerLength);
  armScale*=.5;
  const topFraction=clamp(reference.stick.topGripFraction,.035,.14),lowerFraction=clamp(topFraction+sourceSpan*armScale/length,topFraction+.11,.48);
  // Keep the shaft and both padded palms on the ice-facing side of the torso.
  // This is an equipment constraint, not a change to the source player's bones.
  const across=shoulders.L.clone().sub(shoulders.R).normalize(),up=center.clone().sub(pelvis).normalize(),forward=across.clone().cross(up).normalize();
  if(forward.z<0)forward.negate();
  const groundForward=forward.clone();groundForward.y=0;groundForward.normalize();
  let forwardShift=0;
  for(let i=0;i<=20;i++){
    const point=top.clone().lerp(bottom,i/20).sub(pelvis),height=point.dot(up),lateral=point.dot(across);
    if(height<-.025||height>center.distanceTo(pelvis)+.015||Math.abs(lateral)>.27)continue;
    const front=.16*Math.sqrt(Math.max(0,1-(lateral/.27)**2))+.065;
    forwardShift=Math.max(forwardShift,(front-point.dot(forward))/Math.max(.3,groundForward.dot(forward)));
  }
  top.addScaledVector(groundForward,forwardShift);bottom.addScaledVector(groundForward,forwardShift);
  return {top:top.toArray(),bottom:bottom.toArray(),length,topGripFraction:topFraction,lowerGripFraction:lowerFraction,armScale,forwardShift,sourceBottom:reference.stick.bottom};
}
