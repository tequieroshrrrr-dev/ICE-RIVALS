// Deterministic original procedural demonstration, not an extracted EA clip.
import {sampleShotGesture} from './hockey-motion.js';
import {RINK} from './rink.js';
export const MOTION_SEQUENCE=Object.freeze({duration:10,fps:30,releaseTime:6.36,
  goal:{x:RINK.goalLineX,z:0,y:.35},
  stages:[{start:0,end:3,name:'acceleration'},{start:3,end:6,name:'right-turn'},
    {start:6,end:7,name:'wrist-shot'},{start:7,end:10,name:'glide'}]});
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
const smoothDerivative=x=>{x=clamp(x);return 30*x*x*(1-x)*(1-x);};
const turnAngle=.70,initialHeading=-.70;
function dynamics(t){
  let speed,heading,acceleration,angularVelocity;
  if(t<=3){const u=t/3;speed=6.4*smooth(u);acceleration=6.4/3*smoothDerivative(u);heading=initialHeading;angularVelocity=0;}
  else if(t<=6){const u=(t-3)/3;speed=6.4-1.4*smooth(u);acceleration=-1.4/3*smoothDerivative(u);heading=initialHeading+turnAngle*smooth(u);angularVelocity=turnAngle/3*smoothDerivative(u);}
  else if(t<=7){const u=t-6;speed=5-.2*smooth(u);acceleration=-.2*smoothDerivative(u);heading=0;angularVelocity=0;}
  else{const u=(t-7)/3;speed=4.8-.8*smooth(u);acceleration=-.8/3*smoothDerivative(u);heading=0;angularVelocity=0;}
  return {speed,heading,angularVelocity,vx:speed*Math.cos(heading),vz:speed*Math.sin(heading),
    ax:acceleration*Math.cos(heading)-speed*Math.sin(heading)*angularVelocity,
    az:acceleration*Math.sin(heading)+speed*Math.cos(heading)*angularVelocity};
}
// Eight-point Gauss-Legendre integration keeps arbitrary sample times smooth
// without an FPS-dependent Euler path or a hidden mutable timeline.
const nodes=[-.9602898564975363,-.7966664774136267,-.525532409916329,-.1834346424956498,.1834346424956498,.525532409916329,.7966664774136267,.9602898564975363];
const weights=[.1012285362903763,.2223810344533745,.3137066458778873,.362683783378362,.362683783378362,.3137066458778873,.2223810344533745,.1012285362903763];
function integrate(a,b){const mid=(a+b)/2,half=(b-a)/2,out=[0,0];for(let i=0;i<8;i++){const d=dynamics(mid+half*nodes[i]);out[0]+=weights[i]*d.vx*half;out[1]+=weights[i]*d.vz*half;}return out;}
const startZ=sampleShotGesture(.36).bottom[0]-integrate(0,3)[1]-integrate(3,6)[1];
function trajectory(t){const p=[-20,startZ];for(const [a,b]of [[0,3],[3,6],[6,7],[7,10]]){if(t<=a)break;const d=integrate(a,Math.min(b,t));p[0]+=d[0];p[1]+=d[1];}return p;}
function attachedPuck(t){
  const [x,z]=trajectory(t),d=dynamics(t),phase=t>=6?(t-6):0,local=sampleShotGesture(phase).bottom;
  return {x:x+local[0]*Math.sin(d.heading)+local[2]*Math.cos(d.heading),
    z:z-local[0]*Math.cos(d.heading)+local[2]*Math.sin(d.heading),y:.026+Math.max(0,local[1]-.038)};
}
const release=attachedPuck(MOTION_SEQUENCE.releaseTime),releaseDynamics=dynamics(MOTION_SEQUENCE.releaseTime);
// The isolated clip uses a lightweight ice/board trajectory. It does not change
// the game's engine: gravity, low ice drag, restitution, side-board rebounds.
const releaseSpeed=26+releaseDynamics.speed*.3;
const goalDistance=Math.hypot(RINK.goalLineX-release.x,release.z),aimHeading=Math.atan2(-release.z,RINK.goalLineX-release.x);
const timeToGoal=-Math.log(1-goalDistance*.012/releaseSpeed)/.012;
const releaseVy=(MOTION_SEQUENCE.goal.y-release.y+4.905*timeToGoal*timeToGoal)/timeToGoal;
const puckFrames=[{...release,vx:releaseSpeed*Math.cos(aimHeading),vz:releaseSpeed*Math.sin(aimHeading),vy:releaseVy,goal:false}],step=1/240;
for(let t=0;t<10-MOTION_SEQUENCE.releaseTime+step;t+=step){
  const previous=puckFrames.at(-1),p={...previous},drag=p.goal?3.2:p.y>.027?.012:.18,k=Math.exp(-drag*step);
  p.vx*=k;p.vz*=k;p.x+=p.vx*step;p.z+=p.vz*step;p.vy-=9.81*step;p.y+=p.vy*step;
  if(p.y<.026){p.y=.026;p.vy=Math.abs(p.vy)>.7?-p.vy*.20:0;}
  if(!p.goal&&previous.x<RINK.goalLineX&&p.x>=RINK.goalLineX&&Math.abs(p.z)<RINK.goalHalfWidth-.04&&p.y<RINK.goalHeight-.04)p.goal=true;
  if(p.goal){if(p.x>RINK.goalLineX+.72){p.x=RINK.goalLineX+.72;p.vx*=-.12;}if(p.x<RINK.goalLineX+.04){p.x=RINK.goalLineX+.04;p.vx=Math.abs(p.vx)*.2;}}
  else{
    const hx=RINK.halfLength-.10,hz=RINK.halfWidth-.10,r=RINK.cornerRadius-.10;
    for(const [axis,velocity,limit]of [['x','vx',hx],['z','vz',hz]])if(Math.abs(p[axis])>limit){p[axis]=Math.sign(p[axis])*(2*limit-Math.abs(p[axis]));p[velocity]*=-.72;}
    if(Math.abs(p.x)>hx-r&&Math.abs(p.z)>hz-r){const cx=Math.sign(p.x)*(hx-r),cz=Math.sign(p.z)*(hz-r),dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);if(d>r){const nx=dx/d,nz=dz/d,vn=p.vx*nx+p.vz*nz;p.x=cx+nx*r;p.z=cz+nz*r;if(vn>0){p.vx-=1.72*vn*nx;p.vz-=1.72*vn*nz;}}}
  }
  puckFrames.push(p);
}
export function sampleMotionSequence(time,basePlayer={}){
  const t=clamp(Number.isFinite(time)?time:0,0,10),[x,z]=trajectory(t),d=dynamics(t);
  const sequencePhase=t<3?'acceleration':t<6?'right-turn':t<7?'wrist-shot':'glide';
  const shotPhase=t>=6&&t<7?t-6:null,shooting=t>=6.36&&t<7;
  let puck;
  if(t<MOTION_SEQUENCE.releaseTime)puck={...attachedPuck(t),vx:d.vx,vz:d.vz,vy:0,held:true};
  else{const frame=(t-MOTION_SEQUENCE.releaseTime)/step,i=Math.floor(frame),a=puckFrames[Math.min(i,puckFrames.length-1)],b=puckFrames[Math.min(i+1,puckFrames.length-1)],q=frame-i;puck={held:false,goal:!!a.goal};for(const key of ['x','z','y','vx','vz','vy'])puck[key]=a[key]+(b[key]-a[key])*q;}
  return {...basePlayer,x,z,...d,goalie:false,action:t>=6&&t<6.36?'windup':shooting?'shoot':t>=7?'glide':'skate',
    actionTimer:shooting?.42*(1-(t-6.36)/.64):0,shotPhase,shotCharge:t>=6&&t<6.36?(t-6)/.36:0,
    sequencePhase,puck,clipTime:t};
}
