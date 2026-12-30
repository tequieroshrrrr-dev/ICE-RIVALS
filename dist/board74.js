import {Matrix4,Vector3,Quaternion} from './vendor/three.module.js';
import {RINK} from './rink.js';
import {clamp,smooth} from './edges34.js';

const R=RINK.cornerRadius, X=RINK.halfLength-R, Z=RINK.halfWidth-R;

// Distance and outward normal on the same straight walls and rounded
// corners used in HockeyEngine.rinkCollision. Do not move the player root.
export function rail74(x,z){
 const dx=Math.max(0,Math.abs(x)-X),dz=Math.max(0,Math.abs(z)-Z);
 const len=Math.hypot(dx,dz);
 if(!len)return null;
 return {room:R-len,x:Math.sign(x)*dx/len,z:Math.sign(z)*dz/len};
}

// Cancel an inward roll when opponents run shoulder-to-shoulder. The
// signed weight fades through a turn before loading the opposite edge.
export function braceBoard74(p,state,old,dt){
 let target=0;
 if(state?.phase==='playing'&&state.players&&(Math.abs(p.x)>X-1||Math.abs(p.z)>Z-1)){
  const wall=rail74(p.x,p.z);
  if(wall&&wall.room<3.65){
   const sn=Math.sin(p.heading),cs=Math.cos(p.heading);
   for(const other of state.players){
    if(other.team===p.team||other.goalie||other.vault||other.irVault)continue;
    const x=other.x-p.x,z=other.z-p.z,d=Math.hypot(x,z);
    if(d>=1.04||d<.01)continue;
    const side=(sn*x-cs*z)/d;
    const w=(1-smooth(wall.room,2.35,3.65))*(1-smooth(d,.76,1.04))*smooth(Math.abs(side),.53,.90);
    if(w>Math.abs(target))target=Math.sign(side)*w;
   }
  }
 }
 return old+(target-old)*(-Math.expm1(-dt/.058));
}

// Limit the wall-side leg's stride at the blade, rather than sliding the
// entire player. Preserve foot lift and the inside runner's contact point.
export function braceFoot74(f,sx,sz,sn,cs){
 if(Math.abs(f.X)<X-.01&&Math.abs(f.Z)<Z-.01)return;
 const wall=rail74(f.X,f.Z);
 if(!wall||wall.room>.28)return;
 const u=wall.x*sn-wall.z*cs,v=wall.x*cs+wall.z*sn;
 const yaw=f.yaw||0,fore=u*Math.sin(yaw)+v*Math.cos(yaw);
 const radius=.105+.069*Math.abs(fore)+.04*fore;
 const shift=Math.min(.21,Math.max(0,radius+.015-wall.room));
 if(!shift)return;
 f.x-=shift*u/sx;f.z-=shift*v/sz;
 f.X-=shift*wall.x;f.Z-=shift*wall.z;
}

const heel=new Vector3(),end=new Vector3(),base=new Vector3(),dir=new Vector3(),rot=new Quaternion(),matrix=new Matrix4();
const samples=new WeakMap();
export function bladeSamples(a){
 let points=samples.get(a);if(points)return points;
 points=[];
 const {position,skinIndex}=a.mesh.geometry.attributes;
 for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===18){
  points.push(position.getX(i),position.getY(i),position.getZ(i));
 }
 samples.set(a,points);
 return points;
}

// Work in world metres, even though IR40 scales width and depth separately.
function turnBlade(m,s,c,k,px,pz){
 const e=m.elements;
 for(let j=0;j<=12;j+=4){
  const x=e[j]*s.x,z=e[j+2]*s.z;
  e[j]=(c*x+k*z)/s.x;e[j+2]=(c*z-k*x)/s.z;
 }
 e[12]+=((1-c)*px-k*pz)/s.x;
 e[14]+=((1-c)*pz+k*px)/s.z;
}

