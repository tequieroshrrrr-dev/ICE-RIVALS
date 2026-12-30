import * as T from './vendor/three.module.js';

// Metres, seconds, kg. These are explicit game tuning values, not measured
// eggshell material data. The egg collider uses the same tapered Y-up profile
// as the visible prop. Contact/fracture is deterministic; there is no RNG.
export const STICK_CARE_PHYSICS=Object.freeze({step:1/240,gravity:9.81,egg:Object.freeze({radius:.022,halfHeight:.029,taper:.18,mass:.058,shellEnergyJ:.006,restitution:.10,friction:.25}),puck:Object.freeze({radius:.0381,halfHeight:.0127,mass:.17,restitution:.42,friction:.20})});
const V=a=>new T.Vector3(...a),Q=a=>new T.Quaternion().fromArray(a),ZERO=[0,0,0];
const impactClone=p=>p?{...p,point:[...p.point],normal:[...p.normal],impulse:[...p.impulse]}:null;
const clone=s=>({...s,position:[...s.position],velocity:[...s.velocity],quaternion:[...s.quaternion],angularVelocity:[...s.angularVelocity],inertia:[...s.inertia],lastImpact:impactClone(s.lastImpact),lastBladeImpact:impactClone(s.lastBladeImpact),breakImpact:impactClone(s.breakImpact)});

export function createStickObject(kind,{position=[0,.1,0],velocity=ZERO,quaternion=[0,0,0,1],angularVelocity=ZERO,mass,shellEnergyJ,...extra}={}){
 if(!['puck','egg'].includes(kind))throw Error('Stick object must be puck or egg');const p=STICK_CARE_PHYSICS[kind],m=mass??p.mass,r=p.radius,h=p.halfHeight;
 if(!(m>0))throw Error('Positive mass required');
 return{kind,time:0,position:[...position],velocity:[...velocity],quaternion:Q(quaternion).normalize().toArray(),angularVelocity:[...angularVelocity],mass:m,inertia:kind==='puck'?[m*(3*r*r+4*h*h)/12,m*r*r/2,m*(3*r*r+4*h*h)/12]:[m*(r*r+h*h)/5,m*2*r*r/5,m*(r*r+h*h)/5],broken:false,brokenAt:null,shellEnergyJ:shellEnergyJ??STICK_CARE_PHYSICS.egg.shellEnergyJ,contacts:0,lastImpact:null,supportedBy:null,...extra};
}

