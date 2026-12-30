import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Explicit game-only helpers. The editor never calls these. Original scene
// objects remain attached, so returning to close detail restores the same items.
const staticBatches=new WeakMap(),helmets=new WeakMap(),helmetVariants=new Map(),pixels=new WeakMap(),helmetMaterials=new Map();
const fallback=new THREE.Color(),sampleUV=new THREE.Vector2();
const fixed=value=>Math.round(value*1e7)/1e7;
function relativeMatrix(object,root){
  const chain=[];for(let node=object;node&&node!==root;node=node.parent)chain.unshift(node);
  const result=new THREE.Matrix4();for(const node of chain){if(node.matrixAutoUpdate)node.updateMatrix();result.multiply(node.matrix);}return result;
}
function simpleMaterialKey(material){
  if(Object.hasOwn(material,'onBeforeCompile')||Object.hasOwn(material,'customProgramCacheKey')||Object.keys(material.userData||{}).length)return material.uuid;
  // Untextured arena materials can be equivalent even when authored as separate
  // instances. Keep texture-bearing/custom materials grouped by exact identity.
  if(Object.values(material).some(value=>value?.isTexture))return material.uuid;
  const properties={};
  for(const key of Object.keys(material).sort()){
    if(['id','uuid','name','version','userData','_listeners'].includes(key))continue;
    const value=material[key];
    if(value===null||['number','boolean','string'].includes(typeof value))properties[key]=value;
    else if(value?.isColor)properties[key]=[value.r,value.g,value.b];
    else if(value?.toArray)properties[key]=value.toArray();
    else if(Array.isArray(value)&&value.every(item=>typeof item!=='object'))properties[key]=value;
    else return material.uuid;
  }
  return JSON.stringify(properties);
}

/** Batch only direct, explicitly static opaque children of an approved group. */
export function batchStaticChildren(root){
  if(staticBatches.has(root))return staticBatches.get(root).stats;
  const buckets=new Map(),created=[],hidden=[];
  for(const object of root.children){
    if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||!object.visible||object.children.length||Array.isArray(object.material)||object.material.transparent||Object.hasOwn(object.material,'onBeforeCompile')||Object.hasOwn(object.material,'customProgramCacheKey')||Object.values(object.geometry.morphAttributes).some(attributes=>attributes.length)||Object.hasOwn(object,'onBeforeRender'))continue;
    const drawable=object.geometry.index?.count||object.geometry.attributes.position?.count||0;
    if(object.geometry.drawRange.start!==0||object.geometry.drawRange.count<drawable)continue;
    const key=[simpleMaterialKey(object.material),object.castShadow,object.receiveShadow,object.renderOrder,object.layers.mask].join('|');
    const bucket=buckets.get(key)||[];bucket.push(object);buckets.set(key,bucket);
  }
  for(const sources of buckets.values()){
    if(sources.length<2)continue;
    const geometries=sources.map(object=>{if(object.matrixAutoUpdate)object.updateMatrix();const geometry=object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone();geometry.applyMatrix4(object.matrix);return geometry;});
    const geometry=mergeGeometries(geometries,false);geometries.forEach(item=>item.dispose());
    if(!geometry)continue;
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const source=sources[0],mesh=new THREE.Mesh(geometry,source.material);
    mesh.name='Game static batch · '+(root.name||root.type);mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;mesh.renderOrder=source.renderOrder;mesh.layers.mask=source.layers.mask;
    root.add(mesh);created.push(mesh);
    for(const object of sources){hidden.push(object);object.visible=false;}
  }
  const stats={sourceMeshes:hidden.length,batches:created.length,savedCalls:hidden.length-created.length};
  staticBatches.set(root,{created,hidden,stats});return stats;
}
export function restoreStaticChildren(root){
  const state=staticBatches.get(root);if(!state)return;
  for(const mesh of state.created){mesh.removeFromParent();mesh.geometry.dispose();}
  for(const mesh of state.hidden)mesh.visible=true;staticBatches.delete(root);
}

