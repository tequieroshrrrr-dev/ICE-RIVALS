import {recomputeFaceNormals} from './face-surface-normals.js';
import {ROSTER_FACE_PROFILES} from './roster-face-profiles.js';
import {extraFaces} from './extra-faces.js';

// Offline measurements of the 50 active 2026 player.portrait images. The
// bundled FaceLandmarker detected 478 points per image, including reserves.
// Undo the fitted head rotation in (x,-y,-z), average symmetric landmarks,
// divide each length by cbrt(eyeSpan * cheekWidth * eyeToChin), then scale
// each column's roster median to its counterpart on base_body_anim.glb.
// These are ratios expressed in model mm, not a scan or a depth estimate.
// Eye centres from (33,133) and (362,263), brows 105/334, nose 98/327 and 1,
// lips 61/291 and 13/14, cheeks 93/323, jaw 172/397, 136/365, chin 152.
const measurements=['eyeSpan','eyeToBrow','noseWidth','eyeToNose','mouthWidth',
 'eyeToLips','cheekWidth','jawWidth','lowerJawWidth','eyeToChin'];
const targets={
 'rus-kucherov':[58,21.54,32.45,34.13,47.15,65.02,120.59,94.88,86.5,109.74],
 'rus-malkin':[55.58,20.86,34.64,34.5,49.57,65.58,121.39,93.02,85.01,113.78],
 'rus-8478864':[59.72,21.55,32.39,31.29,47.51,57.53,126.04,97.31,88.22,101.99],
 'rus-8479410':[58.36,22.43,33.09,33.29,51.3,57.19,125.17,100.8,91.98,105.09],
 'rus-orlov':[55.98,22.68,33.51,33.6,51.25,61.75,125.77,99.97,90.33,109.04],
 'rus-8478009':[58.93,23.26,32.21,31.78,45.79,58.93,124.29,97.67,88.88,104.8],
 'rus-ovechkin':[57.91,21.11,34.05,33.41,49.6,59.1,122.06,95.84,87.94,108.6],
 'rus-panarin':[58.49,21.69,37.52,32.83,60.45,59.04,120.05,91.38,82.57,109.33],
 'rus-8480830':[56.55,20.93,34.37,32.72,49.74,60.19,124.77,99.02,90.54,108.8],
 'rus-8484387':[58.69,20.92,33.97,30.71,52.81,57,124.88,98.33,88.88,104.75],
 'rus-8483525':[58.24,20.38,31.16,30.84,47.73,62.42,122.63,97.32,88.8,107.48],
 'rus-8477501':[59.09,21.53,31.51,32.68,47.11,61.16,124.26,100.54,92.05,104.55],
 'rus-8477402':[59.17,20.36,36.13,30.99,51.34,58.27,121.07,94.73,86.74,107.15],
 'rus-8477964':[57.75,22.34,30.7,34.43,42.16,61.38,122.9,94.93,86.12,108.15],
 'rus-8481617':[59.76,21.19,35.06,29.64,48.37,59.97,124.11,96.01,87.26,103.51],
 'rus-8482177':[56.43,21.73,35.8,34.41,53.72,62.2,121.09,95.43,87.38,112.35],
 'rus-8481721':[59.05,22.23,32.45,32.72,49.89,61.71,121.15,94.95,86.5,107.3],
 'rus-8478500':[58.2,22.03,32.55,35.44,44.84,62.88,122.24,95.64,86.89,107.91],
 'rus-8477507':[58.77,22.62,33.73,34.11,46.36,61.04,122.96,94.5,85.31,106.22],
 'rus-8478882':[57.92,24.87,33.17,34.66,52.4,65.05,117.18,92.26,84.91,113.11],
 'rus-8482100':[58.67,19.65,34.07,29.08,53.32,58.5,123.22,98.25,90.03,106.18],
 'rus-8482245':[56.76,19.45,35.82,30.45,55.84,61.32,121.64,94.12,86.01,111.18],
 'rus-8483490':[60.16,24.58,37.48,31.11,60.31,55.76,122.99,95.03,85.06,103.76],
 'rus-vasilevskiy':[60.29,22.96,30.95,33.55,43.72,60.84,118.7,92.95,85.18,107.27],
 'rus-8478048':[57.53,17.61,33.41,32.52,46.7,62.11,124.65,98.72,90.68,107.04],
 'can-8478402':[57.88,21.24,35.45,32.97,51.56,60.47,119.11,94.31,86.58,111.34],
 'can-8477492':[57.29,21.93,36.86,34.1,58.57,59.32,124.17,98.45,89.68,107.91],
 'can-crosby':[54.48,18.76,33.03,34.19,48.91,65.35,122.6,97.74,88.9,114.92],
 'can-8480069':[61.22,24.67,34.47,32.91,51.84,57.88,120.79,94.47,85.92,103.81],
 'can-8478038':[57.2,22.24,34.33,33.65,47.85,60.77,121.09,93.66,85.32,110.82],
 'can-8476412':[57.39,23.01,31.2,38.12,43.44,68.45,115.99,91.53,82.98,115.31],
 'can-8477948':[58.62,23.98,35.86,32.44,58,58.01,118.68,92.18,83.6,110.33],
 'can-8477935':[58.26,25.14,32.32,33.92,44.92,63.44,123.71,96.5,87.04,106.52],
 'can-8480018':[60.84,21.48,34.47,29.59,51.19,54.47,124.09,98.98,90.05,101.68],
 'can-8477933':[60.3,24.07,38.64,34.24,60.3,57.39,121.04,92.78,83.92,105.18],
 'can-8477500':[58.72,22.7,32.55,35.87,44.85,64.83,117.63,92.4,84.39,111.15],
 'can-8484801':[57.66,23.15,32.75,32.37,51.08,59.53,125.42,98.81,89.09,106.15],
 'can-8481581':[59.27,23.32,38.24,32.86,64.28,58.62,125.46,99.14,89.72,103.24],
 'can-8482093':[55.48,23.49,30.05,33.72,46.94,62.83,126.71,98.63,89.66,109.21],
 'can-8477447':[58.13,19.66,37.24,34.23,59.13,60.49,122.05,97.34,88.57,108.19],
 'can-8479542':[58.84,22.05,34.46,30.93,50.35,59.55,122.23,98.08,90.24,106.73],
 'can-8476880':[56.8,20.43,34.63,34.5,49.46,60.49,127.01,100.55,91.45,106.41],
 'can-8477504':[59.44,24.7,33.88,31.06,50.19,54.73,126.16,99.3,89.91,102.36],
 'can-8476892':[60.27,19.98,32.22,31.04,48.1,59.23,121.83,100.45,91.75,104.54],
 'can-8475913':[58.52,22.69,34.81,36.1,53.03,59.24,122.35,97.94,89.46,107.22],
 'can-marchand':[57.53,28.06,34.73,40.92,47.78,68.05,117.39,89.83,80.72,113.67],
 'can-doughty':[58.73,22.6,36.18,33.14,57.81,60.1,121.26,95.86,87.56,107.8],
 'can-8478483':[56.91,20.14,35.1,33.51,55.74,62.57,122.25,96.75,88.78,110.35],
 'can-8475311':[58.02,20.98,40.8,33.74,66.12,62.25,118.65,92.13,83.17,111.52],
 'can-8480313':[56.71,21.17,34.48,35.09,48.11,60.23,124.02,96.39,87.46,109.15],
};

