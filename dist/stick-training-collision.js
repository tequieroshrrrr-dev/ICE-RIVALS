// Swept 2D disc against a stationary cylindrical cone. Coordinates are rink
// metres. This only detects contact; the caller must resolve momentum.
export function sweepDiscAgainstCone(from,to,discRadius,cone){
 const values=[from?.x,from?.z,to?.x,to?.z,discRadius,cone?.x,cone?.z,cone?.radius];
 if(values.some(v=>!Number.isFinite(v))||discRadius<0||cone.radius<0)return null;
 const r=discRadius+cone.radius,x=from.x-cone.x,z=from.z-cone.z,dx=to.x-from.x,dz=to.z-from.z;
 const a=dx*dx+dz*dz,c=x*x+z*z-r*r;
 let t;
 if(c<0)t=0;
 else {
  if(a<1e-16)return null;
  const b=2*(x*dx+z*dz),disc=b*b-4*a*c;
  if(disc<0)return null;
  t=(-b-Math.sqrt(disc))/(2*a);
  // A touching disc moving away must not be reported as a new impact.
  if(t<0||t>1||(t===0&&b>=0))return null;
 }
 const hx=x+t*dx,hz=z+t*dz,len=Math.hypot(hx,hz),travel=Math.hypot(dx,dz);
 const nx=len>1e-12?hx/len:travel>1e-12?-dx/travel:1;
 const nz=len>1e-12?hz/len:travel>1e-12?-dz/travel:0;
 return {fraction:t,x:from.x+t*dx,z:from.z+t*dz,nx,nz,penetration:Math.max(0,r-len)};
}
