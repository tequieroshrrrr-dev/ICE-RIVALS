// IR40 keeper, evaluated after the glove pocket and blade have been placed.
// Bind pivots fitted to all 476 matrices in the original L and R captures.
// Work in the actor's bind-space metric, before the player's world scale.
let cache;
function workspace(a){
 const v=()=>a.mesh.position.clone().set(0,0,0);
 return {s:v(),e:v(),w:v(),A:v(),B:v(),D:v(),E:v(),W:v(),pole:v(),sideHint:v(),u:v(),r:v(),q:v(),
  turn:a.mesh.quaternion.clone(),rotation:a.bones[2].matrix.clone()};
}
function point(out,b,i,bind){
 return out.copy(bind).applyMatrix4(b[i].matrix);
}
function connect(b,i,p0,p1,start,end,c){
 const m=b[i].matrix;
 point(c.u,b,i,p0);
 point(c.r,b,i,p1).sub(c.u).normalize();
 c.q.subVectors(end,start).normalize();
 c.turn.setFromUnitVectors(c.r,c.q);
 c.rotation.makeRotationFromQuaternion(c.turn);
 c.rotation.setPosition(c.q.copy(start).sub(c.u.applyQuaternion(c.turn)));
 m.premultiply(c.rotation);
}
export function arms69(a,b,side){
 const c=cache??=workspace(a);
 const {s,e,w,A,B,D,E,W,pole,sideHint}=c;
 for(let glove=0;glove<2;glove++){
  const sign=glove?side:-side,i=4+2*glove,j=i+1,h=8+glove;
  s.set(.226*sign,1.423,.128);
  if(glove){e.set(.355*sign,1.180,.123);w.set(.435*sign,1.066,.324);}
  else{e.set(.363*sign,1.195,.175);w.set(.438*sign,1.021,.409);}
  point(A,b,2,s);point(B,b,h,w);
  const target=D.subVectors(B,A).length();
  if(target<1e-6)continue;
  D.multiplyScalar(1/target);
  // Respect actual clip interpolation. Rigid rotations cannot lengthen
  // a slightly foreshortened forearm half way between two keys.
  const L=point(c.r,b,i,e).distanceTo(point(c.u,b,i,s));
  const R=point(c.r,b,j,w).distanceTo(point(c.u,b,j,e));
  const d=Math.max(Math.abs(L-R)+.018,Math.min(L+R-.009,target));
  if(d!==target&&!glove){
   // For an unreachable wide save, bring the blocker and stick together
   // horizontally. Preserve the exact blade height wherever possible.
   const y=Math.max(-d,Math.min(d,B.y-A.y)),xz=Math.hypot(D.x,D.z);
   const span=Math.sqrt(Math.max(0,d*d-y*y));
   const x=xz>1e-8?D.x*span/xz:sign*span,z=xz>1e-8?D.z*span/xz:0;
   const m=b[h].matrix.elements;
   m[12]+=x-(B.x-A.x);m[13]+=y-(B.y-A.y);m[14]+=z-(B.z-A.z);
   D.set(x/d,y/d,z/d);
  }else if(d!==target&&glove){
   // Move the entire catcher and web together. Never raise the stick
   // from the ice as a side effect of correcting the blocker elbow.
   for(const k of [9,17]){
    const m=b[k].matrix.elements;
    m[12]+=D.x*(d-target);m[13]+=D.y*(d-target);m[14]+=D.z*(d-target);
   }
  }
  // Body-relative bend plane stays deterministic under arbitrary replay seeks.
  sideHint.set(sign*.68,-.68,-.96).transformDirection(b[2].matrix);
  point(pole,b,i,e).sub(point(c.u,b,i,s)).multiplyScalar(.50).addScaledVector(sideHint,.205);
  pole.addScaledVector(D,-pole.dot(D));
  if(pole.lengthSq()<1e-8){
   pole.set(Math.abs(D.x)<.8?sign:0,Math.abs(D.x)<.8?0:-1,0);
   pole.addScaledVector(D,-pole.dot(D));
  }
  pole.normalize();
  const along=(L*L-R*R+d*d)/(2*d),height=Math.sqrt(Math.max(0,L*L-along*along));
  E.copy(A).addScaledVector(D,along).addScaledVector(pole,height);
  W.copy(A).addScaledVector(D,d);
  connect(b,i,s,e,A,E,c);
  connect(b,j,e,w,E,W,c);
 }
}