const fits=new WeakMap();
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function smooth(v,a,b){
 const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);
}
const lerp=(a,b,t)=>a+(b-a)*t;
const digits=v=>Math.round(v*10000)/10000;
const fields=row=>Object.fromEntries(measurements.map((name,i)=>[name,digits(row[i])]));
function dimensions(p){
 // Symmetric skin vertex pairs on the actual GLB. Sample the deformed
 // buffer both times, never infer the residual from authoring sliders.
 const width=(l,r)=>(p.getX(r)-p.getX(l))*1000;
 const y=(l,r=l)=>(p.getY(l)+p.getY(r))*500;
 const eyes=.5*(y(5290,12443)+y(5304,12457));
 return [.5*(width(5290,12443)+width(5304,12457)),y(224,7606)-eyes,
  width(337,7707),eyes-y(5512),width(561,7909),eyes-y(572),width(5640,12787),
  width(957,8241),width(979,8263),eyes-y(1064)];
}

// Limit expression-sensitive features and move rigid eye parts with the
// sockets. Preserve the existing depth sculpt, lid openings and jaw pose.
function displacement(before,target,hero){
 const limits=[1.15,1.7,1.75,2.15,2.15,1.7,2.6,2.5,2.5,2.25];
 const [eye,brow,nose,noseY,mouth,lipY,cheek,jaw,lower,chinY]=target.map((value,i)=>{
  const width=i===0||i===2||i===4||i===6||i===7||i===8;
  const delta=(value-before[i])*(width ? .5 : 1);
  const limit=limits[i]*(hero ? .56 : 1);
  return clamp(delta*(hero ? .42 : .72),-limit,limit);
 });
 return (part,x,y,z)=>{
  const side=x<0?-1:1,a=Math.abs(x);
  if(part==='Eyebrow')return [side*eye,brow];
  if(part==='Eye'||part==='Iris'||part==='Cornea'||part==='Eyelash')return [side*eye,0];
  if(part==='Teeth'||part==='Tongue')return [0,-lipY];
  // Vertex support is fixed in the original topology. In particular, the
  // underlying neck, both ears, scalp and hidden back of the skull stay put.
  if(y<=1428||y>=1600||z<=76||a>=69)return null;
  const front=smooth(z,76,102)*(1-smooth(a,63,69))*smooth(y,1428,1442);
  const eyeMask=smooth(y,1530,1546)*(1-smooth(y,1577,1597));
  const orbit=smooth(a,1,14)*(1-smooth(a,46,61))*eyeMask;
  const bridge=smooth(y,1497,1510)*(1-smooth(y,1522,1543))*(1-smooth(a,17,34));
  const lips=smooth(y,1468,1481)*(1-smooth(y,1496,1509))*(1-smooth(a,26,43));
  const chin=(1-smooth(y,1446,1478))*(1-smooth(a,15,44));
  // Blend around the mandibular angle by position along its curved outline.
  const jawShape=lerp(lower,jaw,smooth(a,42,50));
  const sideWidth=lerp(jawShape,cheek,smooth(y,1479,1518));
  const outline=smooth(a,30,44+15*smooth(y,1470,1517))*
    (1-smooth(y,1529,1561))*(1-orbit);
  const dx=eye*orbit+nose*bridge*smooth(a,0,17)+mouth*lips*smooth(a,0,25)+sideWidth*outline;
  const dy=brow*eyeMask*smooth(y,1557,1571)*(1-smooth(a,49,66))
           -noseY*bridge-lipY*lips-chinY*chin;
  return [side*dx*front,dy*front];
 };
}

