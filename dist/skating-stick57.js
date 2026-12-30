import * as T from './vendor/three.module.js';

// Move the entire stick in the chest frame. The solver that follows places
// the elbows and wrists on the raised handle, including the underhand grip.
const V=()=>new T.Vector3(),knob=V(),shaft=V(),goal=V(),dir=V(),offset=V();
const matrix=new T.Matrix4(),turn=new T.Quaternion(),idle=new T.Quaternion();
export function skatingStick57(actor,p){
 const w=p.carry57;
 if(!w||p.action!=='skate'||p.drawGrip56||!actor.reference||!actor.spineFit)return;
 const {bones,reference,profile}=actor,sign=profile.hand==='R'?1:-1;
 const stick=bones[10].matrix;
 knob.set(sign*.198981,1.033184,.413663).applyMatrix4(stick);
 shaft.set(sign*.68968693,.71767463,-.09630714).transformDirection(stick);
 matrix.multiplyMatrices(bones[2].matrix,reference[2]);
 const cycle=(p.edge34?.cycle??p.irStep??0)*Math.PI*2;
 const push=sign*Math.sin(cycle),reach=sign*Math.cos(cycle);
 goal.copy(actor.spineFit.acromion).applyMatrix4(matrix);
 // Give the top arm space in front of the numbers. The lower forearm
 // lies diagonally across the front of the jersey during the glide.
 // Follow shoulder yaw without pitching the blade down with the trunk.
 // A fixed world-facing target straightens the outside elbow on turns.
 offset.set(1,0,0).transformDirection(matrix);
 offset.y=0;offset.normalize();
 const x=sign*(.227+.027*push),z=.283+.023*reach;
 goal.x+=offset.x*x-offset.z*z;
 goal.y-=.089+.021*reach;
 goal.z+=offset.z*x+offset.x*z;
 const dx=sign*(.838-.024*reach),dz=-.141+.03*push;
 dir.set(offset.x*dx-offset.z*dz,.461+.019*reach,offset.z*dx+offset.x*dz).normalize();
 turn.setFromUnitVectors(shaft,dir).slerp(idle,1-w);
 offset.copy(knob).lerp(goal,w).sub(knob.applyQuaternion(turn));
 matrix.makeRotationFromQuaternion(turn).setPosition(offset);
 for(const i of [8,9,10,18]){
  bones[i].matrix.premultiply(matrix);
  bones[i].matrixWorldNeedsUpdate=true;
 }
 // The toe can describe a lower arc than the heel in the first few
 // ticks of a turn. Use the same blade edge samples as posture33.
 const edge=actor.floor33?.[18];
 if(w<1&&edge){
  const e=bones[18].matrix.elements;
  let y=Infinity;
  for(let j=0;j<edge.length;j+=3)y=Math.min(y,e[1]*edge[j]+e[5]*edge[j+1]+e[9]*edge[j+2]+e[13]);
  const dy=(.0015+.075*w-actor.mesh.position.y)/actor.mesh.scale.y-y;
  if(dy>0)for(const i of [8,9,10,18])bones[i].matrix.elements[13]+=dy;
 }
}

