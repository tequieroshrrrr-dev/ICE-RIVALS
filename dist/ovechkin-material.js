import * as T from './vendor/three.module.js';
export const OVECHKIN_PBR_ASSETS=Object.freeze({
 baseColor:'./assets/face-identity/ovechkin-v1/basecolor.png',
 normal:'./assets/face-identity/ovechkin-v1/normal.png',
 roughness:'./assets/face-identity/ovechkin-v1/roughness.png'
});
let pending;
const states=new WeakMap(),inheritedOriginals=new WeakMap();
export const getOvechkinMaterialState=material=>states.get(material);
export function cloneFaceSkinMaterial(source){const material=source.clone(),state=states.get(source);if(state)inheritedOriginals.set(material,state.original);return material;}
function textures(){
 if(!pending){const loader=new T.TextureLoader();pending=Promise.all(Object.entries(OVECHKIN_PBR_ASSETS).map(async([key,url])=>{
  const texture=await loader.loadAsync(url);texture.flipY=false;
  texture.colorSpace=key==='baseColor'?T.SRGBColorSpace:T.NoColorSpace;
  texture.anisotropy=4;texture.name='ovechkin-v1-'+key;return [key,texture];
 })).then(Object.fromEntries).catch(error=>{pending=null;throw error;});}
 return pending;
}
// Atomic assignment: a failed download leaves the previous material intact.
export function applyOvechkinMaterial(material,player,params){
 if(player.id!=='rus-ovechkin')return null;
 let state=states.get(material);
 const metadata=()=>{if(state)material.userData.ovechkinPBR={revision:1,status:state.status,active:state.active,photoIndependent:true,error:state.error};};
 if(params.skinMaterial!=='ovechkin-pbr-v1'){
  if(state){state.active=false;Object.assign(material,state.original);material.needsUpdate=true;metadata();}return null;
 }
 const assign=maps=>{material.map=maps.baseColor;material.normalMap=maps.normal;material.roughnessMap=maps.roughness;material.color.set(params.skinColor);material.roughness=params.skinRoughness;material.normalScale?.setScalar(params.skinNormalStrength);material.metalness=0;material.needsUpdate=true;};
 if(!state||state.status==='fallback'){state={revision:1,status:'loading',photoIndependent:true,active:true,original:state?.original||inheritedOriginals.get(material)||{map:material.map,normalMap:material.normalMap,roughnessMap:material.roughnessMap}};states.set(material,state);metadata();
  state.ready=textures().then(maps=>{
   state.maps=maps;if(state.active)assign(maps);state.status='ready';metadata();return state;
  }).catch(error=>{state.status='fallback';state.error=error.message;metadata();console.warn('OVECHKIN_PBR_FALLBACK',error.message);return state;});
 }else{state.active=true;if(state.maps)assign(state.maps);metadata();}
 return state;
}

export function configureOvechkinEyes(root,player,params){
 if(player.id!=='rus-ovechkin')return;
 root.traverse(mesh=>{
  if(!mesh.isMesh||!['Eye','Iris','Cornea','Eyebrow'].includes(mesh.material?.name))return;
  if(params&&params.skinMaterial!=='ovechkin-pbr-v1'){
   const defaults=mesh.userData.ovechkinEyeDefaults;if(defaults){mesh.material.roughness=defaults.roughness;mesh.material.opacity=defaults.opacity;mesh.receiveShadow=defaults.receiveShadow;if(mesh.material.name==='Eyebrow'){mesh.visible=defaults.visible;mesh.material.color.setHex(defaults.color);}}return;
  }
  if(!mesh.userData.ovechkinEyeMaterial){mesh.material=mesh.material.clone();mesh.userData.ovechkinEyeMaterial=true;}
  mesh.userData.ovechkinEyeDefaults||={roughness:mesh.material.roughness,opacity:mesh.material.opacity,receiveShadow:mesh.receiveShadow,visible:mesh.visible,color:mesh.material.color.getHex()};
  const material=mesh.material;mesh.receiveShadow=true;mesh.castShadow=false;
  material.metalness=0;
  if(material.name==='Cornea'){material.opacity=.035;material.roughness=.12;material.depthWrite=false;}
  else if(material.name==='Eye')material.roughness=.34;
  else if(material.name==='Iris')material.roughness=.38;
  else{mesh.visible=true;material.color.set('#77756d');material.roughness=.9;}
  material.needsUpdate=true;
 });
 updateOvechkinPupils(root,player,params);
}

// A dark pupil remains geometry, independent of the generic eye atlas. Follow
// the already-fitted iris, including imported prepared heads, in bind space.
export function updateOvechkinPupils(root,player,params){
 if(player.id!=='rus-ovechkin')return null;
 let iris;root.traverse(mesh=>{if(mesh.isSkinnedMesh&&mesh.material?.name==='Iris')iris=mesh;});
 if(!iris)return null;
 let pupils=root.getObjectByName('ovechkin-pupils');
 if(!pupils){
  const geometry=new T.BufferGeometry(),positions=[],uv=[],index=[];
  for(let side=0;side<2;side++){const start=positions.length/3;positions.push(0,0,0);uv.push(.5,.5);for(let i=0;i<=32;i++){positions.push(0,0,0);uv.push(.5+Math.cos(i/32*Math.PI*2)*.5,.5+Math.sin(i/32*Math.PI*2)*.5);if(i)index.push(start,start+i,start+i+1);}}
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
  const head=Math.max(0,iris.skeleton.bones.findIndex(b=>b.name==='head'));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(Array.from({length:positions.length/3*4},(_,i)=>i%4===0?head:0),4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(Array.from({length:positions.length/3*4},(_,i)=>i%4===0?1:0),4));
  pupils=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({name:'PlayerPupil',color:'#08090a',roughness:.4,metalness:0}));pupils.name='ovechkin-pupils';pupils.bind(iris.skeleton,iris.bindMatrix.clone());pupils.frustumCulled=false;root.add(pupils);
 }
 pupils.visible=!params||params.skinMaterial==='ovechkin-pbr-v1';
 const source=iris.geometry.attributes.position,p=pupils.geometry.attributes.position;
 for(const [side,start]of [[-1,0],[1,34]]){
  let x=0,y=0,z=-Infinity,count=0;
  for(let i=0;i<source.count;i++)if(Math.sign(source.getX(i))===side){x+=source.getX(i);y+=source.getY(i);z=Math.max(z,source.getZ(i));count++;}
  if(!count)continue;x/=count;y/=count;z+=.00012;p.setXYZ(start,x,y,z);
  for(let i=0;i<=32;i++){const angle=i/32*Math.PI*2;p.setXYZ(start+i+1,x+Math.cos(angle)*.00245,y+Math.sin(angle)*.00245,z);}
 }
 p.needsUpdate=true;pupils.geometry.computeVertexNormals();pupils.geometry.computeBoundingSphere();return pupils;
}
