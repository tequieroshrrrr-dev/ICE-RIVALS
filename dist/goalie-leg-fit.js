import * as THREE from './vendor/three.module.js';
import {SCANNED_BOOT_FIT,skateAttachmentOffset} from './leg-boot-fit.js';

// Rig-local metres: +Y up, +Z toward the shooter, +X catch side.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),FRONT=V(0,0,1);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vertexCache=new WeakMap();

function frame(axis,front){
  const y=axis.clone().normalize(),z=front.clone().addScaledVector(y,-front.dot(y));
  if(z.lengthSq()<1e-8)z.set(1,0,0).addScaledVector(y,-y.x);
  z.normalize();const x=y.clone().cross(z).normalize();z.copy(x).cross(y).normalize();
  return new THREE.Matrix4().makeBasis(x,y,z);
}

/** A rigid boot must turn with a dropped calf, not remain upright beside it. */
export function goalieBootQuaternion(calf,planned,drop=0){
  const axis=calf.clone().normalize(),toe=FRONT.clone().applyQuaternion(planned);
  const aligned=new THREE.Quaternion().setFromRotationMatrix(frame(axis,toe));
  // A small forward ankle flex remains inside the tongue/collar opening.
  aligned.multiply(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),-8*Math.PI/180));
  const acceptable=q=>{
    const a=axis.clone().applyQuaternion(q.clone().invert());
    return a.y>0&&Math.abs(Math.atan2(a.x,a.y))<=SCANNED_BOOT_FIT.maxLateralFlex&&
      Math.atan2(a.z,a.y)<=SCANNED_BOOT_FIT.maxForwardFlex&&Math.atan2(a.z,a.y)>=SCANNED_BOOT_FIT.minForwardFlex;
  };
  let low=0,high=1;
  if(!acceptable(planned)){for(let i=0;i<12;i++){const m=(low+high)/2;if(acceptable(planned.clone().slerp(aligned,m)))high=m;else low=m;}}
  else high=0;
  return planned.clone().slerp(aligned,high).normalize();
}

function localVertices(object,key){
  const cached=vertexCache.get(object);if(cached?.key===key)return cached.support;
  object.updateWorldMatrix(true,true);const inverse=object.matrixWorld.clone().invert(),p=[],v=V();
  function collect(visibleOnly){object.traverse(o=>{
    if(!o.isMesh)return;
    if(visibleOnly)for(let part=o;part!==object;part=part.parent)if(!part.visible)return;
    // An indexed skate can still contain the vertices of a removed or hidden
    // layer. Only the drawn surface should support the boot on the ice.
    const {attributes:{position},index,drawRange}=o.geometry;
    const end=Math.min(index?.count??position.count,drawRange.start+drawRange.count);
    const seen=index?new Uint8Array(position.count):null;
    const matrix=inverse.clone().multiply(o.matrixWorld);
    for(let i=drawRange.start;i<end;i++){
      const id=index?index.getX(i):i;
      if(seen){if(seen[id])continue;seen[id]=1;}
      v.fromBufferAttribute(position,id).applyMatrix4(matrix);p.push(v.x,v.y,v.z);
    }
  });}
  collect(true);
  // A temporarily culled part still needs a support plane for its first frame.
  if(!p.length)collect(false);
  const support=createRigidSupportTree(new Float32Array(p));vertexCache.set(object,{key,support});return support;
}

/**
 * An exact support query for a rigid point cloud. The bounds only reject
 * regions which cannot contain a lower vertex; no simplified collision mesh
 * or quantized direction table changes the authored ice contact surface.
 * Build once after collecting object-local vertices, then reuse per pose.
 */