export function stickObjectSupport(state,direction){
 const q=Q(state.quaternion),local=V(direction).applyQuaternion(q.clone().invert()).normalize();let point;
 if(state.kind==='egg'){
  const radial=Math.hypot(local.x,local.z);let c=local.y>=0?1:-1;
  if(radial>1e-10){let low=-1+1e-12,high=1-1e-12;for(let i=0;i<24;i++){c=(low+high)/2;const derivative=.022*radial*(.36*c*c-c-.18)/Math.sqrt(1-c*c)+.029*local.y;if(derivative>0)low=c;else high=c;}c=(low+high)/2;}
  const radius=.022*Math.sqrt(Math.max(0,1-c*c))*(1-.18*c);point=new T.Vector3(radial?radius*local.x/radial:0,.029*c,radial?radius*local.z/radial:0);
 }
 else{const r=STICK_CARE_PHYSICS.puck.radius,h=STICK_CARE_PHYSICS.puck.halfHeight,flat=Math.hypot(local.x,local.z);point=new T.Vector3(flat?r*local.x/flat:0,local.y>=0?h:-h,flat?r*local.z/flat:0);}
 return point.applyQuaternion(q);
}
function inverseInertia(state,vector){const q=Q(state.quaternion),v=vector.clone().applyQuaternion(q.clone().invert());v.set(v.x/state.inertia[0],v.y/state.inertia[1],v.z/state.inertia[2]);return v.applyQuaternion(q);}
function free(state,dt,gravity){const s=clone(state),v=V(s.velocity),g=new T.Vector3(0,-gravity,0);s.position=V(s.position).addScaledVector(v,dt).addScaledVector(g,.5*dt*dt).toArray();s.velocity=v.addScaledVector(g,dt).toArray();const w=V(s.angularVelocity),angle=w.length()*dt;if(angle>0)s.quaternion=new T.Quaternion().setFromAxisAngle(w.normalize(),angle).multiply(Q(s.quaternion)).normalize().toArray();s.time+=dt;return s;}
function planeAt(context,id,time){
 if(id==='ice')return{id,center:[0,context.groundY??0,0],quaternion:[0,0,0,1],velocity:ZERO,angularVelocity:ZERO,polygon:null,friction:context.iceFriction??.02,staticFriction:context.iceStaticFriction??.04};
 const blade=context.bladeAt?.(time)||context.blade;if(!blade||blade.enabled===false)return null;
 return{id:'blade',quaternion:[0,0,0,1],velocity:ZERO,angularVelocity:ZERO,polygon:[[-.15,-.03],[.15,-.03],[.15,.03],[-.15,.03]],...blade};
}
function geometry(state,plane){const normal=new T.Vector3(0,1,0).applyQuaternion(Q(plane.quaternion)).normalize(),r=stickObjectSupport(state,normal.clone().negate().toArray()),point=V(state.position).add(r),offset=point.clone().sub(V(plane.center)),surfaceVelocity=V(plane.velocity||ZERO).add(V(plane.angularVelocity||ZERO).cross(offset)),relative=V(state.velocity).add(V(state.angularVelocity).cross(r)).sub(surfaceVelocity);return{normal,r,point,relative,distance:offset.dot(normal)};}
function inFootprint(point,plane){
 if(!plane.polygon)return true;const p=point.clone().sub(V(plane.center)).applyQuaternion(Q(plane.quaternion).invert()),poly=plane.polygon;let sign=0;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],cross=(b[0]-a[0])*(p.z-a[1])-(b[1]-a[1])*(p.x-a[0]);if(Math.abs(cross)<1e-9)continue;const next=Math.sign(cross);if(sign&&sign!==next)return false;sign=next;}return true;
}
function candidate(state,dt,context,id){
 const p0=planeAt(context,id,state.time),end=free(state,dt,context.gravity??STICK_CARE_PHYSICS.gravity),p1=planeAt(context,id,end.time);if(!p0||!p1)return null;
 const a=geometry(state,p0),b=geometry(end,p1);if(a.distance>1e-7&&b.distance>0)return null;
 // A top-face contact cannot lift a body that was already behind that face
 // when it entered the finite footprint. That requires an actual edge/bevel
 // collider, not a large upward positional correction masquerading as a scoop.
 if(id!=='ice'&&a.distance<-.001)return null;
 let toi=dt;
 if(a.distance>1e-7&&b.distance<=0){let low=0,high=dt;for(let i=0;i<18;i++){const middle=(low+high)/2,s=free(state,middle,context.gravity??STICK_CARE_PHYSICS.gravity),plane=planeAt(context,id,s.time);if(geometry(s,plane).distance>0)low=middle;else high=middle;}toi=high;}
 else if(a.distance<=1e-7&&a.relative.dot(a.normal)<-.001)toi=0;
 else if(b.distance>0)return null;
 const impact=free(state,toi,context.gravity??STICK_CARE_PHYSICS.gravity),plane=planeAt(context,id,impact.time),contact=geometry(impact,plane);
 if(!inFootprint(contact.point,plane))return null;return{toi,impact,plane,contact};
}
function resolve(state,plane,contact){
 const {normal:n,r,point,relative}=contact,vn=relative.dot(n),tangent=relative.clone().addScaledVector(n,-vn),speed=tangent.length();
 const denominator=1/state.mass+n.dot(inverseInertia(state,r.clone().cross(n)).cross(r)),effectiveMass=1/denominator;
 const parameters=STICK_CARE_PHYSICS[state.kind],restitution=Math.abs(vn)<.15?0:(plane.restitution??parameters.restitution),jn=vn<0?-(1+restitution)*vn/denominator:0,impulse=n.clone().multiplyScalar(jn);
 // Friction uses the contact velocity AFTER the normal impulse. Off-centre
 // normal torque can change tangent speed; using its previous value injects
 // energy into a resting non-spherical body.
 const normalVelocity=V(state.velocity).addScaledVector(impulse,1/state.mass),normalOmega=V(state.angularVelocity).add(inverseInertia(state,r.clone().cross(impulse))),afterNormal=relative.clone().add(normalVelocity.sub(V(state.velocity))).add(normalOmega.sub(V(state.angularVelocity)).cross(r)),afterTangent=afterNormal.clone().addScaledVector(n,-afterNormal.dot(n)),afterSpeed=afterTangent.length();
 if(afterSpeed>1e-9&&jn>0){const t=afterTangent.multiplyScalar(1/afterSpeed),d=1/state.mass+t.dot(inverseInertia(state,r.clone().cross(t)).cross(r)),desired=afterSpeed/d,kinetic=plane.friction??parameters.friction,staticFriction=plane.staticFriction??kinetic,amount=desired<=staticFriction*jn?desired:Math.min(desired,kinetic*jn);impulse.addScaledVector(t,-amount);}
 state.velocity=V(state.velocity).addScaledVector(impulse,1/state.mass).toArray();state.angularVelocity=V(state.angularVelocity).add(inverseInertia(state,r.clone().cross(impulse))).toArray();
 if(contact.distance<1e-7)state.position=V(state.position).addScaledVector(n,1e-7-contact.distance).toArray();
 const localContact=r.clone().applyQuaternion(Q(state.quaternion).invert()),tipness=state.kind==='egg'?Math.min(1,Math.abs(localContact.y)/STICK_CARE_PHYSICS.egg.halfHeight):0,threshold=state.shellEnergyJ*(1-.45*tipness*tipness),energy=.5*effectiveMass*Math.min(vn,0)**2;
 const cracked=state.kind==='egg'&&!state.broken&&energy>threshold;if(cracked){state.broken=true;state.brokenAt=state.time;}
 state.contacts++;state.supportedBy=Math.abs(vn)<.15?plane.id:null;
 state.lastImpact={time:state.time,surface:plane.id,point:point.toArray(),normal:n.toArray(),normalRelativeSpeed:Math.max(0,-vn),tangentialRelativeSpeed:speed,incidenceAngleDeg:Math.atan2(speed,Math.max(1e-12,-vn))*180/Math.PI,normalImpulse:jn,impulse:impulse.toArray(),normalEnergyJ:energy,shellThresholdJ:threshold,tipness,broken:state.broken};
 if(cracked)state.breakImpact=impactClone(state.lastImpact);
 if(plane.id==='blade')state.lastBladeImpact=impactClone(state.lastImpact);
 return state;
}

