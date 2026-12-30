import * as T from './vendor/three.module.js';
import {createHairFibreMaterial} from './hair-fibre-material.js';
import {facialHairRegion} from './facial-hair-regions.js';

const clamp=T.MathUtils.clamp;
const value=(v,fallback,min,max)=>Number.isFinite(Number(v))?clamp(Number(v),min,max):fallback;
const vector=(attribute,index)=>new T.Vector3().fromBufferAttribute(attribute,index);
const randomSource=initial=>{let seed=initial>>>0;return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};};

function grayField(root,fraction,pattern,contrast){
 const {rest,region}=root,moustache=region.name==='moustache',
  uniform=clamp(fraction+fraction*(1-fraction)*(region.name==='chin'?.35:region.name==='sideburn'?-.25:moustache?-.12:0),0,1);
 // Opt-in spatial greying; the legacy path stays byte-for-byte identical.
 if(pattern!=='chin'||contrast<=0||fraction<=0||fraction>=1)return {probability:uniform,toneShift:0};
 const ax=Math.abs(rest.x),
  chin=Math.exp(-((rest.x/.032)**2+((rest.y-1.458)/.018)**2)),
  lowerJaw=(1-T.MathUtils.smoothstep(rest.y,1.450,1.482))*T.MathUtils.smoothstep(ax,.018,.055),
  soulPatch=Math.exp(-((rest.x/.010)**2+((rest.y-1.4715)/.0055)**2)),
  patch=.18*Math.sin(rest.x*137+rest.y*91+rest.z*53)+.12*Math.sin(rest.x*263-rest.y*117+rest.z*71),
  field=moustache?-1.75+patch*.15:region.name==='sideburn'?-.9+patch:-.9+2*chin+.65*lowerJaw-2.5*soulPatch+patch;
 return {probability:clamp(uniform+contrast*fraction*(1-fraction)*field,0,1),
  toneShift:moustache?0:contrast*.28*chin*(1-soulPatch)};
}

function createBeardMaterial(options){
 const material=createHairFibreMaterial(options);
 material.roughness=.82;material.specularIntensity=.20;material.sheen=.025;
 if(!options.alpha){
  // Geometry already receives renderer MSAA. Applying alpha coverage again
  // to these subpixel ribbons erases their bodies and leaves dotted roots.
  material.alphaToCoverage=false;material.alphaTest=0;
 }
 return material;
}

function collectSurface(body,style){
 const geometry=body.geometry,p=geometry.attributes.position,n=geometry.attributes.normal,
  rest=geometry.attributes.faceReferencePosition||geometry.attributes.scanBasePosition||p,
  index=geometry.index,triangles=[];
 let area=0;
 for(let i=0,count=index?index.count:p.count;i+2<count;i+=3){
  const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k),r=ids.map(id=>vector(rest,id));
  // Include triangles intersecting the thin moustache strip, then mask roots.
  const minY=Math.min(...r.map(q=>q.y)),maxY=Math.max(...r.map(q=>q.y));
  if(maxY<1.443||minY>1.543||Math.max(...r.map(q=>q.z))<.045||Math.min(...r.map(q=>q.x))>.074||Math.max(...r.map(q=>q.x))<-.074)continue;
  const points=ids.map(id=>vector(p,id)),normals=ids.map(id=>vector(n,id));
  const faceNormal=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])),triangleArea=faceNormal.length()*.5;
  if(!Number.isFinite(triangleArea)||triangleArea<1e-12)continue;
  faceNormal.normalize();
  const center=r[0].clone().add(r[1]).add(r[2]).multiplyScalar(1/3),average=normals[0].clone().add(normals[1]).add(normals[2]).normalize();
  const centerRegion=facialHairRegion(center,average,style);
  if(!centerRegion&&!r.some((q,k)=>facialHairRegion(q,normals[k],style)))continue;
  // Moustache follicles are naturally denser than the broad cheek area. This
  // local density weighting still samples each triangle uniformly by area.
  area+=triangleArea*(centerRegion?.name==='moustache'?1.6:1);triangles.push({ids,rest:r,points,normals,faceNormal,area});
 }
 return {triangles,area};
}

