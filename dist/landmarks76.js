import {MathUtils} from './vendor/three.module.js';
import {portraitDimensions55} from './roster-geometry55.js';

const {clamp,smoothstep:s}=MathUtils;
// Local residual after depth sculpting. Each row uses a measured reference
// vertex, a support radius in millimetres and an allowed fraction of error.
// Paired features split a measured width. No profile depth from a flat photo.
export function settlePortrait76(p,ref,target){
 const error=portraitDimensions55(p).map((v,i)=>clamp(target[i]-v,-4,4));
 const fields=[
  [337,18,13,21,.34*error[2],0],
  [5512,26,15,26,0,-.60*error[3]],
  [561,22,17,24,.30*error[4],0],
  [572,37,15,31,0,-.53*error[5]],
  [5640,27,25,32,.36*error[6],0],
  [957,23,26,26,.33*error[7],0],
  [979,27,25,29,.37*error[8],0],
  [1064,39,28,42,0,-.57*error[9]]
 ].map(([i,w,h,d,u,v])=>[Math.abs(ref.getX(i))*1000,ref.getY(i)*1000,ref.getZ(i)*1000,w,h,d,u,v]);
 for(let i=0;i<p.count;i++){
  const y=ref.getY(i)*1000;
  if(y<=1428||y>=1539)continue;
  const x=ref.getX(i)*1000,z=ref.getZ(i)*1000,a=Math.abs(x);
  if(z<=76||a>=69)continue;
  let weightX=0,weightY=0,dx=0,dy=0;
  for(let j=0;j<fields.length;j++){
   const [cx,cy,cz,w,h,d,u,v]=fields[j];
   const r=((a-cx)/w)**2+((y-cy)/h)**2+((z-cz)/d)**2;
   if(r>=1)continue;
   const k=(1-r)*(1-r);
   if(u){weightX+=k;dx+=k*u;}
   if(v){weightY+=k;dy+=k*v;}
  }
  const border=s(y,1428,1442)*(1-s(y,1523,1539))*s(z,76,87)*(1-s(a,62,69));
  const ux=dx/Math.max(1,weightX)*Math.sign(x)*s(a,0,12);
  const uy=dy/Math.max(1,weightY);
  p.setXY(i,p.getX(i)+.001*ux*border,p.getY(i)+.001*uy*border);
 }
}

// Centre the painted iris inside the individual lid opening. Move both
// pupils vertically together and constrain horizontal convergence.
export function seatIrises76(centres,skin){
 const p=skin?.geometry?.attributes?.position;
 if(p?.count!==14517)return;
 const mid=(key,a,b)=>(p[key](a)+p[key](b))*.5;
 const y=(mid('getY',5290,5304)+mid('getY',12443,12457))*.5+.0008;
 for(let i=0;i<2;i++){
  const c=centres[i],side=i?1:-1;
  const x=i?mid('getX',12443,12457):mid('getX',5290,5304);
  c.x+=clamp(x-side*.00018-c.x,-.0012,.0012);
  c.y+=clamp(y-c.y,-.00086,.00086);
 }
}
