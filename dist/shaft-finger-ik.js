import * as THREE from './vendor/three.module.js';

// Geometry-only grip solver. Shaft is glove-local +Y through the origin.
// It never translates MCP roots, stretches phalanges or edits a body mesh.
const digits=['index','middle','ring','pinky','thumb'],clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const length=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const V=(...a)=>new THREE.Vector3(...a);
const DEFAULT_THUMB_ELEVATION=[-1,.65,.35],ZERO_OFFSET=[0,0,0];

/** Read the real GLB inverse-bind anatomy; scale is the player's body scale. */
export function readShaftFingerAnatomy(sourceSkin,side,{restToGloveQ,wristAnchor=[0,0,-.080],scale=1}={}){
  if(!sourceSkin?.skeleton||!restToGloveQ)throw Error('Source skin and native wrist calibration required');
  const bones=sourceSkin.skeleton.bones,suffix=side.toLowerCase(),index=name=>bones.findIndex(b=>b.name===name),handIndex=index('hand_'+suffix);
  if(handIndex<0)throw Error('Native hand missing');
  const handInverse=sourceSkin.skeleton.boneInverses[handIndex],anchor=V(...wristAnchor),convert=p=>p.applyMatrix4(handInverse).applyQuaternion(restToGloveQ).multiplyScalar(scale).add(anchor).toArray();
  const result={side,scale,wristAnchor:[...wristAnchor],chains:{}};
  for(const digit of digits){
    const names=[1,2,3].map(n=>`${digit}_0${n}_${suffix}`),ids=names.map(index);if(ids.some(i=>i<0))continue;
    const matrices=ids.map(i=>sourceSkin.skeleton.boneInverses[i].clone().invert()),points=matrices.map(m=>convert(V().setFromMatrixPosition(m))),positions=sourceSkin.geometry.attributes.position,weights=sourceSkin.geometry.attributes.skinWeight,indices=sourceSkin.geometry.attributes.skinIndex;
    let tipLength=0;
    if(positions&&weights&&indices)for(let vertex=0;vertex<positions.count;vertex++){
      let weight=0;for(let j=0;j<4;j++)if(indices.array[vertex*4+j]===ids[2])weight+=weights.array[vertex*4+j];
      if(weight<.4)continue;const p=V().fromBufferAttribute(positions,vertex).applyMatrix4(sourceSkin.bindMatrix).applyMatrix4(sourceSkin.skeleton.boneInverses[ids[2]]);tipLength=Math.max(tipLength,p.y);
    }
    const inferred=tipLength>.004&&tipLength<.050;if(!inferred)tipLength=digit==='thumb'?.021:.018;
    points.push(convert(V(0,tipLength,0).applyMatrix4(matrices[2])));
    const restQuaternions=matrices.map(m=>new THREE.Quaternion().setFromRotationMatrix(handInverse.clone().multiply(m)).premultiply(restToGloveQ).toArray());
    result.chains[digit]={digit,names,points,root:[...points[0]],lengths:[0,1,2].map(i=>length(sub(points[i+1],points[i]))),restDirections:[0,1,2].map(i=>sub(points[i+1],points[i])),restQuaternions,tipLengthSource:inferred?'weighted-native-skin':'documented-fallback'};
  }
  return result;
}

/** Minimum centre-line clearance for an entire phalanx, not just its ends. */
export function shaftSegmentClearance(a,b){
  const dx=b[0]-a[0],dz=b[2]-a[2],u=clamp(-(a[0]*dx+a[2]*dz)/Math.max(1e-12,dx*dx+dz*dz),0,1);
  return Math.hypot(a[0]+dx*u,a[2]+dz*u);
}
function forward(chain,angles,sign,thumb,elevationProfile){
  const direction=chain.restDirections?.[0]||sub(chain.points[1],chain.points[0]),rest=Math.atan2(sign*direction[0],direction[2]);
  let theta=thumb?angles[0]:rest+angles[0],points=[[...chain.root]];
  for(let i=0;i<3;i++){if(i)theta+=angles[i];const p=points[i],elevation=thumb?(angles[3]||0)*elevationProfile[i]:0,horizontal=Math.cos(elevation);points.push([p[0]+sign*Math.sin(theta)*chain.lengths[i]*horizontal,p[1]+Math.sin(elevation)*chain.lengths[i],p[2]+Math.cos(theta)*chain.lengths[i]*horizontal]);}
  return points;
}
function evaluate(chain,angles,options){
  const {sign,thumb,clearance,targetRadius,targetAngle,elevationProfile,targetOffset}=options,points=forward(chain,angles,sign,thumb,elevationProfile),tip=points[3],target=[sign*Math.sin(targetAngle)*targetRadius+targetOffset[0],chain.root[1]+targetOffset[1],Math.cos(targetAngle)*targetRadius+targetOffset[2]];
  let score=dot(sub(tip,target),sub(tip,target))*3,minClearance=Infinity;
  for(let i=0;i<3;i++){
    const c=shaftSegmentClearance(points[i],points[i+1]);minClearance=Math.min(minClearance,c);
    const penetration=Math.max(0,clearance-c);score+=penetration*penetration*1500;
  }
  // Prefer a rounded wrap and modest distal flexion over a folded-back spike.
  score+=(angles[2]-angles[1]*.65)**2*.000004;
  return{score,points,minClearance,target,error:length(sub(tip,target))};
}