/** Uses the existing rendered blade's indexed closed mesh. No replacement
 * collision platform: both broad faces, the thin bevels and the rounded toe
 * participate. Broadphase is in the rigid asset frame. */
export function createStickBladeCollider(geometry){
 const p=geometry.attributes.position,index=geometry.index,faces=[];const bounds=new T.Box3().setFromBufferAttribute(p);
 for(let i=0;i<index.count;i+=3){const points=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,index.getX(i+k))),triangle=new T.Triangle(...points);if(triangle.getArea()<1e-12)continue;faces.push({triangle,min:new T.Vector3(Math.min(...points.map(v=>v.x)),Math.min(...points.map(v=>v.y)),Math.min(...points.map(v=>v.z))),max:new T.Vector3(Math.max(...points.map(v=>v.x)),Math.max(...points.map(v=>v.y)),Math.max(...points.map(v=>v.z)))});}
 return{faces,min:bounds.min,max:bounds.max,radius:bounds.getSize(new T.Vector3()).length()/2,sourceVertices:p.count,sourceTriangles:index.count/3};
}
function meshContact(state,blade){
 const mesh=blade.meshCollider,q=Q(blade.quaternion),inverse=q.clone().invert(),center=V(state.position).sub(V(blade.center)).applyQuaternion(inverse),radius=state.kind==='egg'?.032:.041;
 if([0,1,2].some(k=>center.getComponent(k)<mesh.min.getComponent(k)-radius||center.getComponent(k)>mesh.max.getComponent(k)+radius))return null;
 let best=null;
 for(const face of mesh.faces){
  if([0,1,2].some(k=>center.getComponent(k)<face.min.getComponent(k)-radius||center.getComponent(k)>face.max.getComponent(k)+radius))continue;
  const point=face.triangle.closestPointToPoint(center,new T.Vector3()),delta=center.clone().sub(point),distance=delta.length();if(distance>radius)continue;
  const n=(distance>1e-10?delta.multiplyScalar(1/distance):face.triangle.getNormal(new T.Vector3())).applyQuaternion(q),r=stickObjectSupport(state,n.clone().negate().toArray()),depth=-r.dot(n)-distance;
  if(depth<=0||best&&depth<=best.depth)continue;
  const world=point.applyQuaternion(q).add(V(blade.center)),surface=V(blade.velocity||ZERO).add(V(blade.angularVelocity||ZERO).cross(world.clone().sub(V(blade.center))));
  best={depth,normal:n,r,point:world,relative:V(state.velocity).add(V(state.angularVelocity).cross(r)).sub(surface),distance:-depth};
 }
 return best;
}
function stepMesh(input,dt,context){
 let state=clone(input);const initial=context.bladeAt?.(state.time)||context.blade,relative=V(state.velocity).sub(V(initial.velocity||ZERO)).length()+V(initial.angularVelocity||ZERO).length()*initial.meshCollider.radius+V(state.angularVelocity).length()*.04;
 const count=Math.max(1,Math.min(4096,Math.max(Math.ceil(dt*240),Math.ceil(relative*dt/.0025)))),h=dt/count;
 for(let i=0;i<count;i++){
  state=free(state,h,context.gravity??STICK_CARE_PHYSICS.gravity);state.supportedBy=null;const blade=context.bladeAt?.(state.time)||context.blade;
  if(blade.enabled!==false){const contact=meshContact(state,blade);if(contact)state=resolve(state,{id:'blade',...blade},contact);}
  if(context.groundY!==null){const plane=planeAt(context,'ice',state.time),contact=geometry(state,plane);if(contact.distance<1e-7)state=resolve(state,plane,contact);}
 }
 return state;
}

