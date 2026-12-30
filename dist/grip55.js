import * as T from './vendor/three.module.js';

// In the skating clips the body can sink by 30 cm while the blade remains
// planted. Swing the handle around the heel when it approaches the chin.
// The separate blade bone (18) keeps all its contact points on the puck.
const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep;
const base=new T.Vector3(),heel=new T.Vector3(),neck=new T.Vector3();
const before=new T.Vector3(),after=new T.Vector3(),translation=new T.Vector3();
const carry=new T.Vector3();
const pivot=new T.Matrix4(),rotation=new T.Quaternion(),identity=new T.Quaternion();
export function settleGrip55(actor,p,arc){
 const {bones,profile,reference}=actor;
 if(!reference||profile.stick_profile.goal)return;
 const sign=profile.hand==='R'?1:-1,m=bones[10].matrix;
 clearFace(bones,reference,m,sign,actor.spineFit?.inChest,arc,p);
 const socket=actor.spineFit?.acromion;
 const loading=p?.action==='windup'||p?.action==='slapshot'&&!p.actionReleased;
 const load=loading&&socket?smooth(heel.y,.06,1.30):0;
 actor.shoulderLift57=loading?smooth(heel.y,.025,.26):0;
 if(!arc&&load<1)fitHands(bones,reference,sign,socket);
 if(load>0){
  // Guide the lower hand past the outside of the shooting shoulder.
  // Using the stick heel as pivot preserves the blade trajectory.
  neck.set(-sign*.203,-.008*sign,.003).add(socket)
   .applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix);
  base.set(sign*.198981,1.033184,.413663).applyMatrix4(m);
  before.subVectors(base,heel).normalize();
  after.set(-sign*.21,-.18,.13).add(neck).sub(heel).normalize();
  rotation.setFromUnitVectors(before,after).slerp(identity,1-load);
  // Keep the top hand on a smooth, low path when the shaft passes
  // through horizontal. Only its angle around the heel changes.
  after.copy(before).applyQuaternion(rotation);
  const level=smooth(heel.y,.08,.54)*(1-smooth(heel.y,1.15,1.78));
  const y=T.MathUtils.lerp(after.y,clamp((neck.y-.22-heel.y)/base.distanceTo(heel),-.91,.91),level);
  after.y=0;after.normalize().multiplyScalar(Math.sqrt(Math.max(0,1-y*y)));
  after.y=y;
  rotation.setFromUnitVectors(before,after);
  swing(bones);
 }
 // In a very tight cross-body pass both gloves travel together.
 // Check the top arm once more after the lower shoulder correction.
 neck.set(sign*.203,.008*sign,.003);
 if(socket)neck.add(socket);
 else neck.add(translation.set(-sign*.017,1.286,.163));
 neck.applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix);
 base.set(sign*.198981,1.033184,.413663).applyMatrix4(bones[8].matrix);
 const shortfall=.22-base.distanceTo(neck);
 if(!arc&&shortfall>0){
  before.subVectors(base,heel);
  after.copy(before);after.z+=Math.min(.095,shortfall*4.25);
  rotation.setFromUnitVectors(before.normalize(),after.normalize());
  swing(bones);
 }
 // The blade stays on the recorded contact. Correct the swing around
 // the heel when the handle lies outside the reachable shoulder arcs.
 for(let n=0;n<4;n++){
  let changed=false;
  for(const side of [1,-1]){
   neck.set(sign*side*.203,sign*side*.008,.003);
   if(socket)neck.add(socket);
   else neck.add(translation.set(-sign*.017,1.286,.163));
   neck.applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix);
   base.set(sign*.198981,1.033184,.413663).applyMatrix4(m);
   before.subVectors(base,heel).normalize();
   if(side<0){
    const d=translation.subVectors(neck,base).dot(before);
    base.addScaledVector(before,clamp(d,-.443,-.371));
   }
   const radius=base.distanceTo(heel),dist=neck.distanceTo(base);
   if(dist>.23&&dist<.676)continue;
   changed=true;
   // Intersect the shoulder's reach sphere with the circle of the
   // handle end. Rotate in the plane of least correction.
   after.subVectors(neck,heel);
   const range=after.length();after.normalize();
   const reach=clamp(dist,.231,.675);
   const cosine=(radius*radius+range*range-reach*reach)/(2*range*radius);
   // As the two spheres become tangent the angle has unbounded slope.
   // Round that transition and let the existing trunk follow-through take
   // the small remaining reach. Restore the exact key before release.
   const band=arc&&!arc.recovery ? .056*(1-smooth(arc.t,.78,.985)) :
    actor.backhandFollow ? .032 : 0;
   const axial=clamp(!band||cosine<=1-band?cosine:
    1-Math.max(0,1+band-cosine)**2/(4*band),-1,1);
   translation.copy(before).addScaledVector(after,-after.dot(before)).normalize();
   after.multiplyScalar(axial).addScaledVector(translation,Math.sqrt(1-axial*axial));
   rotation.setFromUnitVectors(before,after.normalize());swing(bones);
  }
  // Check the full handle after both shoulder corrections. The near end
  // may be clear while the shaft still passes in front of the throat.
  if(actor.spineFit&&p?.motion47){
   neck.copy(actor.spineFit.inChest).applyMatrix4(bones[2].matrix);
   base.set(sign*.198981,1.033184,.413663).applyMatrix4(m);
   before.subVectors(base,heel);
   const span=before.length();
   before.normalize();
   const along=clamp(translation.subVectors(neck,heel).dot(before),0,span+.066);
   translation.negate().addScaledVector(before,along);
   const gap=translation.length();
   if(gap<.18&&along>.2){
    if(gap<.01)translation.set(0,-.01,.02);
    after.copy(before).multiplyScalar(along)
     .addScaledVector(translation.normalize(),.181-gap);
    rotation.setFromUnitVectors(before,after.normalize());
    swing(bones);changed=true;
   }
  }
  if(!changed)return;
 }
 // In the last part of a hard slapshot the blade is airborne, sometimes
 // beyond the combined length of both arm segments and the handle. Let
 // the chest follow the lead leg. The jersey blends this displacement
 // into the belt, the shoulders and the neck stay together, and the skate
 // and blade transforms (including the puck contact frame) stay untouched.
 carry.set(0,0,0);
 for(let j=0;j<4;j++){
  const side=j%2===0?1:-1;
  neck.set(sign*side*.203,sign*side*.008,.003);
  if(socket)neck.add(socket);
  else neck.add(translation.set(-sign*.017,1.286,.163));
  neck.applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix).add(carry);
  base.set(sign*.198981,1.033184,.413663).applyMatrix4(m);
  before.subVectors(base,heel).normalize();
  if(side<0)base.addScaledVector(before,clamp(translation.subVectors(neck,base).dot(before),-.441,-.355));
  after.subVectors(base,neck);
  const excess=after.length()-.663;
  if(excess>0)carry.addScaledVector(after.normalize(),excess);
 }
 // A full cross-body backhand can need the last few centimetres of
 // trunk follow-through to keep the wrist short of elbow lock.
 const backhand=p?.motion47&&p.action==='shoot'&&p.shotVariant==='backhand';
 carry.clampLength(0,backhand ? .25 : p?.motion47 ? .167 : .119);
 if(carry.lengthSq()>0){
  const e=bones[2].matrix.elements;
  e[12]+=carry.x;e[13]+=carry.y;e[14]+=carry.z;
  bones[2].matrixWorldNeedsUpdate=true;
 }
}
function fitHands(bones,reference,sign,socket){
 neck.set(sign*.203,.008*sign,.003);
 if(socket)neck.add(socket);
 else neck.add(translation.set(-sign*.017,1.286,.163));
 neck.applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix);
 base.set(sign*.198981,1.033184,.413663).applyMatrix4(bones[8].matrix);
 const room=base.distanceTo(neck);
 if(room<.231){
  before.subVectors(base,heel);
  after.set(0,-.18,1).transformDirection(reference[2]).transformDirection(bones[2].matrix);
  after.multiplyScalar(.231-room).add(before);
  rotation.setFromUnitVectors(before.normalize(),after.normalize());
  swing(bones);
 }
 // A short wind-up can fold the lower hand back against the pad. Swing
 // the whole grip around the blade heel, out and down from the shoulder.
 neck.set(-sign*.203,-.008*sign,.003);
 if(socket)neck.add(socket);
 else neck.add(translation.set(-sign*.017,1.286,.163));
 neck.applyMatrix4(reference[2]).applyMatrix4(bones[2].matrix);
 base.set(-sign*.109117,.712584,.456686).applyMatrix4(bones[9].matrix);
 const distance=base.distanceTo(neck);
 if(distance>.674){
  // Use the closest available point on the grip section. If the elbow
  // would still lock, turn the shaft towards the shoulder at the heel.
  translation.set(sign*.198981,1.033184,.413663).applyMatrix4(bones[8].matrix).sub(base);
  const room=Math.min(.10,Math.max(0,translation.length()-.349));
  translation.normalize();
  base.addScaledVector(translation,clamp(after.subVectors(neck,base).dot(translation),0,room));
  const gap=after.subVectors(neck,base).length()-.671;
  if(gap<=0)return;
  before.subVectors(base,heel);
  after.y*=.57;
  after.normalize().multiplyScalar(Math.min(.129,gap*1.21)).add(before);
  rotation.setFromUnitVectors(before.normalize(),after.normalize());
  swing(bones);
  return;
 }
 if(distance>=.34)return;
 const forward=translation.set(0,-.56,.83).transformDirection(reference[2]).transformDirection(bones[2].matrix);
 before.subVectors(base,heel);
 after.copy(before).addScaledVector(forward,Math.min(.265,(.34-distance)*1.3));
 rotation.setFromUnitVectors(before.normalize(),after.normalize());
 swing(bones);
}
function clearFace(bones,reference,m,sign,inChest,arc,p){
 if(inChest)neck.copy(inChest);
 else neck.set(-sign*.017,1.387,.221).applyMatrix4(reference[2]);
 neck.applyMatrix4(bones[2].matrix);
 base.set(sign*.198981,1.033184,.413663);
 heel.set(-sign*.68968693,-.71767463,.09630714).multiplyScalar(1.42).add(base).applyMatrix4(m);
 base.applyMatrix4(m);
 // A backhand crosses the sagittal plane in about ten ticks. Choosing
 // the lateral side again at each tick can flip the knob across the head.
 // Guide it between the two solved hand positions in front of the chest.
 // Recover height from the shaft radius; only rotate about the planted
 // heel. The shoulder/neck constraints below still run on the whole line.
 if(arc){
  const {from,to,t}=arc;
  before.subVectors(base,heel);
  const u=t+.22*t*(1-t)*(t-.5);
  after.lerpVectors(from,to,u).sub(heel);
  after.z+=(arc.recovery ? .12 : .135)*4*u*(1-u);
  after.y=Math.sqrt(Math.max(.04,before.lengthSq()-after.x**2-after.z**2));
  rotation.setFromUnitVectors(before.normalize(),after.normalize());
  swing(bones);
  return;
 }
 const rise=base.y-neck.y;
 if(rise<-.24)return;
 const reach=Math.hypot(base.x-neck.x,base.z-neck.z);
 // Once the blade is high the closest point is on the shaft, not
 // the knob. Avoid swinging the knob back across the skater's head.
 let weight=smooth(rise,-.24,-.105)*(1-smooth(reach,.36,.62))*smooth(base.y-heel.y,.05,.7);
 if(weight<.0001)return;
 before.subVectors(base,heel);
 const length=before.length();
 if(length<.5)return;
 if(p?.actionReleased&&p.action==='shoot'&&p.shotVariant==='backhand'){
  // During recovery the heel can cross back before the next pickup.
  // Gradually restore the lateral correction instead of snapping it on.
  weight*=smooth(before.x*sign,-.46,.46);
  if(!weight)return;
 }else if(before.x*sign<-.04)return;
 const y=clamp(neck.y-.185-heel.y,-.94*length,.94*length);
 const forward=translation.set(0,0,1).transformDirection(reference[2]).transformDirection(bones[2].matrix);
 const front=Math.max(base.z,neck.z+.145-.24*Math.max(0,sign*forward.x));
 // During a deep crossover the upper glove can choke down the tape.
 // This preserves the stick length without pulling the elbow sideways.
 const lateral=Math.max(.06,sign*(neck.x-heel.x)+.24);
 const slide=clamp(length-Math.hypot(lateral,y,front-heel.z),0,.014);
 const radius=Math.sqrt(Math.max(0,(length-slide)**2-y*y));
 const z=clamp(front-heel.z,-.96*radius,.96*radius);
 const x=sign*Math.sqrt(Math.max(0,radius*radius-z*z));
 after.set(x,y,z).normalize();before.normalize();
 rotation.setFromUnitVectors(before,after);
 rotation.slerp(identity,1-weight);
 swing(bones);
 if(slide>0){
  translation.copy(before).applyQuaternion(rotation).multiplyScalar(-slide*weight);
  const e=bones[8].matrix.elements;
  e[12]+=translation.x;e[13]+=translation.y;e[14]+=translation.z;
 }
}
function swing(bones){
 pivot.makeRotationFromQuaternion(rotation);
 translation.copy(heel).applyQuaternion(rotation).negate().add(heel);
 pivot.setPosition(translation);
 for(const j of [8,9,10]){
  bones[j].matrix.premultiply(pivot);
  bones[j].matrixWorldNeedsUpdate=true;
 }
}
