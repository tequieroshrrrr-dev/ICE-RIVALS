import {Vector3 as V,Matrix4 as M,Quaternion as Q,Euler} from './vendor/three.module.js';
import {line,smooth,clamp} from './edges34.js';
const TAU=Math.PI*2;
const axis=new V(),from=new V(),to=new V(),q=new Q(),e=new Euler(),m=new M();
function around(mat,a,dx,dy,dz,rx,ry,rz){
 m.makeRotationFromEuler(e.set(rx,ry,rz,'YXZ'));
 const v=axis.copy(a).applyMatrix4(m);
 m.setPosition(a.x-v.x+dx,a.y-v.y+dy,a.z-v.z+dz);
 mat.premultiply(m);
}
// Map a bind-pose link to two solved joints. Stretch only along its own
// long axis. This keeps the width of the sock and knee protection constant.
function link(mat,a,b,c,d,turn){
 const l=from.subVectors(b,a).length(),len=to.subVectors(d,c).length();
 from.normalize();to.normalize();
 q.setFromUnitVectors(from,to);
 if(turn)q.premultiply(tempQ.setFromAxisAngle(to,turn));
 mat.makeRotationFromQuaternion(q);
 const delta=len/l-1,x=to.x*delta,y=to.y*delta,z=to.z*delta,k=mat.elements;
 for(let j=0;j<3;j++){const v=from.getComponent(j);k[j*4]+=x*v;k[j*4+1]+=y*v;k[j*4+2]+=z*v}
 const v=axis.copy(a).applyMatrix4(mat);
 mat.setPosition(c.x-v.x,c.y-v.y,c.z-v.z);
}
const tempQ=new Q();
const soles=new WeakMap();
function sole(a){
 let pts=soles.get(a);if(pts)return pts;
 const {position,skinIndex}=a.mesh.geometry.attributes;
 pts=[[],[]];
 for(let i=0;i<position.count;i++){
  const k=skinIndex.getX(i)-15;
  if((k===0||k===1)&&position.getY(i)<-.047)pts[k].push(position.getX(i),position.getY(i),position.getZ(i));
 }
 soles.set(a,pts);return pts;
}
function lowest(mat,points){
 const f=mat.elements;let y=1;
 for(let n=0;n<points.length;n+=3)y=Math.min(y,f[1]*points[n]+f[5]*points[n+1]+f[9]*points[n+2]+f[13]);
 return y;
}
const anchors=[-1,1].map(s=>[new V(.136*s,.945,-.021),new V(.182*s,.577,.104),new V(.231*s,.135,.047),new V(.231*s,-.083,.057)]);
const center=new V(),neck=new V(),hip=new V(),knee=new V(),ankle=new V(),pole=new V(),dir=new V();

