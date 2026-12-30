import * as THREE from './vendor/three.module.js';

// The exposed calf is a fitted textile layer sharing the anatomical skinning.
// It must not inherit the skin's portrait map, gloss or dark vertex tint.
export function addGoalieCompressionLayer(root,cloth,team){
  let body;root.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='Skin')body=o;});
  if(!body)return;
  const source=body.geometry,p=source.attributes.position,index=source.index;
  const keep=[],covered=[],weights=source.attributes.skinWeight,indices=source.attributes.skinIndex;
  const lower=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    let legWeight=0;
    for(let j=0;j<4;j++)if(/^(thigh|calf|foot|ball)_/.test(body.skeleton.bones[indices.array[i*4+j]]?.name||''))legWeight+=weights.array[i*4+j];
    lower[i]=p.getY(i)<.84&&legWeight>.85?1:0;
  }
  for(let i=0;i<index.count;i+=3){
    const tri=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    if(tri.every(j=>lower[j]))covered.push(...tri);else keep.push(...tri);
  }
  if(!covered.length)return;
  const geometry=source.clone();geometry.setIndex(covered);geometry.deleteAttribute('color');
  const positions=geometry.attributes.position,normals=geometry.attributes.normal,uv=geometry.attributes.uv;
  for(let i=0;i<p.count;i++){
    positions.setXYZ(i,p.getX(i)+normals.getX(i)*.0015,p.getY(i)+normals.getY(i)*.0015,p.getZ(i)+normals.getZ(i)*.0015);
    if(uv)uv.setXY(i,Math.atan2(p.getX(i)-Math.sign(p.getX(i))*.13,p.getZ(i)-.01)/(Math.PI*2)*2,p.getY(i)*3);
  }
  const material=new THREE.MeshStandardMaterial({name:'Goalie compression textile',color:team==='RUS'?0xa61124:0x202733,roughness:1,metalness:0});
  if(cloth)cloth(material,'shorts');
  const layer=new THREE.SkinnedMesh(geometry,material);layer.name='goalie-compression-leggings';
  layer.userData.hockeyLayer='goalie-base';layer.position.copy(body.position);layer.quaternion.copy(body.quaternion);layer.scale.copy(body.scale);
  layer.bind(body.skeleton,body.bindMatrix.clone());layer.castShadow=true;layer.frustumCulled=false;
  body.geometry=source.clone();body.geometry.setIndex(keep);body.parent.add(layer);
  return layer;
}
