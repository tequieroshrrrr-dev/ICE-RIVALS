import * as T from './vendor/three.module.js';
let fibreAtlas;
function atlas(){
 if(fibreAtlas)return fibreAtlas;
 const width=64,height=128,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const t=y/(height-1),u=(x+.5)/width,edge=Math.sin(Math.PI*u)**.7,
   fibres=.35+.65*(.5+.5*Math.sin(x*3.7+Math.sin(y*.11)*.3)),tip=1-T.MathUtils.smoothstep(t,.68,1),i=(y*width+x)*4;
  data[i]=data[i+1]=data[i+2]=Math.round(225+30*fibres);data[i+3]=Math.round(255*edge*fibres*tip);
 }
 fibreAtlas=new T.DataTexture(data,width,height,T.RGBAFormat);fibreAtlas.colorSpace=T.SRGBColorSpace;
 fibreAtlas.generateMipmaps=true;fibreAtlas.minFilter=T.LinearMipmapLinearFilter;fibreAtlas.needsUpdate=true;
 fibreAtlas.name='ovechkin-salt-pepper-fibres';return fibreAtlas;
}
function sampler(body,accept){
 const p=body.geometry.attributes.position,n=body.geometry.attributes.normal,
  rest=body.geometry.attributes.faceReferencePosition||body.geometry.attributes.scanBasePosition||p,
  indices=body.geometry.index?.array||Array.from({length:p.count},(_,i)=>i),triangles=[];
 let area=0;
 for(let i=0;i<indices.length;i+=3){
  const ids=[indices[i],indices[i+1],indices[i+2]],r=ids.map(k=>new T.Vector3().fromBufferAttribute(rest,k)),center=r[0].clone().add(r[1]).add(r[2]).multiplyScalar(1/3);
  if(!accept(center))continue;
  const points=ids.map(k=>new T.Vector3().fromBufferAttribute(p,k));
  area+=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).length()*.5;
  triangles.push({ids,area});
 }
 return random=>{
  if(!area)return null;const wanted=random()*area;let lo=0,hi=triangles.length-1;
  while(lo<hi){const mid=(lo+hi)>>1;if(triangles[mid].area<wanted)lo=mid+1;else hi=mid;}
  const {ids}=triangles[lo],s=Math.sqrt(random()),b=[1-s,s*(1-random()),0];b[2]=1-b[0]-b[1];
  const point=new T.Vector3(),normal=new T.Vector3(),original=new T.Vector3();
  ids.forEach((k,i)=>{point.addScaledVector(new T.Vector3().fromBufferAttribute(p,k),b[i]);normal.addScaledVector(new T.Vector3().fromBufferAttribute(n,k),b[i]);original.addScaledVector(new T.Vector3().fromBufferAttribute(rest,k),b[i]);});
  return accept(original)?{point,normal:normal.normalize(),rest:original}:null;
 };
}
const hairline=p=>{
 const a=Math.atan2(p.x,p.z-.03),front=Math.max(0,Math.cos(a)),back=Math.max(0,-Math.cos(a));
 return 1.54+front*.0855-back*.005+Math.sin(a)**2*.001;
};
export const helmetHairVisible=p=>p.y<1.552&&Math.abs(p.x)>.054||p.y<1.575&&p.z<-.026;
const beardRegion=p=>{
 const x=Math.abs(p.x),y=p.y,z=p.z;
 if(x>.074||y<1.437||y>1.548||z<.055)return false;
 const moustache=x<.030&&y>1.497&&y<1.509&&z>.140;
 const sideburn=x>.053&&y>1.502&&y<1.542&&z<.09;
 const cheek=y<1.490+x*.42&&z>.056;
 const lip=x<.029&&y>1.478&&y<1.496;
 return moustache||sideburn||(cheek&&!lip);
};

