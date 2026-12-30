import {ANATOMY_DEFAULTS,cleanFaceShape,sculptFaceVertex} from './face-anatomy.js';
import {fitEyeVertex} from './face-eye-fit.js';
import {recomputeFaceNormals} from './face-surface-normals.js';
import {faceNeckFade} from './face-neck-policy.js';
import {neutralHeadPresentation} from './face-expression.js';
// Prepared head assets. All positions use the original bind space.
const names=new Set(['Skin','Eye','Iris','Cornea','Teeth','Tongue','Eyebrow','Eyelash']);
const version=1,limit=.025;
const fail=message=>{throw new Error(message);};
function hash(values){let h=2166136261;for(const v of values){const n=Math.round(v*1e6);h=Math.imul(h^(n&255),16777619);h=Math.imul(h^((n>>>8)&255),16777619);h=Math.imul(h^((n>>>16)&255),16777619);h=Math.imul(h^((n>>>24)&255),16777619);}return (h>>>0).toString(16);}
const arr=a=>a?Array.from(a.array):[];
const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
// V2 permits the front of the chin to move while fading to zero at the neck.
// Older V1 resources keep their original stricter boundary and remain readable.
export function scanHeadFade(x,y,z){return faceNeckFade(x,y,z);}
export function headRestPosition(mesh){return mesh.geometry.getAttribute('scanBasePosition')||mesh.geometry.getAttribute('faceReferencePosition')||mesh.geometry.attributes.position;}
export function collectHeadRecords(root){
 const records=[],seen=new Map();root.traverse(mesh=>{
  const name=mesh.material?.name;if(!mesh.isSkinnedMesh||!names.has(name)||mesh.name==='Body_foundation')return;
  if(name==='Skin'&&seen.has(name))return;const number=seen.get(name)||0;seen.set(name,number+1);
  if(!mesh.geometry.getAttribute('scanBasePosition')){const rest=headRestPosition(mesh).clone();mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('scanBasePosition',rest);}
  const original=mesh.geometry.getAttribute('scanBasePosition');records.push({mesh,original,slot:name+':'+number});
 });return records;
}
function signature({mesh,original}){
 const g=mesh.geometry,ids=g.index?.array||Array.from({length:original.count},(_,i)=>i),headIds=[];
 for(let i=0;i<ids.length;i+=3)if([ids[i],ids[i+1],ids[i+2]].every(k=>original.getY(k)>1.425))headIds.push(ids[i],ids[i+1],ids[i+2]);
 const points=[];for(let i=0;i<original.count;i++)if(original.getY(i)>1.425)points.push(i,original.getX(i),original.getY(i),original.getZ(i));
 return {count:original.count,rest:hash(points),indices:hash(headIds),uv:hash(arr(g.attributes.uv)),joints:hash(arr(g.attributes.skinIndex)),weights:hash(arr(g.attributes.skinWeight)),bones:mesh.skeleton.bones.map(b=>b.name).join('|'),bind:hash(mesh.bindMatrix.elements)};
}
export function headTopology(records){return records.map(r=>({slot:r.slot,...signature(r)}));}
export function baseHead(records,playerId){return {version,playerId,label:'Базовая геометрия без деформаций',kind:'prepared-vertex-deltas',units:'metres',topology:headTopology(records),parts:records.map(r=>({slot:r.slot,deltas:new Float32Array(r.original.count*3)}))};}
export function captureHead(records,playerId,label='Индивидуальная голова',options={}){
 const asset={version:options.smoothNeck?2:version,...(options.smoothNeck?{neckPolicy:'smooth-front-chin'}:{}),playerId,label,kind:'prepared-vertex-deltas',units:'metres',topology:headTopology(records),parts:records.map(r=>{
  const p=r.mesh.geometry.attributes.position,deltas=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){const x=r.original.getX(i),y=r.original.getY(i),z=r.original.getZ(i),fade=options.smoothNeck?(scanHeadFade(x,y,z)>0?1:0):Math.max(0,Math.min(1,(y-1.46)/.025));if(Math.abs(x)>.13)continue;for(let c=0;c<3;c++)deltas[i*3+c]=(p.array[i*3+c]-r.original.array[i*3+c])*fade;}
  return {slot:r.slot,deltas};
 })};validateHead(asset,records,playerId);return asset;
}
export function controlHead(records,playerId){
 if(playerId!=='rus-ovechkin')fail('Контрольный пример предназначен только для rus-ovechkin');
 const asset=captureHead(records,playerId,'P2 · контрольная деформация, не реконструкция Овечкина');asset.technicalTest=true;
 const skin=records.find(r=>r.slot==='Skin:0'),part=asset.parts.find(p=>p.slot==='Skin:0');
 for(let i=0;i<skin.original.count;i++){const x=skin.original.getX(i),y=skin.original.getY(i),z=skin.original.getZ(i),fade=Math.max(0,Math.min(1,(y-1.46)/.025));if(Math.abs(x)>.13||y<1.46)continue;
  const cheek=Math.exp(-(((Math.abs(x)-.058)/.022)**2+((y-1.51)/.025)**2+((z-.095)/.035)**2)),forehead=Math.exp(-((x/.065)**2+((y-1.61)/.025)**2+((z-.1)/.045)**2));
  part.deltas[i*3]+=Math.sign(x)*.004*cheek*fade;part.deltas[i*3+2]+=.0025*forehead*fade;
 }validateHead(asset,records,playerId);return asset;
}
export function createFittedHead(records,playerId,parameters,report,field){
 const portraitFit=report?.method==='single-view-shape-fit',assisted=report?.method==='synthetic-assisted-parametric-fit';
 if(assisted&&(!report.generatedViews||report.views?.filter(v=>v.sourceKind==='generated').length!==report.generatedViews))fail('Не указано происхождение сгенерированных ракурсов');
 if(!Array.isArray(report?.views)||(portraitFit?(report.views.length!==1||report.views[0].view!=='front'||field):!['sparse-multiview-parametric-fit','synthetic-assisted-parametric-fit'].includes(report.method)||report.views.length<3))fail('Нет проверенного результата подгонки');
 if(field&&(!Number.isFinite(field.radius)||field.radius<.015||field.radius>.08||!Number.isFinite(field.maxDisplacement)||field.maxDisplacement<=0||field.maxDisplacement>.018||!Array.isArray(field.centers)||field.centers.length>64||!Array.isArray(field.weights)||field.weights.length!==field.centers.length||[...field.centers,...field.weights].some(p=>!Array.isArray(p)||p.length!==3||p.some(v=>!Number.isFinite(v)))||field.weights.some(p=>Math.hypot(...p)>.25)))fail('Некорректное поле реконструкции');
 const displacement=(x,y,z)=>{const d=[0,0,0];if(!field)return d;for(let k=0;k<field.centers.length;k++){const c=field.centers[k],w=Math.exp(-((x-c[0])**2+(y-c[1])**2+(z-c[2])**2)/(2*field.radius**2));for(let a=0;a<3;a++)d[a]+=field.weights[k][a]*w;}const scale=Math.min(1,field.maxDisplacement/(Math.hypot(...d)||1));return d.map(v=>v*scale);};
 const target={...cleanFaceShape(parameters),identityFit:0,localSculptJSON:'[]',eyeSize:1,irisSize:1,gazeYaw:0,gazePitch:0};
 let error;
 for(const strength of [1,.75,.5,.25]){
  const params={...target};for(const key of Object.keys(ANATOMY_DEFAULTS)){const base=['eyeOpening','mouthOpening'].includes(key)?1:ANATOMY_DEFAULTS[key];params[key]=base+(target[key]-base)*strength;}
  const asset={...baseHead(records,playerId),version:2,neckPolicy:'smooth-front-chin',label:(portraitFit?'Подгонка анфаса, не скан':assisted?'Подгонка с AI-референсами, не скан':'Многовидовая подгонка')+' · требуется проверка сходства',reconstruction:{...report,geometryStrength:strength,likenessApproved:false}};
  for(const r of records){const d=asset.parts.find(p=>p.slot===r.slot).deltas,o=r.original;
   for(let i=0;i<o.count;i++){const x=o.getX(i),y=o.getY(i),z=o.getZ(i),fade=scanHeadFade(x,y,z);if(!fade)continue;
    const eye=/^(Eye|Iris|Cornea):/.test(r.slot),q=eye?fitEyeVertex(x,y,z,params,r.slot.startsWith('Iris:')):sculptFaceVertex(x,y,z,params),delta=eye?displacement(Math.sign(x)*.029,1.553,.119):displacement(x,y,z);
    for(let c=0;c<3;c++)q[c]+=delta[c]*strength;
    for(let c=0;c<3;c++)d[i*3+c]=(q[c]-o.array[i*3+c])*fade;
   }
  }
  try{validateHead(asset,records,playerId);return {asset,parameters:params};}catch(e){error=e;}
 }
 fail('Подгонка отклонена проверкой поверхности: '+error?.message);
}
function geometryCheck(asset,records){
 for(const r of records){const d=asset.parts.find(p=>p.slot===r.slot).deltas,o=r.original;
  // Preserve triangle orientation and reject collapsed surfaces before mutation.
  const ids=r.mesh.geometry.index?.array;if(ids)for(let k=0;k<ids.length;k+=3){const a=ids[k],b=ids[k+1],c=ids[k+2];if(![a,b,c].some(i=>d[i*3]||d[i*3+1]||d[i*3+2]))continue;
   const normal=modified=>{const u=[],v=[];for(let n=0;n<3;n++){u[n]=o.array[b*3+n]-o.array[a*3+n]+(modified?d[b*3+n]-d[a*3+n]:0);v[n]=o.array[c*3+n]-o.array[a*3+n]+(modified?d[c*3+n]-d[a*3+n]:0);}return [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
   const n=normal(false),q=normal(true),size=Math.hypot(...n);if(size>1e-10&&(Math.hypot(...q)<size*.08||n.reduce((s,v,i)=>s+v*q[i],0)<=0))fail('Повреждённая поверхность: '+r.slot);
  }
  if(/^(Eye|Iris|Cornea|Teeth|Tongue):/.test(r.slot)){let count=0;for(let i=0;i<o.count;i++){const y=o.getY(i)+d[i*3+1],z=o.getZ(i)+d[i*3+2];if(y<1.40||y>1.65||z<-.02||z>.20)fail('Глаза или рот вне допустимой области');count++;}if(!count)fail('Пустая геометрия глаз/рта');}
  if(/^(Eye|Iris|Cornea):/.test(r.slot))for(const side of [-1,1]){
   const ids=Array.from({length:o.count},(_,i)=>i).filter(i=>Math.sign(o.getX(i))===side),a=[0,0,0],b=[0,0,0];if(!ids.length)fail('Отсутствует глаз');
   for(const i of ids)for(let c=0;c<3;c++){a[c]+=o.array[i*3+c]/ids.length;b[c]+=(o.array[i*3+c]+d[i*3+c])/ids.length;}
   if(Math.hypot(...b.map((v,c)=>v-a[c]))>.015)fail('Глаз слишком далеко от исходной глазницы');
   for(const i of ids){const before=Math.hypot(...a.map((v,c)=>o.array[i*3+c]-v)),after=Math.hypot(...b.map((v,c)=>o.array[i*3+c]+d[i*3+c]-v));if(before>1e-5&&(after<before*.8||after>before*1.2))fail('Повреждена форма глазного яблока');}
  }
 }
}
export function validateHead(asset,records,playerId){
 if(!asset||![1,2].includes(asset.version)||asset.version===2&&asset.neckPolicy!=='smooth-front-chin'||asset.units!=='metres'||asset.kind!=='prepared-vertex-deltas'||asset.playerId!==playerId)fail('Неверный формат или другой player.id');
 const expected=headTopology(records);if(!Array.isArray(asset.topology)||asset.topology.length!==expected.length||new Set(asset.topology.map(p=>p.slot)).size!==expected.length||expected.some(e=>{const a=asset.topology.find(p=>p.slot===e.slot);return !a||Object.keys(e).some(key=>a[key]!==e[key]);}))fail('Несовместимая топология, UV или скелет');
 if(!Array.isArray(asset.parts)||asset.parts.length!==records.length||new Set(asset.parts.map(p=>p.slot)).size!==records.length)fail('Неполная геометрия головы');
 for(const r of records){const d=asset.parts.find(p=>p.slot===r.slot)?.deltas;if(!(d instanceof Float32Array)&&!Array.isArray(d))fail('Нет массива смещений');if(d.length!==r.original.count*3)fail('Неверное число вершин');
  for(let i=0;i<r.original.count;i++){const v=[d[i*3],d[i*3+1],d[i*3+2]],fade=asset.version===2?scanHeadFade(r.original.getX(i),r.original.getY(i),r.original.getZ(i)):1;if(!v.every(Number.isFinite)||Math.hypot(...v)>limit*fade+1e-7)fail('Недопустимое смещение вершины');if((asset.version===2?fade===0:r.original.getY(i)<=1.46||Math.abs(r.original.getX(i))>.13)&&v.some(x=>Math.abs(x)>1e-8))fail('Изменена шея или тело');}
 }geometryCheck(asset,records);return {valid:true,parts:records.length,topology:expected};
}
export function applyHead(asset,records,playerId){
 validateHead(asset,records,playerId);
 asset=neutralHeadPresentation(asset,records,head=>validateHead(head,records,playerId));
 validateHead(asset,records,playerId);for(const r of records){const p=r.mesh.geometry.attributes.position,d=asset.parts.find(a=>a.slot===r.slot).deltas;for(let i=0;i<p.array.length;i++)p.array[i]=r.original.array[i]+d[i];p.needsUpdate=true;recomputeFaceNormals(r.mesh,playerId);r.mesh.geometry.computeBoundingBox();r.mesh.geometry.computeBoundingSphere();}
 return {playerId,label:asset.label,technicalTest:!!asset.technicalTest,neutralExpressionRevision:asset.neutralExpressionRevision||0,expressionCorrection:asset.expressionCorrection||null,topology:asset.topology,positionHash:hash(records.flatMap(r=>Array.from(r.mesh.geometry.attributes.position.array).filter((_,i)=>r.original.getY(Math.floor(i/3))>1.46)))};
}
export function serializableHead(asset){return {...asset,parts:asset.parts.map(p=>({...p,deltas:Array.from(p.deltas)}))};}