export function createRigidSupportTree(points){
  const count=points.length/3,indices=Uint32Array.from({length:count},(_,i)=>i),nodes=[];
  function build(start,end){
    const node={start,end,left:-1,right:-1,minX:Infinity,minY:Infinity,minZ:Infinity,maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity},id=nodes.length;
    nodes.push(node);
    for(let j=start;j<end;j++){
      const i=indices[j]*3,x=points[i],y=points[i+1],z=points[i+2];
      node.minX=Math.min(node.minX,x);node.maxX=Math.max(node.maxX,x);
      node.minY=Math.min(node.minY,y);node.maxY=Math.max(node.maxY,y);
      node.minZ=Math.min(node.minZ,z);node.maxZ=Math.max(node.maxZ,z);
    }
    if(end-start<=32)return id;
    const extent=[node.maxX-node.minX,node.maxY-node.minY,node.maxZ-node.minZ],axis=extent[1]>extent[0]?(extent[2]>extent[1]?2:1):(extent[2]>extent[0]?2:0);
    if(extent[axis]===0)return id;
    const middle=(start+end)>>>1;
    // In-place median partition avoids sorting or copying every subtree.
    let low=start,high=end-1;
    while(low<high){
      const pivot=points[indices[(low+high)>>>1]*3+axis];let a=low,b=high;
      while(a<=b){
        while(points[indices[a]*3+axis]<pivot)a++;
        while(points[indices[b]*3+axis]>pivot)b--;
        if(a<=b){const t=indices[a];indices[a++]=indices[b];indices[b--]=t;}
      }
      if(middle<=b)high=b;else if(middle>=a)low=a;else break;
    }
    node.left=build(start,middle);node.right=build(middle,end);return id;
  }
  if(count)build(0,count);
  return {points,indices,nodes,stack:new Int32Array(nodes.length),bounds:new Float64Array(nodes.length)};
}

export function rigidSupportMinimumY(support,quaternion){
  const {points,indices,nodes,stack,bounds}=support;
  if(!nodes.length)return Infinity;
  const q=quaternion,xx=2*(q.x*q.y+q.w*q.z),yy=1-2*(q.x*q.x+q.z*q.z),zz=2*(q.y*q.z-q.w*q.x);
  const bound=n=>xx*(xx<0?n.maxX:n.minX)+yy*(yy<0?n.maxY:n.minY)+zz*(zz<0?n.maxZ:n.minZ);
  let result=xx*points[0]+yy*points[1]+zz*points[2],size=1;stack[0]=0;bounds[0]=bound(nodes[0]);
  while(size){
    const slot=--size;if(bounds[slot]>=result)continue;
    const node=nodes[stack[slot]];
    if(node.left<0){
      for(let j=node.start;j<node.end;j++){const i=indices[j]*3,y=xx*points[i]+yy*points[i+1]+zz*points[i+2];if(y<result)result=y;}
    }else{
      const a=node.left,b=node.right,ay=bound(nodes[a]),by=bound(nodes[b]);
      // Visit the more promising half first so it can prune its sibling.
      if(ay<by){if(by<result){stack[size]=b;bounds[size++]=by;}if(ay<result){stack[size]=a;bounds[size++]=ay;}}
      else{if(ay<result){stack[size]=a;bounds[size++]=ay;}if(by<result){stack[size]=b;bounds[size++]=by;}}
    }
  }
  return result;
}

/**
 * Coupled anatomical IK / rigid-boot orientation / ice support solve.
 * Mutates footPose angles for the downstream toe bone and skate placement.
 * The ankle never migrates from the authored boot socket to hide a bad bend.
 */