function sampleRoots(surface,style,count,random){
 const roots=[];
 if(!surface.area)return roots;
 // Current triangle area avoids dense clusters around lip topology seams.
 for(let tries=0;roots.length<count&&tries<count*24;tries++){
  const wanted=random()*surface.area;let lo=0,hi=surface.triangles.length-1;
  while(lo<hi){const middle=(lo+hi)>>1;if(surface.triangles[middle].area<wanted)lo=middle+1;else hi=middle;}
  const triangle=surface.triangles[lo],s=Math.sqrt(random()),v=random(),barycentric=[1-s,s*(1-v),s*v],
   point=new T.Vector3(),normal=new T.Vector3(),rest=new T.Vector3();
  for(let i=0;i<3;i++){point.addScaledVector(triangle.points[i],barycentric[i]);normal.addScaledVector(triangle.normals[i],barycentric[i]);rest.addScaledVector(triangle.rest[i],barycentric[i]);}
  if(normal.lengthSq()<.01)continue;
  normal.normalize();const region=facialHairRegion(rest,normal,style);
  if(!region||random()>region.density)continue;
  roots.push({point,normal,rest,region,ids:triangle.ids,barycentric,variation:random(),bend:random()-.5,tone:random(),phase:random()*Math.PI*2});
 }
 return roots;
}

