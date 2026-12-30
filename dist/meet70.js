import {Vector3,Matrix4} from './vendor/three.module.js';

// Landing sites in the IR40 kit's bind space. X is signed by handedness.
// The palm, web and stick each follow their own rigid assembly. Solve the
// elbow after this step so a target beyond the arm span remains unreachable.
const point=new Vector3(),target=new Vector3(),delta=new Vector3(),adjust=new Matrix4();
function shift(m,d){
 const e=m.elements;
 e[12]+=d.x;e[13]+=d.y;e[14]+=d.z;
}
export function meet70(a,b,k,side,pts){
 if(k.meet>0)positionHand(a,b,k,side,pts,true,k.meet);
 if(k.deflect>0)positionHand(a,b,k,side,pts,false,k.deflect);
}
function positionHand(a,b,k,side,pts,glove,amount){
 const m=b[glove?9:8].matrix,mesh=a.mesh;
 if(glove)target.set(k.markX,k.markY-mesh.position.y,k.markZ);
 else target.set(k.deflectX,k.deflectY-mesh.position.y,k.deflectZ);
 const c=Math.cos(k.angle),s=Math.sin(k.angle),x=target.x,z=target.z;
 target.x=x*s-z*c;target.z=x*c+z*s;
 target.divide(mesh.scale);
 if(glove)point.set(.41*side,1.090,.538+.038*(1/mesh.scale.z-1/.926));
 else point.set(-.43*side,.965,.643);
 point.applyMatrix4(m);
 delta.subVectors(target,point).clampLength(0,glove?.38:.47);
 // Close the last few centimetres when the puck is already in reach.
 // A late read cannot pull a hand all the way across the player's body.
 const reach=Math.max(.001,delta.length());
 const finish=glove?(k.braceHand||0)*.068:(k.braceBlock||0)*.056*Math.min(1,Math.max(0,(.56-k.deflectY)/.09));
 const strength=Math.min(1,amount+finish/reach);
 delta.multiplyScalar(strength);
 shift(m,delta);
 if(glove){
  shift(b[17].matrix,delta);
  leanToReach(b,side,true,strength);
  return;
 }
 // Turn the paddle about the striking face for low shots, opening it
 // toward centre ice. Find the minimum roll clearing the entire blade.
 const floor=(.001-mesh.position.y)/mesh.scale.y;
 const e=m.elements,f=pts[8];
 point.add(delta);
 const pitch=Math.atan2(e[9],e[10])*strength*Math.max(0,Math.min(1,(.78-point.y)/.22));
 if(pitch){
  adjust.makeRotationX(pitch);
  const u=adjust.elements;
  u[13]=point.y-u[5]*point.y-u[9]*point.z;
  u[14]=point.z-u[6]*point.y-u[10]*point.z;
  m.premultiply(adjust);
 }
 let angle=0;
 for(let i=0;i<f.length;i+=3){
  const u=f[i],v=f[i+1],w=f[i+2];
  const y=e[1]*u+e[5]*v+e[9]*w+e[13];
  if(y>=floor)continue;
  const z=side*(e[0]*u+e[4]*v+e[8]*w+e[12]-point.x);
  const down=point.y-y;
  angle=Math.max(angle,Math.acos(Math.min(1,(point.y-floor)/Math.hypot(down,z)))-Math.atan2(z,down));
 }
 if(angle>0){
  adjust.makeRotationZ(side*angle);
  const u=adjust.elements;
  u[12]=point.x-u[0]*point.x-u[4]*point.y;
  u[13]=point.y-u[1]*point.x-u[5]*point.y;
  m.premultiply(adjust);
 }
 leanToReach(b,-side,false,strength);
}

const root=new Vector3(),socket=new Vector3(),wrist=new Vector3(),axis=new Vector3();
// Rotate the trunk around the lumbar pivot only as far as required to
// reach the wrist. The rigid cap prevents a desperate save from pulling
// the whole keeper over. The normal arm solver handles any remainder.
function leanToReach(b,sign,glove,weight){
 root.set(0,.905,-.018).applyMatrix4(b[2].matrix);
 socket.set(.226*sign,1.423,.128).applyMatrix4(b[2].matrix).sub(root);
 if(glove)wrist.set(.435*sign,1.066,.324);
 else wrist.set(.438*sign,1.021,.409);
 wrist.applyMatrix4(b[glove?9:8].matrix).sub(root);
 const reach=glove?.495:.54;
 if(wrist.distanceToSquared(socket)<reach*reach)return;
 axis.crossVectors(socket,wrist);
 if(axis.lengthSq()<1e-10)return;
 const a=socket.length(),d=wrist.length();
 const stop=Math.acos(Math.min(1,Math.max(-1,(a*a+d*d-reach*reach)/(2*a*d))));
 const angle=Math.min(.235*weight,Math.max(0,socket.angleTo(wrist)-stop));
 adjust.makeRotationAxis(axis.normalize(),angle);
 adjust.setPosition(delta.copy(root).sub(point.copy(root).applyMatrix4(adjust)));
 b[2].matrix.premultiply(adjust);
 b[3].matrix.premultiply(adjust);
}
