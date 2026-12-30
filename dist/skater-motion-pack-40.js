// Procedural Motion Lab studies for the existing skater rig. These are preview
// clips, not MoCap, gameplay actions or a physical puck simulation.
import {ACTION_TIMING} from './action-timing.js';
import {stickContactWorld} from './stick-contact.js';

const stick=[
 ['На месте · короткая перекладка',0,.20,.8,0],['На месте · широкая перекладка',0,.39,.8,0],
 ['Медленное ведение · короткая перекладка',1,.20,1,0],['Медленное ведение · широкая перекладка',1,.38,1,0],
 ['Разгон · короткая перекладка',2,.22,1.25,0],['Разгон · широкая перекладка',2,.36,1.25,0],
 ['Ведение на дуге влево',1.5,.25,.9,-.14],['Ведение на дуге вправо',1.5,.25,.9,.14],
 ['Ведение на скорости · частые перекладки',3,.20,1.5,0],['Ведение на скорости · плавные перекладки',3,.35,.65,0],
];
const passes=[
 ['Передача с места · прямо',0,0],['Передача с места · влево',0,-.35],['Передача с места · вправо',0,.35],
 ['Передача после медленного ведения',1,0],['Передача на скорости',3,0],
 ['Передача после перекладки влево',1,-.25,.28],['Передача после перекладки вправо',1,.25,-.20],
 ['Передача на дуге влево',2,-.3,.12,-.12],['Передача на дуге вправо',2,.3,.12,.12],
 ['Передача после короткой подготовки',.5,0,.22],
];
const shots=[
 ['Кистевой · с места',0,'shoot','shot-wrist-standard'],['Кистевой · быстрый',0,'shoot','shot-wrist-quick'],
 ['Кистевой · широкий замах',0,'shoot','shot-wrist-sweep'],['Кистевой · с высокого сопровождения',0,'shoot','shot-wrist-high'],
 ['Кистевой · на ходу',2,'shoot','shot-wrist-compact'],['Щелчок · с места',0,'slapshot','shot-slap-standard'],
 ['Щелчок · низкий замах',0,'slapshot','shot-slap-low'],['Щелчок · широкий замах',0,'slapshot','shot-slap-wide'],
 ['Щелчок · высокое сопровождение',0,'slapshot','shot-slap-high'],['Щелчок · после скольжения',1,'slapshot','shot-slap-compact'],
];
const defence=[
 ['Отбор клюшкой · с места',0,'poke',0],['Отбор клюшкой · подход',1,'poke',0],
 ['Отбор клюшкой · на скорости',2,'poke',0],['Отбор клюшкой · влево',1,'poke',-.25],
 ['Отбор клюшкой · вправо',1,'poke',.25],['Подготовка к контакту · с места',0,'check',0],
 ['Подготовка к контакту · на ходу',1,'check',0],['Подготовка к контакту · на скорости',2,'check',0],
 ['Вбрасывание · стойка',0,'faceoff',0],['Вбрасывание · после подхода',.6,'faceoff',0],
];
const groups=[['stick','Ведение',stick],['pass','Пас',passes],['shot','Бросок',shots],['defence','Защита',defence]];
export const SKATER_MOTION_PACK_40=Object.freeze(groups.flatMap(([group,label,items])=>items.map((spec,index)=>Object.freeze({id:`qa40-${group}-${String(index+1).padStart(2,'0')}`,name:`40 движений · ${label} · ${spec[0]}`,group,index,duration:4,spec:Object.freeze(spec)}))));
const byId=new Map(SKATER_MOTION_PACK_40.map(item=>[item.id,item]));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=n=>{n=clamp(n,0,1);return n*n*(3-2*n);};

export function sampleSkaterPackClip(id,time,base={}){
 const clip=byId.get(id);if(!clip)throw new Error('Unknown motion pack clip '+id);
 const t=clamp(Number(time)||0,0,clip.duration),[name,speed,a,b,c]=clip.spec;
 const turn=clip.group==='stick'?c||0:clip.group==='pass'?c||0:0;
 const heading=turn*t, x=turn?speed*Math.sin(heading)/turn:speed*t, z=turn?speed*(1-Math.cos(heading))/turn:0;
 const vx=speed*Math.cos(heading),vz=speed*Math.sin(heading),ax=-speed*turn*Math.sin(heading),az=speed*turn*Math.cos(heading);
 let shift=0,action='idle',actionDuration=0,actionTimer=0,actionContact=0,shotVariant=null,shotCharge=0,aim=0;
 const start=1.45;
 if(clip.group==='stick')shift=clamp(a*Math.sin(2*Math.PI*b*t)-.02,-.25,.84);
 if(clip.group==='pass'){aim=a;shift=(b||0)*(1-smooth((t-1.05)/.4));action='pass';}
 if(clip.group==='shot'){action=a;shotVariant=b;shotCharge=1;}
 if(clip.group==='defence'){action=a;aim=b;}
 if(clip.group!=='stick'){
  const timing=ACTION_TIMING[action],elapsed=t-start;actionDuration=timing.duration;actionContact=timing.release;
  if(elapsed>=0&&elapsed<actionDuration)actionTimer=actionDuration-elapsed;
  else if(action==='slapshot'&&elapsed<0&&t>.7){action='windup';shotCharge=smooth((t-.7)/.75);actionTimer=.1;}
  else action='idle';
 }
 const active=!['idle','windup'].includes(action),elapsed=active?actionDuration-actionTimer:0;
 const stage=clip.group==='stick'?name:t<.7?'Стойка':t<start?'Подготовка':active?(elapsed<actionContact?'Замах':'Сопровождение'):'Возврат';
 const p={...base,x,z,vx,vz,ax,az,heading,angularVelocity:turn,skateDrive:speed>0?.8:0,skateBrake:0,goalie:false,action,actionDuration,actionTimer,actionContact,actionAimHeading:heading+aim,shotCharge,shotVariant,stickShift:shift,shotPhase:null,sequencePhase:stage,clipTime:t};
 const releaseAction=clip.group==='pass'?'pass':clip.group==='shot'?a:null;
 const released=!!releaseAction&&t>=start+ACTION_TIMING[releaseAction].release;
 let puck=stickContactWorld(p);
 // A stationary preview marker approaches the authored contact point before
 // the action. It is not physical puck simulation or evidence of contact.
 if(releaseAction){
  const timing=ACTION_TIMING[releaseAction],releaseTime=start+timing.release,rh=turn*releaseTime;
  const rx=turn?speed*Math.sin(rh)/turn:speed*releaseTime,rz=turn?speed*(1-Math.cos(rh))/turn:0;
  const origin=stickContactWorld({...p,x:rx,z:rz,heading:rh,action:releaseAction,actionDuration:timing.duration,actionTimer:timing.duration-timing.release,actionContact:timing.release,actionAimHeading:rh+aim},{release:true});
  if(released){puck={...origin};const flight=t-releaseTime;puck.x+=Math.cos(rh+aim)*flight*5;puck.z+=Math.sin(rh+aim)*flight*5;}
  else {const idle=stickContactWorld({...p,action:'idle'}),blend=smooth((t-.45)/.8);puck={...idle,x:idle.x+(origin.x-idle.x)*blend,z:idle.z+(origin.z-idle.z)*blend};}
 }
 p.puck={...puck,vx:0,vz:0,vy:0,held:!released};return p;
}
export const skaterPackSampler=id=>(time,base)=>sampleSkaterPackClip(id,time,base);