function createFibres(body,params,roots,level,material,count=roots.length){
 const style=params.beard,stubble=style==='stubble',steps=level===0?(stubble?2:4):level===1?2:1,
  head=Math.max(0,body.skeleton.bones.findIndex(b=>b.name==='head')),
  millimetres=value(params.beardLengthMM,stubble?.8:4,.2,25),curl=value(params.beardCurl,style==='full'?.28:.12,0,1),
  grayFraction=value(params.beardGray,0,0,1),baseColor=new T.Color(params.beardColor||params.hairColor||'#30251e'),
  grayContrast=value(params.beardGrayContrast,0,0,1),grayPattern=params.beardGrayPattern||'uniform',
  grayPalette=['#b5b4b1','#8e8d8a','#666563'].map(color=>new T.Color(color)),
  P=[],N=[],UV=[],C=[],J=[],W=[],I=[],attachments=[],rootIndices=[];
 let grayFibreCount=0;
 for(let k=0;k<Math.min(count,roots.length);k++){
  const root=roots[k],{point,normal,rest,region}=root,moustache=region.name==='moustache',
   wing=T.MathUtils.smoothstep(Math.abs(rest.x),.004,.028),
   moustacheLift=.20+.34*(1-T.MathUtils.smoothstep(Math.abs(rest.x),.006,.016)),
   flow=new T.Vector3(Math.sign(rest.x)*(moustache?.48+.52*wing:region.name==='sideburn'?-.02:-.09),moustache?-.70+.24*wing:-1,0);
  flow.addScaledVector(normal,-flow.dot(normal));
  if(flow.lengthSq()<.005)flow.set(0,0,1).addScaledVector(normal,-normal.z);
  flow.normalize();const across=new T.Vector3().crossVectors(flow,normal).normalize(),
   angle=root.bend*(moustache?.22:region.name==='sideburn'?.26:.78);
  flow.multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle)).normalize();
  across.crossVectors(flow,normal).normalize();
  let length=millimetres*.001*(.50+Math.pow(root.variation,.7)*.80)*(moustache?.78:1)*(region.lengthScale??1);
  if(stubble)length=Math.min(length,.0018);
  // Fan away from the philtrum while preserving visible lip clearance.
  if(moustache){const downward=Math.max(0,-(flow.y*.94+normal.y*moustacheLift))+Math.abs(across.y)*.16,
    lipClearance=1.4965+.0007*Math.cos(rest.x*85)+root.bend*.0009;
   length=Math.min(length,Math.max(.00025,rest.y-lipClearance)/(downward+.02));}
  const width=(stubble?.000055:moustache?.000080:.000095)*(.7+root.variation*.65)*(level===0?1:level===1?2.4:3.8),
   lane=stubble?7:moustache?6:curl>.32?5:4,begin=P.length/3,
   shade=.65+root.tone*.6,
   // Greying is a groom parameter, independent of identity. Chin follicles
   // tend to grey first; sideburns retain a few more of the selected dark tone.
   gray=grayField(root,grayFraction,grayPattern,grayContrast),grayProbability=gray.probability,
   grey=root.tone<grayProbability,
   grayTone=clamp(.74*root.phase/(Math.PI*2)+.26*(.5+.5*Math.sin(rest.x*120+rest.y*90))-gray.toneShift,0,.999),
   tone=grayFraction>0?(grey?grayPalette[Math.floor(grayTone*3)].clone().multiplyScalar(.90+Math.sin(root.phase)*.08):baseColor.clone().multiplyScalar(.45+root.variation*.65)):new T.Color(shade,shade,shade),
   // The crease below the lower lip is concave. A forward emergence there
   // clears the protruding chin instead of following a tangent into it.
   chinCrease=rest.y<1.483&&Math.abs(rest.x)<.032&&normal.z>.4&&
    (normal.y<-.38||rest.y>1.466&&rest.y<1.480&&Math.abs(rest.x)<.026&&normal.y<-.15),
   neckFold=rest.y<1.462&&rest.z<.115&&normal.y<-.35,
   lift=stubble?.62:moustache?moustacheLift:chinCrease?.78:neckFold?.64:region.name==='chin'?.30:.19+root.variation*.06,
   flowAmount=stubble?.58:chinCrease||neckFold?.48:.94;
  if(grey)grayFibreCount++;
  rootIndices.push(k);
  // Per-follicle attachment metadata makes surface anchoring inspectable.
  attachments.push({triangle:root.ids,barycentric:root.barycentric,point:point.toArray(),normal:normal.toArray(),rest:rest.toArray(),region:region.name,firstVertex:begin,length,gray:grey,grayProbability});
  for(let j=0;j<=steps;j++){
   const t=j/steps,rootLift=.000035,
    bend=length*(stubble?.045:.20)*root.bend*t*t,
    wave=length*curl*(stubble?.04:.22)*Math.sin(t*Math.PI*(1.4+root.variation)+root.phase)*t,
    outward=rootLift+length*(lift*t+.075*Math.sin(Math.PI*t)),
    center=point.clone().addScaledVector(flow,length*flowAmount*t).addScaledVector(normal,outward).addScaledVector(across,bend+wave),
    tangent=flow.clone().multiplyScalar(flowAmount).addScaledVector(normal,lift+.075*Math.PI*Math.cos(Math.PI*t)).addScaledVector(across,2*root.bend*t*.20).normalize(),
    shadingNormal=normal.clone().addScaledVector(tangent,-normal.dot(tangent)).normalize(),
    // Most of a hair keeps its diameter; taper only near its tip. Tapering
    // over the entire length turned subpixel grey fibres into isolated dots.
    taper=j===steps?.025:1-.20*t,halfWidth=width*taper;
   for(const side of [-1,1]){
    const q=center.clone().addScaledVector(across,side*halfWidth);
    P.push(q.x,q.y,q.z);N.push(shadingNormal.x,shadingNormal.y,shadingNormal.z);
    UV.push((lane+(side<0?.06:.94))/8,t);C.push(tone.r,tone.g,tone.b);J.push(head,0,0,0);W.push(1,0,0,0);
   }
   if(j){const id=begin+j*2;I.push(id-2,id-1,id,id-1,id+1,id);}
  }
 }
 const geometry=new T.BufferGeometry();
 for(const [name,array,size,Type]of [['position',P,3,Float32Array],['normal',N,3,Float32Array],['uv',UV,2,Float32Array],['color',C,3,Float32Array],['skinIndex',J,4,Uint16Array],['skinWeight',W,4,Float32Array]])geometry.setAttribute(name,new T.BufferAttribute(new Type(array),size));
 geometry.setIndex(I);geometry.computeBoundingSphere();
 const mesh=new T.SkinnedMesh(geometry,material);mesh.name='beard-fibres-'+['near','mid','far'][level];
 mesh.bind(body.skeleton,body.bindMatrix.clone());mesh.frustumCulled=false;
 mesh.userData.fibreCount=attachments.length;mesh.userData.grayFibreCount=grayFibreCount;mesh.userData.fibreRoots=attachments;mesh.userData.rootIndices=rootIndices;mesh.userData.segments=steps;
 return mesh;
}

