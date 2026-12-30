import * as T from './vendor/three.module.js';
import {createScalpSampler,scalpSignedDistance,scalpHairline,SCALP_ORIGIN} from './hair-groom-shapes.js';
import {createHairFibreMaterial} from './hair-fibre-material.js';

const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep;
const seeded=initial=>{let s=initial>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
const value=(v,fallback,min,max)=>clamp(Number.isFinite(Number(v))?Number(v):fallback,min,max);
const grayAmount=p=>value(p.hairGray,.65,0,1);

// This material shades one real tapered strand per ribbon. It never samples a
// clump photograph, so neither baked streaks nor card-sized grey tiles exist.
function fibreMaterial(){
 const material=createHairFibreMaterial({color:'#ffffff',kind:'scalp',alpha:false});
 material.name='hair-fibre-scalp-individual-v2';material.roughness=.72;
 // The renderer already uses MSAA on the actual geometric edges. A second
 // alpha-to-coverage pass erased these subpixel strand bodies during review.
 material.specularIntensity=.20;material.sheen=0;material.alphaTest=0;material.alphaToCoverage=false;
 material.customProgramCacheKey=()=> 'scalp-individual-opaque-v3';return material;
}

// A very thin, separate follicle layer fills unresolved subpixel roots. Noise
// is continuous in original scalp coordinates: no UV tiles, atlas rows, bands,
// or repeating longitudinal colour. Alpha holes retain skin between follicles.
function rootMaterial(){
 const material=createHairFibreMaterial({color:'#ffffff',kind:'scalp',alpha:false});
 material.name='hair-fibre-scalp-micro-roots-v2';material.roughness=.88;
 material.specularIntensity=.12;material.sheen=0;material.alphaTest=.055;material.alphaToCoverage=true;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`
   #include <common>
   attribute vec3 groomRest; attribute float groomDensity;
   varying vec3 vFollicleRest; varying float vFollicleDensity;
  `).replace('#include <begin_vertex>','#include <begin_vertex>\nvFollicleRest=groomRest;vFollicleDensity=groomDensity;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
   #include <common>
   varying vec3 vFollicleRest; varying float vFollicleDensity;
   float follicleHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
   float follicleNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(follicleHash(i),follicleHash(i+vec3(1,0,0)),f.x),mix(follicleHash(i+vec3(0,1,0)),follicleHash(i+vec3(1,1,0)),f.x),f.y),
     mix(mix(follicleHash(i+vec3(0,0,1)),follicleHash(i+vec3(1,0,1)),f.x),mix(follicleHash(i+vec3(0,1,1)),follicleHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  `).replace('#include <alphatest_fragment>',`
   float rootGrain=follicleNoise(vFollicleRest*2150.)*.66+follicleNoise(vFollicleRest*4127.+17.3)*.34;
   float rootCoverage=smoothstep(.28,.70,rootGrain)*vFollicleDensity;
   diffuseColor.a*=rootCoverage;
   diffuseColor.rgb*=.78+rootGrain*.36;
   #include <alphatest_fragment>
  `);
 };
 material.customProgramCacheKey=()=> 'scalp-nonperiodic-roots-v2';return material;
}

function rootProbability(point,params){
 const edge=smooth(scalpSignedDistance(point,params),-.0025,.0065);
 const irregular=.88+.12*Math.sin(point.x*173+Math.sin(point.z*91)*2.3)*Math.sin(point.z*137+point.y*71);
 return edge*irregular;
}

function collectRoots(sampler,params,count){
 const random=seeded((params.hairSeed??31072)^0x41d48a57),roots=[];
 for(let tries=0;roots.length<count&&tries<count*5;tries++){
  const hit=sampler.sample(random);if(!hit||random()>rootProbability(hit.rest,params))continue;
  roots.push({...hit,variation:random(),phase:random()*Math.PI*2,bend:random()-.5,
   hue:random(),grey:random(),glint:random(),width:random(),lift:random()});
 }
 return roots;
}

function addCoverage(sampler,params,arrays,base,head){
 const {P,N,UV,C,J,W,I,R,D}=arrays,startIndex=I.length;
 for(const tri of sampler.surfaceTriangles){
  const input=tri.rest.map((r,k)=>({r,p:tri.points[k],n:tri.normals[k]})),poly=[];
  for(let k=0;k<3;k++){
   const a=input[k],b=input[(k+1)%3],da=scalpSignedDistance(a.r,params)+.0025,db=scalpSignedDistance(b.r,params)+.0025;
   if(da>=0)poly.push(a);
   if((da>=0)!==(db>=0)){const t=da/(da-db);poly.push({r:a.r.clone().lerp(b.r,t),p:a.p.clone().lerp(b.p,t),n:a.n.clone().lerp(b.n,t)});}
  }
  if(poly.length<3)continue;const first=P.length/3;
  for(const v of poly){
   const n=v.n.clone().normalize(),p=v.p.clone().addScaledVector(n,.000085),side=clamp(Math.abs(v.r.x)/.075,0,1),
    tone=base.clone().multiplyScalar(.52).lerp(new T.Color('#707272'),grayAmount(params)*(.38+.15*side));
   P.push(p.x,p.y,p.z);N.push(n.x,n.y,n.z);UV.push(0,0);C.push(tone.r,tone.g,tone.b);
   J.push(head,0,0,0);W.push(1,0,0,0);R.push(v.r.x,v.r.y,v.r.z);
   // Sideburns use only actual fibres. A coverage surface here would reveal a
   // geometric patch boundary against the temple even with a feathered mask.
   D.push(rootProbability(v.r,params)*smooth(v.r.y-scalpHairline(v.r,params),0,.009)*value(params.hairDensity,1,.25,1.5)*.32);
  }
  for(let k=1;k+1<poly.length;k++)I.push(first,first+k,first+k+1);
 }
 return I.length-startIndex;
}

function buildLevel(body,params,sampler,roots,level,count){
 const P=[],N=[],UV=[],C=[],J=[],W=[],I=[],R=[],D=[],samples=[],steps=level===0?3:level===1?2:1,
  head=body.skeleton.bones.findIndex(b=>/^(head|mixamorighead)$/i.test(b.name)),base=new T.Color(params.hairColor||'#747570'),
  grayPalette=['#bfbfbf','#a0a1a1','#7d8080'].map(c=>new T.Color(c)),height=value(params.hairHeightMM,5,.7,20)*.001;
 let greyCount=0;
 for(let k=0;k<Math.min(count,roots.length);k++){
  const root=roots[k],{rest,point,normal}=root,nRest=rest.clone().sub(SCALP_ORIGIN).normalize(),
   top=smooth(nRest.y,.25,.72),sideburn=rest.y<1.565&&rest.z>.06,
   length=height*(1.75+root.variation*1.45)*(sideburn?.30:.60+.40*top),
   flowRest=sideburn?new T.Vector3(Math.sign(rest.x)*.05,-1,-.12):new T.Vector3(-.17+root.bend*.40,-(1-top)*.78,-.92);
  flowRest.addScaledVector(nRest,-flowRest.dot(nRest)).normalize();
  const crossRest=new T.Vector3().crossVectors(flowRest,nRest).normalize(),rotation=root.bend*.56;
  flowRest.multiplyScalar(Math.cos(rotation)).addScaledVector(crossRest,Math.sin(rotation)).normalize();
  crossRest.crossVectors(flowRest,nRest).normalize();
  const temple=(1-top)*clamp(Math.abs(rest.x)/.075,0,1),grey=root.grey<clamp(grayAmount(params)+grayAmount(params)*(1-grayAmount(params))*.32*temple,0,1),
   tone=grey?grayPalette[root.hue<.15?0:root.hue<.72?1:2].clone().multiplyScalar(.94+root.glint*.12):base.clone().multiplyScalar(.65+root.hue*.25),
   width=(.000075+root.width*.000035)*(level===0?1:level===1?2.2:3.8),first=P.length/3,path=[];
  if(grey)greyCount++;
  for(let j=0;j<=steps;j++){
   const t=j/steps,reference=rest.clone().addScaledVector(flowRest,length*.85*t)
    .addScaledVector(crossRest,Math.sin(root.phase+t*2.8)*length*.08*t*t),
    skin=j?sampler.project(reference,root):root,
    lift=.000035+length*((.13+root.lift*.11)*Math.sin(t*Math.PI*.63)+.08*t*t),
    center=skin.point.clone().addScaledVector(skin.normal,params.helmeted?Math.min(lift,.0012):lift);
   path.push({center,normal:skin.normal});
  }
  for(let j=0;j<=steps;j++){
   const t=j/steps,{center,normal:n}=path[j],tangent=path[Math.min(steps,j+1)].center.clone().sub(path[Math.max(0,j-1)].center).normalize(),
    across=new T.Vector3().crossVectors(tangent,n).normalize(),taper=j===steps?.008:1-.18*t,
    shade=.9+.10*smooth(t,0,.4),shading=n.clone().addScaledVector(tangent,-n.dot(tangent)).normalize();
   for(const side of [-1,1]){
    const p=center.clone().addScaledVector(across,side*width*taper);
    P.push(p.x,p.y,p.z);N.push(shading.x,shading.y,shading.z);UV.push(side<0?0:1,t);
    C.push(tone.r*shade,tone.g*shade,tone.b*shade);J.push(head,0,0,0);W.push(1,0,0,0);R.push(rest.x,rest.y,rest.z);D.push(1);
   }
   if(j){const id=first+j*2;I.push(id-2,id-1,id,id-1,id+1,id);}
  }
  if(k<64)samples.push({triangle:root.indices,barycentric:root.barycentric,point:point.toArray(),normal:normal.toArray(),rest:rest.toArray(),firstVertex:first,length,width});
 }
 const strandIndices=I.length,coverageIndices=level===0?0:addCoverage(sampler,params,{P,N,UV,C,J,W,I,R,D},base,head),geometry=new T.BufferGeometry();
 for(const [name,array,size,Type]of [['position',P,3,Float32Array],['normal',N,3,Float32Array],['uv',UV,2,Float32Array],['color',C,3,Float32Array],
  ['skinIndex',J,4,Uint16Array],['skinWeight',W,4,Float32Array],['groomRest',R,3,Float32Array],['groomDensity',D,1,Float32Array]])geometry.setAttribute(name,new T.BufferAttribute(new Type(array),size));
 geometry.setIndex(I);geometry.addGroup(0,strandIndices,0);if(coverageIndices)geometry.addGroup(strandIndices,coverageIndices,1);geometry.computeBoundingSphere();
 geometry.userData={cards:0,fibres:Math.min(count,roots.length),grayFibres:greyCount,triangles:I.length/3,segments:steps,
  underlayTriangles:coverageIndices/3,attachment:'barycentric-deformed-scalp',groomType:'individual-short-fibres',rootSamples:samples};
 return geometry;
}

export function createShortFibreGroom(body,options={}){
 const params={...options,naturalShortGroom:true},group=new T.Group(),sampler=createScalpSampler(body,params),density=value(params.hairDensity,1,.25,1.5),
  budgets=params.helmeted?[3600,680,170]:[55000,1800,280],counts=budgets.map((n,i)=>Math.min([72000,2600,420][i],Math.round(n*density))),
  roots=collectRoots(sampler,params,counts[0]),materials=[fibreMaterial(),rootMaterial()],lod=new T.LOD();
 group.name='groomed-hair-ovechkin';group.userData.groomRevision=4;lod.name='scalp-fibres-lod';
 for(let level=0;level<3;level++){
  const geometry=buildLevel(body,params,sampler,roots,level,counts[level]),mesh=new T.SkinnedMesh(geometry,materials);
  mesh.name='scalp-individual-'+['near','mid','far'][level];mesh.bind(body.skeleton,body.bindMatrix.clone());
  mesh.frustumCulled=false;mesh.castShadow=level===0;mesh.receiveShadow=false;mesh.userData.groomLOD=level;lod.addLevel(mesh,[0,1.6,4.5][level]);
 }
 group.add(lod);const head=body.skeleton.bones.find(b=>/^(head|mixamorighead)$/i.test(b.name)),origin=new T.Vector3(),view=new T.Vector3();
 const select=level=>{const n=clamp(Math.round(Number(level)||0),0,2);lod._currentLevel=n;lod.levels.forEach((entry,i)=>entry.object.visible=i===n);group.userData.currentLOD=n;return n;};
 const update=cameraOrDistance=>{const d=typeof cameraOrDistance==='number'?cameraOrDistance:cameraOrDistance?.getWorldPosition?
  cameraOrDistance.getWorldPosition(view).distanceTo((head||body).getWorldPosition(origin))/(cameraOrDistance.zoom||1):null;
  return d===null?group.userData.currentLOD:select(d<1.6?0:d<4.5?1:2);};
 lod.update=update;group.userData.setGroomLOD=level=>{lod.autoUpdate=false;return select(level);};group.userData.updateLOD=update;
 group.userData.groomStats=lod.levels.map(e=>{const {rootSamples,...stats}=e.object.geometry.userData;return stats;});
 select(params.groomLOD??params.hairLOD??(params.helmeted?2:0));return group;
}
