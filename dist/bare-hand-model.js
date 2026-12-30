import * as T from './vendor/three.module.js';

// Recover the actual uncut GLB hand. Production omits these body triangles
// under equipment; hiding the glove alone therefore cannot reveal a hand.
// Positions, normals, UVs and skin weights are copied without any inflation.
export function bindNativeBareHand(rig,source,live,side){
 const g=source.geometry,p=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,bones=source.skeleton.bones,suffix=side.toLowerCase(),handId=bones.findIndex(b=>b.name==='hand_'+suffix);
 if(handId<0||!g.index)return null;
 const handInverse=source.skeleton.boneInverses[handId],wrist=new T.Vector3().setFromMatrixPosition(handInverse.clone().invert()),middle=bones.findIndex(b=>b.name==='middle_01_'+suffix),forward=new T.Vector3().setFromMatrixPosition(source.skeleton.boneInverses[middle].clone().invert()).sub(wrist).normalize();
 const handBones=new Set(bones.map((b,i)=>/^(hand|thumb_0[123]|index_0[123]|middle_0[123]|ring_0[123]|pinky_0[123])_[lr]$/.test(b.name)&&b.name.endsWith('_'+suffix)?i:-1).filter(i=>i>=0)),armId=bones.findIndex(b=>b.name==='lowerarm_'+suffix),selected=[];
 for(let id=0;id<p.count;id++){
  let handWeight=0,armWeight=0;for(let k=0;k<4;k++){const joint=si.getComponent(id,k),w=sw.getComponent(id,k);if(handBones.has(joint))handWeight+=w;if(joint===armId)armWeight+=w;}
  const world=new T.Vector3().fromBufferAttribute(p,id).applyMatrix4(source.bindMatrix),along=world.sub(wrist).dot(forward);selected.push(handWeight>.10||armWeight>.20&&along>=-.060);
 }
 const mapping=new Map(),indices=[],sourceFaces=[];
 for(let offset=0;offset<g.index.count;offset+=3){const ids=[0,1,2].map(k=>g.index.getX(offset+k));if(ids.some(id=>!selected[id]))continue;sourceFaces.push(offset/3);for(const id of ids){if(!mapping.has(id))mapping.set(id,mapping.size);indices.push(mapping.get(id));}}
 const geometry=new T.BufferGeometry(),sourceVertices=[...mapping.keys()];
 for(const [key,attribute]of Object.entries(g.attributes)){
  if(!['position','normal','uv','color','skinIndex','skinWeight'].includes(key))continue;const values=[];for(const id of sourceVertices)for(let k=0;k<attribute.itemSize;k++)values.push(attribute.getComponent(id,k));const Type=key==='skinIndex'?Uint16Array:Float32Array;geometry.setAttribute(key,new T.BufferAttribute(new Type(values),attribute.itemSize));
 }
 // Current native rig can contain its ten additive helpers. Original joint
 // weights retain exactly their values; only index slots are remapped by name.
 const native=live.skeleton,byName=new Map(native.bones.map((b,i)=>[b.name,i])),joints=geometry.attributes.skinIndex;
 for(let id=0;id<joints.count;id++)for(let k=0;k<4;k++){const index=byName.get(bones[joints.getComponent(id,k)].name);if(index===undefined)throw Error('Bare hand cannot bind a missing native joint');joints.setComponent(id,k,index);}
 geometry.setIndex(indices);geometry.userData={nativeBareHand:true,side,sourceVertices,sourceFaces,offset:0,originalUV:true,originalWeights:true};
 const material=live.material.clone();material.name='Native bare hand skin';if(!geometry.hasAttribute('color'))material.vertexColors=false;
 const mesh=new T.SkinnedMesh(geometry,material);mesh.name='Native bare '+side+' hand and wrist';mesh.position.copy(live.position);mesh.quaternion.copy(live.quaternion);mesh.scale.copy(live.scale);mesh.bind(new T.Skeleton([...native.bones],native.boneInverses.map(m=>m.clone())),source.bindMatrix.clone());mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.visible=false;mesh.userData={nativeBareHand:true,anatomicalHand:true,side};live.parent.add(mesh);return mesh;
}
