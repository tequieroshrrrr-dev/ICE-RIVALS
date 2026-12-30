import * as T from './vendor/three.module.js';

export const GLOVED_CUBE_GRASP_FRAME=Object.freeze({center:Object.freeze([.065,-.030,-.030]),quaternion:Object.freeze([0,0,0,1]),edge:.07});
export const CUBE_GRASP_FRAME=Object.freeze({center:Object.freeze([.045,-.025,-.020]),quaternion:Object.freeze([0,0,0,1]),edge:.07});
const DIGITS=['index','middle','ring','pinky','thumb'],V=a=>new T.Vector3().fromArray(a),clamp=T.MathUtils.clamp;
const caches=new WeakMap(),UP=new T.Vector3(0,1,0);
const boxDistance=(p,h)=>{const a=[Math.abs(p.x)-h,Math.abs(p.y)-h,Math.abs(p.z)-h];return Math.hypot(...a.map(x=>Math.max(0,x)))+Math.min(0,Math.max(...a));};
function clip(poly,axis,bound,sign){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=(a.getComponent(axis)-bound)*sign,db=(b.getComponent(axis)-bound)*sign;if(da>=0)out.push(a);if((da<0)!==(db<0))out.push(a.clone().lerp(b,da/(da-db)));}return out;}
function polygonArea(poly){let area=0;for(let i=1;i+1<poly.length;i++)area+=poly[i].clone().sub(poly[0]).cross(poly[i+1].clone().sub(poly[0])).length()*.5;return area;}
function configuration(side,cube={},bare=false){const defaults=bare?CUBE_GRASP_FRAME:GLOVED_CUBE_GRASP_FRAME;return{center:V(cube.center||[defaults.center[0]*(side==='R'?1:-1),defaults.center[1],defaults.center[2]]),quaternion:new T.Quaternion().fromArray(cube.quaternion||defaults.quaternion),edge:cube.edge||defaults.edge};}
function forward(chain,parameters,side){
 const mirror=side==='R'?1:-1,thumb=chain.digit==='thumb',points=[V(chain.root)],directions=[];let theta=parameters[0];
 let hinge;
 if(thumb){
  const elevation=parameters[3],first=new T.Vector3(mirror*Math.sin(theta)*Math.cos(elevation),Math.sin(elevation),Math.cos(theta)*Math.cos(elevation));
  hinge=new T.Vector3(0,mirror,0).addScaledVector(first,-mirror*first.y).normalize().applyAxisAngle(first,parameters[4]||0);
  directions.push(first,first.clone().applyAxisAngle(hinge,parameters[1]),first.clone().applyAxisAngle(hinge,parameters[1]+parameters[2]));
  for(let i=0;i<3;i++)points.push(points[i].clone().addScaledVector(directions[i],chain.lengths[i]));
 }else for(let i=0;i<3;i++){
  if(i)theta+=parameters[i];const elevation=parameters[3]*(thumb?[1,.5,.2][i]:1),d=new T.Vector3(mirror*Math.sin(theta)*Math.cos(elevation),Math.sin(elevation),Math.cos(theta)*Math.cos(elevation));directions.push(d);points.push(points[i].clone().addScaledVector(d,chain.lengths[i]));
 }
 const globals=[];for(let i=0;i<3;i++){const rest=new T.Quaternion().fromArray(chain.restQuaternions[i]),carried=i?globals[i-1].clone().multiply(new T.Quaternion().fromArray(chain.restQuaternions[i-1]).invert()).multiply(rest):rest,from=UP.clone().applyQuaternion(carried),global=new T.Quaternion().setFromUnitVectors(from,directions[i]).multiply(carried);
  if(thumb&&i===0){const native=V(chain.restDirections[0]).cross(V(chain.restDirections[1])).normalize().applyQuaternion(new T.Quaternion().fromArray(chain.restQuaternions[0]).invert()).applyQuaternion(global),axis=directions[0],a=native.addScaledVector(axis,-native.dot(axis)).normalize(),b=hinge.clone().addScaledVector(axis,-hinge.dot(axis)).normalize(),angle=Math.atan2(axis.dot(a.clone().cross(b)),a.dot(b));global.premultiply(new T.Quaternion().setFromAxisAngle(axis,angle));}
  globals.push(global);
 }
 return{points,directions,globals};
}
function nativeQuaternions(entry,chain,pose){let parent=entry.calibration.restToGloveQ;return pose.globals.map(global=>{const q=parent.clone().invert().multiply(global).normalize();parent=global;return q;});}
function localAnatomy(entry){
 const source=entry.gripPose.anatomy;if(!entry.rigGroup)return source;
 entry.rigGroup.updateWorldMatrix(true,false);entry.hand.updateWorldMatrix(true,false);
 const matrix=entry.rigGroup.matrixWorld.clone().invert().multiply(entry.hand.matrixWorld),scale=new T.Vector3();matrix.decompose(new T.Vector3(),new T.Quaternion(),scale);
 const size=Math.round(Math.cbrt(Math.abs(scale.x*scale.y*scale.z))*1e5)/1e5,ratio=size/source.scale,anchor=V(source.wristAnchor),point=p=>V(p).sub(anchor).multiplyScalar(ratio).add(anchor).toArray();
 return{...source,scale:size,chains:Object.fromEntries(Object.entries(source.chains).map(([name,c])=>[name,{...c,root:point(c.root),points:c.points.map(point),lengths:c.lengths.map(v=>v*ratio),restDirections:c.restDirections.map(v=>v.map(x=>x*ratio))}]))};
}
function prepareDigit(entry,name,anatomy,bare=false){
 const chain=anatomy.chains[name],mesh=bare?entry.bareHand:entry.shell;if(!mesh)throw Error('Native bare hand geometry is not bound');const g=mesh.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,p=g.attributes.position,n=g.attributes.normal,scale=anatomy.scale;
 const boneIds=chain.names.map(b=>mesh.skeleton.bones.findIndex(x=>x.name===b)),handId=mesh.skeleton.bones.findIndex(b=>b.name===entry.hand.name),vertices=[],mapping=new Map();
 for(let id=0;id<p.count;id++){
  let own=0;for(let k=0;k<4;k++)if(boneIds.includes(si.getComponent(id,k)))own+=sw.getComponent(id,k);if(own<.5)continue;
  const terms=[];for(let k=0;k<4;k++){
   const weight=sw.getComponent(id,k);if(!weight)continue;const boneId=si.getComponent(id,k),segment=boneIds.indexOf(boneId);
   const local=new T.Vector3().fromBufferAttribute(p,id).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[boneId]).multiplyScalar(scale);
   const normal=new T.Vector3().fromBufferAttribute(n,id).transformDirection(mesh.bindMatrix).transformDirection(mesh.skeleton.boneInverses[boneId]);
   if(segment>=0)terms.push({weight,segment,local,normal});
   else if(boneId===handId)terms.push({weight,segment:-1,local,normal});
  }
  // Coupled inter-finger webs are rendered intact and checked by the full-hand
  // collision audit. This independent chain solve uses only points whose full
  // native weight tuple belongs to this digit and its fixed metacarpal.
  if(!terms.length||terms.reduce((sum,t)=>sum+t.weight,0)<.99999)continue;mapping.set(id,vertices.length);vertices.push({id,terms,area:0,contact:terms.filter(t=>t.segment>=1).reduce((sum,t)=>sum+t.weight,0)>.5});
 }
 const faces=[];for(let i=0;i<g.index.count;i+=3){const ids=[0,1,2].map(k=>mapping.get(g.index.getX(i+k)));if(ids.some(i=>i===undefined))continue;const a=new T.Vector3().fromBufferAttribute(p,vertices[ids[0]].id),b=new T.Vector3().fromBufferAttribute(p,vertices[ids[1]].id),c=new T.Vector3().fromBufferAttribute(p,vertices[ids[2]].id),area=b.sub(a).cross(c.sub(a)).length()*.5*scale*scale;for(const id of ids)vertices[id].area+=area/3;faces.push(ids);}
 return{chain,vertices,faces,scale};
}
function surface(entry,data,pose){
 const handQ=entry.calibration.restToGloveQ,anchor=V(entry.calibration.wristAnchor);
 return data.vertices.map(vertex=>{
  const point=new T.Vector3(),normal=new T.Vector3();for(const term of vertex.terms){const q=term.segment<0?handQ:pose.globals[term.segment],origin=term.segment<0?anchor:pose.points[term.segment];point.addScaledVector(term.local.clone().applyQuaternion(q).add(origin),term.weight);normal.addScaledVector(term.normal.clone().applyQuaternion(q),term.weight);}return{point,normal:normal.normalize(),area:vertex.area};
 });
}
function evaluate(entry,data,parameters,frame,{details=false}={}){
 const pose=forward(data.chain,parameters,entry.gripPose.anatomy.side),vertices=surface(entry,data,pose),inverse=frame.quaternion.clone().invert(),half=frame.edge/2,thumb=data.chain.digit==='thumb',sign=entry.gripPose.anatomy.side==='R'?1:-1,face=thumb?-1:1,contacts=[];let penetration=0,maxPenetration=0,table=0,patchArea=0;
 const points=vertices.map(vertex=>vertex.point.clone().sub(frame.center).applyQuaternion(inverse));
 for(let i=0;i<points.length;i++){
  const p=points[i],depth=Math.max(0,-boxDistance(p,half));penetration+=depth*depth;maxPenetration=Math.max(maxPenetration,depth);
  // Root's study presents palmward +X downward. The support plane is the bottom of
  // the seated cube, so a final grip can be closed before any object lift.
  table+=Math.max(0,p.x*sign-half)**2;
 }
 // Triangle interiors and edge midpoints take part in penetration scoring;
 // a vertex-only no-penetration result is insufficient for a box corner.
 for(const ids of data.faces){
  const a=points[ids[0]],b=points[ids[1]],c=points[ids[2]],tri=[a,b,c],normal=new T.Triangle(a,b,c).getNormal(new T.Vector3());
  let inside=tri;for(let axis=0;axis<3;axis++){if(Math.max(...tri.map(p=>p.getComponent(axis)))<-half||Math.min(...tri.map(p=>p.getComponent(axis)))>half){inside=[];break;}inside=clip(inside,axis,-half,1);inside=clip(inside,axis,half,-1);if(!inside.length)break;}
  if(inside.length>=3){const centroid=inside.reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(1/inside.length),depth=Math.max(0,-boxDistance(centroid,half));penetration+=depth*depth;maxPenetration=Math.max(maxPenetration,depth);}
  if(normal.z*face>=-.2||ids.some(id=>!data.vertices[id].contact))continue;
  const centroid=a.clone().add(b).add(c).multiplyScalar(1/3),dx=Math.max(0,Math.abs(centroid.x)-half+.002),dy=Math.max(0,Math.abs(centroid.y)-half+.002),gap=Math.hypot(centroid.z-face*half,dx,dy),area=new T.Triangle(a,b,c).getArea();contacts.push({gap,area});
  let patch=tri;for(const [axis,bound,sign]of [[0,-half,1],[0,half,-1],[1,-half,1],[1,half,-1],[2,face*half-.002,1],[2,face*half+.002,-1]]){patch=clip(patch,axis,bound,sign);if(!patch.length)break;}if(patch.length>=3)patchArea+=polygonArea(patch);
 }
 contacts.sort((a,b)=>a.gap-b.gap);let remaining=.000060,contact=0;for(const candidate of contacts){const area=Math.min(remaining,candidate.area);contact+=area*candidate.gap*candidate.gap;remaining-=area;if(remaining<=0)break;}contact=remaining>.000059?.01:contact/.000060;
 const regularization=(parameters[2]-parameters[1]*.7)**2*.00000015;
 const patchPenalty=Math.max(0,.000060-patchArea)/.000060;
 const score=contact*4+penetration/Math.max(1,vertices.length)*2500+maxPenetration*maxPenetration*2000+table/Math.max(1,vertices.length)*2000+regularization+patchPenalty*patchPenalty*.000002;
 return{score,pose,vertices,points,contact,patchArea,maxPenetration,table,parameters:[...parameters],...(details?{contacts}:null)};
}
const limits=name=>name==='thumb'?[[-1.1,1.8],[0,1.7],[0,1.4],[-.8,.8],[-1.1,1.1]]:[[-.6,1.3],[.30,1.9],[.15,1.35],[-.55,.55]];
function solveDigit(entry,data,frame){
 const thumb=data.chain.digit==='thumb',bounds=limits(data.chain.digit),seeds=thumb?[[0,1.6,1.35,-.1,0],[-.3,1.7,1.35,-.2,.7],[.4,1.3,1.1,.15,-.7],[.2,.8,1.3,-.2,.7],[1.2,.8,.8,-.3,-.7],[.7,.6,1,.5,.7]]:[[.1,1.0,1.0,0],[.3,.8,1.2,0],[0,1.2,.6,0],[.5,.5,.5,0]];
 if(!thumb){const y=data.chain.root[1];for(const seed of seeds)seed[3]=clamp(-y*5,-.5,.5);}
 let best=null;for(const seed of seeds){let local=evaluate(entry,data,seed,frame);for(const step of [.3,.12,.05,.018,.006])for(let pass=0;pass<9;pass++){let changed=false;for(let axis=0;axis<bounds.length;axis++)for(const sign of [-1,1]){const candidate=[...local.parameters];candidate[axis]=clamp(candidate[axis]+step*sign,...bounds[axis]);const result=evaluate(entry,data,candidate,frame);if(result.score+1e-15<local.score){local=result;changed=true;}}if(!changed)break;}if(!best||local.score<best.score)best=local;}
 return best;
}
/** A bind-time geometry solve; updateObjectGrasp only blends cached native
 * quaternions. Original MCP roots, bone lengths, skin geometry and UVs stay. */
