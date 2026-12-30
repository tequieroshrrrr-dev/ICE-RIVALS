import {Vector3,Matrix4,Quaternion,Euler} from './vendor/three.module.js';
import {sampleActionGesture} from './hockey-motion.js';
import {smooth} from './edges34.js';
import {RINK} from './rink.js';
import {rail74} from './board74.js';

// These actions use the key times of the alternate character motion, but
// their targets can be solved on the skater already on the ice. The
// knee drop also uses the same fitted skate and pelvis anchors.
export function contactRig75(p){
 return !!(p.motion47&&p.edge34?.weight47&&!p.goalie&&!p.celebration&&!p.vault&&!p.irVault&&
  !p.dekeRecovery&&!p.faceoffReady&&!p.drawImpact56&&(!p.stun||p.action==='hit')&&p.actionDuration>0&&
  (p.action==='check'||p.action==='poke'||p.action==='hit'));
}

// Same timing as the GLB contact clip. Solve against actual skate lengths.
export function fallWeight75(p){
 if(!p.kneeFall33||p.action!=='hit'||!contactRig75(p))return 0;
 const t=1-p.actionTimer/p.actionDuration;
 return smooth(t,0,.29)*(1-smooth(t,.52,1));
}

const rest=sampleActionGesture('poke',0);
const base=new Vector3(),heel=new Vector3(),hip=new Vector3();
const move=new Vector3(),axis=new Vector3(),next=new Vector3();
const rot=new Quaternion(),mat=new Matrix4(),euler=new Euler();

function pitch(a,pitch,yaw,roll){
 const b=a.bones;
 hip.set(0,.945,-.021).applyMatrix4(b[1].matrix);
 rot.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'));
 mat.makeRotationFromQuaternion(rot);
 mat.setPosition(move.copy(hip).applyQuaternion(rot).negate().add(hip));
 for(const k of [2,3,4,5,6,7,17])b[k].matrix.premultiply(mat);
}

// Apply a relative action in skater space, not another absolute rest
// pose. Retain the fitted stride, skates, original head and jersey. The
// arm solve will consume this one rigid shaft and its two glove sockets.
export function transferContact75(a,p,puck,pocket){
 const duration=p.actionDuration,age=Math.max(0,duration-p.actionTimer);
 const sign=a.profile.hand==='R'?1:-1,bones=a.bones;
 const scale=a.mesh.scale,sn=Math.sin(p.heading),cs=Math.cos(p.heading);
 let tx=0,ty=0,tz=0,dx=0,dz=0,lift=0;
 if(p.action==='hit'){
  // Recoil in the direction of the actual impact, with no foot slide.
  const w=Math.sin(Math.PI*smooth(age/duration))*(p.hitStrength??.6);
  const side=sn*(p.hitDirection?.x||0)-cs*(p.hitDirection?.z||0);
  const fore=cs*(p.hitDirection?.x||0)+sn*(p.hitDirection?.z||0);
  const drop=fallWeight75(p);
  pitch(a,fore*.18*w+.135*drop,side*.10*w,-side*.18*w);
  tx=.09*side*w;ty=.05*w-.31*drop;tz=.08*fore*w;
  dx=.14*side*w;dz=.10*fore*w+.18*drop;lift=.07*w;
 }else{
  const g=sampleActionGesture(p.action,age,{duration,contact:p.actionContact||undefined});
  pitch(a,g.lean,sign*g.twist,-sign*g.weightShift);
  tx=sign*(g.top[0]-rest.top[0]);ty=g.top[1]-rest.top[1];tz=g.top[2]-rest.top[2];
  dx=sign*(g.bottom[0]-rest.bottom[0]);dz=g.bottom[2]-rest.bottom[2];
  lift=g.bottom[1]-rest.bottom[1];
  if(p.action==='poke'){
   // At release keep reaching for the point of separation rather than
   // following the puck out of reach on the next physics tick.
   const target=p.actionReleased?p.pokeAim75:puck;
   const w=smooth(age/g.contactTime)*(1-smooth(age-g.contactTime,.035,.20));
   if(target&&w>0){
    const x=target.x-p.x,z=target.z-p.z;
    const u=sn*x-cs*z,v=cs*x+sn*z;
    const ex=u-pocket[0],ez=v-pocket[1];
    const reach=w*Math.min(1,.65/Math.max(.001,Math.hypot(ex,ez)));
    const follow=smooth(v,.02,.37);
    dx+=follow*(ex*reach-dx*w);dz+=follow*(ez*reach-dz*w);
   }
  }
 }
 if(p.action==='check'&&puck&&puck.owner===p.id){
  // A loose puck can still be coasting behind the skates on reception.
  // Pick up the actual clamped point only once it comes back in front.
  // Reserve room for the curved toe to pivot along the wall in boardStick74.
  const room=rail74(puck.x,puck.z)?.room??Infinity;
  if(room<.58){
   const x=puck.x-p.x,z=puck.z-p.z,u=sn*x-cs*z,v=cs*x+sn*z;
   const ex=u-pocket[0],ez=v-pocket[1];
   const toe=Math.min(.23,1.5*RINK.puckRadius/Math.max(.001,Math.hypot(ex,ez)));
   const w=(1-smooth(room,.18,.58))*smooth(v,.48,.84)*(1-toe*(1-smooth(room,.09,.17)));
   dx+=w*(ex-dx);dz+=w*(ez-dz);lift*=1-w;
  }
 }
 const shaft=bones[10].matrix;
 base.set(sign*.198981,1.033184,.413663);
 heel.set(-sign*.68968693,-.71767463,.09630714).multiplyScalar(1.42).add(base).applyMatrix4(shaft);
 axis.copy(base.applyMatrix4(shaft)).sub(heel);
 next.set((tx-dx)/scale.x,(ty-lift)/scale.y,(tz-dz)/scale.z).add(axis);
 rot.setFromUnitVectors(axis.normalize(),next.normalize());
 move.set(dx/scale.x,lift/scale.y,dz/scale.z);
 const blade=bones[18].matrix.elements;
 blade[12]+=move.x;blade[13]+=move.y;blade[14]+=move.z;
 move.add(heel).sub(heel.applyQuaternion(rot));
 mat.makeRotationFromQuaternion(rot).setPosition(move);
 for(const i of [8,9,10])bones[i].matrix.premultiply(mat);
 pocket[0]+=dx;pocket[1]+=dz;
}