function cards(body,params,kind,count){
 const beard=kind==='beard',sample=sampler(body,beard?beardRegion:p=>p.y>hairline(p)&&p.y>1.52&&(!params.helmeted||helmetHairVisible(p))),
  head=Math.max(0,body.skeleton.bones.findIndex(b=>b.name==='head')),
  P=[],N=[],UV=[],C=[],J=[],W=[],I=[],steps=3;
 let seed=8471214;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const palette=(beard?['#51554f','#8d9088','#c3c2b5']:['#535953','#9ea197','#d2d1c4']).map(c=>new T.Color(c));
 for(let k=0,tries=0;k<count&&tries<count*8;tries++){
  const hit=sample(random);if(!hit)continue;k++;
  const {point,normal,rest}=hit,top=normal.y>.5,
   length=(beard?(params.beardLengthMM??5.5):(top?params.hairHeightMM??7:3.8))*.001*(.7+random()*.5),
   flow=(beard?new T.Vector3(Math.sign(rest.x)*.07,-1,-.1):new T.Vector3(-.12,top?.65:-.65,-.7));
  flow.addScaledVector(normal,-flow.dot(normal)).normalize();
  const across=new T.Vector3().crossVectors(flow,normal).normalize(),width=(beard?.0008:.00065)*(.7+random()*.6),
   tone=palette[Math.floor(random()*palette.length)].clone().multiplyScalar(.9+random()*.16),begin=P.length/3;
  for(let j=0;j<=steps;j++){
   const t=j/steps,lift=.00045+length*(beard?.36:.32)*Math.sin(t*Math.PI*.6),
    center=point.clone().addScaledVector(flow,length*t).addScaledVector(normal,lift);
   for(const side of [-1,1]){const q=center.clone().addScaledVector(across,side*width*(1-.8*t));
    P.push(...q.toArray());N.push(...normal.toArray());UV.push(side<0?0:1,t);C.push(tone.r,tone.g,tone.b);J.push(head,0,0,0);W.push(1,0,0,0);}
   if(j){const id=begin+j*2;I.push(id-2,id-1,id,id-1,id+1,id);}
  }
 }
 const geometry=new T.BufferGeometry();
 for(const [name,array,size,Type]of [['position',P,3,Float32Array],['normal',N,3,Float32Array],['uv',UV,2,Float32Array],['color',C,3,Float32Array],['skinIndex',J,4,Uint16Array],['skinWeight',W,4,Float32Array]])geometry.setAttribute(name,new T.BufferAttribute(new Type(array),size));
 geometry.setIndex(I);geometry.computeBoundingSphere();
 const material=new T.MeshStandardMaterial({map:atlas(),vertexColors:true,roughness:beard?.90:.78,metalness:0,alphaTest:.20,side:T.DoubleSide}),mesh=new T.SkinnedMesh(geometry,material);
 mesh.name='ovechkin-'+kind+'-'+count;mesh.bind(body.skeleton,body.bindMatrix.clone());mesh.frustumCulled=false;
 mesh.userData.cards=I.length/(steps*6);return mesh;
}
function lod(body,params,kind){
 const node=new T.LOD(),counts=kind==='beard'?[3200,600,80]:[1200,240,32];
 for(const [i,distance]of [0,1.6,4.5].entries())node.addLevel(cards(body,params,kind,counts[i]),distance);
 const head=body.skeleton.bones.find(b=>b.name==='head'),origin=new T.Vector3(),view=new T.Vector3();
 // The mesh vertices are in bind space, while the LOD group is at the player's
 // feet. Measure from the animated head without moving the mesh transform.
 node.update=camera=>{
  if(head)head.getWorldPosition(origin);else body.getWorldPosition(origin);
  const distance=camera.getWorldPosition(view).distanceTo(origin)/(camera.zoom||1);
  let level=0;for(let i=1;i<node.levels.length;i++)if(distance>=node.levels[i].distance)level=i;
  node._currentLevel=level;node.levels.forEach((entry,i)=>{entry.object.visible=i===level;});
 };
 node.name='ovechkin-'+kind+'-lod';return node;
}
export function createOvechkinHair(body,params,baseFactory){
 const group=baseFactory(body,{...params,hair:'swept',hairStrands:0,smoothHairline:true});
 for(const cap of group.children)if(cap.isMesh){const p=cap.geometry.attributes.position,uv=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i)-1.565,z=p.getZ(i)-.03;uv.push(.5+Math.atan2(x,z)/(2*Math.PI),Math.acos(T.MathUtils.clamp(y/Math.hypot(x,y,z),-1,1))/Math.PI);}
  cap.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 }
 if(params.helmeted)for(const cap of group.children){
  if(!cap.isMesh)continue;const p=cap.geometry.attributes.position,ids=cap.geometry.index.array,keep=[];
  for(let i=0;i<ids.length;i+=3)if([ids[i],ids[i+1],ids[i+2]].every(k=>helmetHairVisible(new T.Vector3().fromBufferAttribute(p,k))))keep.push(ids[i],ids[i+1],ids[i+2]);
  cap.geometry.setIndex(keep);cap.geometry.computeBoundingSphere();
 }
 group.name='ovechkin-short-grey-groom';group.add(lod(body,params,'hair'));return group;
}
export function createOvechkinBeard(body,params){
 const group=new T.Group();group.name='ovechkin-grey-beard';
 if(params.beard!=='none')group.add(lod(body,params,'beard'));return group;
}