export function createCubeGrasp(entry,{cube,bare=false}={}){
 if(entry.kind!=='field'||!entry.gripPose?.anatomy)throw Error('Cube grasp requires the native articulated field glove');
 const frame=configuration(entry.gripPose.anatomy.side,cube,bare),digits={},start=performance.now(),anatomy=localAnatomy(entry);
 for(const name of DIGITS){const data=prepareDigit(entry,name,anatomy,bare),closed=solveDigit(entry,data,frame),openParameters=name==='thumb'?[closed.parameters[0],.15,.10,Math.max(-.8,closed.parameters[3]-.45),closed.parameters[4]]:[-.65,0,0,({index:-.18,middle:-.03,ring:.12,pinky:.26})[name]],open=forward(data.chain,openParameters,entry.gripPose.anatomy.side);
  digits[name]={names:data.chain.names,open:nativeQuaternions(entry,data.chain,open),closed:nativeQuaternions(entry,data.chain,closed.pose),openParameters,closedParameters:closed.parameters,limits:limits(name),metrics:{contactRMS:Math.sqrt(closed.contact),contactPatchMM2:closed.patchArea*1e6,trianglePenetration:closed.maxPenetration},data};
 }
 return{frame:{center:frame.center.toArray(),quaternion:frame.quaternion.toArray(),edge:frame.edge},bare,digits,anatomyScale:anatomy.scale,solveMS:performance.now()-start,entry};
}
export function getCubeGrasp(entry,options={}){
 const frame=configuration(entry.gripPose.anatomy.side,options.cube,options.bare),key=JSON.stringify([frame.center.toArray(),frame.quaternion.toArray(),frame.edge,localAnatomy(entry).scale,!!options.bare]);let cache=caches.get(entry);if(!cache){cache=new Map();caches.set(entry,cache);}if(!cache.has(key))cache.set(key,createCubeGrasp(entry,options));return cache.get(key);
}
export function applyCubeGrasp(entry,{cube,closure=1,bare=false}={}){
 const grasp=getCubeGrasp(entry,{cube,bare}),weight=clamp(closure,0,1);
 for(const digit of entry.digits){const solution=grasp.digits[digit.name];for(let i=0;i<3;i++)digit.bones[i].quaternion.copy(solution.open[i]).slerp(solution.closed[i],weight);}
 entry.hand.updateWorldMatrix(true,true);return grasp;
}
export function cubeGraspSurface(grasp,name){const d=grasp.digits[name],pose=forward(d.data.chain,d.closedParameters,grasp.entry.gripPose.anatomy.side);return surface(grasp.entry,d.data,pose).map((vertex,i)=>({id:d.data.vertices[i].id,point:vertex.point.toArray()}));}
export const nativeGripGeometry=Object.freeze({anatomy:localAnatomy,digit:prepareDigit,forward,surface,quaternions:nativeQuaternions});
