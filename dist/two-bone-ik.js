import * as THREE from './vendor/three.module.js';

// Analytic limb IK. Pole collinearity does not define a bend plane; retain the
// preceding plane in that case rather than normalizing an almost-zero vector.
export function solveTwoBoneTargets(start, middle, end, requested, poleHint, previousPole) {
  const l1=start.distanceTo(middle),l2=middle.distanceTo(end);
  if(l1<1e-6||l2<1e-6)return null;
  const direction=requested.clone().sub(start),requestedLength=direction.length();
  if(requestedLength<1e-7){
    direction.copy(end).sub(start);
    if(direction.lengthSq()<1e-12)direction.copy(middle).sub(start);
  }
  direction.normalize();
  const margin=Math.min(.003,Math.min(l1,l2)*.01);
  const distance=THREE.MathUtils.clamp(requestedLength,Math.abs(l1-l2)+margin,l1+l2-margin);
  const project=v=>v.clone().addScaledVector(direction,-v.dot(direction));
  const previous=previousPole?project(previousPole):null;
  let pole=project(poleHint);
  if(pole.lengthSq()<1e-4){
    if(previous&&previous.lengthSq()>1e-8)pole.copy(previous);
    else {
      pole=project(middle.clone().sub(start));
      if(pole.lengthSq()<1e-8){
        // Choose the least parallel cardinal axis only on initial degeneracy.
        const axis=Math.abs(direction.x)<Math.abs(direction.y)
          ?(Math.abs(direction.x)<Math.abs(direction.z)?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1))
          :(Math.abs(direction.y)<Math.abs(direction.z)?new THREE.Vector3(0,1,0):new THREE.Vector3(0,0,1));
        pole=project(axis);
      }
    }
  }
  pole.normalize();
  // Keep the nearest bend branch when the target crosses the pole axis.
  if(previous&&previous.lengthSq()>1e-8&&pole.dot(previous)<0)pole.negate();
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,l1*l1-along*along));
  return {
    target:start.clone().addScaledVector(direction,distance),
    middle:start.clone().addScaledVector(direction,along).addScaledVector(pole,height),
    pole,
  };
}
