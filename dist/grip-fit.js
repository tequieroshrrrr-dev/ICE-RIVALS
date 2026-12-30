import * as THREE from './vendor/three.module.js';

const wristFitCache=new WeakMap(),ringCache=new Map();
function bridgeRings(rows,sides){
  const key=`${rows}:${sides}`;let value=ringCache.get(key);if(value)return value;
  const rings=Array.from({length:rows+1},(_,row)=>{
    const t=row/rows,fullness=.002*Math.sin(Math.PI*t);return {t,smooth:t*t*(3-2*t),rx:.031+t*.0045+fullness,ry:.045-t*.0005+fullness};
  });
  const angles=Array.from({length:sides+1},(_,i)=>{const angle=i/sides*Math.PI*2;return [Math.cos(angle),Math.sin(angle)];});
  value={rings,angles};ringCache.set(key,value);return value;
}

// A closed hand may rotate around a shaft without moving its grip centre. Use
// the solved elbow, not the shoulder, to choose that rotation: the shoulder can
// lie on the opposite side after an elbow bend and turn the wrist inside out.
export function solveClosedGrip({glove,shaftDirection,grip,getElbow,solveWrist,wristRadius=.080,wristDepth,wristAlong,previousFrame,maxTwistStep=Infinity}) {
  const axis=shaftDirection.clone().normalize(),back=new THREE.Vector3(),x=new THREE.Vector3(),z=new THREE.Vector3();
  const quaternion=new THREE.Quaternion(),wrist=new THREE.Vector3(),basis=new THREE.Matrix4();
  // The elbow projection has no axial orientation when the forearm approaches
  // the shaft. Carry the preceding palm frame through that singularity. The
  // shaft alignment and fixed palm centre stay exact, and the wrist is solved
  // again from that frame rather than damping a detached glove quaternion.
  let carried;
  if(previousFrame?.axis&&previousFrame?.back){
    carried=previousFrame.back.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(previousFrame.axis,axis));
    carried.addScaledVector(axis,-carried.dot(axis));if(carried.lengthSq()>1e-8)carried.normalize();else carried=undefined;
  }
  const result=(q,w,along)=>({quaternion:q,wrist:w,frame:{axis:axis.clone(),back:new THREE.Vector3(0,0,-1).applyQuaternion(q),along}});
  const previousQuaternion=new THREE.Quaternion(),previousWrist=new THREE.Vector3();let previousAlong=0;
  for(let iteration=0;iteration<3;iteration++){
    back.copy(getElbow()).sub(grip);
    // A real fist's wrist is not constrained to the middle knuckle plane.
    // Allow up to 45 mm along the shaft inside the padded hand's breadth.
    const alongLimit=Math.min(.045,wristRadius*.5625);
    // Anatomical field gloves are calibrated to a native wrist/MCP plane.
    // Moving that wrist along the shaft without moving the calibrated plane
    // makes the upper fingers close above the finite stick's butt.
    const along=Number.isFinite(wristAlong)?wristAlong:THREE.MathUtils.clamp(back.dot(axis)/(back.length()||1)*wristRadius,-alongLimit,alongLimit);
    back.addScaledVector(axis,-back.dot(axis));
    if(back.lengthSq()<1e-8){
      if(carried)back.copy(carried);else back.set(0,0,-1).addScaledVector(axis,axis.z);
      if(back.lengthSq()<1e-8)back.set(1,0,0).addScaledVector(axis,-axis.x);
    }
    back.normalize();
    // A one-hand sweep can carry the forearm across the shaft axis. Limit the
    // palm's axial turn from the transported preceding frame, then re-solve
    // its wrist from that exact palm frame; the closed grip never drifts.
    if(carried&&Number.isFinite(maxTwistStep)){
      const turn=Math.atan2(axis.dot(carried.clone().cross(back)),carried.dot(back)),limit=Math.max(0,maxTwistStep);
      if(Math.abs(turn)>limit)back.copy(carried).applyAxisAngle(axis,THREE.MathUtils.clamp(turn,-limit,limit));
    }
    z.copy(back).negate();x.copy(axis).cross(z).normalize();z.copy(x).cross(axis).normalize();
    quaternion.setFromRotationMatrix(basis.makeBasis(x,axis,z));
    const depth=Number.isFinite(wristDepth)?-wristDepth:-Math.sqrt(wristRadius**2-along**2);
    wrist.set(0,along,depth).applyQuaternion(quaternion).add(grip);
    // An unchanged fixed point needs no additional full arm IK traversal.
    // Keep the already solved wrist/frame when its next proposal differs by
    // less than 10 nanometres and one microradian. This is far below the
    // renderer's 0.2 mm reach test and avoids changing its outer stick fit.
    if(iteration&&wrist.distanceToSquared(previousWrist)<1e-16&&Math.abs(quaternion.dot(previousQuaternion))>1-1.25e-13){
      glove.userData.wristAnchor=[0,previousAlong,Number.isFinite(wristDepth)?-wristDepth:-Math.sqrt(wristRadius**2-previousAlong**2)];
      return result(previousQuaternion,previousWrist,previousAlong);
    }
    glove.userData.wristAnchor=[0,along,depth];
    solveWrist(wrist);
    previousQuaternion.copy(quaternion);previousWrist.copy(wrist);previousAlong=along;
  }
  return result(quaternion,wrist,previousAlong);
}

