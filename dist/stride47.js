import {solveEdges} from './edges47.js'
import {tick40} from './ir-motion.js';
import {smooth,line,clamp} from './edges34.js';
export const hz=120;
export function plan(t,side){
 const v=7*smooth(t,0,1.8)*(1-smooth(t,5.7,7.1));
 const angle=side*1.72*smooth(t,2.4,5.4);
 return {heading:angle,vx:v*Math.cos(angle),vz:v*Math.sin(angle),skateDrive:1-smooth(t,4.6,5.25),skateBrake:smooth(t,5.62,6.1)*(1-smooth(t,6.85,7.5)),stopSide33:side};
}
export function sequence(side=1){
 const p={id:'lab',team:'RUS',number:97,ir40:8478864,motion33:true,motion34:true,action:'skate',x:0,z:0,heading:0,stamina:1,irStep:0,clock33:0};
 let shift=0,bank=0;const frames=[],dt=1/hz;
 for(let i=0;i<=8*hz;i++){
  Object.assign(p,plan(i*dt,side));p.x+=dt*p.vx;p.z+=dt*p.vz;
  tick40(p,dt,{puck:{owner:p.id}});
  const e=p.edge34,L=line(e,0),R=line(e,1);
  // Double support transfers load before the trailing blade leaves the ice.
  const bias=Math.sin(2*Math.PI*(e.cycle-.03));
  const contact=f=>1-smooth(f.y,.0001,.008);
  const a=contact(L)*(.5+.48*bias*e.amp),b=contact(R)*(.5-.48*bias*e.amp);
  const left=a/Math.max(.0001,a+b);
  const target=clamp((1-2*left)*.123,-.123,.123)*(1-e.decel);
  shift+=(target-shift)*-Math.expm1(-dt/.066);
  const lean=Math.atan2(-e.speed*e.angular,9.81);
  bank+=(clamp(lean,-.53,.53)*.31-bank)*-Math.expm1(-dt/.11);
  const weight47={left,shift,bank,lean,compress:.034*Math.abs(bank)/.165+.015*e.amp*(1-Math.abs(1-2*left))};
  frames.push({...p,edge34:{...e,weight47}});
 }
 solveEdges(frames);return frames;
}