/** One bounded physics interval. The moving blade is a finite convex plane;
 * normal swept contact uses time-of-impact bisection. Full edge/corner CCD and
 * fractured-shell rigid bodies are outside this small laboratory model. */
export function stepStickObject(input,dt,context={}){
 if(!Number.isFinite(dt)||dt<0)throw Error('Non-negative finite timestep required');
 if((context.bladeAt?.(input.time)||context.blade)?.meshCollider)return stepMesh(input,dt,context);
 let state=clone(input),remaining=dt;state.supportedBy=null;
 for(let iteration=0;iteration<5&&remaining>1e-10;iteration++){
  const hits=['blade',...(context.groundY===null?[]:['ice'])].map(id=>candidate(state,remaining,context,id)).filter(Boolean).sort((a,b)=>a.toi-b.toi);
  if(!hits.length){state=free(state,remaining,context.gravity??STICK_CARE_PHYSICS.gravity);remaining=0;break;}
  const hit=hits[0];state=resolve(hit.impact,hit.plane,hit.contact);remaining-=hit.toi;
  // A resting contact at the start must not consume an unbounded solver loop.
  if(hit.toi<1e-9&&remaining>0){const tiny=Math.min(remaining,1e-7);state=free(state,tiny,context.gravity??STICK_CARE_PHYSICS.gravity);remaining-=tiny;}
 }
 if(remaining>0)state=free(state,remaining,context.gravity??STICK_CARE_PHYSICS.gravity);
 return state;
}

/** Absolute-time, fixed240Hz snapshots. Sampling order/FPS do not change the
 * trajectory; seeking returns a copied state, never moves or attaches an egg. */
export function createStickObjectSimulator(initial,context={}){
 const step=context.step??STICK_CARE_PHYSICS.step,states=[clone(initial)];
 return{sample(time){const t=Math.max(0,Number(time)||0),tick=Math.floor((t+1e-10)/step);while(states.length<=tick)states.push(stepStickObject(states.at(-1),step,context));const base=clone(states[tick]),remainder=t-tick*step;return remainder>1e-10?stepStickObject(base,remainder,context):base;},get steps(){return states.length-1;}};
}