export function createFacialHair(body,params={}){
 const group=new T.Group();group.name='facial-hair';
 group.userData.setGroomLOD=()=>{};
 if(!params.beard||params.beard==='none'||!body?.geometry?.attributes.position||!body.skeleton)return group;
 if(!body.geometry.attributes.normal)body.geometry.computeVertexNormals();
 const style=params.beard,moustache=style==='moustache'||style==='mustache',
  density=value(params.beardDensity,1,.2,1.5),budgets=moustache?[3600,234,59]:style==='stubble'?[6500,634,159]:style==='full'?[22000,834,209]:[18000,767,192],
  counts=budgets.map((budget,i)=>Math.min(i===0?26000:budget,Math.round(budget*density))),surface=collectSurface(body,style),
  seed=value(params.hairSeed,728,0,4294967295)^0x53bea42,initialLevel=params.groomLOD??params.hairLOD,
  deferredNear=Number.isFinite(initialLevel)&&initialLevel>=1,
  color=value(params.beardGray,0,0,1)>0?'#ffffff':params.beardColor||params.hairColor||'#30251e',lod=new T.LOD(),meshes=[];
 let roots=sampleRoots(surface,style,deferredNear?counts[1]:counts[0],randomSource(seed));
 if(!roots.length)return group;
 const kind=style==='stubble'?'stubble':moustache?'moustache':'beard',cardMaterial=createBeardMaterial({color,kind,alpha:true});
 let fibreMaterial=deferredNear?null:createBeardMaterial({color,kind,alpha:false});
 for(const level of [0,1,2]){
  const mesh=level===0&&deferredNear?new T.Group():createFibres(body,params,roots,level,level===0?fibreMaterial:cardMaterial,counts[level]);
  if(level===0&&deferredNear){mesh.name='beard-fibres-near-pending';mesh.userData.deferredGroom=true;}
  meshes.push(mesh);lod.addLevel(mesh,[0,1.6,4.5][level]);
 }
 lod.name='facial-hair-lod';group.add(lod);
 const head=body.skeleton.bones.find(b=>b.name==='head'),origin=new T.Vector3(),view=new T.Vector3();let forced=null;
 const select=level=>{
  if(level===0&&meshes[0].userData.deferredGroom){
   roots=sampleRoots(surface,style,counts[0],randomSource(seed));
   fibreMaterial=createBeardMaterial({color,kind,alpha:false});
   const mesh=createFibres(body,params,roots,0,fibreMaterial,counts[0]);
   lod.remove(meshes[0]);lod.add(mesh);meshes[0]=mesh;lod.levels[0].object=mesh;group.userData.groomStats.nearBuilt=true;
  }
  lod._currentLevel=level;meshes.forEach((mesh,i)=>{mesh.visible=i===level;});group.userData.groomLOD=level;
 };
 lod.update=camera=>{
  if(forced!==null){select(forced);return;}
  if(head)head.getWorldPosition(origin);else body.getWorldPosition(origin);
  const distance=camera.getWorldPosition(view).distanceTo(origin)/(camera.zoom||1);
  select(distance<1.6?0:distance<4.5?1:2);
 };
 group.userData.setGroomLOD=level=>{forced=Number.isFinite(level)?clamp(Math.round(level),0,2):null;select(forced??0);};
 group.userData.groomStats={kind:'beard',roots:counts[0],nearBuilt:!deferredNear,levels:counts.map((fibres,level)=>({fibres,triangles:fibres*(level===0?(style==='stubble'?4:8):level===1?4:2)})),surfaceArea:surface.area};
 group.userData.setGroomLOD(params.groomLOD??params.hairLOD);
 return group;
}
