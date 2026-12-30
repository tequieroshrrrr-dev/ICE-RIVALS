import {Vector3 as V,Quaternion as Q,Euler,Matrix4 as M,MathUtils} from './vendor/three.module.js';

const {clamp,lerp,smoothstep}=MathUtils;
const hipCenter=new V(0,.945,-.021);
const links=[-1,1].map(side=>({
 hip:new V(.136*side,.945,-.021),knee:new V(.182*side,.577,.104),
 ankle:new V(.231*side,.135,.047),runner:new V(.231*side,-.083,.057)
}));
const tilted=(pitch,yaw=0,roll=0)=>new Q().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'));
const local=(v,m)=>v.clone().applyMatrix4(m);
const rotation=m=>new Q().setFromRotationMatrix(new M().extractRotation(m)).normalize();
function place(m,pivot,target){
 m.setPosition(0,0,0);m.setPosition(target.clone().sub(local(pivot,m)));
}
const bindings=new WeakMap();

function anchors(actor){
 let bind=bindings.get(actor);
 if(bind&&bind.reference===actor.reference)return bind;
 const feet=[[],[]],{skinIndex:j,position:p}=actor.mesh.geometry.attributes;
 for(let i=0;i<p.count;i++){
  const k=j.getX(i)-15;
  if((k===0||k===1)&&p.getY(i)<-.047)feet[k].push(new V().fromBufferAttribute(p,i));
 }
 const rest=[1,2,3].map(i=>actor.reference?.[i]?.clone().invert()||actor.bones[i].matrix.clone());
 bind={feet,rest,root:local(hipCenter,rest[0]),reference:actor.reference};
 bindings.set(actor,bind);
 return bind;
}
function floor(m,points){
 const a=m.elements;
 let y=Infinity;
 for(const v of points)y=Math.min(y,v.x*a[1]+v.y*a[5]+v.z*a[9]+a[13]);
 return y;
}
// Rotate an existing link without changing its cross-section. Its two
// anatomical endpoints are also the origins of the adjacent IR40 bones.
function link(m,a,b,c,d){
 const before=b.clone().sub(a),after=d.clone().sub(c);
 const stretch=after.length()/before.length()-1;
 const turn=new Q().setFromUnitVectors(before.normalize(),after.normalize());
 const delta=new M().makeRotationFromQuaternion(turn);
 for(let j=0;j<3;j++)for(let k=0;k<3;k++)
  delta.elements[4*j+k]+=stretch*before.getComponent(j)*after.getComponent(k);
 place(delta,a,c);m.premultiply(delta);
}

function leg(actor,bind,k,oldHip,weight){
 const {bones,mesh}=actor,side=k?1:-1,j=actor.profile.hand==='R'?1-k:k;
 const a=links[k],thigh=bones[11+j].matrix,shin=bones[13+j].matrix,skate=bones[15+j].matrix;
 const h0=local(a.hip,oldHip),k0=local(a.knee,thigh),f0=local(a.ankle,skate);
 const sole=local(a.runner,skate),pts=bind.feet[j];
 const y=floor(skate,pts);
 // Both blades stay planted during the draw. Blend back to the actual
 // runner clearance, including a lifted recovery skate on the first push.
 const forward=actor.profile.hand==='R'?-side:side;
 sole.lerp(new V(side*.34,sole.y,.012+forward*.055),weight);
 const q=rotation(skate).slerp(tilted(0,side*.19,side*.018),weight);
 skate.makeRotationFromQuaternion(q);place(skate,a.runner,sole);
 if(pts.length)skate.elements[13]+=lerp(y,(.0015-mesh.position.y)/mesh.scale.y,weight)-floor(skate,pts);

 const hip=local(a.hip,bones[1].matrix),ankle=local(a.ankle,skate);
 const oldAxis=f0.clone().sub(h0).normalize(),pole=k0.clone().sub(h0);
 pole.addScaledVector(oldAxis,-pole.dot(oldAxis)).normalize();
 pole.lerp(new V(side*.405,-.04,1).normalize(),weight);
 const axis=ankle.clone().sub(hip),distance=axis.length();axis.normalize();
 pole.addScaledVector(axis,-pole.dot(axis)).normalize();
 // Use lengths measured in this frame, including the existing stride fit.
 const upper=k0.distanceTo(h0),lower=k0.distanceTo(f0);
 const along=(upper*upper-lower*lower+distance*distance)/(2*distance);
 const flex=Math.sqrt(Math.max(0,upper*upper-along*along));
 const knee=hip.clone().addScaledVector(axis,along).addScaledVector(pole,flex);
 link(thigh,h0,k0,hip,knee);link(shin,k0,f0,knee,ankle);
}

// Called once on fresh animate40 matrices. The simulation supplies the
// entry/exit weight, so replays and direct seeks need no previous pose.
export function applyFaceoffStance56(actor,p){
 const weight=p.drawGrip56?.stanceWeight??p.drawGrip56?.weight;
 if(!Number.isFinite(weight)||weight<=0||p.goalie||actor.profile.stick_profile.goal)return false;
 const w=Math.min(1,weight),bind=anchors(actor),{bones,spineFit}=actor;
 const hand=actor.profile.hand==='R'?1:-1,load=clamp(p.drawLoad??.5,0,1);
 const elapsed=(p.actionDuration||.56)-(p.actionTimer??.56),hit=p.actionContact||.34;
 const sweep=clamp(p.drawGrip56?.sweep??(p.action==='faceoff'?smoothstep(elapsed,hit*.18,hit):p.faceoffReady===false?1:0),0,1);
 const hip=bones[1].matrix,chest=bones[2].matrix,head=bones[3].matrix;
 const oldHip=hip.clone(),oldChest=chest.clone();
 const target=new V(hand*(.004+.009*sweep),.753-.037*load,-.114);
 const root=local(hipCenter,hip).lerp(target,w);
 const pitch=.295+.083*load;
 const trunk=tilted(pitch,hand*(.04+.15*sweep),-hand*(.014+.021*sweep));
 const pelvis=tilted(.083,hand*.035*sweep);
 const hipQ=rotation(hip).slerp(pelvis.multiply(rotation(bind.rest[0])),w);
 hip.makeRotationFromQuaternion(hipQ);place(hip,hipCenter,root);
 const belt=local(bind.root,bind.rest[1].clone().invert());
 const beltTarget=local(belt,chest).lerp(target,w);
 const chestQ=rotation(chest).slerp(trunk.multiply(rotation(bind.rest[1])),w);
 chest.makeRotationFromQuaternion(chestQ);place(chest,belt,beltTarget);
 const delta=chest.clone().multiply(oldChest.invert());
 for(let i=4;i<=7;i++)bones[i].matrix.premultiply(delta);

 // Aim at the faceoff dot about the base of the skull. The equipment
 // pass still owns the helmet scale and the final collar registration.
 const neck=spineFit?.neckLocal||local(new V(-hand*.017,1.387,.221),bind.rest[2].clone().invert());
 const socket=spineFit?local(spineFit.inChest,chest):local(local(neck,head),delta);
 const gaze=tilted(.345+.104*load,-hand*.085*sweep).multiply(rotation(bind.rest[2]));
 head.makeRotationFromQuaternion(rotation(head).slerp(gaze,w));place(head,neck,socket);
 for(let k=0;k<2;k++)leg(actor,bind,k,oldHip,w);
 for(const i of [1,2,3,4,5,6,7,11,12,13,14,15,16])bones[i].matrixWorldNeedsUpdate=true;
 return true;
}
