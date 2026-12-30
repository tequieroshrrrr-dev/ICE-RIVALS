import {Vector3,Matrix4} from './vendor/three.module.js';

// IR40 stores flat bind-space transforms, not parented joint positions.
// These pivots are fitted from the adjacent transforms in the drop clip.
// Each leg is solved in model metres before applying the player's scale.
const H=new Vector3(),K=new Vector3(),A=new Vector3(),B=new Vector3();
const U=new Vector3(),D=new Vector3(),N=new Vector3(),T=new Vector3();
const rot=new Matrix4();
const thighLength=.397;
function shift(m,x,y,z){
 const e=m.elements;e[12]+=x;e[13]+=y;e[14]+=z;
}
function pin(parent,child,x,y,z){
 U.set(x,y,z).applyMatrix4(parent);
 D.set(x,y,z).applyMatrix4(child);
 shift(child,U.x-D.x,U.y-D.y,U.z-D.z);
}
// Map the two rest axes to an orthogonal frame. The old capture
// contained baked shear and varying scale, including in the thigh width.
function connect(m){
 N.subVectors(B,A).normalize();
 U.set(1,0,0).transformDirection(m);
 D.crossVectors(U,N).normalize();
 U.crossVectors(N,D).normalize();
 rot.makeBasis(U,N,D);
 T.subVectors(K,H);
 const stretch=thighLength/T.length();
 const lateral=H.x<0?-1:1;
 m.copy(lateral<0?leftBasis:rightBasis);
 const e=m.elements;
 e[1]*=stretch;e[5]*=stretch;e[9]*=stretch;
 m.premultiply(rot);
 T.copy(H).applyMatrix4(m);
 shift(m,A.x-T.x,A.y-T.y,A.z-T.z);
}
function rest(sign){
 N.set(.066*sign,-.301,.179).normalize();
 U.set(1,0,0);
 D.crossVectors(U,N).normalize();
 U.crossVectors(N,D).normalize();
 return new Matrix4().makeBasis(U,N,D).transpose();
}
const leftBasis=rest(-1),rightBasis=rest(1);
// Ease toward the same reach limit over the last part of the knee arc.
// Match the free lateral velocity on entry and zero slope at full reach.
// Only the lateral coordinate changes. The forward arc below still solves
// the exact thigh length and neither support surface leaves its target.
function kneePole(x,limit){
 const band=.48*limit;
 const distance=limit-Math.abs(x);
 if(distance>=band)return x;
 if(distance<=-band)return Math.sign(x)*limit;
 const t=band+distance;
 return Math.sign(x)*(limit-t*t/(4*band));
}
// The ankle rotates around its own bind pivot as the outside runner loads.
// Solve the shared knee height only after the actual blade and pad are posed.
function plant(shin,boot,sign,pts,k,i){
 const lateral=Math.max(0,sign*k.edge);
 const recovery=k.lead===sign?k.up:0;
 const angle=.115*recovery+.068*lateral-.045*k.hinge;
 boot.copy(shin);
 if(angle){
  rot.makeRotationX(angle);
  A.set(sign*.32,.15,.06);
  B.copy(A).applyMatrix4(rot);
  rot.setPosition(B.subVectors(A,B));
  boot.multiply(rot);
 }
 let min=Infinity,inner=Infinity;
 for(let j=13+i;j<=15+i;j+=2){
  const pos=pts[j],m=(j===13+i?shin:boot).elements;
  for(let n=0;n<pos.length;n+=3){
   const x=pos[n],y=pos[n+1],z=pos[n+2];
   min=Math.min(min,m[1]*x+m[5]*y+m[9]*z+m[13]);
   if(j===13+i)inner=Math.min(inner,sign*(m[0]*x+m[4]*y+m[8]*z+m[12]));
  }
 }
 return [min,inner];
}
export function legs69(b,side,pts,k,base){
 const pelvis=b[1].matrix,body=b[2].matrix;
 pin(body,pelvis,0,.905,-.018);
 pin(body,b[3].matrix,0,1.50,.176);
 let drop=0;
 const contact=[];
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side;
  const [sole,inner]=plant(b[13+i].matrix,b[15+i].matrix,sign,pts,k,i);
  contact.push(inner);
  const height=Math.max(0,sign*k.stack)*.093+.022*Math.max(0,sign*k.edge);
  const y=base+height*(1-Math.max(k.close,k.feed))-sole;
  for(let j=13+i;j<=15+i;j+=2)shift(b[j].matrix,0,y,0);
 }
 // Measure the actual inner ends, rather than assuming a nominal width.
 // Allow the back pad to tuck behind the lead knee on a post seal.
 const spread=.5*Math.max(0,.004-contact[0]-contact[1])*(1-Math.abs(k.post));
 for(let i=0;i<2;i++)for(let j=13+i;j<=15+i;j+=2)shift(b[j].matrix,(i?1:-1)*side*spread,0,0);
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side;
  A.set(.144*sign,.902,-.022).applyMatrix4(pelvis);
  B.set(.210*sign,.601,.157).applyMatrix4(b[13+i].matrix);
  drop=Math.max(drop,A.y-B.y-.379);
 }
 if(drop>0){
  // When the stance reaches full extension, bring down the pelvis
  // and shoulders together. The gloves and blade stay on their targets.
  for(const j of [1,2,3,4,5,6,7])shift(b[j].matrix,0,-drop,0);
 }
 // The per-leg pole limit can pull one pad back through the other on
 // a lateral weight transfer. Share the remaining separation between
 // the available knee arcs without lifting the loaded edge off the ice.
 const spare=[0,0],pole=[0,0];
 const tx=[0,0],tz=[0,0];
 let allowance=0;
 let gap=contact[0]+contact[1]+2*spread;
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side;
  A.set(.144*sign,.902,-.022).applyMatrix4(pelvis);
  B.set(.210*sign,.601,.157).applyMatrix4(b[13+i].matrix);
  const limit=.84*Math.sqrt(Math.max(0,thighLength**2-(A.y-B.y)**2));
  const x=B.x-A.x;
  pole[i]=kneePole(x,limit);
  allowance+=sign*(Math.min(limit,Math.max(-limit,x))-pole[i]);
  spare[i]=Math.max(0,limit-sign*pole[i]);
  tx[i]=A.x+pole[i]-B.x;
  tz[i]=A.z+Math.sqrt(Math.max(0,thighLength**2-(A.y-B.y)**2-pole[i]**2))-B.z;
  gap+=sign*tx[i];
 }
 // The bevelled corners overlap in projection alone. Preserve the
 // deliberate tuck behind the lead skate during a full post seal.
 const tuck=Math.min(1,Math.max(0,(Math.abs(k.post)-.56)/.24));
 let need=0;
 // Easing can bring the tips inward. Give back only the lost clearance
 // when the diagonal axes also overlap. The original 15 mm bevel plus
 // the 4 mm nominal gap bound this correction.
 const lip=Math.max(0,Math.min(.015+.004,allowance));
 // As the rounded tips start to load, ease in the separating motion
 // over 2 mm. Keep the existing clearance outside this narrow band.
 const ramp=Math.min(lip,.002);
 if(gap<-.015+lip+ramp&&tuck<1){
  let d1=0,d2=0,e1=0,e2=0;
  // Diagonal separating axes of the two tapered front plates.
  for(let i=0;i<2;i++){
   const sign=(i?1:-1)*side,m=b[13+i].matrix.elements,pos=pts[13+i];
   let a=Infinity,b0=Infinity,c=Infinity,d=Infinity;
   for(let j=0;j<pos.length;j+=3){
    const y=pos[j+1],z=pos[j+2];if(y<=.57||z<=.215)continue;
    const x=pos[j],u=sign*(m[0]*x+m[4]*y+m[8]*z+m[12]+tx[i]),w=sign*(m[2]*x+m[6]*y+m[10]*z+m[14]+tz[i]);
    a=Math.min(a,u+w);b0=Math.min(b0,u-w);
    c=Math.min(c,u+w*1.6);d=Math.min(d,u-w*1.6);
   }
   d1+=a;d2+=b0;e1+=c;e2+=d;
  }
  const corner=Math.max(d1,d2,e1,e2);
  const depth=Math.min(lip-.015-gap,lip-.010+.034*Math.abs(k.post)-corner);
  const push=depth>=ramp?depth:depth<=-ramp?0:(depth+ramp)**2/(4*ramp);
  need=push*(1-tuck*tuck*(3-2*tuck));
 }
 if(need>0){
  const shiftL=Math.min(spare[0],Math.max(need*.5,need-spare[1]));
  pole[0]-=side*shiftL;
  pole[1]+=side*Math.min(spare[1],need-shiftL);
 }
 for(let i=0;i<2;i++){
  const sign=(i?1:-1)*side,shin=b[13+i].matrix,boot=b[15+i].matrix;
  H.set(.144*sign,.902,-.022);K.set(.210*sign,.601,.157);
  A.copy(H).applyMatrix4(pelvis);B.copy(K).applyMatrix4(shin);
  // Preserve the ground constraint. The forward knee pole prevents a
  // sign change when a post plant takes the shin under the hip.
  const radius=Math.sqrt(Math.max(0,thighLength**2-(A.y-B.y)**2));
  const lateral=pole[i];
  const forward=Math.sqrt(Math.max(0,radius**2-lateral**2));
  for(const m of [shin,boot])shift(m,A.x+lateral-B.x,0,A.z+forward-B.z);
  B.copy(K).applyMatrix4(shin);
  connect(b[11+i].matrix);
 }
}
