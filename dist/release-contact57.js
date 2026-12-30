import {pose40} from './ir-motion.js';
import {contact33,ease} from './stride33.js';
import {Matrix3,Vector3} from './vendor/three.module.js';

// The simulation already carries an owned puck from its exact starting
// position to the recorded strike pocket. The early keys in a shot clip
// instead describe a long, empty backswing. Keep that for slapshots.
export function stroke57(p){
 if(!p.motion33||p.goalie||p.actionReleased||!p.load33?.owned57||p.load33.action!==p.action||
    (p.action!=='pass'&&p.action!=='shoot'))return null;
 const t=(p.actionDuration-p.actionTimer)/p.actionContact;
 if(!(t>=0&&t<1))return null;
 const u=ease(t);
 const samples=pose40({...p,action:'skate'}).map(([i,w])=>[i,w*(1-u)]);
 for(const [i,w] of pose40(p,true))if(w)samples.push([i,w*u]);
 return samples;
}

const linear=new Matrix3(),rotation=new Matrix3(),inverse=new Matrix3(),delta=new Matrix3();
const pivot=new Vector3(),offset=new Vector3();
function floor(e,pts){
 let y=Infinity;
 for(let i=0;i<pts.length;i+=3)y=Math.min(y,e[1]*pts[i]+e[5]*pts[i+1]+e[9]*pts[i+2]+e[13]);
 return y;
}

// Align all four rigid assemblies in the pre-heading metric frame before
// the wrist solver. The contact table already includes each actor's scale.
export function plantStroke57(a,p,samples,turn){
 const [x,z]=contact33(p,true,samples,turn);
 const [tx,tz]=contact33(p,false,samples,turn);
 const {mesh,bones}=a,S=mesh.scale;
 const e=bones[18].matrix.elements,pts=a.floor33[18];
 // A matrix blend alone shortens a backhand shaft by up to 23 cm.
 // Recover the rigid rotation with a polar decomposition, keeping the
 // blade pocket fixed. Preserve the captured handle's offset for flex.
 linear.setFromMatrix4(bones[18].matrix);
 rotation.copy(linear);
 for(let n=0;n<4;n++){
  inverse.copy(rotation).invert().transpose();
  for(let k=0;k<9;k++)rotation.elements[k]=.5*(rotation.elements[k]+inverse.elements[k]);
 }
 pivot.set(x/S.x-e[12],floor(e,pts)+.0112/S.y-e[13],z/S.z-e[14]).applyMatrix3(inverse.copy(linear).invert());
 for(let k=0;k<9;k++)delta.elements[k]=rotation.elements[k]-linear.elements[k];
 offset.copy(pivot).applyMatrix3(delta);
 const dx=(tx-x)/S.x-offset.x,dz=(tz-z)/S.z-offset.z;
 for(const j of [8,9,10,18]){
  const m=bones[j].matrix.elements;
  for(let k=0;k<9;k++)m[k+Math.floor(k/3)]+=delta.elements[k];
  m[12]+=dx;m[14]+=dz;
 }
 const dy=(.0015-mesh.position.y)/S.y-floor(e,pts);
 for(const j of [8,9,10,18])bones[j].matrix.elements[13]+=dy;
}
