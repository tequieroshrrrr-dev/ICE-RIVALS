// IR40 goalie rendering. Keep puck physics and simulation snapshots immutable.
// Invoke fitPocket69 once at the end of keeper68(), after sampling fresh matrices.
// Invoke held69 in puckView33 after the goalie, owner and visibility guards.
const clamp69=x=>Math.min(1,Math.max(0,x));
const smooth69=x=>(x=clamp69(x),x*x*(3-2*x));

function palm69(a){
 const side=a.profile.hand==='L'?1:-1;
 // World puck radius stays unchanged under the profile's nonuniform scaling.
 const z=.5419+.039*(1/a.mesh.scale.z-1/.926);
 return a.mesh.position.clone().set(.410*side,1.090,z).applyMatrix4(a.bones[9].matrix);
}
export function fitPocket69(a,p,holdSeconds=3){
 const k=p.keeper68;
 if(!(k?.glove>1e-6))return;
 const m=a.mesh,side=a.profile.hand==='L'?1:-1,palm=palm69(a);
 const delta=m.position.clone().set(.409*side,1.065,.433).applyMatrix4(a.bones[9].matrix)
  .sub(palm).multiplyScalar(k.glove);
 // Let the glove take the impact and follow the shot briefly, then pull it in.
 const target=p.saveTarget;
 if(!k.part71&&p.saveCaught&&p.coverKind==='glove'&&target&&Number.isFinite(p.freezeRemaining)){
  const t=Math.max(0,holdSeconds-p.freezeRemaining);
  if(t<.15){
   const desired=m.position.clone().set(target.x,target.y,target.z).sub(m.position)
    .applyQuaternion(m.quaternion.clone().invert()).divide(m.scale);
   desired.sub(palm).sub(delta).clampLength(0,Math.min(.086,.045+t*3.1));
   delta.addScaledVector(desired,1-smooth69(t/.15));
  }
  // As the glove closes, let the cuff pass alongside the chest instead
  // of drawing it through the shirt. Both palm and net share the offset.
  const settle=smooth69(t/.14);
  delta.multiplyScalar(1-settle);
  delta.x+=.175*side*k.close*k.glove;
  delta.x+=side*.026*smooth69(t/.024)*(1-smooth69(t/.088));
  delta.z+=.052*k.close*k.glove;
  delta.y+=.034*(1-k.close)*k.glove*smooth69(t/.073);
 }
 for(const i of [6,7,9,17]){
  const e=a.bones[i].matrix.elements,w=i===6?.26:i===7?.74:1;
  e[12]+=w*delta.x;e[13]+=w*delta.y;e[14]+=w*delta.z;
 }
}
export function held69(puck,p,a){
 if(!puck?.owner||puck.owner!==p?.id||!p?.saveCaught||p.coverKind!=='glove'||!a?.mesh?.visible)return puck;
 const m=a.mesh;
 const posed=!!p.keeper68;
 const pos=(posed?palm69(a):m.position.clone().set(a.profile.hand==='L'?.409:-.409,1.065,.433)
  .applyMatrix4(a.bones[9].matrix)).multiply(m.scale).applyQuaternion(m.quaternion).add(m.position);
 if(p.action!=='pass'||!p.actionContact)return pos;
 const t=clamp69((p.actionDuration-p.actionTimer)/p.actionContact);
 // Let the puck clear the leather first, then meet the outlet path
 // with zero additional velocity several frames before release.
 const w=posed?.47*smooth69(t/.45)+.53*smooth69(t/.84):smooth69(t);
 pos.lerp(puck,w);
 if(posed&&t<.53){
  const lift=.041*smooth69(t/.255)*(1-smooth69((t-.255)/.275));
  pos.x+=lift*Math.cos(p.keeper68.angle);
  pos.z+=lift*Math.sin(p.keeper68.angle);
 }
 return pos;
}
