import * as T from './vendor/three.module.js';
// Group identical weight tuples without quantizing weights or geometry.
// Intended for fixed-topology collision garments without morph targets.
export function createSkinPositionCache(mesh){
 const p=mesh.geometry.attributes.position,si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight,groups=[],lookup=new Map(),ids=new Uint32Array(p.count),v=new T.Vector3(),prefix=new T.Matrix4(),bone=new T.Matrix4(),usedBones=new Set(),transforms=new Float64Array(mesh.skeleton.bones.length*16);
 for(let i=0;i<p.count;i++){const joints=[],weights=[];for(let k=0;k<4;k++){const offset=si.getComponent(i,k)*16,weight=sw.getComponent(i,k);joints.push(offset);weights.push(weight);if(weight)usedBones.add(offset);}const key=joints.join(',')+'|'+weights.join(',');let id=lookup.get(key);if(id===undefined){id=groups.length;lookup.set(key,id);groups.push({joints,weights,matrix:new T.Matrix4()});}ids[i]=id;}
 return {update(output,objectToRig){const matrices=mesh.skeleton.boneMatrices;prefix.copy(objectToRig).multiply(mesh.bindMatrixInverse);
  // Matrix multiplication distributes over the weighted bone sum. Move the
  // shared bind/object transforms to the small set of influencing bones,
  // rather than multiplying them again for every distinct weight tuple.
  for(const offset of usedBones){bone.fromArray(matrices,offset).premultiply(prefix).multiply(mesh.bindMatrix);transforms.set(bone.elements,offset);}
  if(groups.length>p.count*.5){
   // Dense interpolated weights (e.g. subdivided pants) rarely reuse a tuple.
   // Evaluate weighted points directly instead of materializing a 4x4 matrix
   // for almost every vertex. Keep the homogeneous divide of applyMatrix4.
   for(let i=0;i<p.count;i++){const group=groups[ids[i]],x=p.getX(i),y=p.getY(i),z=p.getZ(i);let ox=0,oy=0,oz=0,ow=0;
    for(let k=0;k<4;k++){const weight=group.weights[k],b=group.joints[k];if(!weight)continue;ox+=weight*(transforms[b]*x+transforms[b+4]*y+transforms[b+8]*z+transforms[b+12]);oy+=weight*(transforms[b+1]*x+transforms[b+5]*y+transforms[b+9]*z+transforms[b+13]);oz+=weight*(transforms[b+2]*x+transforms[b+6]*y+transforms[b+10]*z+transforms[b+14]);ow+=weight*(transforms[b+3]*x+transforms[b+7]*y+transforms[b+11]*z+transforms[b+15]);}
    const offset=i*3;output[offset]=ox/ow;output[offset+1]=oy/ow;output[offset+2]=oz/ow;
   }
  }else{
   for(const group of groups){const elements=group.matrix.elements;elements.fill(0);for(let k=0;k<4;k++){const weight=group.weights[k],base=group.joints[k];if(weight)for(let j=0;j<16;j++)elements[j]+=transforms[base+j]*weight;}}
   for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(groups[ids[i]].matrix);v.toArray(output,i*3);}
  }return output;},groups:groups.length};
}
