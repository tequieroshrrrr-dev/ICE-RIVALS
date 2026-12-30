import {Vector3} from './vendor/three.module.js';
import {recomputeFaceNormals} from './face-surface-normals.js';
import {patches} from './blender-sculpts55.js';

const topology={Skin:[14517,80268],Eye:[360,1920],Iris:[232,1260],Eyebrow:[124,576],Eyelash:[250,1104]};
const applied=new WeakSet();
const failed=reason=>({applied:false,reason,vertices:0});

// Used by both the offline importer and the live model. Values are in metres.
export function validateBlenderPatch55(patch,player){
 if(!patch||typeof patch.playerId!=='string'||!Number.isSafeInteger(patch.ir40)||
    patch.playerId!==player?.id||patch.ir40!==player.ir40)return 'player';
 if(!patch.parts||typeof patch.parts!=='object'||Array.isArray(patch.parts))return 'parts';
 let changed=false;
 for(const [name,edits] of Object.entries(patch.parts)){
  if(!Object.hasOwn(topology,name)||!Array.isArray(edits))return 'parts';
  const seen=new Set();
  for(const row of edits){
   if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite))return 'delta';
   const [i,x,y,z]=row;
   if(!Number.isInteger(i)||i<0||i>=topology[name][0]||seen.has(i))return 'index';
   seen.add(i);
   if(Math.hypot(x,y,z)>.012)return 'distance';
   if(x||y||z)changed=true;
  }
 }
 return changed?null:'empty';
}

function validTriangles(index,before,after,changed){
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3(),m=new Vector3();
 function cross(p,i,j,k,out){
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,k);
  return out.crossVectors(b.sub(a),c.sub(a));
 }
 for(let t=0;t<index.count;t+=3){
  const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
  if(!changed.has(i)&&!changed.has(j)&&!changed.has(k))continue;
  cross(before,i,j,k,n);cross(after,i,j,k,m);
  if(!(n.dot(m)>0))return false;
 }
 return true;
}

// The match renderer removes hidden limbs and lower legs from the body.
// Validate the ordered triangles exported by match-head.js instead of the
// index count of the fully undressed body. Missing head faces still fail.
function matchesHead(index,ref){
 if(!index||index.count%3||index.count>topology.Skin[1])return false;
 const keep=i=>ref.getY(i)>1.415&&Math.abs(ref.getX(i))<.145&&ref.getZ(i)<.21;
 let count=0,signature=2166136261;
 for(let j=0;j<index.count;j+=3){
  const a=index.getX(j),b=index.getX(j+1),c=index.getX(j+2);
  if(Math.max(a,b,c)>=ref.count)return false;
  if(!keep(a)||!keep(b)||!keep(c))continue;
  signature=Math.imul(signature^a,16777619);
  signature=Math.imul(signature^b,16777619);
  signature=Math.imul(signature^c,16777619);count+=3;
 }
 return count===25422&&(signature>>>0)===0x09ad1b20;
}
export function applyBlenderHead55(root,player,patch=patches[player?.id]){
 if(!patch)return failed('empty');
 const reason=validateBlenderPatch55(patch,player);
 if(reason)return failed(reason);
 if(!root?.traverse)return failed('model');
 if(applied.has(root))return failed('applied');
 const meshes=new Map(),pending=[];
 root.traverse(mesh=>{
  const name=mesh.material?.name;
  if(mesh.isSkinnedMesh&&!mesh.userData?.nativeBareHand&&mesh.name!=='Body_foundation'&&Object.hasOwn(topology,name)){
   if(mesh.geometry?.attributes.position?.count===topology[name][0])meshes.set(name,meshes.has(name)?null:mesh);
  }
 });
 const skin=meshes.get('Skin')?.geometry;
 if(!skin)return failed('model');
 const ref=skin.attributes.faceReferencePosition||skin.attributes.scanBasePosition||skin.attributes.position;
 if(!(Math.abs(ref.getZ(5512)-.15973)<.0001)||!matchesHead(skin.index,ref))return failed('model');
 let vertices=0;
 // Stage complete copies. Never damage the cached GLTF or commit half a face.
 for(const [name,edits] of Object.entries(patch.parts)){
  if(!edits.length)continue;
  const mesh=meshes.get(name),src=mesh?.geometry;
  if(!src||(name!=='Skin'&&src.index?.count!==topology[name][1])||src.attributes.normal?.count!==topology[name][0])return failed('model');
  if(applied.has(src))return failed('applied');
  const geometry=src.clone(),p=geometry.attributes.position,changed=new Set();
  for(const [i,dx,dy,dz] of edits){
   if(!dx&&!dy&&!dz)continue;
   const x=p.getX(i)+dx,y=p.getY(i)+dy,z=p.getZ(i)+dz;
   if(!(y>1.415)||name==='Skin'&&!(ref.getY(i)>1.415&&Math.abs(ref.getX(i))<.07&&ref.getZ(i)>.076))return failed('protected');
   p.setXYZ(i,x,y,z);changed.add(i);
  }
  if(!changed.size)continue;
  if(!validTriangles(src.index,src.attributes.position,p,changed))return failed('inverted');
  recomputeFaceNormals({geometry},player.id);
  const normal=geometry.attributes.normal;
  for(let i=0;i<normal.count;i++){
   const length=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i));
   if(!Number.isFinite(length)||changed.has(i)&&Math.abs(length-1)>.001)return failed('normal');
  }
  p.needsUpdate=true;normal.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  vertices+=changed.size;pending.push({mesh,geometry});
 }
 for(const {mesh,geometry} of pending){mesh.geometry=geometry;applied.add(geometry);}
 applied.add(root);
 return {applied:true,reason:null,vertices};
}
