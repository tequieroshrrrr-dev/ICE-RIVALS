// Bind-space profile of the inside rail, measured in metres. In the
// butterfly the pad is rolled ~72 degrees around Z. Widen its knee and
// thigh edge along the resulting downward axis, tapering to zero
// towards the outside roll and the boot end. No per-frame scaling.
const finished=new WeakSet();
function fade(u){return u<=0?0:u>=1?1:u*u*(3-2*u)}
function slope(u){return u<=0||u>=1?0:6*u*(1-u)}
export function padEdge71(g,hand){
 if(finished.has(g))return;
 const {position:p,normal:n,skinIndex:j}=g.attributes;
 for(let i=0;i<p.count;i++){
  const joint=j.getX(i);
  if(joint!==13&&joint!==14)continue;
  const y=p.getY(i);
  if(y<=.535)continue;
  const vx=(joint===13?-1:1)*hand*.951,vy=.31;
  const x=p.getX(i),edge=x*vx+y*vy;
  const rail=(edge-.313)/.11;
  if(rail>=1)continue;
  // The slope is constant above the break. This preserves even the
  // very thin triangles along the angled trim on each model.
  const t=y-.535,slopeY=.23*Math.min(1,t/.04);
  const height=t<.04 ? .5*t*slopeY : .23*(t-.02),weight=1-fade(rail);
  const d=height*weight;
  p.setXY(i,x-vx*d,y-vy*d);
  // Inverse transpose of the local deformation Jacobian. Using the
  // imported normals preserves smooth panels and authored hard seams.
  const du=-height*slope(rail)/.11;
  const dx=vx*du,dy=vy*du+weight*slopeY;
  let nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
  const q=(nx*vx+ny*vy)/(1-dx*vx-dy*vy);
  nx+=q*dx;ny+=q*dy;
  const size=Math.hypot(nx,ny,nz)||1;
  n.setXYZ(i,nx/size,ny/size,nz/size);
 }
 p.needsUpdate=true;n.needsUpdate=true;
 finished.add(g);
}