function imagePixels(texture){
  const image=texture.image;if(!image)return null;
  if(pixels.has(image))return pixels.get(image);
  let result=null;
  if(image.data&&image.width&&image.height)result={data:image.data,width:image.width,height:image.height,channels:image.data.length/(image.width*image.height),scale:image.data instanceof Float32Array?1:1/255};
  else if(typeof document!=='undefined'){
    try{const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);result={data:context.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height,channels:4,scale:1/255};}catch{/* Retain full material detail if its pixels cannot be read. */}
  }
  pixels.set(image,result);return result;
}
function textureSample(texture,geometry,index){
  if(!texture)return null;
  const data=imagePixels(texture),uv=geometry.attributes[texture.channel?'uv'+texture.channel:'uv'];if(!data||!uv)return null;
  sampleUV.fromBufferAttribute(uv,index);texture.updateMatrix();texture.transformUv(sampleUV);
  const x=Math.max(0,Math.min(data.width-1,Math.floor(sampleUV.x*data.width))),y=Math.max(0,Math.min(data.height-1,Math.floor(sampleUV.y*data.height))),offset=(y*data.width+x)*data.channels;
  return [data.data[offset]*data.scale,data.data[offset+Math.min(1,data.channels-1)]*data.scale,data.data[offset+Math.min(2,data.channels-1)]*data.scale];
}
function eligibleHelmetMesh(object){
  const material=object.material;
  if(!object.isMesh||!object.userData.equipmentLODKey||Array.isArray(material)||!material?.isMeshStandardMaterial||material.isMeshPhysicalMaterial||material.transparent||material.alphaTest>0||material.normalMap||material.bumpMap||material.displacementMap||material.emissiveMap||material.emissive.getHex()!==0||Object.hasOwn(material,'onBeforeCompile')||Object.hasOwn(material,'customProgramCacheKey'))return false;
  return [material.map,material.roughnessMap,material.metalnessMap].every(texture=>!texture||(imagePixels(texture)&&object.geometry.attributes[texture.channel?'uv'+texture.channel:'uv']));
}
function materialSignature(material){
  return [material.type,material.color.r,material.color.g,material.color.b,material.roughness,material.metalness,material.side,material.envMap?.uuid||'',material.envMapIntensity,material.map?.uuid||'',material.roughnessMap?.uuid||'',material.metalnessMap?.uuid||''].join(',');
}
function helmetMaterial(source){
  const key=[source.side,source.envMap?.uuid||'',source.envMapIntensity].join('|');if(helmetMaterials.has(key))return helmetMaterials.get(key);
  const material=new THREE.MeshStandardMaterial({name:'Game helmet · sampled surface',vertexColors:true,color:0xffffff,roughness:1,metalness:1,side:source.side,envMap:source.envMap,envMapIntensity:source.envMapIntensity});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 equipmentSurface;\nvarying vec2 vEquipmentSurface;').replace('#include <begin_vertex>','#include <begin_vertex>\nvEquipmentSurface=equipmentSurface;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vEquipmentSurface;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vEquipmentSurface.x;').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=vEquipmentSurface.y;');
  };
  material.customProgramCacheKey=()=> 'game-helmet-sampled-surface-v1';helmetMaterials.set(key,material);return material;
}
function buildHelmetVariant(root,sources,key){
  const geometries=[];
  for(const object of sources){
    const material=object.material,geometry=object.geometry.index?object.geometry.toNonIndexed():object.geometry.clone(),colors=new Float32Array(geometry.attributes.position.count*3),surface=new Float32Array(geometry.attributes.position.count*2),sourceColor=geometry.attributes.color;
    for(let index=0;index<geometry.attributes.position.count;index++){
      const color=textureSample(material.map,geometry,index);
      fallback.copy(material.color);if(color){const textureColor=new THREE.Color().setRGB(...color,material.map.colorSpace);fallback.multiply(textureColor);}
      if(material.vertexColors&&sourceColor)fallback.multiply(new THREE.Color().fromBufferAttribute(sourceColor,index));
      colors.set([fallback.r,fallback.g,fallback.b],index*3);
      const roughness=textureSample(material.roughnessMap,geometry,index),metalness=textureSample(material.metalnessMap,geometry,index);
      surface[index*2]=material.roughness*(roughness?.[1]??1);surface[index*2+1]=material.metalness*(metalness?.[2]??1);
    }
    for(const attribute of Object.keys(geometry.attributes))if(!['position','normal'].includes(attribute))geometry.deleteAttribute(attribute);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setAttribute('equipmentSurface',new THREE.Float32BufferAttribute(surface,2));
    geometry.applyMatrix4(relativeMatrix(object,root));geometries.push(geometry);
  }
  const geometry=mergeGeometries(geometries,false);geometries.forEach(item=>item.dispose());if(!geometry)return null;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const variant={geometry,material:helmetMaterial(sources[0].material)};helmetVariants.set(key,variant);return variant;
}

/** At >8 m microhardware textures are sampled into one rigid surface draw. */
export function updateGameHelmetDetail(root,distance,{enabled=false,threshold=8}={}){
  if(!root?.userData.fittedAsset||root.name!=='downloaded-hockey-helmet')return null;
  let state=helmets.get(root);
  if(!enabled||distance<=threshold){
    if(state?.active){for(const source of state.sources)source.visible=true;state.mesh.visible=false;state.active=false;}
    return state?.stats||null;
  }
  if(!state){
    const sources=[];root.traverseVisible(object=>{if(eligibleHelmetMesh(object))sources.push(object);});
    if(sources.length<2)return null;
    // Different environments/sides require separate draws; do not silently
    // merge a customised shader into a different material's lighting model.
    if(sources.some(source=>source.material.side!==sources[0].material.side||source.material.envMap!==sources[0].material.envMap||source.material.envMapIntensity!==sources[0].material.envMapIntensity))return null;
    const mesh=new THREE.Mesh(sources[0].geometry,sources[0].material);mesh.name='Game far helmet surface';mesh.castShadow=sources.some(source=>source.castShadow);mesh.receiveShadow=sources.some(source=>source.receiveShadow);root.add(mesh);
    state={sources,mesh,active:false,signature:null,stats:{sourceMeshes:sources.length,batches:1,savedCalls:sources.length-1}};helmets.set(root,state);
  }
  const signature=state.sources.map(object=>[object.geometry.uuid,object.geometry.attributes.position.version,materialSignature(object.material)].join('|')).join(';');
  if(signature!==state.signature){
    const key=state.sources.map(object=>[object.geometry.uuid,object.geometry.attributes.position.version,relativeMatrix(object,root).elements.map(fixed).join(','),materialSignature(object.material)].join('|')).join(';');
    const variant=helmetVariants.get(key)||buildHelmetVariant(root,state.sources,key);if(!variant)return null;
    state.mesh.geometry=variant.geometry;state.mesh.material=variant.material;state.signature=signature;
  }
  for(const source of state.sources)source.visible=false;state.mesh.visible=true;state.active=true;return state.stats;
}
