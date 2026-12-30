import * as T from './vendor/three.module.js';
import {createHockeyStick} from './equipment.js';
import {nativeGripGeometry as native} from './cube-grip-solver.js';

export const BARE_SHAFT_GRASP_FRAME=Object.freeze({center:Object.freeze([.004,0,0]),quaternion:Object.freeze([0,0,0,1]),axis:Object.freeze([0,1,0])});
const DIGITS=['index','middle','ring','pinky','thumb'],caches=new WeakMap(),V=a=>new T.Vector3().fromArray(a),clamp=T.MathUtils.clamp;
let section;
export function actualShaftSection(){
 if(section)return section;
 const p=createHockeyStick().shaft.geometry.attributes.position,unique=new Map();
 for(let i=0;i<p.count;i++){const point=[p.getX(i)*.014,p.getZ(i)*.014];unique.set(point.map(x=>x.toFixed(8)).join(','),point);}
 const points=[...unique.values()].sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0]));
 const planes=points.map((a,i)=>{const b=points[(i+1)%points.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;return{n:new T.Vector3(nx,0,nz),limit:nx*a[0]+nz*a[1],a,b};});
 return section={points,planes,maxX:Math.max(...points.map(p=>p[0])),maxZ:Math.max(...points.map(p=>p[1]))};
}
function config(entry,shaft={}){const mirror=entry.gripPose.anatomy.side==='R'?1:-1,frame={center:V(shaft.center||[BARE_SHAFT_GRASP_FRAME.center[0]*mirror,0,0]),quaternion:new T.Quaternion().fromArray(shaft.quaternion||BARE_SHAFT_GRASP_FRAME.quaternion).normalize(),minY:shaft.minY??-.775,maxY:shaft.maxY??.775};if(![...frame.center.toArray(),...frame.quaternion.toArray(),frame.minY,frame.maxY].every(Number.isFinite)||frame.maxY<=frame.minY)throw Error('A finite shaft frame is required');return frame;}
function clip(poly,normal,limit){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=limit-a.dot(normal),db=limit-b.dot(normal);if(da>=0)out.push(a);if((da<0)!==(db<0))out.push(a.clone().lerp(b,da/(da-db)));}return out;}
function area(poly){let result=0;for(let i=1;i+1<poly.length;i++)result+=poly[i].clone().sub(poly[0]).cross(poly[i+1].clone().sub(poly[0])).length()*.5;return result;}
function sdf(point,frame){
 const {points,planes}=actualShaftSection();let distance=Infinity;for(const plane of planes){const [ax,az]=plane.a,[bx,bz]=plane.b,dx=bx-ax,dz=bz-az,t=clamp(((point.x-ax)*dx+(point.z-az)*dz)/(dx*dx+dz*dz),0,1);distance=Math.min(distance,Math.hypot(point.x-ax-dx*t,point.z-az-dz*t));}
 const radial=planes.every(p=>point.dot(p.n)<=p.limit)?-distance:distance,axial=Math.max(frame.minY-point.y,point.y-frame.maxY);return Math.hypot(Math.max(0,radial),Math.max(0,axial))+Math.min(0,Math.max(radial,axial));
}
function evaluation(entry,data,parameters,frame){
 const side=entry.gripPose.anatomy.side,mirror=side==='R'?1:-1,thumb=data.chain.digit==='thumb',pinky=data.chain.digit==='pinky',pose=native.forward(data.chain,parameters,side),vertices=native.surface(entry,data,pose),inverse=frame.quaternion.clone().invert(),points=vertices.map(v=>v.point.clone().sub(frame.center).applyQuaternion(inverse)),section=actualShaftSection(),desired=pinky?new T.Vector3(0,0,1):new T.Vector3((thumb?-1:1)*mirror,0,0);
 // A rectangular shaft is unchanged by a half turn about its axis. Choose
 // the accessible face in HAND space, not by its arbitrary shaft-local name;
 // otherwise an equivalent Y-pi frame asks the thumb to swap physical sides.
 const target=section.planes.reduce((best,p)=>!best||p.n.clone().applyQuaternion(frame.quaternion).dot(desired)>best.n.clone().applyQuaternion(frame.quaternion).dot(desired)?p:best,null),tangent=new T.Vector3(target.b[0]-target.a[0],0,target.b[1]-target.a[1]).normalize(),alongMin=Math.min(...[target.a,target.b].map(p=>tangent.x*p[0]+tangent.z*p[1])),alongMax=Math.max(...[target.a,target.b].map(p=>tangent.x*p[0]+tangent.z*p[1]));
 const planes=[...section.planes,{n:new T.Vector3(0,-1,0),limit:-frame.minY},{n:new T.Vector3(0,1,0),limit:frame.maxY}],contacts=[];let maxPenetration=0,penetration=0,patchArea=0;
 for(const p of points){const depth=Math.max(0,-sdf(p,frame));maxPenetration=Math.max(maxPenetration,depth);penetration+=depth*depth;}
 for(const ids of data.faces){const tri=ids.map(i=>points[i]);
  let inside=tri;if(Math.min(...tri.map(p=>p.x))<=section.maxX&&Math.max(...tri.map(p=>p.x))>=-section.maxX&&Math.min(...tri.map(p=>p.z))<=section.maxZ&&Math.max(...tri.map(p=>p.z))>=-section.maxZ){for(const p of planes){inside=clip(inside,p.n,p.limit);if(!inside.length)break;}if(inside.length>=3){const c=inside.reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(1/inside.length),depth=Math.max(0,-sdf(c,frame));maxPenetration=Math.max(maxPenetration,depth);penetration+=depth*depth;}}
  if(ids.some(i=>!data.vertices[i].contact))continue;const normal=new T.Triangle(...tri).getNormal(new T.Vector3());if(normal.dot(target.n)>=-.2)continue;
  const c=tri.reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(1/3),along=c.dot(tangent),gap=Math.hypot(c.dot(target.n)-target.limit,Math.max(0,alongMin-along,along-alongMax),Math.max(0,frame.minY-c.y,c.y-frame.maxY));contacts.push({gap,area:new T.Triangle(...tri).getArea()});
  let patch=tri;for(const [n,limit]of [[target.n,target.limit+.002],[target.n.clone().negate(),-target.limit+.002],[tangent.clone().negate(),-alongMin],[tangent,alongMax],[new T.Vector3(0,-1,0),-frame.minY],[new T.Vector3(0,1,0),frame.maxY]]){patch=clip(patch,n,limit);if(!patch.length)break;}if(patch.length>=3)patchArea+=area(patch);
 }
 contacts.sort((a,b)=>a.gap-b.gap);let remaining=.000040,contact=0;for(const c of contacts){const a=Math.min(remaining,c.area);contact+=a*c.gap*c.gap;remaining-=a;if(remaining<=0)break;}contact=remaining>.000039?.01:contact/.000040;
 const score=contact*5+maxPenetration*maxPenetration*3000+penetration/Math.max(1,vertices.length)*2500+Math.max(0,1-patchArea/.000040)**2*.000002+(parameters[2]-.7*parameters[1])**2*.0000001+(thumb?0:parameters[3]*parameters[3]*.000001);
 return{score,pose,parameters:[...parameters],patchArea,maxPenetration,contact};
}
function solve(entry,data,frame){
 const thumb=data.chain.digit==='thumb',bounds=thumb?[[-1.1,1.8],[0,1.7],[0,1.4],[-.8,.8],[-1.1,1.1]]:[[-.6,1.3],[.3,1.9],[.15,1.35],[-.2,.2]],seeds=thumb?[[-.6,.6,.4,-.4,0],[-.3,.3,1.0,-.2,.7],[.4,1.3,1.1,.15,-.7],[.2,.8,1.3,-.2,.7],[1.2,.8,.8,-.3,-.7],[.7,.6,1,.5,.7]]:[[.4,1.1,1.35,0],[.7,1.4,1.2,0],[1,1.0,1.0,0],[.1,1.6,1.35,0]];let best;
 if(data.chain.digit==='pinky')seeds.push([.35,1,.7,0],[.2,1.1,.8,0],[.4,1,.9,0]);
 for(const seed of seeds){let local=evaluation(entry,data,seed,frame);for(const step of [.3,.12,.05,.018,.006,.002])for(let pass=0;pass<10;pass++){let changed=false;for(let axis=0;axis<bounds.length;axis++)for(const sign of [-1,1]){const parameters=[...local.parameters];parameters[axis]=clamp(parameters[axis]+sign*step,...bounds[axis]);const candidate=evaluation(entry,data,parameters,frame);if(candidate.score+1e-16<local.score){local=candidate;changed=true;}}if(!changed)break;}if(!best||local.score<best.score)best=local;}
 return{...best,bounds};
}
export function getBareShaftGrasp(entry,{shaft}={}){
 if(!entry.bareHand)throw Error('The original native bare hand is not bound');const frame=config(entry,shaft),anatomy=native.anatomy(entry),key=JSON.stringify([...frame.center.toArray(),...frame.quaternion.toArray(),frame.minY,frame.maxY,anatomy.scale].map(x=>Math.round(x*1e7)/1e7));let cache=caches.get(entry);if(!cache){cache=new Map();caches.set(entry,cache);}if(cache.has(key))return cache.get(key);
 const start=performance.now(),digits={};for(const name of DIGITS){const data=native.digit(entry,name,anatomy,true),closed=solve(entry,data,frame),openParameters=name==='thumb'?[closed.parameters[0],.15,.1,Math.max(-.8,closed.parameters[3]-.45),closed.parameters[4]]:[-.65,0,0,({index:-.18,middle:-.03,ring:.12,pinky:.26})[name]],open=native.forward(data.chain,openParameters,entry.gripPose.anatomy.side);digits[name]={data,open:native.quaternions(entry,data.chain,open),closed:native.quaternions(entry,data.chain,closed.pose),openParameters,closedParameters:closed.parameters,limits:closed.bounds,metrics:{contactPatchMM2:closed.patchArea*1e6,contactRMS:Math.sqrt(closed.contact),trianglePenetration:closed.maxPenetration}};}
 const grasp={kind:'shaft',bare:true,frame:{center:frame.center.toArray(),quaternion:frame.quaternion.toArray(),minY:frame.minY,maxY:frame.maxY},digits,entry,solveMS:performance.now()-start};cache.set(key,grasp);return grasp;
}
export function applyBareShaftGrasp(entry,{shaft,closure=1}={}){const grasp=getBareShaftGrasp(entry,{shaft}),weight=clamp(closure,0,1);for(const digit of entry.digits)for(let i=0;i<3;i++)digit.bones[i].quaternion.copy(grasp.digits[digit.name].open[i]).slerp(grasp.digits[digit.name].closed[i],weight);entry.hand.updateWorldMatrix(true,true);return grasp;}
