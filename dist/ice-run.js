import {RINK} from './rink.js';
const {halfLength:L,halfWidth:H,cornerRadius:R}=RINK;
export const WIDTH=L*2,HEIGHT=H*2,SECONDS=60,TARGET=80,SWATH=3.35;
const scale=5,cols=WIDTH*scale,rows=HEIGHT*scale;
const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
// Nearest normal to the rounded perimeter. d is zero along the outer cleaning lane.
const inset=SWATH/2, courseRadius=R-inset;
function rim(x,z){
 const a=Math.abs(x)-(L-R),b=Math.abs(z)-(H-R);
 const sx=x<0?-1:1,sz=z<0?-1:1;
 if(a>0&&b>0){
  const r=Math.hypot(a,b);
  return {nx:sx*a/r,nz:sz*b/r,d:r-courseRadius,arc:true};
 }
 return a>b ? {nx:sx,nz:0,d:a-courseRadius} : {nx:0,nz:sz,d:b-courseRadius};
}
function fit(p,x,z,clearance){
 const wall=rim(x,z),excess=wall.d+clearance-inset;
 if(excess>0){p.x-=excess*wall.nx;p.z-=excess*wall.nz;}
}
// Include the tank corners and the outside tyres when changing direction at a board.
const outline=[[1.97,1.07],[-1.78,1.13],[1.76,1.28],[-1.48,1.28]];
function alignBody(p,dx,dz){
 if(rim(p.x,p.z).d<-.66)return;
 fit(p,p.x,p.z,inset);
 for(const [a,b] of outline)for(const y of [b,-b]){
  fit(p,p.x+a*dx-y*dz,p.z+a*dz+y*dx,.025);
 }
}
// Screen axes map to the long side of the rink even in the upright phone layout.
export function screenDirection(x,y,portrait){return portrait?{x:y,z:-x}:{x,z:y};}
export function stickInput(x,y){
 const radius=Math.hypot(x,y);
 if(radius<=.14)return {x:0,z:0};
 const power=Math.min(1,(radius-.14)/.86);
 const angle=Math.atan2(y,x),axis=Math.round(angle/(Math.PI/2))*Math.PI/2;
 const heading=Math.abs(angle-axis)<.16?axis:angle;
 return {x:Math.cos(heading)*power,z:Math.sin(heading)*power};
}
const rink=new Uint8Array(cols*rows);
let area=0;
for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
 const x=Math.abs((i+.5)/scale-L),z=Math.abs((j+.5)/scale-H);
 if(Math.hypot(Math.max(0,x-L+R),Math.max(0,z-H+R))>R)rink[j*cols+i]=2;
 else area++;
}
// Grid cells count once. The same runs are painted into the game's skate-mark texture.
export class IceRun{
 constructor(){
  this.side=0;this.x=-22.8;this.z=-H+inset;this.heading=0;this.speed=0;
  this.cells=rink.slice();this.covered=0;this.left=SECONDS;this.path=[];this.distance=0;
 }
 get percent(){return Math.floor(this.covered*1000/area)/10;}
 get done(){return this.left<=0||this.covered===area;}
 paint(x,z){
  const u=(x+L)*scale,v=(z+H)*scale,r=SWATH*.5*scale;
  for(let j=Math.max(0,Math.floor(v-r));j<=Math.min(rows-1,Math.floor(v+r));j++){
   if(Math.abs(j+.5-v)>r)continue;
   const span=Math.sqrt(Math.max(0,r*r-(j+.5-v)**2));
   for(let i=Math.max(0,Math.ceil(u-span-.5));i<=Math.min(cols-1,Math.floor(u+span-.5));i++){
    const k=j*cols+i;
    if(!this.cells[k]){this.cells[k]=1;this.covered++;}
   }
  }
  this.path.push([x,z]);
 }
 // The conditioner pivots behind the chassis and follows the curve of the boards.
 brush(){
  const p={x:this.x-2.11*Math.cos(this.heading),z:this.z-2.11*Math.sin(this.heading),heading:this.heading};
  fit(p,p.x,p.z,inset);
  const {nx,nz,d}=rim(p.x,p.z);
  if(d>-.23){
   const sign=nx*Math.sin(this.heading)-nz*Math.cos(this.heading)<0?-1:1;
   const a=Math.atan2(sign*nx,-sign*nz)-p.heading;
   p.heading+=limit(Math.atan2(Math.sin(a),Math.cos(a)),-.8,.8)*(1+d/.23);
  }
  return p;
 }
 step(dt,x,z){
  if(this.done||!Number.isFinite(dt)||dt<=0)return;
  const delta=Math.min(dt,this.left);
  this.left=Math.max(0,this.left-delta);
  if(this.left<1e-7)this.left=0;
  // Integrate all of the elapsed foreground time, even at very low frame rates.
  let t=delta;
  while(t>1e-8){
   const h=Math.min(t,1/120);t-=h;
   this.drive(h,x,z);
  }
 }
 drive(h,x,z){
  const power=Math.min(1,Math.hypot(x,z)),moving=power>.035;
  if(!moving&&this.speed===0){this.side=0;return;}
  let desired=Math.atan2(z,x),speed=moving?11.6*power:0;
  const {nx,nz,d,arc}=rim(this.x,this.z);
  // Redirect forward travel onto the tangent instead of pushing the nose into the glass.
  // Steering back towards the middle releases the assist immediately.
  const forward=Math.cos(desired)*nx+Math.sin(desired)*nz;
  const along=Math.sin(desired)*nx-Math.cos(desired)*nz;
  if(!moving||d<-.45||forward<-.12)this.side=0;
  else if(Math.abs(along)>.22)this.side=Math.sign(along);
  else if(arc&&!this.side){
   const tangent=nx*Math.sin(this.heading)-nz*Math.cos(this.heading);
   if(Math.abs(tangent)>.7)this.side=Math.sign(tangent);
  }

  if(this.side){
   const correction=limit(-d*1.6,-.65,5);
   desired=Math.atan2(nx*this.side+nz*correction,-nz*this.side+nx*correction);
   speed=Math.min(speed,arc?8.7:11.6);
   // Finish a turn tangent to the new straight, ready for the next thumb movement.
   if(!arc&&Math.abs(along)<.16)speed=0;
  }else if(moving&&d>-.45&&forward>.98&&!arc){
   speed*=limit(-d*2.7,0,1);
  }
  const err=moving?desired-this.heading:0,turn=Math.atan2(Math.sin(err),Math.cos(err));
  const target=speed*(.13+.87*Math.max(0,Math.cos(turn)));
  // With the stick held, let the rear brush clear the bend. Release brakes immediately.
  const braking=!moving?62:this.side&&speed===0?16:39;
  this.speed+=limit(target-this.speed,-braking*h,22*h);
  const maxTurn=h*(6.1-.18*this.speed);
  this.heading+=limit(turn,-maxTurn,maxTurn);
  const prevX=this.x,prevZ=this.z,dx=Math.cos(this.heading),dz=Math.sin(this.heading);
  this.x+=dx*this.speed*h;this.z+=dz*this.speed*h;
  alignBody(this,dx,dz);
  const travel=Math.hypot(this.x-prevX,this.z-prevZ);
  this.distance+=travel;
  if(travel<.0001){this.speed=0;return;}
  const a=this.brush(),last=this.path.at(-1);
  if(!last||Math.hypot(a.x-last[0],a.z-last[1])>.085)this.paint(a.x,a.z);
 }
}
// Changes periods through the regular engine path, only once, without simulating the break.
export function finishBreak(engine,period){
 if(engine?.state.phase!=='intermission'||engine.state.period!==period)return false;
 engine.advancePhase();return true;
}
