import {mountHead} from './match-head.js';
import * as T from './vendor/three.module.js';
export function decodeHeads(buf){
 const map=new Map();
 for(let off=0;off<buf.byteLength;){
  const [id,n,count]=new Uint32Array(buf,off,3);off+=12;
  const pos=new Int16Array(buf,off,n*6),raw=new Uint8Array(buf,off,n*12),norm=new Int8Array(buf,off,n*12);
  const g=new T.BufferGeometry(),a=new Float32Array(n*3),b=new Float32Array(n*3),c=new Float32Array(n*3);
  for(let i=0;i<n;i++)for(let j=0;j<3;j++){
   a[i*3+j]=pos[i*6+j]/10000;b[i*3+j]=norm[i*12+6+j]/127;c[i*3+j]=(raw[i*12+9+j]/255)**2.2;
  }
  for(const [key,data] of [['position',a],['normal',b],['color',c]])g.setAttribute(key,new T.BufferAttribute(data,3));
  g.setIndex(new T.BufferAttribute(new Uint16Array(buf,off+n*12,count),1));map.set(id,g);
  off=(off+12*n+2*count+3)&~3;
 }
 return map;
}
export async function heads(){
 const r=await fetch(new URL('./assets/ir40/bench.irb',import.meta.url));
 return decodeHeads(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
// The roster face replaces the compact model's skin all the way down to
// the chin. Keep a neck on the seated body so looking sideways cannot lift
// it out of the collar. Both poses use their own baked skeletal landmarks.
const segments=16,sections=[[-.62,.073,.069],[-.1,.066,.062],[.36,.057,.056],[.72,.053,.052],[1,.044,.041]];
function neckSurface(actor){
 const pivot=actor.group.userData.eye.clone().sub(new T.Vector3(0,.031,.021));
 const axis=pivot.clone().sub(actor.neck).normalize();
 const forward=new T.Vector3(0,-axis.z,axis.y).normalize();
 const positions=[],indices=[];
 for(const [r,[t,width,depth]] of sections.entries()){
  const center=actor.neck.clone().lerp(pivot,t);
  for(let j=0;j<segments;j++){
   const angle=j*2*Math.PI/segments,v=center.clone().addScaledVector(forward,depth*Math.cos(angle));
   positions.push(v.x+width*Math.sin(angle),v.y,v.z);
   if(r){
    const a=(r-1)*segments+j,b=(r-1)*segments+(j+1)%segments;
    indices.push(a,b,a+segments,b,b+segments,a+segments);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
 return g;
}
function bridgeNeck(body,indices,actor,fist,head){
 if(!actor.neck||!fist.neck||!body.morphAttributes.position?.length)return;
 const base=neckSurface(actor),target=neckSurface(fist),offset=body.attributes.position.count;
 // Sample the player's original neck before the detailed face is mounted.
 const {position:p,color:c}=head.attributes,tint=new T.Color(0,0,0);
 let count=0;
 for(let i=0;c&&i<p.count;i++){
  if(Math.abs(p.getX(i))>.06||p.getY(i)>-.09||p.getY(i)<-.14||p.getZ(i)>.025||c.getX(i)<.12)continue;
  tint.r+=c.getX(i);tint.g+=c.getY(i);tint.b+=c.getZ(i);count++;
 }
 if(count)tint.multiplyScalar(1/count);else tint.setHex(0xab7d68);
 const colors=new T.BufferAttribute(new Float32Array(base.attributes.position.count*3),3);
 for(let i=0;i<colors.count;i++)colors.setXYZ(i,tint.r,tint.g,tint.b);
 function append(a,b){
  const array=new Float32Array(a.array.length+b.array.length);
  array.set(a.array);array.set(b.array,a.array.length);
  return new T.BufferAttribute(array,3);
 }
 // Keep the existing body draw call, morph targets and shader.
 body.setAttribute('color',append(body.attributes.color,colors));
 for(const name of ['position','normal']){
  body.setAttribute(name,append(body.attributes[name],base.attributes[name]));
  body.morphAttributes[name][0]=append(body.morphAttributes[name][0],target.attributes[name]);
 }
 for(const i of base.index.array)indices.push(offset+i);
 base.dispose();target.dispose();
 body.computeBoundingSphere();
}
export function attach(actor,fist,geo,human,player){
 if(!geo)return;
 const eye=actor.group.userData.eye;
 const head=actor.head=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58}));
 const detailed=human&&player&&mountHead(human,player,head,geo,'bench');
 for(const mesh of actor.group.children){
  if(mesh.name.startsWith('Baked groom'))mesh.visible=false;
  if(mesh.name!=='Baked anatomical body and separate equipment')continue;
  const g=mesh.geometry,p=g.attributes.position,idx=g.index.array,out=[];
  const keep=i=>p.getY(i)<eye.y-.103||Math.abs(p.getX(i)-eye.x)>.218||Math.abs(p.getZ(i)-eye.z)>.24;
  for(let i=0;i<idx.length;i+=3)if(keep(idx[i])&&keep(idx[i+1])&&keep(idx[i+2]))out.push(idx[i],idx[i+1],idx[i+2]);
  if(detailed)bridgeNeck(g,out,actor,fist,geo);
  g.setIndex(out);
 }
 head.name='Roster helmet and face';head.position.copy(eye);actor.group.add(head);actor.fistEye=fist.group.userData.eye;
}
