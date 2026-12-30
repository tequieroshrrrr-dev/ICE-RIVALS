// Physics poses use the same nine drop keys, IK, guard edge, arm limits,
// stick and ground solver as the visible player. No dependency on a camera,
// drawing frequency or on the order in which the user loaded the rosters.
import {Euler,Triangle,Vector3,Matrix4,Quaternion} from './vendor/three.module.js';
import {profiles} from './assets/ir40/profiles.js';
import {RINK} from './rink.js';
import {upper72} from './assets/ir40/upper72.js';
import {low71} from './assets/ir40/low71.js';
import {keeperKeys68} from './keeper68.js';
import {posture33} from './posture33.js';
import {diskEntry71} from './low-sweep71.js';

const kits=new Map(),rigs=new Map(),hands=new Map();
function read(source){
 const data=atob(source),out=new Uint8Array(data.length);
 for(let i=0;i<out.length;i++)out[i]=data.charCodeAt(i);
 return new Int16Array(out.buffer);
}
// Bound a triangle patch by every joint that influences it. A weighted
// vertex lies in their convex hull, also during linear interpolation.
// The boxes only reject distant patches. They cannot register a collision.
function bounds(part,first,end){
 const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 const joints=new Set(),{pos,ix,skin}=part;
 for(let n=first;n<end;n++){
  const i=ix[n];
  for(let k=0;k<3;k++){
   b[k]=Math.min(b[k],pos[i*3+k]);b[3+k]=Math.max(b[3+k],pos[i*3+k]);
  }
  const weights=skin[i];
  if(weights)for(let k=0;k<weights.length;k+=2)joints.add(weights[k]);
  else joints.add(part.joint);
 }
 return {bounds:b,joints:[...joints],indices:ix.subarray(first,end)};
}
function surface(j,data){
 const p=read(data[0]),n=p.length/3,skin=new Array(n);
 const pos=new Float32Array(p.length),from=new Float64Array(p.length),to=new Float64Array(p.length);
 for(let i=0;i<p.length;i++)pos[i]=data.length===3?(p[i]+(i%3===1?16000:0))*.00005:p[i]*.0001;
 if(data[2]){
  const refs=read(data[2]);
  for(let n=0;n<refs.length;){
   const slot=refs[n++],end=refs[n++]+n,weights=skin[slot]=[];
   let total=0;
   while(n<end){weights.push(refs[n++],refs[n]);total+=refs[n++]}
   for(let i=1;i<weights.length;i+=2)weights[i]/=total;
  }
 }
 const part={j,joint:j===18?8:j,skin,pos,ix:read(data[1]),from,to,seen:new Uint32Array(n),serial:0,patches:[]};
 const size=96*3;
 for(let first=0;first<part.ix.length;first+=size)part.patches.push(bounds(part,first,Math.min(part.ix.length,first+size)));
 part.box=bounds(part,0,part.ix.length);
 return part;
}
const v=new Vector3(),world=new Matrix4();
function actor(id){
 if(kits.has(id))return kits.get(id);
 const profile=profiles[id],side=profile.hand==='L'?1:-1,source=low71.rigs[side];
 if(!rigs.has(side))rigs.set(side,[13,14,15,16].map(j=>surface(j,source[j])));
 const sku=profile.stick_profile.team+side;
 if(!hands.has(sku))hands.set(sku,[9,18].map(j=>surface(j,low71.hands[sku][j])));
 const parts=[...Object.entries(upper72[id]).map(([j,d])=>surface(+j,d)),...rigs.get(side),...hands.get(sku)];
 const floor33=[];
 for(const a of parts)floor33[a.j]=a.pos;
 // Blocker and blade share joint 8. Only the heel and toe support it.
 const edge=[];
 for(let i=0;i<floor33[8].length;i+=3)if(floor33[8][i+1]<.25)edge.push(floor33[8][i],floor33[8][i+1],floor33[8][i+2]);
 floor33[8]=Float32Array.from(edge);
 // Both the pocket and the leather move on the same transform (9 and 17).
 const a={profile,side,parts,floor33,frames:read(low71.frames[id]),
  bones:Array.from({length:19},()=>({matrix:new Matrix4()})),
  mesh:{position:new Vector3(),scale:new Vector3(...profile.scale),quaternion:new Quaternion()}};
 kits.set(id,a);
 return a;
}
export function ready71(id){return !!low71.frames[id]}
export function warmRig71(id){if(ready71(id))actor(id)}
const makeMatrices=()=>Array.from({length:19},()=>new Matrix4());
const indices=[1,2,3,4,5,6,7,8,9,11,12,13,14,15,16,17];
const rotation=new Euler(),head=new Matrix4(),pivot=new Vector3(),shift=new Matrix4();
const initial=makeMatrices(),final=makeMatrices();
export function sampleRig71(p,out=makeMatrices()){
 const a=actor(p.ir40),{mesh,side,bones,frames}=a,k=p.keeper68;
 mesh.position.set(p.x,.012-.00144*mesh.scale.y,p.z);
 mesh.quaternion.setFromAxisAngle(v.set(0,1,0),Math.PI/2-k.angle);
 const body=keeperKeys68(k),left=keeperKeys68(k,-side),right=keeperKeys68(k,side);
 for(let j=0;j<19;j++){
  const keys=j>=11&&j<=16?(j%2?left:right):body;
  const u=(keys[0][0]-221)*231+12*j,w=keys[1][1],e=bones[j].matrix.elements;
  for(let i=0;i<12;i++)e[i+Math.floor(i/3)]=(frames[u+i]*(1-w)+frames[u+i+231]*w)/6000;
 }
 if(p.lookTarget){
  // Same neck pivot and order as animate40. The head turn precedes the
  // torso lean and the counter-rotation during a desperate recovery.
  const m=bones[3].matrix;
  pivot.set(0,1.50,.176).applyMatrix4(m);
  m.premultiply(shift.makeTranslation(-pivot.x,-pivot.y,-pivot.z))
   .premultiply(head.makeRotationFromEuler(rotation.set(k.pitch,k.yaw,0)))
   .premultiply(shift.makeTranslation(pivot.x,pivot.y,pivot.z));
 }
 posture33(a,p);
 world.compose(mesh.position,mesh.quaternion,mesh.scale);
 for(const j of indices)out[j].multiplyMatrices(world,bones[j].matrix);
 return out;
}
function skin(part,i,out,mats){
 const offset=3*i,p=part.pos,x=p[offset],y=p[offset+1],z=p[offset+2];
 const weights=part.skin[i];
 let X=0,Y=0,Z=0;
 if(weights){
  for(let k=0;k<weights.length;k+=2){
   const m=mats[weights[k]].elements,w=weights[k+1];
   X+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);Y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);Z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
  }
 }else{
  const m=mats[part.joint].elements;
  X=m[0]*x+m[4]*y+m[8]*z+m[12];Y=m[1]*x+m[5]*y+m[9]*z+m[13];Z=m[2]*x+m[6]*y+m[10]*z+m[14];
 }
 out[offset]=X;out[offset+1]=Y;out[offset+2]=Z;
}
function interpolate(out,a,b,t,puck){
 for(const j of indices){
  const m=out[j].elements,u=a[j].elements,v=b[j].elements;
  for(let i=0;i<15;i++)m[i]=u[i]+(v[i]-u[i])*t;
  m[12]-=puck.x;m[13]-=puck.y;m[14]-=puck.z;
 }
}
const start=makeMatrices(),end=makeMatrices();
function near(box){
 const b=box.bounds;
 for(let j=0;j<3;j++){
  const r=j===1?.013:.039;
  let min=Infinity,max=-Infinity;
  for(let u=0;u<box.joints.length;u++)for(let n=0;n<2;n++){
   const m=(n?start:end)[box.joints[u]].elements;
   let lo=m[12+j],hi=lo;
   for(let k=0;k<3;k++){
    const a=m[k*4+j]*b[k],v=m[k*4+j]*b[k+3];
    lo+=Math.min(a,v);hi+=Math.max(a,v);
   }
   min=Math.min(min,lo);max=Math.max(max,hi);
  }
  if(min>r||max< -r)return false;
 }
 return true;
}
// Use the separating axis with least penetration at entry. The puck is
// a flat prism: the nearest point to its centre can be on the wrong side
// of the collision plane (e.g. the upper cap grazing the mask).
const edges=Array.from({length:12},(_,i)=>{
 const t=(i+.5)*Math.PI/12;return new Vector3(Math.cos(t),0,-Math.sin(t));
});
function separator(face,velocity){
 let min=Infinity,normal;
 const {a,b,c}=face;
 function axis(v){
  if(v.lengthSq()<1e-18)return;
  v.normalize();
  const x=v.dot(a),y=v.dot(b),z=v.dot(c);
  const nearest=Math.round(Math.atan2(v.x,v.z)*12/Math.PI)*Math.PI/12;
  const radius=RINK.puckHalfHeight*Math.abs(v.y)+RINK.puckRadius*(v.x*Math.sin(nearest)+v.z*Math.cos(nearest));
  const pos=radius+Math.max(x,y,z),neg=radius-Math.min(x,y,z);
  if(pos<min){min=pos;normal=v.clone()}
  if(neg<min){min=neg;normal=v.clone().negate()}
 }
 axis(new Vector3(0,1,0));axis(face.getNormal(new Vector3()));
 for(const t of edges)axis(new Vector3(-t.z,0,t.x));
 for(const d of [a.clone().sub(b),b.clone().sub(c),c.clone().sub(a)]){
  axis(new Vector3(-d.z,0,d.x));
  for(const t of edges)axis(new Vector3().crossVectors(d,t));
 }
 normal.relative=-velocity.dot(normal);
 return normal;
}
export function sweepRig71(previous,next,from,to,t0,t1,cache,ignore=0){
 // A fast shot can have several substeps in one tick. Poses are immutable
 // over these substeps. Cache their transforms, not the puck-relative sweep.
 const pose=cache??{initial,final};
 if(!cache||pose.next!==next){
  pose.initial??=makeMatrices();pose.final??=makeMatrices();
  sampleRig71(previous,pose.initial);sampleRig71(next,pose.final);pose.next=next;
 }
 interpolate(start,pose.initial,pose.final,t0,from);interpolate(end,pose.initial,pose.final,t1,to);
 let u=Infinity,bone,normal=null;
 const faceHit={};
 for(const part of actor(next.ir40).parts){
  if(ignore&(1<<part.j)||!near(part.box))continue;
  const serial=++part.serial;
  for(const patch of part.patches){
   if(!near(patch))continue;
   const ix=patch.indices;
   for(let k=0;k<ix.length;k++){
    const i=ix[k];
    if(part.seen[i]===serial)continue;
    part.seen[i]=serial;skin(part,i,part.from,start);skin(part,i,part.to,end);
   }
   const t=diskEntry71(part.from,part.to,ix,u,faceHit);
   if(t<u){
    u=t;bone=part.j;
    if(ignore||part.j===9){
     // Both endpoints are puck-relative, so the closest point on the
     // struck triangle points from the puck out toward the equipment.
     const face=new Triangle(),velocity=new Vector3();
     for(const [offset,v] of [face.a,face.b,face.c].entries()){
      const at=ix[faceHit.index+offset]*3;
      v.fromArray(part.from,at);
      const delta=new Vector3().fromArray(part.to,at).sub(v);
      v.addScaledVector(delta,t);velocity.addScaledVector(delta,1/3);
     }
     normal=face.closestPointToPoint(new Vector3(),new Vector3()).negate().normalize();
     normal.relative=-velocity.dot(normal);
     // A radial normal works on rounded edges. On a cap or pocket wall
     // the disk can close even while the centre moves away from that point.
     if(normal.relative>=0||!ignore)normal=separator(face,velocity);
    }
   }
   if(!u)break;
  }
  if(!u)break;
 }
 if(!bone)return null;
 let pocket72=false;
 if(bone===9){
  // Express the impact and incoming velocity in the catcher's moving
  // frame. The leather and the net share this joint. Do not retain a puck
  // on the back, the cuff or the outer rim, even when crossing the chest.
  const a=start[9].elements,b=end[9].elements,m=world.elements;
  for(let i=0;i<16;i++)m[i]=a[i]+u*(b[i]-a[i]);
  world.invert();
  const local=v.set(0,0,0).applyMatrix4(world),side=actor(next.ir40).side;
  const x=(local.x*side-.410)/.116,y=(local.y-1.09)/.132;
  const approach=(to.x-from.x)*m[2]+(to.y-from.y)*m[6]+(to.z-from.z)*m[10];
  pocket72=x*x+y*y<=1&&local.z>.445&&approach<0;
 }
 return {u,bone,pocket72,normal,toi:t0+(t1-t0)*u,x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u,z:from.z+(to.z-from.z)*u};
}