// Glove-local +Y is the stick shaft; -Z points from palm to wrist. Preserve the
// closed hand's shaft alignment while the cuff follows the anatomical forearm.
// A soft bridge follows both frames, so wrist flexion cannot expose a hard cap.
export function updateGloveWristFit(glove, forearmLocal) {
  let cache=wristFitCache.get(glove);
  const cuff=cache?.cuff||glove.getObjectByName('wrist-cuff');
  if(!cuff)return;
  const direction=forearmLocal.clone().normalize();
  if(direction.lengthSq()<.5)return;
  const anchor=glove.userData.wristAnchor,signature=[direction.x,direction.y,direction.z,...anchor];
  // The rigid glove can move in the world without changing its local cuff.
  // Avoid mesh uploads / normals / bounds when the local fit is identical.
  if(cache?.geometry===cache?.shell?.geometry&&cache?.rows===cache?.shell?.userData.rows&&cache?.sides===cache?.shell?.userData.sides&&cache?.signature?.every((v,i)=>v===signature[i]))return;
  cuff.position.set(...glove.userData.wristAnchor);
  cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),direction);
  const shell=cache?.shell||glove.getObjectByName('flexible-wrist-shell');
  if(!shell)return;
  if(!cache){cache={cuff,shell};wristFitCache.set(glove,cache);}cache.signature=signature;
  if(!shell.userData.ownsGeometry){shell.geometry=shell.geometry.clone();shell.userData.ownsGeometry=true;}
  const {rows,sides}=shell.userData,positions=shell.geometry.attributes.position;
  cache.geometry=shell.geometry;cache.rows=rows;cache.sides=sides;
  const start=new THREE.Vector3(0,cuff.position.y*.4,-.047);
  const end=new THREE.Vector3(0,0,.010).applyQuaternion(cuff.quaternion).add(cuff.position);
  const identity=new THREE.Quaternion(),q=new THREE.Quaternion(),point=new THREE.Vector3(),center=new THREE.Vector3();
  const {rings,angles}=bridgeRings(rows,sides);
  for(let row=0;row<=rows;row++){
    const {t,smooth,rx,ry}=rings[row];
    q.slerpQuaternions(identity,cuff.quaternion,smooth);
    center.lerpVectors(start,end,t);
    // Subtle fullness at the bend avoids a pinched wrist when the forearm turns.
    for(let i=0;i<=sides;i++){
      point.set(angles[i][0]*rx,angles[i][1]*ry,0).applyQuaternion(q).add(center);
      positions.setXYZ(row*(sides+1)+i,point.x,point.y,point.z);
    }
  }
  positions.needsUpdate=true;shell.geometry.computeVertexNormals();shell.geometry.computeBoundingSphere();
  const wristAxis=new THREE.Vector3(...glove.userData.wristAnchor).normalize();
  glove.userData.wristFit={cuffAngle:Math.acos(THREE.MathUtils.clamp(-direction.z,-1,1)),wristBend:Math.acos(THREE.MathUtils.clamp(wristAxis.dot(direction),-1,1)),bridge:true};
}