export function fitRosterGeometry55(root,player){
 const id=player?.id,profile=ROSTER_FACE_PROFILES[id]||extraFaces[id];
 if(!root?.traverse||!profile?.landmarks||!Object.hasOwn(targets,id))return null;
 const parts=[];
 root.traverse(mesh=>{
  const name=mesh.material?.name,g=mesh.geometry;
  if(!mesh.isSkinnedMesh||!/^(Skin|Eye|Iris|Cornea|Eyebrow|Eyelash|Teeth|Tongue)$/.test(name))return;
  const ref=g.attributes.faceReferencePosition||g.attributes.scanBasePosition;
  if(ref&&ref!==g.attributes.position)parts.push({mesh,name,ref,p:g.attributes.position});
 });
 const skin=parts.find(m=>m.name==='Skin'&&m.ref.count===14517);
 if(!skin||Math.abs(skin.ref.getZ(5512)-.15973)>.0001)return null;
 const prior=fits.get(skin.p);
 if(prior?.playerId===id)return prior;
 const target=targets[id],before=dimensions(skin.p);
 if(!before.every(Number.isFinite))return null;
 const shift=displacement(before,target,id==='rus-ovechkin'||id==='can-8478402');
 let maxShiftMM=0,changedVertices=0;
 for(const {mesh,name,ref,p} of parts){
  if(name==='Skin'&&mesh!==skin.mesh)continue;
  let changed=false;
  for(let i=0;i<p.count;i++){
   const delta=shift(name,1000*ref.getX(i),1000*ref.getY(i),1000*ref.getZ(i));
   if(!delta)continue;
   const [dx,dy]=delta;
   if(!dx&&!dy)continue;
   const x=p.getX(i),y=p.getY(i);
   p.setXY(i,x+dx*.001,y+dy*.001);
   const length=Math.hypot(p.getX(i)-x,p.getY(i)-y)*1000;
   if(!length)continue;
   maxShiftMM=Math.max(maxShiftMM,length);changedVertices++;changed=true;
  }
  if(changed){
   p.needsUpdate=true;
   if(name==='Skin')recomputeFaceNormals(mesh,id);
   mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
  }
 }
 const after=dimensions(skin.p);
 const rms=row=>digits(Math.sqrt(row.reduce((sum,v,i)=>sum+(v-target[i])**2,0)/row.length));
 const report={revision:55,playerId:id,method:'portrait-landmark-residual',measuredScan:false,
  measurements:measurements.length,rmsBeforeMM:rms(before),rmsAfterMM:rms(after),
  maxShiftMM:digits(maxShiftMM),changedVertices,beforeMM:fields(before),afterMM:fields(after),targetMM:fields(target)};
 fits.set(skin.p,report);
 return report;
}

export {targets as portraitTargets55, dimensions as portraitDimensions55};
