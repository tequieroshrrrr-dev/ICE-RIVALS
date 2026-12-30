// Continuous low save contact. Test the horizontal puck against moving
// triangles, with both consecutive articulated poses in world coordinates.
// The whole path of a vertex in one substep is linear. Its displacement
// bounds how far its barycentric contribution can move over an interval.
import {RINK} from './rink.js';
const R=RINK.puckRadius,H=RINK.puckHalfHeight;
const x=new Float64Array(3),y=new Float64Array(3),z=new Float64Array(3);
const dx=new Float64Array(3),dy=new Float64Array(3),dz=new Float64Array(3);
const xx=new Float64Array(6),zz=new Float64Array(6);
let travel,vertical;
// Match the inscribed 24-sided cylinder used by renderer.js. One packed
// coordinate has a 0.1 mm step. Require contact just inside that rounding
// interval at a leaf so a rounded-out face cannot claim a grazing miss.
const normals=Array.from({length:24},(_,j)=>{
 const a=(j+.5)*Math.PI/12;return [Math.sin(a),Math.cos(a)];
});
const rounding=.000065;
function prism(n){
 // Clip the edges of the section to the puck's vertical half-spaces.
 // An interior puck centre was already accepted by the winding test.
 const bound=R*Math.cos(Math.PI/24)-rounding;
 for(let i=0,j=n-1;i<n;j=i++){
  const u=xx[i],v=zz[i],ex=xx[j]-u,ez=zz[j]-v;
  let lo=0,hi=1;
  for(let k=0;k<24;k++){
   const a=normals[k][0],b=normals[k][1],q=bound-u*a-v*b,d=ex*a+ez*b;
   if(d>0)hi=Math.min(hi,q/d);
   else if(d<0)lo=Math.max(lo,q/d);
   else if(q<0){hi=-1;break}
   if(lo>hi)break;
  }
  if(lo<=hi)return true;
 }
 return false;
}
// Clip each edge to the finite height slab, retaining cyclic order.
// A filled section also covers a disc whose centre lies inside the polygon.
function touches(t,r,h,exact=false){
 let n=0;
 for(let a=0,b=2;a<3;b=a++){
  const ya=y[a]+t*dy[a],yb=y[b]+t*dy[b];
  if((ya<-h&&yb<-h)||(ya>h&&yb>h))continue;
  const xa=x[a]+t*dx[a],za=z[a]+t*dz[a],xb=x[b]+t*dx[b],zb=z[b]+t*dz[b];
  if(yb<-h||yb>h){
   const f=((yb<0?-h:h)-yb)/(ya-yb);
   xx[n]=xb+(xa-xb)*f;zz[n++]=zb+(za-zb)*f;
  }
  if(ya>=-h&&ya<=h){xx[n]=xa;zz[n++]=za}
  else{
   const f=((ya<0?-h:h)-yb)/(ya-yb);
   xx[n]=xb+(xa-xb)*f;zz[n++]=zb+(za-zb)*f;
  }
 }
 if(!n)return false;
 let left=false,right=false,possible=false;
 for(let i=0,j=n-1;i<n;j=i++){
  const ax=xx[i],az=zz[i],ex=xx[j]-ax,ez=zz[j]-az;
  const cross=ax*ez-az*ex;
  if(cross>1e-14)left=true;
  if(cross< -1e-14)right=true;
  const d=ex*ex+ez*ez,f=d?Math.min(1,Math.max(0,-(ax*ex+az*ez)/d)):0;
  if((ax+ex*f)**2+(az+ez*f)**2<=r*r){
   if(!exact)return true;
   possible=true;
  }
 }
 return (left!==right&&n>2)||(possible&&prism(n));
}
function first(lo,hi,depth){
 const m=(lo+hi)*.5,w=(hi-lo)*.5;
 if(!touches(m,R+travel*w,H+vertical*w))return Infinity;
 // Only an actual intersection counts. A near miss in the conservative
 // envelope cannot award a save. Subdivide to <0.1 mm at game speeds.
 if(depth===0)return touches(m,R,H-rounding,true)?m:touches(hi,R,H-rounding,true)?hi:Infinity;
 const before=first(lo,m,depth-1);
 return before<Infinity?before:first(m,hi,depth-1);
}
function face(a,b,c,from,to){
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
 for(let i=0;i<3;i++){
  const n=i===0?a:i===1?b:c;
  const u=x[i]=from[n],v=y[i]=from[n+1],w=z[i]=from[n+2];
  const p=to[n],q=to[n+1],r=to[n+2];
  minX=Math.min(minX,u,p);maxX=Math.max(maxX,u,p);
  minY=Math.min(minY,v,q);maxY=Math.max(maxY,v,q);
  minZ=Math.min(minZ,w,r);maxZ=Math.max(maxZ,w,r);
  dx[i]=p-u;dy[i]=q-v;dz[i]=r-w;
 }
 if(minY>H||maxY< -H||minX>R||maxX< -R||minZ>R||maxZ< -R)return false;
 travel=Math.sqrt(Math.max(dx[0]**2+dz[0]**2,dx[1]**2+dz[1]**2,dx[2]**2+dz[2]**2));
 vertical=Math.max(Math.abs(dy[0]),Math.abs(dy[1]),Math.abs(dy[2]));
 return true;
}
export function diskEntry71(from,to,ix,limit=Infinity,faceHit=null){
 let best=limit;
 for(let i=0;i<ix.length;i+=3){
  if(!face(ix[i]*3,ix[i+1]*3,ix[i+2]*3,from,to))continue;
  if(touches(0,R,H-rounding,true)){if(faceHit)faceHit.index=i;return 0}
  const f=first(0,Math.min(best,1),11);
  if(f<best){best=f;if(faceHit)faceHit.index=i}
 }
 return best;
}