/**
 * Fixed-length three-phalanx chain around a conservative circular envelope of
 * the real rounded-rectangle shaft (diagonal ~12.4 mm). MCP/PIP/DIP limits are
 * explicit; thumb angle 0 is opposition in the palm plane, not finger curl.
 * Solve once per anatomy/calibration, then apply the target directions to the
 * live native bones. A subsequent animation can blend from rest to the result.
 */
export function solveShaftFinger(chain,{side='L',clearance=.016,targetRadius=.020,targetAngle,limits,elevationProfile=DEFAULT_THUMB_ELEVATION,targetOffset=ZERO_OFFSET}={}){
  if(!chain?.root?.every(Number.isFinite)||chain.lengths?.length!==3||chain.lengths.some(v=>!Number.isFinite(v)||v<=0))throw Error('Invalid native finger chain');
  const thumb=chain.digit==='thumb',sign=side==='R'?-1:1,bounds=limits||(thumb?[[-1.05,.25],[.05,1.65],[.05,1.55],[.20,1.0]]:[[-1.92,-.05],[-1.85,-.05],[-1.4,-.05]]);
  const options={sign,thumb,clearance,targetRadius,elevationProfile,targetOffset,targetAngle:targetAngle??(thumb?.25:chain.digit==='pinky'?-1.35:-1.85)};
  let best=null,angles=null;
  // Small deterministic bind-time search, followed by bounded refinement.
  for(let a=bounds[0][0];a<=bounds[0][1]+1e-8;a+=.15)for(let b=bounds[1][0];b<=bounds[1][1]+1e-8;b+=.18)for(let c=bounds[2][0];c<=bounds[2][1]+1e-8;c+=.20)for(let d=thumb?bounds[3][0]:0;d<=(thumb?bounds[3][1]:0)+1e-8;d+=.20){const candidate=thumb?[a,b,c,d]:[a,b,c],value=evaluate(chain,candidate,options);if(!best||value.score<best.score){best=value;angles=candidate;}}
  for(const step of[.08,.035,.015,.006,.002])for(let pass=0;pass<10;pass++){
    let improved=false;for(let axis=0;axis<bounds.length;axis++)for(const delta of[-step,step]){const candidate=[...angles];candidate[axis]=clamp(candidate[axis]+delta,...bounds[axis]);const value=evaluate(chain,candidate,options);if(value.score<best.score){best=value;angles=candidate;improved=true;}}
    if(!improved)break;
  }
  return{digit:chain.digit,root:[...chain.root],points:best.points,directions:[0,1,2].map(i=>sub(best.points[i+1],best.points[i])),angles,limits:bounds,minClearance:best.minClearance,target:best.target,tipRadius:Math.hypot(best.points[3][0],best.points[3][2]),targetError:best.error,penetration:Math.max(0,clearance-best.minClearance),reachable:best.error<.008&&best.minClearance>=clearance-.0002,sourceLengths:[...chain.lengths]};
}

export function solveShaftHand(anatomy,{fingerOptions={},...options}={}){
  const fingers=Object.fromEntries(Object.entries(anatomy.chains).map(([name,chain])=>[name,solveShaftFinger(chain,{...options,...fingerOptions[name],side:anatomy.side})]));
  return{side:anatomy.side,fingers,minimumClearance:Math.min(...Object.values(fingers).map(f=>f.minClearance)),maximumTargetError:Math.max(...Object.values(fingers).map(f=>f.targetError))};
}

/** Apply a cached geometry solution to the actual native hierarchy. Rest bone
 * twist is retained while each real bone's +Y aims down its solved phalanx. */
export function applyShaftHandSolution(anatomy,solution,bones,gloveWorldQuaternion){
  const parentQ=new THREE.Quaternion(),restQ=new THREE.Quaternion(),aimQ=new THREE.Quaternion(),desiredQ=new THREE.Quaternion(),from=V(),to=V();
  for(const [name,finger]of Object.entries(solution.fingers)){
    const chain=anatomy.chains[name];if(!chain)continue;
    for(let i=0;i<3;i++){
      const bone=bones.get?.(chain.names[i])||bones[chain.names[i]];if(!bone?.parent)continue;
      restQ.fromArray(chain.restQuaternions[i]);from.set(0,1,0).applyQuaternion(restQ).normalize();to.fromArray(finger.directions[i]).normalize();
      aimQ.setFromUnitVectors(from,to);desiredQ.copy(gloveWorldQuaternion).multiply(aimQ).multiply(restQ);
      bone.parent.getWorldQuaternion(parentQ);bone.quaternion.copy(parentQ.invert().multiply(desiredQ));bone.updateWorldMatrix(false,true);
    }
  }
}
