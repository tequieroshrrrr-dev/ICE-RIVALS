// Repeatable Motion Lab course in rink metres, for testing skater animation.
// The cones are markers in this preview; this is not a collision simulation.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const smoothD=x=>x<=0||x>=1?0:6*x*(1-x);
const yaw=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const TAU=Math.PI*2;
function trajectory(time){
 const t=clamp(time,0,10),w=TAU/4,decay=smooth((t-7)/1),envelope=1-decay,envelopeD=-smoothD((t-7)/1),z=2.2*Math.sin(w*t)*envelope;
 const vz=2.2*(w*Math.cos(w*t)*envelope+Math.sin(w*t)*envelopeD),az=2.2*(-w*w*Math.sin(w*t)*envelope+2*w*Math.cos(w*t)*envelopeD-(t>7&&t<8?6-12*(t-7):0)*Math.sin(w*t));
 return {x:-15+3*t,z,vx:3,vz,ax:0,az};
}
export const COURSE_CONES=Object.freeze([1,2.5,4,5.5,7].map((time,i)=>{
 const p=trajectory(time);return Object.freeze({id:i+1,x:p.x,z:p.z+(i%2?1:-1)*1.0,radius:.18});
}));
export const SKATING_COURSE={id:'obstacle-course',name:'Полоса · слалом → разворот → задний ход',duration:10};
export function sampleSkatingCourse(time,base={}){
 const t=clamp(Number(time)||0,0,10),p=trajectory(t),direction=Math.atan2(p.vz,p.vx),directionRate=(p.vx*p.az-p.vz*p.ax)/(p.vx*p.vx+p.vz*p.vz),turn=smooth((t-7.5)/1.1),turnD=smoothD((t-7.5)/1.1)/1.1,heading=yaw(direction+Math.PI*turn);
 return {...base,...p,heading,angularVelocity:directionRate+Math.PI*turnD,skateDrive:.85,skateBrake:0,skateMode:t>=7.4&&t<=8.8?'pivot':null,goalie:false,action:null,shotPhase:null,
  sequencePhase:t<7?'Слалом между конусами':t<8.6?'Разворот на задний ход':'Задний ход',clipTime:t,
  puck:{x:p.x+.7*Math.cos(heading),z:p.z+.7*Math.sin(heading),y:.0127,vx:p.vx,vz:p.vz,vy:0,held:true}};
}