export function solveGoalieLegIntoBoot(renderer,rig,side,target,footPose){
  const h=rig.human,suffix=side.toLowerCase(),skate=h.gear.skates[side],drop=clamp(footPose?.goalieDrop??rig.save??0,0,1);
  const planned=new THREE.Quaternion().setFromEuler(new THREE.Euler(footPose?.pitch||0,footPose?.yaw||0,footPose?.roll||0,'YXZ'));
  const vertices=localVertices(skate,'goalieRigidSupportVertices'),lift=Math.max(0,target.y-.12),pole=footPose?.kneePole?V(...footPose.kneePole):V((side==='L'?-1:1)*drop*.60,0,1);
  const previous=h.goalieLegFit?.[side],pad=h.goalGear?.pads?.[side];let supportLift=Math.max(0,previous?.supportLift||0);
  let q=previous?.rotation?new THREE.Quaternion().fromArray(previous.rotation):planned.clone(),previousY=Infinity;
  const setRotation=()=>{const e=new THREE.Euler().setFromQuaternion(q,'YXZ');footPose.pitch=e.x;footPose.yaw=e.y;footPose.roll=e.z;};
  const solve=()=>renderer._solveHumanLimb(rig,`thigh_${suffix}`,`calf_${suffix}`,`foot_${suffix}`,target,pole);
  for(let i=0;i<24;i++){
    setRotation();
    target.y=.002-rig.group.position.y-skateAttachmentOffset(skate,footPose).y-rigidSupportMinimumY(vertices,q)+lift+supportLift;
    solve();
    const knee=renderer._humanLocal(rig,`calf_${suffix}`),ankle=renderer._humanLocal(rig,`foot_${suffix}`),calf=knee.clone().sub(ankle);
    const next=goalieBootQuaternion(calf,planned,drop),angle=q.angleTo(next),heightChange=Math.abs(target.y-previousY);
    // Butterfly support transfers to the pad's medial edge. Solve the leg
    // together with the skate and pad, rather than lifting a detached pad.
    // The blade may leave the ice while its pad carries the knee.
    const padFit=pad?fitGoaliePad(pad,knee,ankle,side):null;
    const deficit=padFit?.minY===undefined?0:.004-rig.group.position.y-padFit.minY;
    const nextLift=Math.max(0,supportLift+deficit*.70),liftChange=Math.abs(nextLift-supportLift);
    supportLift=nextLift;
    previousY=target.y;q.copy(next);
    if(angle<.00001&&heightChange<.00001&&liftChange<.00001)break;
  }
  // Re-evaluate the final contact plane after the last orientation update.
  setRotation();target.y=.002-rig.group.position.y-skateAttachmentOffset(skate,footPose).y-rigidSupportMinimumY(vertices,q)+lift+supportLift;solve();
  h.footTargets[side]=renderer._humanLocal(rig,`foot_${suffix}`);
  const calf=renderer._humanLocal(rig,`calf_${suffix}`).sub(h.footTargets[side]).normalize().applyQuaternion(q.clone().invert());
  h.goalieLegFit||={};h.goalieLegFit[side]={forwardFlex:Math.atan2(calf.z,calf.y),lateralFlex:Math.atan2(calf.x,calf.y),ankleTargetError:h.footTargets[side].distanceTo(target),supportLift,support:supportLift>.002?'pad':'skate',rotation:q.toArray()};
  return h.goalieLegFit[side];
}

/**
 * Rigid two-socket fit. Align the actual knee-to-boot socket axis with the
 * calf, and keep its front as close to shooter-forward as that axis permits.
 * Exact knee attachment takes priority; length mismatch is returned, never
 * hidden by stretching the pad or translating it away from the leg.
 */
export function fitGoaliePad(pad,knee,ankle,side){
  const kneeSocket=V(...(pad.userData.kneeSocket||[0,.16,-.083])),bootSocket=V(...(pad.userData.bootSocket||[0,-.31,.015]));
  const authoredAxis=kneeSocket.clone().sub(bootSocket),calf=knee.clone().sub(ankle);
  const source=frame(authoredAxis,FRONT),destination=frame(calf,FRONT);
  pad.quaternion.setFromRotationMatrix(destination.multiply(source.transpose()));pad.scale.setScalar(1);
  pad.position.copy(knee).sub(kneeSocket.clone().applyQuaternion(pad.quaternion));
  const actualBoot=bootSocket.clone().applyQuaternion(pad.quaternion).add(pad.position);
  const points=localVertices(pad,'goalieRigidPadVertices');
  // Subtraction and re-addition of the rotated socket can leave an ulp
  // of roundoff. Report a physical offset only beyond that resolution.
  const actualKnee=kneeSocket.applyQuaternion(pad.quaternion).add(pad.position);
  const residual=actualKnee.distanceTo(knee),resolution=Number.EPSILON*Math.max(1,knee.length(),pad.position.length());
  const result={kneeError:residual<=resolution?0:residual,bootSocketError:actualBoot.distanceTo(ankle),minY:rigidSupportMinimumY(points,pad.quaternion)+pad.position.y,
    authoredSocketLength:authoredAxis.length(),calfLength:calf.length(),side};
  pad.userData.fit=result;return result;
}
