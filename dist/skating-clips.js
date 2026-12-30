// Skater-only, deterministic procedural clips for the existing 53-joint rig.
// World trajectory is a preview; live gameplay remains authoritative for root motion.
import {RINK} from './rink.js';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
// Long lanes pass beside the goals. Place each complete clip on the actual
// rink without clipping its root coordinates (which would corrupt velocity).
const laneZ=Math.min(4.5,RINK.halfWidth-3);
const forwardDistance=36+6/.18*(1-Math.exp(-.18*3));
export const SKATING_CLIPS=[['ready','Хоккейная стойка'],['forward','Старт → разгон → скольжение'],['glide','Скольжение'],['side-left','Боковое движение влево'],['side-right','Боковое движение вправо'],['stop-left','Торможение влево'],['stop-right','Торможение вправо'],['turn-left','Поворот с переступанием влево'],['turn-right','Поворот с переступанием вправо'],['pivot-left','Разворот 180° влево → задний ход'],['pivot-right','Разворот 180° вправо → задний ход'],['backward','Катание назад']].map(([id,name])=>({id,name,duration:10}));
export function sampleSkatingClip(id,time,base={}){if(!SKATING_CLIPS.some(c=>c.id===id))throw Error('Unknown skating clip '+id);const t=clamp(time,0,10),side=id.endsWith('left')?-1:1;let x=0,z=0,speed=0,accel=0,heading=0,omega=0,drive=0,brake=0,mode=null,stage='Стойка';
 if(id==='forward'){if(t<2){speed=3*t;accel=3;x=1.5*t*t;drive=1;stage='Старт и толчки';}else if(t<7){speed=6;x=6+(t-2)*6;drive=1;stage='Катание';}else{const u=t-7;speed=6*Math.exp(-.18*u);accel=-.18*speed;x=36+6/.18*(1-Math.exp(-.18*u));stage='Скольжение';}}
 if(id==='glide'){speed=4;drive=0;x=4*t;stage='Скольжение на двух лезвиях';}
 if(id.startsWith('stop')){const u=clamp(t-2,0,1.25);speed=t<2?5:Math.max(0,5-4*u);x=t<2?5*t:10+5*u-2*u*u;accel=t>=2&&t<3.25?-4:0;brake=t>=2&&t<3.6?1:0;stage=t<2?'Подход':t<3.25?'Разворот лезвий и торможение':'Восстановление стойки';}
 if(id.startsWith('turn')){speed=4;drive=1;const w=side*Math.PI/6,u=clamp(t-2,0,6);heading=w*u;omega=t>=2&&t<8?w:0;if(t<2)x=4*t;else{x=8+4*Math.sin(heading)/w;z=4*(1-Math.cos(heading))/w;if(t>8)x-=4*(t-8);}stage=t<2?'Подход':t<8?'Переступание на дуге':'Выход из поворота';}
 if(id.startsWith('pivot')){speed=3.5;x=speed*t;const u=clamp((t-3)/1.5);heading=side*Math.PI*(u*u*(3-2*u));omega=t>3&&t<4.5?side*Math.PI*6*u*(1-u)/1.5:0;mode=t>=2.8&&t<=4.8?'pivot':null;drive=t>4.8?.8:0;stage=t<3?'Скольжение вперёд':t<4.5?'Разворот через рёбра':'Задний ход';}
 if(id==='backward'){speed=-3;drive=.8;x=-3*t;stage='Задний ход · C-cut';}
 if(id.startsWith('side-')){speed=3;z=side*speed*t;drive=.8;mode='side';stage='Боковой шаг';}
 // Translations preserve all authored phase timing, speed and acceleration.
 if(id==='forward'){x-=forwardDistance/2;z=laneZ;}
 else if(id==='glide'){x-=20;z=laneZ;}
 else if(id.startsWith('stop')){x-=13.125/2;z=laneZ;}
 else if(id.startsWith('turn')){x-=4+12/Math.PI;z-=side*24/Math.PI;}
 else if(id.startsWith('pivot')){x-=17.5;z=laneZ;}
 else if(id==='backward'){x+=15;z=laneZ;}
 // The 30 m lateral drill is wider than the rink. Rotate the complete drill,
 // including its body heading, to use the long axis at the original speed.
 else if(id.startsWith('side-')){x=side*15-z;z=laneZ;heading=Math.PI/2;}
 // A pivot rotates the body while the root keeps travelling straight.
 const pathHeading=id.startsWith('pivot')?0:heading,pathOmega=id.startsWith('pivot')?0:omega;
 const vx=id.startsWith('side-')?-side*speed:speed*Math.cos(pathHeading),vz=id.startsWith('side-')?0:speed*Math.sin(pathHeading),ax=accel*Math.cos(pathHeading)-speed*Math.sin(pathHeading)*pathOmega,az=accel*Math.sin(pathHeading)+speed*Math.cos(pathHeading)*pathOmega;
 return {...base,x,z,vx,vz,ax,az,heading,angularVelocity:omega,skateDrive:drive,skateBrake:brake,skateMode:mode,brakeSide:side,goalie:false,action:null,shotPhase:null,sequencePhase:stage,clipTime:t,puck:{x:x+.7*Math.cos(heading),z:z+.7*Math.sin(heading),y:.0127,vx,vz,vy:0,held:true}};
}
export const skatingSampler=id=>(time,base)=>sampleSkatingClip(id,time,base);
