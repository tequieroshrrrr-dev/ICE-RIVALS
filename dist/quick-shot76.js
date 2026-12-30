import {Matrix3,Matrix4,Vector3,Quaternion,MathUtils} from './vendor/three.module.js';
import {pose40} from './ir-motion.js';
import {rail74} from './board74.js';

const {smoothstep,lerp}=MathUtils;
const linear=new Matrix3(),ortho=new Matrix3(),inv=new Matrix3();
const xf=new Matrix3(),transform=new Matrix4(),rot=new Quaternion();
const anchor=new Vector3(),dest=new Vector3(),axis=new Vector3(),target=new Vector3();
const assemblies=[8,9,10,18];

const startPose=new Matrix4(),swingPose=new Matrix4(),origin=new Vector3(),approach=new Vector3();

// Sample only the shaft from the same 19-bone IR40 stream as ir-player.
// Absolute key times make this inertial lead independent of render rate.
function shaftKey(a,keys,m){
 m.identity();
 for(let j=0;j<12;j++){
  let x=0;
  for(const [k,w] of keys)x+=w*a.frames[k*231+10*12+j];
  m.elements[j+Math.floor(j/3)]=x/6000;
 }
 return m;
}

// Clip 13 is a full backswing. With no preceding windup the whole arc
// has only 17 physics steps. Retain the trunk keys and substitute a
// compact arm path, locked to the same release tick, even on replay.
export function quickShot76(a,p){
 if(p.action!=='slapshot'||p.irLoad57||p.actionReleased||p.irVariant||!p.motion47||p.goalie||!a.spineFit)return;
 const strike=Math.ceil(p.actionContact*90-1e-9)/90;
 const t=(p.actionDuration-p.actionTimer)/strike;
 if(!(t>0&&t<1))return;
 // Leave the wall solver in charge when the shooting arc is obstructed.
 const room=smoothstep(rail74(p.x,p.z)?.room??Infinity,2.10,2.55);
 if(!room)return;
 const b=a.bones,m=b[10].matrix,sign=a.profile.hand==='R'?1:-1;
 anchor.set(sign*.198981,1.033184,.413663).applyMatrix4(m);
 axis.set(sign*.68968693,.71767463,-.09630714).normalize();

 // Neighbouring keys rotate the shaft by up to ~60 degrees. Their
 // component-wise blend is shorter and forces the loaded wrist to jump.
 // Use the polar rotation before fitting the two hands along the shaft.
 linear.setFromMatrix4(m);ortho.copy(linear);
 for(let i=0;i<4;i++){
  inv.copy(ortho).invert().transpose();
  for(let j=0;j<9;j++)ortho.elements[j]=.5*(ortho.elements[j]+inv.elements[j]);
 }
 axis.applyMatrix3(ortho).normalize();
 // The shoulders start turning while the stick still carries part of its
 // skating direction. Express the entry key in the current fitted frame,
 // then let the whole shaft accelerate. Never offset an individual hand.
 const w=smoothstep(t,0,.45)*(1-smoothstep(t,.73,1))*room;
 origin.copy(anchor);approach.copy(axis);
 if(t<.58&&w<1){
  const start=shaftKey(a,pose40({...p,actionTimer:p.actionDuration}),startPose);
  const current=shaftKey(a,pose40(p),swingPose);
  const entry=current.invert().multiply(start).premultiply(m);
  const lead=.68*(1-smoothstep(t,.018,.58))*room;
  origin.set(sign*.198981,1.033184,.413663).applyMatrix4(entry).lerp(anchor,1-lead);
  approach.set(sign*.68968693,.71767463,-.09630714).transformDirection(entry).lerp(axis,1-lead).normalize();
 }
 // Round the reversal at maximum load. Use a shoulder-relative grip
 // and a common yaw and elevation, mirrored for opposite handedness.
 const arc=1-(Math.hypot(2*t-1,.1)-.1)/(Math.hypot(1,.1)-.1);
 const h=lerp(Math.sin(t*Math.PI)**2,arc,.62);
 dest.copy(a.spineFit.inChest).applyMatrix4(b[2].matrix);
 dest.x+=sign*(.31-.215*h);dest.y-=.24;dest.z+=.23+.185*h;
 dest.lerp(origin,1-w);
 const yaw=-.31+h*1.03,loft=.77-.81*h,level=Math.cos(loft);
 target.set(sign*level*Math.cos(yaw),Math.sin(loft),level*Math.sin(yaw)).lerp(approach,1-w).normalize();
 rot.setFromUnitVectors(axis,target);

 // One transform for the palm sockets, shaft and blade. The regular
 // reach solver sets hand spread and joint angles after this step.
 if(room<1)for(let j=0;j<9;j++)ortho.elements[j]=lerp(linear.elements[j],ortho.elements[j],room);
 xf.setFromMatrix4(transform.makeRotationFromQuaternion(rot)).multiply(ortho).multiply(inv.copy(linear).invert());
 transform.setFromMatrix3(xf).setPosition(dest.sub(anchor.applyMatrix3(xf)));
 for(const j of assemblies)b[j].matrix.premultiply(transform);
}