export function boardStick74(a,p,q,pocket,contact=false){
 if(!p.motion47||p.goalie||p.drawGrip56||p.faceoffReady||p.catchReach57||p.catchYaw57||
   (!contact&&p.action!=='skate'&&p.action!=='idle')||p.carry57>.02||
   Math.abs(p.x)<X&&Math.abs(p.z)<Z)return;
 const wall=rail74(p.x,p.z);
 if(!wall)return;
 const pressure=p.edge34?.weight47?.brace74;
 if(pressure&&q?.owner!==p.id){
  // Keep the free top glove on our side of the adjacent shoulder pad.
  // Pivot just the handle around its heel. The toe stays on the ice.
  const sign=a.profile.hand==='R'?1:-1;
  const weight=smooth(pressure*sign,.18,.67);
  if(weight>0){
   const stick=a.bones[10].matrix;
   heel.set(-sign*.68968693,-.71767463,.09630714).multiplyScalar(1.42);
   base.set(sign*.198981,1.033184,.413663);
   heel.add(base).applyMatrix4(stick);base.applyMatrix4(stick);
   dir.subVectors(base,heel);
   end.copy(dir);end.x-=sign*.24*weight;end.y-=.07*weight;end.z-=.31*weight;
   rot.setFromUnitVectors(dir.normalize(),end.normalize());
   matrix.makeRotationFromQuaternion(rot);
   matrix.setPosition(end.copy(heel).sub(heel.applyQuaternion(rot)));
   for(const i of [8,9,10])a.bones[i].matrix.premultiply(matrix);
  }
 }
 if(wall.room>2.45)return;
 const sn=Math.sin(p.heading),cs=Math.cos(p.heading),s=a.mesh.scale;
 const u=wall.x*sn-wall.z*cs,v=wall.x*cs+wall.z*sn;
 const blade=a.bones[18].matrix,e=blade.elements;
 const points=bladeSamples(a);
 const corner=Math.abs(p.x)>X-1.95&&Math.abs(p.z)>Z-1.95;
 let limit=-Infinity;
 for(let i=0;i<points.length;i+=3){
  const x=points[i],y=points[i+1],z=points[i+2];
  const U=s.x*(x*e[0]+y*e[4]+z*e[8]+e[12]),V=s.z*(x*e[2]+y*e[6]+z*e[10]+e[14]);
  if(corner){
   const x=Math.max(0,Math.abs(p.x+sn*U+cs*V)-X),z=Math.max(0,Math.abs(p.z-cs*U+sn*V)-Z);
   limit=Math.max(limit,x*x+z*z);
  }else limit=Math.max(limit,U*u+V*v);
 }
 // Preserve the full width of the toe against the radius in the corner.
 const gap=corner?R-Math.sqrt(limit):wall.room-limit;
 const exit=p.edge34?.weight47?.checkExit74||0;
 if(gap>.58)return;
 {
  // Project the native pocket onto the same legal region as the puck.
  // The free stick uses the identical pivot so a turnover cannot snap
  // the wrist through the glass. Lock the blade face to the local
  // tangent and re-aim the shaft from its new heel before the arm solve.
  const ox=p.x+sn*pocket[0]+cs*pocket[1],oz=p.z-cs*pocket[0]+sn*pocket[1];
  const wallQ=rail74(ox,oz)||wall;
  const du=wallQ.x*sn-wallQ.z*cs,dv=wallQ.x*cs+wallQ.z*sn;
  const shift=Math.max(0,RINK.puckRadius-wallQ.room);
  let px=pocket[0]-du*shift,pz=pocket[1]-dv*shift;
  const sign=a.profile.hand==='R'?1:-1;
  const tx=(e[0]-sign*.20*e[8])*s.x,tz=(e[2]-sign*.20*e[10])*s.z;
  const direction=Math.atan2(du*tx+dv*tz,dv*tx-du*tz);
  // Preserve the checking handoff on the same rig. Near the end of a
  // sharp turn the toe may point more than 90 degrees off the tangent.
  // Start to uncurl the grip before leaving the glass. The active
  // point on the blade slides from its centre towards the toe.
  const release=smooth(exit,0,.085)*smooth(Math.abs(direction),1.38,1.72);
  const amount=1-smooth(gap,.015-.515*release,.58-.31*release);
  const theta=amount*direction;
  const fromX=pocket[0],fromZ=pocket[1];
  const c=Math.cos(theta),k=Math.sin(theta);
  if(release>0&&amount<1&&gap<.16){
   // Test the turned toe against both the straight and the rounded wall
   // in world metres. Slide along its face so the puck stays on the same
   // side of the blade. Do not move the player's body or physics target.
   let radial=0;
   for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2];
    const U=s.x*(x*e[0]+y*e[4]+z*e[8]+e[12])-fromX,V=s.z*(x*e[2]+y*e[6]+z*e[10]+e[14])-fromZ;
    const L=px+c*U+k*V,D=pz+c*V-k*U;
    const rx=Math.max(0,Math.abs(p.x+sn*L+cs*D)-X),rz=Math.max(0,Math.abs(p.z-cs*L+sn*D)-Z);
    radial=Math.max(radial,rx*rx+rz*rz);
   }
   const correction=Math.sqrt(radial)-R+.008;
   if(correction>0){
    const nx=c*tx+k*tz,nz=c*tz-k*tx,h=du*nx+dv*nz;
    if(Math.abs(h)>.30){px-=correction*nx/h;pz-=correction*nz/h;}
    else {px-=correction*du;pz-=correction*dv;}
   }
  }
  const stick=a.bones[10].matrix;
  heel.set(-sign*.68968693,-.71767463,.09630714).multiplyScalar(1.42);
  base.set(sign*.198981,1.033184,.413663);
  heel.add(base).applyMatrix4(stick);
  base.applyMatrix4(stick);
  end.copy(heel);
  const x=heel.x*s.x-fromX,z=heel.z*s.z-fromZ;
  end.x=(px+c*x+k*z)/s.x;end.z=(pz+c*z-k*x)/s.z;
  dir.subVectors(base,heel).normalize();
  rot.setFromUnitVectors(dir,base.sub(end).normalize());
  matrix.makeRotationFromQuaternion(rot).setPosition(end.sub(heel.applyQuaternion(rot)));
  for(const i of [8,9,10])a.bones[i].matrix.premultiply(matrix);
  turnBlade(blade,s,c,k,fromX,fromZ);
  e[12]+=(px-fromX)/s.x;
  e[14]+=(pz-fromZ)/s.z;
  // The runner feeds the puck along the rail. Keep the curved toe
  // on its inside until the player can roll it onto the forehand.
  if(q?.owner===p.id&&p.action==='check'&&p.reception33&&q.y<.045){
   const rail=rail74(q.x,q.z);
   if(rail&&rail.room<RINK.puckRadius+.016){
    const ax=sn*rail.x-cs*rail.z,az=cs*rail.x+sn*rail.z;
    const qx=sn*(q.x-p.x)-cs*(q.z-p.z),qz=cs*(q.x-p.x)+sn*(q.z-p.z);
    const radius=RINK.puckRadius+.0018;
    let retreat=0;
    for(let i=0;i<points.length;i+=3){
     const x=points[i],y=points[i+1],z=points[i+2];
     const h=s.y*(x*e[1]+y*e[5]+z*e[9]+e[13])+a.mesh.position.y;
     if(Math.abs(h-q.y)>RINK.puckHalfHeight+.005)continue;
     const xx=s.x*(x*e[0]+y*e[4]+z*e[8]+e[12])-qx,zz=s.z*(x*e[2]+y*e[6]+z*e[10]+e[14])-qz;
     const along=ax*zz-az*xx;
     if(Math.abs(along)<radius)retreat=Math.max(retreat,xx*ax+zz*az+Math.sqrt(radius*radius-along*along));
    }
    if(retreat>0&&retreat<.04){
     for(const j of [8,9,10,18]){
      const m=a.bones[j].matrix.elements;
      m[12]-=retreat*ax/s.x;m[14]-=retreat*az/s.z;
     }
    }
   }
  }
 }
}