// Start with the actual game clip and its grip, including all release poses.
export function fit34(a,player,contact){
 const p=player.edge34;
 if(!p||player.goalie)return;
 if(!a.rim34)waist(a);
 const mirror=a.profile.hand==='R';
 const ph=TAU*p.cycle,A=p.amp,b=p.decel,l=p.tilt;
 const launch=smooth(p.speed,.03,3.8);
 const action=['pass','windup','shoot','slapshot'].includes(player.action);
 const elapsed=(player.actionDuration||0)-(player.actionTimer||0),strike=player.actionContact||.1;
 const load=action?smooth(elapsed,0,strike)*(1-smooth(elapsed,strike,strike+.24)):0;
 const bones=a.bones,S=a.mesh.scale,pts=sole(a);
 center.set(0,.945,-.021).applyMatrix4(bones[1].matrix);
 const sway=-A*(.116*Math.sin(ph+.21)+.026*Math.cos(ph))*(1-.5*p.back)*(1-.45*Math.abs(p.lat));
 const slide=.34*l+.05*p.lat+.035*p.back*Math.sin(ph);
 const height=.904-.053*launch-.052*p.lunge-.084*b-.059*p.pivot-.032*p.ready-.026*p.back
    -.039*load-.026*A*Math.cos(2*ph-.53)+.004*Math.sin(2.5*p.clock33);
 const dx=sway+slide-center.x,dy=height-center.y,dz=-.042-.044*launch-.036*b-center.z;
 const pitch=(.13*launch+.073*p.lunge+.067*b+.025*p.back)*(1-load);
 const yaw=.118*A*Math.sin(ph-.31)+p.lat*.17-p.angular*.028;
 for(let j=1;j<=7;j++){
  const w=[0,1,1,1,.75,.29,.80,.36][j];
  const turn=j===1?-.57*yaw:yaw*w*(1-load);
  around(bones[j].matrix,center,w*dx,w*dy,w*dz,(j===1?.12:w)*pitch,turn,-w*(l*.74+.043*A*Math.sin(ph)));
 }
 neck.set(mirror?-.04:.04,1.49,.261).applyMatrix4(bones[3].matrix);
 around(bones[3].matrix,neck,0,0,0,-.8*pitch,-p.angular*.034-.6*yaw,.42*l);
 const socks=[0,1];
 for(const k of socks){
  const j=mirror?1-k:k,side=k?1:-1,foot=line(p,k),mat=bones[15+j].matrix;
  const [hip0,knee0,ankle0,sole0]=anchors[k];
  const request=p['yaw'+k]??0;
  const turn=Math.atan2(Math.sin(request)*S.z,Math.cos(request)*S.x);
  const roll=side*(.037+.121*foot.drive*A)+l*.52+.168*b*(p.stopSide33||1);
  mat.makeRotationFromEuler(e.set(.21*foot.pick*A*(1-p.back),turn,roll,'YXZ'));
  const anchor=axis.copy(sole0).applyMatrix4(mat);
  mat.setPosition(foot.x-anchor.x,0,foot.z-anchor.z);
  mat.elements[13]=(.0015+foot.y-a.mesh.position.y)/S.y-lowest(mat,pts[j]);
  hip.copy(hip0).applyMatrix4(bones[1].matrix);
  ankle.copy(ankle0).applyMatrix4(mat);
  dir.subVectors(ankle,hip);const dist=dir.length();dir.normalize();
  const upper=.429,lower=.463,along=(upper*upper-lower*lower+dist*dist)/(2*dist);
  const bend=Math.sqrt(Math.max(.0014,upper*upper-along*along));
  pole.set(side*.221+Math.sin(turn)*.48+l*.5,-.05,1);
  pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  knee.copy(hip).addScaledVector(dir,along).addScaledVector(pole,bend);
  link(bones[11+j].matrix,hip0,knee0,hip,knee,-turn*.12);
  link(bones[13+j].matrix,knee0,ankle0,knee,ankle,-turn*.42);
 }
 // Pitch hands, shaft and catching edge together around the blade, leaving
 // the contact point in place. Recover the lower grip before shooting.
 {
  if(action&&load>.995)return;
  const [x,z]=contact;axis.set(x/S.x,-.083,z/S.z);const pivot=axis.clone();
  const swing=(.05*A*Math.sin(ph+.8)+.052*p.lunge+.055*(player.single33||0))*(1-load);
  for(const j of [8,9,10,18,5,7]){
   const w=j===5||j===7?.65:1;
   around(bones[j].matrix,pivot,0,0,0,w*swing,0,w*(.043*A*Math.cos(ph)-l*.11)*(1-load));
  }
  // Compensate for small toe-height changes when the wrists roll.
  let low=lowest(bones[18].matrix,a.floor33[18]),correction=(.0015-a.mesh.position.y)/S.y-low;
  if(Number.isFinite(correction)){
   const up=Math.max(0,correction)+Math.min(0,Math.max(-.035,correction))*(action?0:1);
   for(const j of [8,9,10,18,5,7])bones[j].matrix.elements[13]+=up*(j===5||j===7?.68:1);
  }

 }
}

// Bind the waistband to the torso for this actor only.
function waist(a){
 const g=a.mesh.geometry.attributes,idx=g.skinIndex.array,w=g.skinWeight.array;
 for(let i=0;i<g.position.count;i++){
  const n=4*i,y=g.position.getY(i);
  // The sleeve, chest and waist share a material. Only bind the low,
  // rigid chest vertices (including stitching) to the hip. The weights
  // have already been normalized by the loader. Do this before the
  // generic waistband path, which would otherwise overwrite the blend.
  if(idx[n]===2&&w[n]===1&&y<1.145){
   const hip=.855*(1-smooth(y,.91,1.145));
   idx[n+1]=1;w[n]=1-hip;w[n+1]=hip;
   continue;
  }
  if(y<=.886||y>=1.32||(idx[n]!==1&&idx[n]!==2))continue;
  const f=smooth(y,.886,.999)*(1-smooth(y,1.16,1.32));
  if(idx[n]===1){
   g.position.setX(i,g.position.getX(i)*(1-.18*f));
   g.position.setZ(i,g.position.getZ(i)*(1-.26*f)+.02*f);
  }
  let j=0;while(j<3&&idx[n+j]!==2)j++;
  if(idx[n+j]!==2){w[n]+=w[n+j];w[n+j]=0;idx[n+j]=2}
  for(let k=0;k<4;k++)w[n+k]*=1-f;
  w[n+j]+=f;
  if(j>0&&w[n+j]>w[n]){[w[n],w[n+j]]=[w[n+j],w[n]];[idx[n],idx[n+j]]=[idx[n+j],idx[n]]}
 }
 a.rim34=true;g.position.needsUpdate=g.skinWeight.needsUpdate=g.skinIndex.needsUpdate=true;
}
