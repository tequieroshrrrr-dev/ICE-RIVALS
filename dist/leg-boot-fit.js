import * as THREE from './vendor/three.module.js';

// Calibration for the rigid Lassi scan only. +Y up, +Z toe; metres.
// The scan's fitted origin was not an authored anatomical ankle joint.
export const SCANNED_BOOT_FIT=Object.freeze({
  ankleSocket:Object.freeze([0,-.012,-.024]),
  maxForwardFlex:24*Math.PI/180,
  minForwardFlex:-6*Math.PI/180,
  maxLateralFlex:14*Math.PI/180,
  description:'Ankle behind the tongue; shin rises through the boot collar. Boot geometry is unchanged.'
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
const rotation=pose=>new THREE.Quaternion().setFromEuler(new THREE.Euler(pose?.pitch||0,pose?.yaw||0,pose?.roll||0,'YXZ'));

/** Preserve the original gesture and stride; calibrate its anatomical stance. */
export function calibrateLegBootPose(pose){
  if(!pose)return pose;
  const active=smooth((pose.speed||0)/4);
  const result={...pose,hipShift:[...(pose.hipShift||[0,0,0])],feet:{}};
  result.hipHeight+=.060-.010*active;
  result.hipShift[2]-=.140;
  result.torsoLean+=.10;
  result.headCounterLean-=.096;
  for(const side of ['L','R']){
    const f=pose.feet[side];result.feet[side]={...f,position:[...f.position]};
    result.feet[side].position[2]+=.130;
  }
  result.bootFit=true;
  return result;
}

export function skateAttachmentOffset(skate,footPose){
  if(!skate.userData.fittedAsset)return new THREE.Vector3(0,.02,0);
  return new THREE.Vector3(...SCANNED_BOOT_FIT.ankleSocket).applyQuaternion(rotation(footPose)).negate();
}

export function placeSkateFromAnkle(skate,ankle,footPose){
  skate.quaternion.copy(rotation(footPose));
  skate.position.copy(ankle).add(skateAttachmentOffset(skate,footPose));
}

// The source body previously retained naked lower-calf/foot triangles under
// the large sock. A correctly tapered sock exposed those covered triangles.
// Hide only the already clothed lower leg; retain the separate knitted layer.
export function hideCoveredLowerBody(rig){
  if(rig.goalie||!rig.human.gear.skates.L.userData.fittedAsset)return;
  rig.human.root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||mesh.material?.name!=='Skin'||mesh.userData.bootCoveredBody)return;
    mesh.userData.bootCoveredBody=true;
    const geometry=mesh.geometry.clone(),p=geometry.attributes.position,index=geometry.index,keep=[];
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      if(!ids.every(j=>p.getY(j)<.725))keep.push(...ids);
    }
    geometry.setIndex(keep);mesh.geometry=geometry;
  });
}

/** Apply to the unscaled guard vertex, before the existing knee bend. */
export function fitSockAnkleVertex(vertex,normal){
  const t=clamp((vertex.y+.20)/.25,0,1),weight=1-smooth(t),derivative=-6*t*(1-t)/.25;
  const sx=1-.43*weight,sz=1-.47*weight,sy=1-.10*derivative;
  if(normal){
    const nx=normal.x/sx,nz=normal.z/sz;
    normal.set(nx,(normal.y-nx*vertex.x*(-.43*derivative)-nz*vertex.z*(-.47*derivative))/sy,nz).normalize();
  }
  vertex.x*=sx;
  vertex.z*=sz;
  vertex.y-=.10*weight;
  return vertex;
}

/**
 * Keep the anatomical calf inside the rigid collar. The step changes only
 * impossible sagittal/lateral reach at the ankle; grounded steel and the
 * requested recovery height are retained by the renderer's floor solver.
 */
export function solveLegIntoBoot(renderer,rig,side,target,footPose){
  const suffix=side.toLowerCase(),skate=rig.human.gear.skates[side];
  const requestedY=target.y;
  const solve=()=>renderer._solveHumanLimb(rig,`thigh_${suffix}`,`calf_${suffix}`,`foot_${suffix}`,target,new THREE.Vector3(rig.goalie?(side==='L'?-1:1)*rig.save*.60:0,0,1));
  renderer._groundedAnkleTarget(rig,side,target,footPose);
  if(!skate.userData.fittedAsset||rig.goalie){solve();return;}
  const q=rotation(footPose),inverse=q.clone().invert();
  for(let i=0;i<12;i++){
    solve();
    const ankle=renderer._humanLocal(rig,`foot_${suffix}`),calf=renderer._humanLocal(rig,`calf_${suffix}`).sub(ankle).applyQuaternion(inverse);
    const vertical=Math.max(.10,calf.y),front=calf.z-clamp(calf.z,vertical*Math.tan(SCANNED_BOOT_FIT.minForwardFlex),vertical*Math.tan(SCANNED_BOOT_FIT.maxForwardFlex));
    const lateral=Math.sign(calf.x)*Math.max(0,Math.abs(calf.x)-vertical*Math.tan(SCANNED_BOOT_FIT.maxLateralFlex));
    if(Math.abs(front)<.0008&&Math.abs(lateral)<.0008)break;
    const correction=new THREE.Vector3(lateral*.64,0,front*.72).applyQuaternion(q);
    target.x+=correction.x;target.z+=correction.z;
    target.y=requestedY; // Do not count the calibrated sole height as recovery lift.
    renderer._groundedAnkleTarget(rig,side,target,footPose);
  }
  solve();
  rig.human.footTargets[side]=renderer._humanLocal(rig,`foot_${suffix}`);
}
