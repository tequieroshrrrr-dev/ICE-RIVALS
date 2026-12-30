// Procedural variants for review. All share the existing gameplay contact time.
// Values are modest metre/radian offsets, not motion capture.
export const SHOT_VARIANTS=Object.freeze([
 {id:'shot-wrist-standard',name:'Кистевой · стандартный',type:'shoot',back:.00,lift:.00,width:.00,twist:.00},
 {id:'shot-wrist-quick',name:'Кистевой · быстрый',type:'shoot',back:.10,lift:-.06,width:.00,twist:-.035},
 {id:'shot-wrist-sweep',name:'Кистевой · широкий замах',type:'shoot',back:-.07,lift:.04,width:-.07,twist:-.035},
 {id:'shot-wrist-high',name:'Кистевой · высокое сопровождение',type:'shoot',back:.02,lift:.14,width:.03,twist:.04},
 {id:'shot-wrist-compact',name:'Кистевой · короткое сопровождение',type:'shoot',back:.05,lift:-.10,width:.05,twist:-.025},
 {id:'shot-slap-standard',name:'Щелчок · стандартный',type:'slapshot',back:.00,lift:.00,width:.00,twist:.00},
 {id:'shot-slap-low',name:'Щелчок · низкий замах',type:'slapshot',back:.05,lift:-.16,width:.00,twist:-.025},
 {id:'shot-slap-wide',name:'Щелчок · широкий замах',type:'slapshot',back:-.06,lift:.02,width:-.08,twist:-.035},
 {id:'shot-slap-high',name:'Щелчок · высокое сопровождение',type:'slapshot',back:.02,lift:.16,width:.03,twist:.04},
 {id:'shot-slap-compact',name:'Щелчок · короткое сопровождение',type:'slapshot',back:.05,lift:-.10,width:.06,twist:-.02},
 // Small, explicit motion variations. Release keys and action timings stay the
 // same; visual review on the skinned rig is still required.
 {id:'shot-wrist-planted',name:'Кистевой · устойчивая стойка',type:'shoot',back:-.025,lift:.035,width:-.025,twist:.018},
 {id:'shot-wrist-stride',name:'Кистевой · в разгоне',type:'shoot',back:.075,lift:-.045,width:.025,twist:-.018},
 {id:'shot-wrist-brake',name:'Кистевой · после торможения',type:'shoot',back:.025,lift:-.055,width:.045,twist:-.030},
 {id:'shot-wrist-cut-left',name:'Кистевой · смещение влево',type:'shoot',back:.010,lift:.025,width:-.045,twist:.030},
 {id:'shot-wrist-cut-right',name:'Кистевой · смещение вправо',type:'shoot',back:.010,lift:.025,width:.045,twist:-.030},
 {id:'shot-slap-planted',name:'Щелчок · устойчивая стойка',type:'slapshot',back:-.025,lift:.045,width:-.025,twist:.020},
 {id:'shot-slap-stride',name:'Щелчок · на ходу',type:'slapshot',back:.055,lift:-.055,width:.025,twist:-.020},
 {id:'shot-slap-brake',name:'Щелчок · после торможения',type:'slapshot',back:.035,lift:-.075,width:.040,twist:-.025},
 {id:'shot-slap-cut-left',name:'Щелчок · смещение влево',type:'slapshot',back:.010,lift:.020,width:-.045,twist:.030},
 {id:'shot-slap-cut-right',name:'Щелчок · смещение вправо',type:'slapshot',back:.010,lift:.020,width:.045,twist:-.030},
].map(Object.freeze));
export function shotVariant(id,type){return SHOT_VARIANTS.find(v=>v.id===id&&v.type===type)||null;}
// Same selection for AI and human. Uses observed movement only, not player ID,
// aim, chance of scoring, or any change to the shot's physics.
export function gameplayShotMotion(player,type){
 if(type!=='shoot'&&type!=='slapshot')return null;
 const vx=Number.isFinite(player?.vx)?player.vx:0,vz=Number.isFinite(player?.vz)?player.vz:0;
 const heading=Number.isFinite(player?.heading)?player.heading:0,speed=Math.hypot(vx,vz);
 const lateral=vx*Math.sin(heading)-vz*Math.cos(heading);
 const state=(player?.skateBrake||0)>.4&&speed>.5?'brake':speed>1.2&&lateral>.65?'cut-left':speed>1.2&&lateral<-.65?'cut-right':speed>2.5?'stride':'planted';
 return `shot-${type==='shoot'?'wrist':'slap'}-${state}`;
}
export function shotClipSampler(id){
 const variant=SHOT_VARIANTS.find(v=>v.id===id);if(!variant)throw Error('Unknown shot clip: '+id);
 const duration=1.5,start=.50,actionDuration=variant.type==='slapshot'?.62:.42,contact=variant.type==='slapshot'?.18:.11;
 return (time,base={})=>{const t=Math.max(0,Math.min(duration,Number(time)||0)),elapsed=t-start,active=elapsed>=0&&elapsed<actionDuration;
  const winding=variant.type==='slapshot'&&t<start;
  return {...base,x:0,z:0,vx:0,vz:0,heading:0,goalie:false,shotVariant:id,shotCharge:winding?t/start:1,
   action:active?variant.type:winding?'windup':'idle',actionDuration,actionTimer:active?actionDuration-elapsed:0,actionContact:contact,
   sequencePhase:t<start?'Стойка':active?(elapsed<contact?'Замах':'Сопровождение'):'Возврат',
   puck:{x:1,z:0,y:.026,held:elapsed<contact}};
 };
}

// Review the same backhand target path as gameplay, including its required
// deke preparation. This is an inspection sampler, not a stored animation clip.
export function sampleBackhandReview(time,base={}){
 const t=Math.max(0,Math.min(1.5,Number(time)||0)),elapsed=t-.5,duration=.42,contact=.11;
 const active=elapsed>=0&&elapsed<duration,u=Math.min(1,t/.5);
 return {...base,x:0,z:0,vx:0,vz:0,heading:0,goalie:false,stickShift:.84*u*u*(3-2*u),
  action:active?'shoot':'idle',shotVariant:active?'backhand':null,shotCharge:1,
  actionAimHeading:0,actionDuration:duration,actionTimer:active?duration-elapsed:0,actionContact:contact,
  sequencePhase:t<.5?'Подготовка бэкхенда':active?(elapsed<contact?'Выход к шайбе':'Сопровождение'):'Возврат хвата',
  puck:{x:1,z:0,y:.026,held:elapsed<contact}};
}

// AI can start this action without a preceding charged windup. Keep that
// distinct from the prepared human sampler when inspecting reach and grip.
export function sampleDirectSlapReview(time,base={}){
 const t=Math.max(0,Math.min(1.5,Number(time)||0)),elapsed=t-.5,duration=.62,contact=.18;
 const active=elapsed>=0&&elapsed<duration;
 return {...base,x:0,z:0,vx:0,vz:0,heading:0,goalie:false,stickShift:0,
  action:active?'slapshot':'idle',shotVariant:null,shotCharge:1,
  actionDuration:duration,actionTimer:active?duration-elapsed:0,actionContact:contact,
  sequencePhase:t<.5?'Стойка':active?(elapsed<contact?'Щелчок без зарядки':'Сопровождение'):'Возврат хвата',
  puck:{x:1,z:0,y:.026,held:elapsed<contact}};
}
